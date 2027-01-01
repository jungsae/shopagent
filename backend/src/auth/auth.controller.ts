import { Controller, Get, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RequestContext } from '../common/request-context';
import { Customer } from './entities/customer.entity';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly context: RequestContext,
    @InjectRepository(Customer) private readonly customers: Repository<Customer>,
  ) {}

  @Get('me')
  async me() {
    const customerId = this.context.customerId;
    if (!customerId) {
      throw new UnauthorizedException({
        ok: false,
        error: 'UNAUTHORIZED',
        message: 'X-Customer-Id 헤더가 필요합니다.',
      });
    }
    const customer = await this.customers.findOne({ where: { customerId } });
    if (!customer) {
      throw new UnauthorizedException({
        ok: false,
        error: 'UNAUTHORIZED',
        message: '알 수 없는 고객입니다.',
      });
    }
    return {
      ok: true,
      customer_id: customer.customerId,
      name: customer.name,
      address: customer.address,
      phone: customer.phone,
      reference_date: this.context.referenceDate,
    };
  }
}
