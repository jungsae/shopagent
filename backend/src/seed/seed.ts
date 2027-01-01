import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import dataSource from '../data-source';
import { Customer } from '../auth/entities/customer.entity';
import { ShopMeta } from '../common/entities/shop-meta.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { Order } from '../orders/entities/order.entity';
import { PaymentMethod } from '../payments/entities/payment-method.entity';
import { Payment } from '../payments/entities/payment.entity';
import { Product } from '../products/entities/product.entity';
import { Escalation } from '../qna/entities/escalation.entity';
import { Policy } from '../qna/entities/policy.entity';

type ShopDb = {
  data_version?: string;
  reference_date?: string;
  timezone?: string;
  customers: Record<string, { customer_id: string; name: string; address: string; phone: string }>;
  products: Record<
    string,
    {
      product_id: string;
      name: string;
      price: number;
      category: string;
      options: Record<string, number>;
      hygiene: boolean;
      reviews: Array<{ rating: number; text: string }>;
    }
  >;
  orders: Record<string, Record<string, unknown>>;
  payments: Record<string, Record<string, unknown>>;
  policies: Record<string, { policy_id: string; title: string; text: string }>;
  payment_methods: string[];
  escalations: Array<{ customer_id: string; reason: string; summary: string }>;
};

async function clearAll() {
  const qr = dataSource.createQueryRunner();
  await qr.connect();
  await qr.startTransaction();
  try {
    await qr.query('TRUNCATE TABLE tool_traces, idempotency_records, escalations, order_items, orders, payments, payment_methods, policies, products, customers, shop_meta RESTART IDENTITY CASCADE');
    await qr.commitTransaction();
  } catch (error) {
    await qr.rollbackTransaction();
    throw error;
  } finally {
    await qr.release();
  }
}

async function seed() {
  const dbPath =
    process.env.SHOP_DB_PATH ??
    path.resolve(__dirname, '../../../data/shop_db.json');
  const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8')) as ShopDb;
  await dataSource.initialize();
  await clearAll();

  const customers = Object.values(raw.customers).map((row) =>
    dataSource.getRepository(Customer).create({
      customerId: row.customer_id,
      name: row.name,
      address: row.address,
      phone: row.phone,
    }),
  );
  await dataSource.getRepository(Customer).save(customers);

  const products = Object.values(raw.products).map((row) =>
    dataSource.getRepository(Product).create({
      productId: row.product_id,
      name: row.name,
      price: row.price,
      category: row.category,
      options: row.options,
      hygiene: row.hygiene,
      reviews: row.reviews,
    }),
  );
  await dataSource.getRepository(Product).save(products);

  for (const row of Object.values(raw.orders)) {
    const order = dataSource.getRepository(Order).create({
      orderId: String(row.order_id),
      customerId: String(row.customer_id),
      recipient: String(row.recipient ?? ''),
      phone: String(row.phone ?? ''),
      address: String(row.address ?? ''),
      productId: String(row.product_id),
      option: String(row.option ?? ''),
      amount: Number(row.amount ?? 0),
      status: String(row.status),
      orderedAt: String(row.ordered_at),
      deliveredAt: (row.delivered_at as string | null) ?? null,
      trackingNumber: String(row.tracking_number ?? ''),
      opened: Boolean(row.opened),
      returnReason: String(row.return_reason ?? ''),
      refundAmount: Number(row.refund_amount ?? 0),
      extraCharge: Number(row.extra_charge ?? 0),
      exchangeOption: String(row.exchange_option ?? ''),
      pickupDate: String(row.pickup_date ?? ''),
      shippingFee: Number(row.shipping_fee ?? 0),
      items: [],
    });
    await dataSource.getRepository(Order).save(order);

    const items = Array.isArray(row.items) ? (row.items as Array<Record<string, unknown>>) : [];
    if (items.length > 0) {
      await dataSource.getRepository(OrderItem).save(
        items.map((item) =>
          dataSource.getRepository(OrderItem).create({
            itemId: String(item.item_id),
            orderId: String(row.order_id),
            productId: String(item.product_id),
            option: String(item.option ?? ''),
            amount: Number(item.amount ?? 0),
            status: String(item.status ?? '주문'),
            quantity: Number(item.quantity ?? item.qty ?? 1),
          }),
        ),
      );
    }
  }

  const payments = Object.values(raw.payments).map((row) =>
    dataSource.getRepository(Payment).create({
      orderId: String(row.order_id),
      customerId: String(row.customer_id),
      method: String(row.method),
      cardLast4: String(row.card_last4 ?? ''),
      amount: Number(row.amount ?? 0),
      refunded: Number(row.refunded ?? 0),
      pendingRefund: Number(row.pending_refund ?? 0),
      pendingExtraCharge: Number(row.pending_extra_charge ?? 0),
      refundStatus: String(row.refund_status ?? '해당없음'),
      receiptIssued: Boolean(row.receipt_issued),
    }),
  );
  await dataSource.getRepository(Payment).save(payments);

  const policies = Object.values(raw.policies).map((row) =>
    dataSource.getRepository(Policy).create({
      policyId: row.policy_id,
      title: row.title,
      text: row.text,
    }),
  );
  await dataSource.getRepository(Policy).save(policies);

  await dataSource.getRepository(PaymentMethod).save(
    raw.payment_methods.map((name, index) =>
      dataSource.getRepository(PaymentMethod).create({ name, sortOrder: index }),
    ),
  );

  if (raw.escalations?.length) {
    await dataSource.getRepository(Escalation).save(
      raw.escalations.map((row) =>
        dataSource.getRepository(Escalation).create({
          customerId: row.customer_id,
          reason: row.reason,
          summary: row.summary,
        }),
      ),
    );
  }

  const meta = dataSource.getRepository(ShopMeta);
  await meta.save([
    meta.create({ key: 'data_version', value: String(raw.data_version ?? '') }),
    meta.create({ key: 'reference_date', value: String(raw.reference_date ?? '') }),
    meta.create({ key: 'timezone', value: String(raw.timezone ?? '') }),
  ]);

  console.log(
    JSON.stringify({
      ok: true,
      customers: customers.length,
      products: products.length,
      orders: Object.keys(raw.orders).length,
      payments: payments.length,
      policies: policies.length,
      payment_methods: raw.payment_methods.length,
      escalations: raw.escalations?.length ?? 0,
      reference_date: raw.reference_date,
    }),
  );
  await dataSource.destroy();
}

seed().catch(async (error) => {
  console.error(error);
  if (dataSource.isInitialized) {
    await dataSource.destroy();
  }
  process.exit(1);
});
