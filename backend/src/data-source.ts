import 'dotenv/config';
import { DataSource } from 'typeorm';
import { Customer } from './auth/entities/customer.entity';
import { IdempotencyRecord } from './common/entities/idempotency-record.entity';
import { ShopMeta } from './common/entities/shop-meta.entity';
import { ToolTrace } from './common/entities/tool-trace.entity';
import { OrderItem } from './orders/entities/order-item.entity';
import { Order } from './orders/entities/order.entity';
import { PaymentMethod } from './payments/entities/payment-method.entity';
import { Payment } from './payments/entities/payment.entity';
import { Product } from './products/entities/product.entity';
import { Escalation } from './qna/entities/escalation.entity';
import { Policy } from './qna/entities/policy.entity';

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER ?? 'shop',
  password: process.env.DB_PASSWORD ?? 'shop',
  database: process.env.DB_NAME ?? 'shop',
  entities: [
    Customer,
    Product,
    Order,
    OrderItem,
    Payment,
    PaymentMethod,
    Policy,
    Escalation,
    IdempotencyRecord,
    ToolTrace,
    ShopMeta,
  ],
  migrations: ['src/migrations/*.ts'],
});
