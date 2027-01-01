import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IdempotencyRecord } from './entities/idempotency-record.entity';
import { RequestContext } from './request-context';
import { isShopError, ShopError } from './shop-error';

@Injectable()
export class IdempotencyService {
  constructor(
    @InjectRepository(IdempotencyRecord)
    private readonly records: Repository<IdempotencyRecord>,
    private readonly context: RequestContext,
  ) {}

  async run(
    actionName: string,
    work: () => Promise<Record<string, unknown> | ShopError>,
  ): Promise<Record<string, unknown> | ShopError> {
    const key = this.context.idempotencyKey;
    const customerId = this.context.customerId;
    if (!key || !customerId) {
      return work();
    }

    const existing = await this.records.findOne({ where: { customerId, key } });
    if (existing) {
      return existing.response;
    }

    const result = await work();
    const response = isShopError(result) ? result.toBody() : result;
    await this.records.save(
      this.records.create({
        customerId,
        key,
        actionName,
        response,
      }),
    );
    return result;
  }
}
