import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdempotencyRecord } from './entities/idempotency-record.entity';
import { ShopMeta } from './entities/shop-meta.entity';
import { ToolTrace } from './entities/tool-trace.entity';
import { IdempotencyService } from './idempotency.service';
import { RequestContext } from './request-context';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([IdempotencyRecord, ToolTrace, ShopMeta])],
  providers: [RequestContext, IdempotencyService],
  exports: [RequestContext, IdempotencyService, TypeOrmModule],
})
export class CommonModule {}
