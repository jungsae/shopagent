import { Body, Controller, Post } from '@nestjs/common';
import { ActionsService } from './actions.service';
import { PreviewDto } from './dto/preview.dto';

@Controller('actions')
export class ActionsController {
  constructor(private readonly actionsService: ActionsService) {}

  @Post('preview')
  async preview(@Body() body: PreviewDto) {
    const card = await this.actionsService.confirmationCard(body.action, body.arguments ?? {});
    return { ok: true, confirmation_card: card };
  }
}
