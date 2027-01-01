import { Controller, Get, Param, Post } from '@nestjs/common';
import { respond } from '../common/respond';
import { PaymentsService } from './payments.service';

@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('orders/:orderId/payment')
  getPayment(@Param('orderId') orderId: string) {
    return this.paymentsService.getPayment(orderId).then(respond);
  }

  @Get('orders/:orderId/refund')
  getRefund(@Param('orderId') orderId: string) {
    return this.paymentsService.getRefundStatus(orderId).then(respond);
  }

  @Post('orders/:orderId/receipt')
  issueReceipt(@Param('orderId') orderId: string) {
    return this.paymentsService.issueReceipt(orderId).then(respond);
  }

  @Get('payment-methods')
  listMethods() {
    return this.paymentsService.listPaymentMethods();
  }
}
