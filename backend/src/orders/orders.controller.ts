import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { respond } from '../common/respond';
import { AddressDto } from './dto/address.dto';
import { ItemIdsDto } from './dto/item-ids.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  list() {
    return this.ordersService.listOrders();
  }

  @Get(':orderId')
  getOne(@Param('orderId') orderId: string) {
    return this.ordersService.getOrder(orderId).then(respond);
  }

  @Get(':orderId/shipment')
  shipment(@Param('orderId') orderId: string) {
    return this.ordersService.trackShipment(orderId).then(respond);
  }

  @Post(':orderId/cancel-items/preview')
  previewCancel(@Param('orderId') orderId: string, @Body() body: ItemIdsDto) {
    return this.ordersService.checkCancelItems(orderId, body.item_ids).then(respond);
  }

  @Patch(':orderId/address')
  changeAddress(@Param('orderId') orderId: string, @Body() body: AddressDto) {
    return this.ordersService.changeShippingAddress(orderId, body.address).then(respond);
  }

  @Post(':orderId/cancel')
  cancel(@Param('orderId') orderId: string) {
    return this.ordersService.cancelOrder(orderId).then(respond);
  }

  @Post(':orderId/cancel-items')
  cancelItems(@Param('orderId') orderId: string, @Body() body: ItemIdsDto) {
    return this.ordersService.cancelItems(orderId, body.item_ids).then(respond);
  }
}
