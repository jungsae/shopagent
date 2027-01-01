import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Escalation } from './entities/escalation.entity';
import { Policy } from './entities/policy.entity';
import { QnaController } from './qna.controller';
import { QnaService } from './qna.service';

@Module({
  imports: [TypeOrmModule.forFeature([Policy, Escalation])],
  controllers: [QnaController],
  providers: [QnaService],
  exports: [QnaService, TypeOrmModule],
})
export class QnaModule {}
