import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdempotencyRecord } from '../common/entities/idempotency-record.entity';
import { IdempotencyService } from '../common/idempotency.service';
import { Order } from '../orders/entities/order.entity';
import { Payment } from '../payments/entities/payment.entity';
import { Product } from '../products/entities/product.entity';
import { RefundsController } from './refunds.controller';
import { RefundsService } from './refunds.service';

@Module({
  imports: [TypeOrmModule.forFeature([Order, Product, Payment, IdempotencyRecord])],
  controllers: [RefundsController],
  providers: [RefundsService, IdempotencyService],
  exports: [RefundsService],
})
export class RefundsModule {}
