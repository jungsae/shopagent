import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  EXCHANGE_FEE,
  FREE_SHIPPING_MIN,
  REASONS,
  RETURN_FEE,
  RETURN_WINDOW_DAYS,
  SHIPPING_FEE,
} from '../common/constants';
import { IdempotencyService } from '../common/idempotency.service';
import { RequestContext } from '../common/request-context';
import { fail, isShopError, ok, ShopError } from '../common/shop-error';
import { Order } from '../orders/entities/order.entity';
import {
  assertOwned,
  itemList,
  orderItems,
  processedItems,
  refundDetails,
  syncItemsOntoOrder,
} from '../orders/order-helpers';
import { Payment } from '../payments/entities/payment.entity';
import { Product } from '../products/entities/product.entity';

@Injectable()
export class RefundsService {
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

  async checkRefundEligibility(
    orderId: string,
    reason = '단순변심',
    itemIds: unknown = null,
  ): Promise<Record<string, unknown> | ShopError> {
    const customerId = this.context.requireCustomerId();
    const referenceDate = this.context.referenceDate;
    const order = await this.orders.findOne({ where: { orderId } });
    const ownership = assertOwned(order, customerId, orderId);
    if (ownership) {
      return ownership;
    }
    if (!(REASONS as readonly string[]).includes(reason)) {
      return fail('INVALID_REASON', { order_id: orderId });
    }

    const ineligible = (code: string, extra: Record<string, unknown> = {}) =>
      fail(code, { order_id: orderId, eligible: false, reference_date: referenceDate, ...extra });

    if (order!.status === '구매확정') {
      return ineligible('ALREADY_CONFIRMED');
    }
    if (order!.status === '반품접수' || order!.status === '교환접수') {
      return ineligible('ALREADY_RETURNED');
    }
    if (order!.status !== '배송완료' || !order!.deliveredAt) {
      return ineligible('NOT_DELIVERED');
    }

    const days =
      (Date.parse(referenceDate) - Date.parse(order!.deliveredAt)) / (24 * 60 * 60 * 1000);
    // date-only YYYY-MM-DD 차이를 mock의 date.fromisoformat 과 같이 맞춘다.
    const dayCount = Math.round(days);
    if (dayCount < 0) {
      return ineligible('NOT_DELIVERED');
    }
    if (dayCount > RETURN_WINDOW_DAYS) {
      return ineligible('RETURN_PERIOD_EXPIRED', { days_since_delivery: dayCount });
    }

    const items = orderItems(order!);
    const active = items.filter((item) => item.status === '주문');
    const wanted = itemList(itemIds);
    let selected = active;
    if (wanted !== null) {
      const known = new Map(items.map((item) => [item.item_id, item]));
      if (wanted.some((itemId) => !known.has(itemId))) {
        return fail('ITEM_NOT_IN_ORDER', { order_id: orderId, eligible: false, item_ids: wanted });
      }
      if (wanted.some((itemId) => known.get(itemId)!.status !== '주문')) {
        return ineligible('ALREADY_RETURNED');
      }
      const wantedSet = new Set(wanted);
      selected = active.filter((item) => wantedSet.has(item.item_id));
    }
    if (selected.length === 0) {
      return ineligible('ALREADY_RETURNED');
    }

    const products = await this.productMap(selected.map((item) => item.product_id));
    if (order!.opened && selected.some((item) => products.get(item.product_id)?.hygiene)) {
      return ineligible('HYGIENE_OPENED');
    }

    const productAmount = selected.reduce((sum, item) => sum + item.amount, 0);
    const remaining = active.reduce((sum, item) => sum + item.amount, 0) - productAmount;
    const original = items.filter((item) => item.status !== '취소').reduce((sum, item) => sum + item.amount, 0);
    const fee = RETURN_FEE[reason];
    const clawback =
      reason === '단순변심' &&
      remaining > 0 &&
      remaining < FREE_SHIPPING_MIN &&
      (order!.shippingFee ?? 0) === 0 &&
      original >= FREE_SHIPPING_MIN
        ? SHIPPING_FEE
        : 0;
    const extraCharge = Math.max(0, fee + clawback - productAmount);
    const result = ok({
      order_id: orderId,
      eligible: true,
      reason,
      item_ids: selected.map((item) => item.item_id),
      product_amount: productAmount,
      fee,
      shipping_fee_clawback: clawback,
      expected_refund: Math.max(0, productAmount - fee - clawback),
      extra_charge: extraCharge,
      additional_payment_required: extraCharge > 0,
      days_since_delivery: dayCount,
      reference_date: referenceDate,
    });
    if (extraCharge) {
      result.extra_charge_notice = `반품비 등 공제 ${fee + clawback}원이 상품 금액 ${productAmount}원보다 커서 환불액은 0원이고, 모자란 ${extraCharge}원은 고객 동의 후 결제 카드 또는 포인트에서 추가로 차감됩니다.`;
    }
    return result;
  }

