import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActionsModule } from './actions/actions.module';
import { AuthModule } from './auth/auth.module';
import { Customer } from './auth/entities/customer.entity';
import { CommonModule } from './common/common.module';
import { IdempotencyRecord } from './common/entities/idempotency-record.entity';
import { ShopMeta } from './common/entities/shop-meta.entity';
import { ToolTrace } from './common/entities/tool-trace.entity';
import { OrderItem } from './orders/entities/order-item.entity';
import { Order } from './orders/entities/order.entity';
import { OrdersModule } from './orders/orders.module';
import { PaymentMethod } from './payments/entities/payment-method.entity';
import { Payment } from './payments/entities/payment.entity';
import { PaymentsModule } from './payments/payments.module';
import { Product } from './products/entities/product.entity';
import { ProductsModule } from './products/products.module';
import { Escalation } from './qna/entities/escalation.entity';
import { Policy } from './qna/entities/policy.entity';
import { QnaModule } from './qna/qna.module';
import { RefundsModule } from './refunds/refunds.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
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
      synchronize: false,
      migrations: ['dist/migrations/*.js'],
      migrationsRun: false,
    }),
    CommonModule,
    AuthModule,
    ProductsModule,
    OrdersModule,
    RefundsModule,
    PaymentsModule,
    QnaModule,
    ActionsModule,
  ],
})
export class AppModule {}
