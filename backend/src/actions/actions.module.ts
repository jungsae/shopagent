import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdersModule } from '../orders/orders.module';
import { Order } from '../orders/entities/order.entity';
import { Product } from '../products/entities/product.entity';
import { RefundsModule } from '../refunds/refunds.module';
import { ActionsController } from './actions.controller';
import { ActionsService } from './actions.service';

@Module({
  imports: [TypeOrmModule.forFeature([Order, Product]), OrdersModule, RefundsModule],
  controllers: [ActionsController],
  providers: [ActionsService],
})
export class ActionsModule {}
