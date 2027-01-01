import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RequestContext } from '../common/request-context';
import { fail, ok, ShopError } from '../common/shop-error';
import { Order } from '../orders/entities/order.entity';
import { assertOwned } from '../orders/order-helpers';
import { Payment } from './entities/payment.entity';
import { PaymentMethod } from './entities/payment-method.entity';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(PaymentMethod) private readonly methods: Repository<PaymentMethod>,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly context: RequestContext,
  ) {}

  private async ownedOrder(orderId: string): Promise<{ order: Order } | ShopError> {
    const customerId = this.context.requireCustomerId();
    const order = await this.orders.findOne({ where: { orderId } });
    const ownership = assertOwned(order, customerId, orderId);
    if (ownership) {
      return ownership;
    }
    return { order: order! };
  }

  async getPayment(orderId: string): Promise<Record<string, unknown> | ShopError> {
    const owned = await this.ownedOrder(orderId);
    if (owned instanceof ShopError) {
      return owned;
    }
    const payment = await this.payments.findOne({ where: { orderId } });
    if (!payment) {
      return fail('NOT_FOUND', { order_id: orderId });
    }
    return ok({
      order_id: payment.orderId,
      customer_id: payment.customerId,
      method: payment.method,
      card_last4: payment.cardLast4,
      amount: payment.amount,
      refunded: payment.refunded,
      pending_refund: payment.pendingRefund,
      pending_extra_charge: payment.pendingExtraCharge,
      refund_status: payment.refundStatus,
      receipt_issued: payment.receiptIssued,
    });
  }

  async getRefundStatus(orderId: string): Promise<Record<string, unknown> | ShopError> {
    const owned = await this.ownedOrder(orderId);
    if (owned instanceof ShopError) {
      return owned;
    }
    const payment = await this.payments.findOne({ where: { orderId } });
    if (!payment) {
      return fail('NOT_FOUND', { order_id: orderId });
    }
    return ok({
      order_id: payment.orderId,
      refunded: payment.refunded,
      pending_refund: payment.pendingRefund,
      refund_status: payment.refundStatus,
      pending_extra_charge: payment.pendingExtraCharge ?? 0,
    });
  }

  async issueReceipt(orderId: string): Promise<Record<string, unknown> | ShopError> {
    const owned = await this.ownedOrder(orderId);
    if (owned instanceof ShopError) {
      return owned;
    }
    const payment = await this.payments.findOne({ where: { orderId } });
    if (!payment) {
      return fail('NOT_FOUND', { order_id: orderId });
    }
    payment.receiptIssued = true;
    await this.payments.save(payment);
    return ok({ order_id: orderId, receipt_id: `R-${orderId}`, amount: payment.amount });
  }

  async listPaymentMethods(): Promise<string[]> {
    const rows = await this.methods.find({ order: { sortOrder: 'ASC', id: 'ASC' } });
    return rows.map((row) => row.name);
  }
}
