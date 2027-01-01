import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ACTION_LABELS, EXCHANGE_FEE } from '../common/constants';
import { isShopError, ShopError } from '../common/shop-error';
import { RequestContext } from '../common/request-context';
import { Order } from '../orders/entities/order.entity';
import { assertOwned, orderItems, statusError } from '../orders/order-helpers';
import { OrdersService } from '../orders/orders.service';
import { Product } from '../products/entities/product.entity';
import { RefundsService } from '../refunds/refunds.service';

@Injectable()
export class ActionsService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    private readonly context: RequestContext,
    private readonly ordersService: OrdersService,
    private readonly refundsService: RefundsService,
  ) {}

  async confirmationCard(action: string, arguments_: Record<string, unknown>): Promise<string> {
    const orderId = String(arguments_.order_id ?? '');
    const lines = ['[처리 내용 확인]', `행동: ${ACTION_LABELS[action] ?? action}`, `주문번호: ${orderId}`];
    const customerId = this.context.requireCustomerId();
    const order = await this.orders.findOne({ where: { orderId } });
    const ownership = assertOwned(order, customerId, orderId);
    if (ownership) {
      return [...lines, `확인 결과: ${ownership.message}`].join('\n');
    }

    const selectedIds = arguments_.item_ids;
    const items = orderItems(order!).filter((item) => {
      if (selectedIds === undefined || selectedIds === null) {
        return item.status !== '취소';
      }
      const wanted = Array.isArray(selectedIds) ? selectedIds.map(String) : [String(selectedIds)];
      return wanted.includes(item.item_id);
    });
    const productIds = items.map((item) => item.product_id);
    const productRows = productIds.length
      ? await this.products.findBy({ productId: In([...new Set(productIds)]) })
      : [];
    const productMap = new Map(productRows.map((row) => [row.productId, row]));
    for (const item of items) {
      const product = productMap.get(item.product_id);
      lines.push(
        `상품: ${product?.name ?? item.product_id} | item_id: ${item.item_id} | 옵션: ${item.option} | 수량: ${item.quantity ?? 1} | 상품 금액: ${item.amount}원`,
      );
    }
    if ('reason' in arguments_) {
      lines.push(`사유: ${arguments_.reason}`);
    }
    if (action === 'change_shipping_address') {
      lines.push(`현재 주소: ${order!.address}`);
      lines.push(`새 주소: ${arguments_.address}`);
    } else if (action === 'schedule_return_pickup') {
      lines.push(`수거일: ${arguments_.pickup_date}`);
    } else if (action === 'request_exchange') {
      lines.push(`교환 옵션: ${arguments_.option}`);
    }

    if (['request_refund', 'request_exchange', 'cancel_items', 'cancel_order'].includes(action)) {
      let preview: Record<string, unknown> | ShopError;
      if (action === 'cancel_order') {
        preview = this.previewCancelOrder(order!);
      } else if (action === 'cancel_items') {
        preview = await this.ordersService.checkCancelItems(orderId, arguments_.item_ids);
      } else if (action === 'request_refund') {
        preview = await this.refundsService.checkRefundEligibility(
          orderId,
          String(arguments_.reason ?? '단순변심'),
          arguments_.item_ids ?? null,
        );
        if (!isShopError(preview) && preview.ok !== false && 'expected_refund' in preview) {
          preview = { ...preview, refund_amount: preview.expected_refund };
        }
      } else {
        const reason = String(arguments_.reason ?? '단순변심');
        const check = await this.refundsService.checkRefundEligibility(orderId, reason);
        if (isShopError(check) || check.ok === false) {
          preview = check as ShopError | Record<string, unknown>;
        } else {
          preview = { ok: true, fee: EXCHANGE_FEE[reason], exchange_fee: EXCHANGE_FEE[reason] };
        }
      }

      if (isShopError(preview) || preview.ok === false) {
        const message = isShopError(preview) ? preview.message : String(preview.message ?? '');
        lines.push(`확인 결과: ${message}`);
      } else {
        const amounts: Record<string, string> = {
          fee: '처리 비용',
          shipping_fee_clawback: '배송비 회수',
          shipping_refunded: '배송비 환불',
          refund_amount: '예상 환불액',
          refunded: '예상 환불액',
          extra_charge: '추가 청구액',
        };
        for (const [key, label] of Object.entries(amounts)) {
          if (key in preview) {
            lines.push(`${label}: ${preview[key]}원`);
          }
        }
      }
    }
    return lines.join('\n');
  }

  private previewCancelOrder(order: Order): Record<string, unknown> | ShopError {
    const blocked = statusError(order);
    if (blocked) {
      return blocked;
    }
    const items = orderItems(order).filter((item) => item.status === '주문');
    const product = items.reduce((sum, item) => sum + item.amount, 0);
    const shipping = order.shippingFee ?? 0;
    return {
      ok: true,
      refunded: product + shipping,
      product_refunded: product,
      shipping_refunded: shipping,
    };
  }
}