  async requestRefund(
    orderId: string,
    reason: string,
    itemIds: unknown = null,
  ): Promise<Record<string, unknown> | ShopError> {
    return this.idempotency.run('request_refund', async () => {
      const customerId = this.context.requireCustomerId();
      const order = await this.orders.findOne({ where: { orderId } });
      const ownership = assertOwned(order, customerId, orderId);
      if (ownership) {
        return ownership;
      }
      if (!(REASONS as readonly string[]).includes(reason)) {
        return fail('INVALID_REASON', { order_id: orderId });
      }
      const check = await this.checkRefundEligibility(orderId, reason, itemIds);
      if (isShopError(check) || check.ok === false) {
        return isShopError(check) ? check : fail(String(check.error), String(check.message), check);
      }

      return this.dataSource.transaction(async (manager) => {
        const locked = await manager.findOne(Order, { where: { orderId } });
        if (!locked) {
          return fail('NOT_FOUND', { order_id: orderId });
        }
        const items = orderItems(locked);
        const selected = new Set(check.item_ids as string[]);
        for (const item of items) {
          if (selected.has(item.item_id)) {
            item.status = '반품접수';
          }
        }
        syncItemsOntoOrder(locked, items);
        locked.status = '반품접수';
        locked.returnReason = reason;
        locked.refundAmount = check.expected_refund as number;
        locked.extraCharge = check.extra_charge as number;
        await manager.save(locked);

        const payment = await manager.findOne(Payment, { where: { orderId } });
        if (!payment) {
          return fail('INTERNAL_ERROR', '결제 정보가 없습니다.', { order_id: orderId });
        }
        payment.refundStatus = '반품검수대기';
        payment.pendingRefund = check.expected_refund as number;
        payment.pendingExtraCharge = check.extra_charge as number;
        await manager.save(payment);

        const products = await this.productMap(items.filter((item) => selected.has(item.item_id)).map((i) => i.product_id));
        const result = ok({
          order_id: orderId,
          status: '반품접수',
          item_ids: check.item_ids,
          fee: check.fee,
          shipping_fee_clawback: check.shipping_fee_clawback,
          refund_amount: check.expected_refund,
          extra_charge: check.extra_charge,
          additional_payment_required: check.additional_payment_required,
          processed_items: processedItems(
            items.filter((item) => selected.has(item.item_id)),
            products,
          ),
          return_reason: reason,
          refund_timing: '검수 후 환불',
          ...refundDetails(
            payment,
            check.product_amount as number,
            0,
            check.shipping_fee_clawback as number,
            check.fee as number,
            check.extra_charge as number,
          ),
        });
        if (check.extra_charge_notice) {
          result.extra_charge_notice = check.extra_charge_notice;
        }
        return result;
      });
    });
  }

  async requestExchange(
    orderId: string,
    option: string,
    reason = '단순변심',
  ): Promise<Record<string, unknown> | ShopError> {
    return this.idempotency.run('request_exchange', async () => {
      const customerId = this.context.requireCustomerId();
      const order = await this.orders.findOne({ where: { orderId } });
      const ownership = assertOwned(order, customerId, orderId);
      if (ownership) {
        return ownership;
      }
      const check = await this.checkRefundEligibility(orderId, reason);
      if (isShopError(check) || check.ok === false) {
        return isShopError(check) ? check : fail(String(check.error), String(check.message), check);
      }
      const product = await this.products.findOne({ where: { productId: order!.productId } });
      if (!product) {
        return fail('NOT_FOUND', '상품을 찾을 수 없습니다.', { product_id: order!.productId });
      }
      if (!(option in product.options)) {
        return fail('OPTION_NOT_AVAILABLE', { order_id: orderId, option });
      }
      if ((product.options[option] ?? 0) < 1) {
        return fail('OUT_OF_STOCK', { order_id: orderId, option });
      }

      return this.dataSource.transaction(async (manager) => {
        const locked = await manager.findOne(Order, { where: { orderId } });
        if (!locked) {
          return fail('NOT_FOUND', { order_id: orderId });
        }
        locked.status = '교환접수';
        locked.exchangeOption = option;
        await manager.save(locked);
        const products = await this.productMap([locked.productId]);
        const selected = new Set(check.item_ids as string[]);
        return ok({
          order_id: orderId,
          status: '교환접수',
          option,
          fee: EXCHANGE_FEE[reason],
          processed_items: processedItems(
            orderItems(locked).filter((item) => selected.has(item.item_id)),
            products,
          ),
          exchange_item: {
            product_id: locked.productId,
            name: product.name,
            option,
          },
          exchange_fee: EXCHANGE_FEE[reason],
          return_reason: reason,
        });
      });
    });
  }

  async scheduleReturnPickup(orderId: string, pickupDate: string): Promise<Record<string, unknown> | ShopError> {
    return this.idempotency.run('schedule_return_pickup', async () => {
      const customerId = this.context.requireCustomerId();
      const referenceDate = this.context.referenceDate;
      return this.dataSource.transaction(async (manager) => {
        const order = await manager.findOne(Order, { where: { orderId } });
        const ownership = assertOwned(order, customerId, orderId);
        if (ownership) {
          return ownership;
        }
        if (order!.status !== '반품접수' && order!.status !== '교환접수') {
          return fail('NOT_RETURNABLE_STATE', { order_id: orderId });
        }
        let valid = false;
        try {
          valid = Date.parse(pickupDate) > Date.parse(referenceDate);
        } catch {
          valid = false;
        }
        if (!valid || Number.isNaN(Date.parse(pickupDate))) {
          return fail('INVALID_DATE', { order_id: orderId, reference_date: referenceDate });
        }
        order!.pickupDate = pickupDate;
        await manager.save(order!);
        const products = await this.productMap(orderItems(order!).map((item) => item.product_id));
        const result = ok({
          order_id: orderId,
          pickup_date: pickupDate,
          scheduled: true,
          status: order!.status,
          pickup_address: order!.address,
          processed_items: processedItems(
            orderItems(order!).filter((item) => item.status !== '취소'),
            products,
          ),
        });
        if (order!.returnReason) {
          result.return_reason = order!.returnReason;
        }
        return result;
      });
    });
  }
}
