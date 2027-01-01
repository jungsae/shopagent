import { Product } from '../products/entities/product.entity';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { Payment } from '../payments/entities/payment.entity';
import { BEFORE_DISPATCH } from '../common/constants';
import { fail, ShopError } from '../common/shop-error';

export type ItemLike = {
  item_id: string;
  product_id: string;
  option: string;
  amount: number;
  status: string;
  quantity?: number;
  name?: string;
};

export function itemList(itemIds: unknown): string[] | null {
  if (itemIds === null || itemIds === undefined || itemIds === '') {
    return null;
  }
  if (typeof itemIds === 'string') {
    return itemIds
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
  }
  if (Array.isArray(itemIds)) {
    return itemIds.map((item) => String(item));
  }
  return [String(itemIds)];
}

export function orderItems(order: Order): ItemLike[] {
  if (order.items && order.items.length > 0) {
    return order.items.map((item) => ({
      item_id: item.itemId,
      product_id: item.productId,
      option: item.option,
      amount: item.amount,
      status: item.status,
      quantity: item.quantity ?? 1,
    }));
  }
  return [
    {
      item_id: `${order.orderId}-1`,
      product_id: order.productId,
      option: order.option,
      amount: order.amount,
      status: '주문',
      quantity: 1,
    },
  ];
}

export function processedItems(items: ItemLike[], products: Map<string, Product>): Record<string, unknown>[] {
  return items.map((item) => {
    const row: Record<string, unknown> = {
      item_id: item.item_id,
      product_id: item.product_id,
      option: item.option,
      amount: item.amount,
      status: item.status,
      quantity: item.quantity ?? 1,
    };
    const product = products.get(item.product_id);
    if (product?.name) {
      row.name = product.name;
    }
    return row;
  });
}

export function namedOrder(order: Order, products: Map<string, Product>): Record<string, unknown> {
  const result: Record<string, unknown> = {
    order_id: order.orderId,
    customer_id: order.customerId,
    recipient: order.recipient,
    phone: order.phone,
    address: order.address,
    product_id: order.productId,
    option: order.option,
    amount: order.amount,
    status: order.status,
    ordered_at: order.orderedAt,
    delivered_at: order.deliveredAt,
    tracking_number: order.trackingNumber,
    opened: order.opened,
    return_reason: order.returnReason,
    refund_amount: order.refundAmount,
    extra_charge: order.extraCharge,
    exchange_option: order.exchangeOption,
    pickup_date: order.pickupDate,
    shipping_fee: order.shippingFee,
  };
  // mock _named_order는 시드 items 필드만 복사하고 quantity를 붙이지 않는다.
  const items = orderItems(order).map((item) => {
    const row: Record<string, unknown> = {
      item_id: item.item_id,
      product_id: item.product_id,
      option: item.option,
      amount: item.amount,
      status: item.status,
    };
    const product = products.get(item.product_id);
    if (product?.name) {
      row.name = product.name;
    }
    return row;
  });
  result.items = items;
  return result;
}

export function statusError(order: Order): ShopError | null {
  if (order.status === '취소') {
    return fail('ALREADY_CANCELLED', { order_id: order.orderId });
  }
  if (!(BEFORE_DISPATCH as readonly string[]).includes(order.status)) {
    return fail('ALREADY_SHIPPED', { order_id: order.orderId });
  }
  return null;
}

export function refundDetails(
  payment: Payment | null,
  productAmount: number,
  shippingRefunded = 0,
  shippingDeducted = 0,
  returnFee = 0,
  extraCharge = 0,
): Record<string, unknown> {
  const result: Record<string, unknown> = {
    refund_breakdown: {
      product_amount: productAmount,
      shipping_refunded: shippingRefunded,
      shipping_fee_clawback: shippingDeducted,
      return_fee: returnFee,
      extra_charge: extraCharge,
    },
  };
  if (payment?.method) {
    result.refund_method = payment.method;
  }
  if (payment?.refundStatus) {
    result.refund_status = payment.refundStatus;
  }
  return result;
}

export function assertOwned(order: Order | null, customerId: string, orderId: string): ShopError | null {
  if (!order) {
    return fail('NOT_FOUND', { order_id: orderId });
  }
  if (order.customerId !== customerId) {
    return fail('FORBIDDEN', { order_id: orderId });
  }
  return null;
}

export function syncItemsOntoOrder(order: Order, items: ItemLike[]): void {
  const byId = new Map(order.items.map((item) => [item.itemId, item]));
  for (const item of items) {
    const row = byId.get(item.item_id);
    if (row) {
      row.status = item.status;
      row.option = item.option;
      row.amount = item.amount;
      row.productId = item.product_id;
      row.quantity = item.quantity ?? 1;
    }
  }
}
