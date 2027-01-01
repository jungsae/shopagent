import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { respond } from '../common/respond';
import { EscalateDto } from './dto/escalate.dto';
import { QnaService } from './qna.service';

@Controller()
export class QnaController {
  constructor(private readonly qnaService: QnaService) {}

  @Get('faq')
  searchFaq(@Query('query') query = '') {
    return this.qnaService.searchFaq(query);
  }

  @Get('policies/:policyId')
  getPolicy(@Param('policyId') policyId: string) {
    return this.qnaService.getPolicy(policyId).then(respond);
  }

  @Get('policy-context/:node')
  policyContext(@Param('node') node: string) {
    return this.qnaService.policyContext(node);
  }

  @Post('tickets')
  escalate(@Body() body: EscalateDto) {
    return this.qnaService.escalateToHuman(body.reason, body.summary).then(respond);
  }
}
