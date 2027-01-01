import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Product } from '../products/entities/product.entity';
import { Payment } from '../payments/entities/payment.entity';
import { RequestContext } from '../common/request-context';
import { FREE_SHIPPING_MIN, SHIPPING_FEE } from '../common/constants';
import { fail, isShopError, ok, ShopError } from '../common/shop-error';
import { Order } from './entities/order.entity';
import {
  assertOwned,
  itemList,
  namedOrder,
  orderItems,
  processedItems,
  refundDetails,
  statusError,
  syncItemsOntoOrder,
  ItemLike,
} from './order-helpers';
import { IdempotencyService } from '../common/idempotency.service';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    private readonly context: RequestContext,
    private readonly dataSource: DataSource,
    private readonly idempotency: IdempotencyService,
  ) {}

  private async productMap(productIds: string[]): Promise<Map<string, Product>> {
    if (productIds.length === 0) {
      return new Map();
    }
    const rows = await this.products.findBy({ productId: In([...new Set(productIds)]) });
    return new Map(rows.map((row) => [row.productId, row]));
  }

  async listOrders(): Promise<Record<string, unknown>[]> {
    const customerId = this.context.requireCustomerId();
    const orders = await this.orders.find({ where: { customerId }, order: { orderId: 'ASC' } });
    const productIds = orders.flatMap((order) => orderItems(order).map((item) => item.product_id));
    const products = await this.productMap(productIds);
    return orders.map((order) => namedOrder(order, products));
  }

  async getOrder(orderId: string): Promise<Record<string, unknown> | ShopError> {
    const customerId = this.context.requireCustomerId();
    const order = await this.orders.findOne({ where: { orderId } });
    const ownership = assertOwned(order, customerId, orderId);
    if (ownership) {
      return ownership;
    }
    const products = await this.productMap(orderItems(order!).map((item) => item.product_id));
    return ok(namedOrder(order!, products));
  }

  async trackShipment(orderId: string): Promise<Record<string, unknown> | ShopError> {
    const customerId = this.context.requireCustomerId();
    const order = await this.orders.findOne({ where: { orderId } });
    const ownership = assertOwned(order, customerId, orderId);
    if (ownership) {
      return ownership;
    }
    return ok({
      order_id: order!.orderId,
      status: order!.status,
      tracking_number: order!.trackingNumber,
      delivered_at: order!.deliveredAt,
    });
  }

  async changeShippingAddress(orderId: string, address: string): Promise<Record<string, unknown> | ShopError> {
    return this.idempotency.run('change_shipping_address', async () => {
      const customerId = this.context.requireCustomerId();
      return this.dataSource.transaction(async (manager) => {
        const order = await manager.findOne(Order, { where: { orderId } });
        const ownership = assertOwned(order, customerId, orderId);
        const error = ownership ?? statusError(order!);
        if (error) {
          return error;
        }
        order!.address = address;
        await manager.save(order!);
        const products = await this.productMap(orderItems(order!).map((item) => item.product_id));
        return ok({
          order_id: orderId,
          address,
          changed: true,
          status: order!.status,
          shipping_address: address,
          processed_items: processedItems(orderItems(order!), products),
        });
      });
    });
  }

  async cancelOrder(orderId: string): Promise<Record<string, unknown> | ShopError> {
    return this.idempotency.run('cancel_order', async () => {
      const customerId = this.context.requireCustomerId();
      return this.dataSource.transaction(async (manager) => {
        const order = await manager.findOne(Order, { where: { orderId } });
        const ownership = assertOwned(order, customerId, orderId);
        const error = ownership ?? statusError(order!);
        if (error) {
          return error;
        }
        const items = orderItems(order!);
        const processed = items.filter((item) => item.status === '주문');
        const product = processed.reduce((sum, item) => sum + item.amount, 0);
        const shipping = order!.shippingFee ?? 0;
        const amount = product + shipping;
        for (const item of items) {
          if (item.status === '주문') {
            item.status = '취소';
          }
        }
        syncItemsOntoOrder(order!, items);
        order!.status = '취소';
        await manager.save(order!);

        const payment = await manager.findOne(Payment, { where: { orderId } });
        if (!payment) {
          return fail('INTERNAL_ERROR', '결제 정보가 없습니다.', { order_id: orderId });
        }
        payment.refunded = (payment.refunded ?? 0) + amount;
        payment.pendingRefund = 0;
        payment.refundStatus = '환불완료';
        await manager.save(payment);

        const products = await this.productMap(processed.map((item) => item.product_id));
        return ok({
          order_id: orderId,
          status: '취소',
          refunded: amount,
          product_refunded: product,
          shipping_refunded: shipping,
          processed_items: processedItems(processed, products),
          ...refundDetails(payment, product, shipping),
        });
      });
    });
  }

  private async cancelItemsPlan(
    orderId: string,
    itemIds: unknown,
  ): Promise<{ order: Order; plan: Record<string, unknown> } | ShopError> {
    const customerId = this.context.requireCustomerId();
    const order = await this.orders.findOne({ where: { orderId } });
    const ownership = assertOwned(order, customerId, orderId);
    const error = ownership ?? (order ? statusError(order) : null);
    if (error) {
      return error;
    }
    const wanted = itemList(itemIds);
    const items = orderItems(order!);
    const active = new Map(items.filter((item) => item.status === '주문').map((item) => [item.item_id, item]));
    if (!wanted || wanted.some((itemId) => !active.has(itemId))) {
      return fail('ITEM_NOT_IN_ORDER', { order_id: orderId, item_ids: wanted ?? [] });
    }
    const chosen = new Set(wanted);
    const amount = [...chosen].reduce((sum, itemId) => sum + active.get(itemId)!.amount, 0);
    const activeTotal = [...active.values()].reduce((sum, item) => sum + item.amount, 0);
    const remainingTotal = activeTotal - amount;
    const shipping = chosen.size === active.size ? order!.shippingFee ?? 0 : 0;
    const clawback =
      (order!.shippingFee ?? 0) === 0 &&
      activeTotal >= FREE_SHIPPING_MIN &&
      chosen.size < active.size &&
      remainingTotal < FREE_SHIPPING_MIN
        ? SHIPPING_FEE
        : 0;
    const extraCharge = Math.max(0, clawback - amount);
    const products = await this.productMap([...chosen].map((itemId) => active.get(itemId)!.product_id));
    const plan: Record<string, unknown> = {
      item_ids: [...chosen].sort(),
      status: chosen.size === active.size ? '취소' : '부분취소',
      product_refunded: amount,
      shipping_fee_clawback: clawback,
      shipping_refunded: shipping,
      refunded: Math.max(0, amount - clawback) + shipping,
      extra_charge: extraCharge,
      additional_payment_required: extraCharge > 0,
      items: [...chosen]
        .sort()
        .map((itemId) => {
          const item = active.get(itemId)!;
          const row: Record<string, unknown> = { item_id: item.item_id, product_id: item.product_id };
          const product = products.get(item.product_id);
          if (product?.name) {
            row.name = product.name;
          }
          return row;
        }),
    };
    if (extraCharge) {
      plan.extra_charge_notice = `취소 상품 금액 ${amount}원보다 배송비 회수 ${clawback}원이 커서 환불액은 0원이고, 모자란 ${extraCharge}원은 고객 동의 후 결제 카드 또는 포인트에서 추가로 차감됩니다.`;
    }
    return { order: order!, plan };
  }

  async checkCancelItems(orderId: string, itemIds: unknown): Promise<Record<string, unknown> | ShopError> {
    const result = await this.cancelItemsPlan(orderId, itemIds);
    if (isShopError(result)) {
      return result;
    }
    return ok({ order_id: orderId, cancellable: true, ...result.plan });
  }

  async cancelItems(orderId: string, itemIds: unknown): Promise<Record<string, unknown> | ShopError> {
    return this.idempotency.run('cancel_items', async () => {
      const planned = await this.cancelItemsPlan(orderId, itemIds);
      if (isShopError(planned)) {
        return planned;
      }
      return this.dataSource.transaction(async (manager) => {
        const order = await manager.findOne(Order, { where: { orderId } });
        if (!order) {
          return fail('NOT_FOUND', { order_id: orderId });
        }
        const plan = planned.plan;
        const items = orderItems(order);
        const selectedIds = new Set(plan.item_ids as string[]);
        for (const item of items) {
          if (selectedIds.has(item.item_id)) {
            item.status = '취소';
          }
        }
        syncItemsOntoOrder(order, items);
        order.status = plan.status as string;
        if (plan.extra_charge) {
          order.extraCharge = (order.extraCharge ?? 0) + (plan.extra_charge as number);
        }
        await manager.save(order);

        const payment = await manager.findOne(Payment, { where: { orderId } });
        if (!payment) {
          return fail('INTERNAL_ERROR', '결제 정보가 없습니다.', { order_id: orderId });
        }
        payment.refunded = (payment.refunded ?? 0) + (plan.refunded as number);
        payment.pendingRefund = 0;
        payment.refundStatus = plan.status === '취소' ? '환불완료' : '부분환불완료';
        if (plan.extra_charge) {
          payment.pendingExtraCharge = (payment.pendingExtraCharge ?? 0) + (plan.extra_charge as number);
        }
        await manager.save(payment);

        const processed = items.filter((item) => selectedIds.has(item.item_id));
        const products = await this.productMap(processed.map((item) => item.product_id));
        return ok({
          order_id: orderId,
          ...plan,
          processed_items: processedItems(processed, products),
          ...refundDetails(
            payment,
            plan.product_refunded as number,
            plan.shipping_refunded as number,
            plan.shipping_fee_clawback as number,
            0,
            plan.extra_charge as number,
          ),
        });
      });
    });
  }

  orderSummary(output: Record<string, unknown>): Record<string, unknown> {
    if (!output.ok) {
      return { ...output };
    }
    const fields = ['item_id', 'product_id', 'name', 'option', 'amount', 'status', 'qty'] as const;
    const sourceItems = Array.isArray(output.items)
      ? (output.items as ItemLike[])
      : orderItems({
          orderId: String(output.order_id),
          productId: String(output.product_id ?? ''),
          option: String(output.option ?? ''),
          amount: Number(output.amount ?? 0),
          items: [],
        } as unknown as Order);
    return {
      ok: true,
      order_id: output.order_id,
      status: output.status,
      items: sourceItems.map((item) => {
        const row: Record<string, unknown> = {};
        for (const key of fields) {
          if (key in item) {
            row[key] = (item as Record<string, unknown>)[key];
          }
        }
        return row;
      }),
    };
  }
}
