import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { respond } from '../common/respond';
import { ExchangeDto } from './dto/exchange.dto';
import { PickupDto } from './dto/pickup.dto';
import { ReturnDto } from './dto/return.dto';
import { RefundsService } from './refunds.service';

@Controller('orders')
export class RefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  @Get(':orderId/return-eligibility')
  eligibility(
    @Param('orderId') orderId: string,
    @Query('reason') reason = '단순변심',
    @Query('item_ids') itemIds?: string | string[],
  ) {
    let parsed: string[] | null = null;
    if (Array.isArray(itemIds)) {
      parsed = itemIds;
    } else if (typeof itemIds === 'string' && itemIds.length > 0) {
      parsed = itemIds.includes(',') ? itemIds.split(',').map((part) => part.trim()) : [itemIds];
    }
    return this.refundsService.checkRefundEligibility(orderId, reason, parsed).then(respond);
  }

  @Post(':orderId/returns')
  requestReturn(@Param('orderId') orderId: string, @Body() body: ReturnDto) {
    return this.refundsService.requestRefund(orderId, body.reason, body.item_ids ?? null).then(respond);
  }

  @Post(':orderId/exchanges')
  requestExchange(@Param('orderId') orderId: string, @Body() body: ExchangeDto) {
    return this.refundsService.requestExchange(orderId, body.option, body.reason ?? '단순변심').then(respond);
  }

  @Post(':orderId/pickup')
  pickup(@Param('orderId') orderId: string, @Body() body: PickupDto) {
    return this.refundsService.scheduleReturnPickup(orderId, body.pickup_date).then(respond);
  }
}
