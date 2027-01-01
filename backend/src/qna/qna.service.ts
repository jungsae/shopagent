import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NODE_POLICY_IDS } from '../common/constants';
import { RequestContext } from '../common/request-context';
import { fail, ok, ShopError } from '../common/shop-error';
import { Escalation } from './entities/escalation.entity';
import { Policy } from './entities/policy.entity';

@Injectable()
export class QnaService {
  constructor(
    @InjectRepository(Policy) private readonly policies: Repository<Policy>,
    @InjectRepository(Escalation) private readonly escalations: Repository<Escalation>,
    private readonly context: RequestContext,
  ) {}

  async searchFaq(query: string): Promise<Record<string, unknown>[]> {
    const needle = query.toLocaleLowerCase();
    const all = await this.policies.find({ order: { policyId: 'ASC' } });
    return all
      .filter((policy) => (policy.title + policy.text).toLocaleLowerCase().includes(needle))
      .map((policy) => ({
        policy_id: policy.policyId,
        title: policy.title,
        text: policy.text,
      }));
  }

  async getPolicy(policyId: string): Promise<Record<string, unknown> | ShopError> {
    const policy = await this.policies.findOne({ where: { policyId } });
    if (!policy) {
      return fail('NOT_FOUND', '정책을 찾을 수 없습니다.', { policy_id: policyId });
    }
    return ok({
      policy_id: policy.policyId,
      title: policy.title,
      text: policy.text,
    });
  }

  async policyContext(node: string): Promise<Record<string, string>> {
    const ids = NODE_POLICY_IDS[node] ?? [];
    const result: Record<string, string> = {};
    for (const policyId of ids) {
      const policy = await this.getPolicy(policyId);
      if (!(policy instanceof ShopError) && typeof policy.text === 'string') {
        result[policyId] = policy.text;
      }
    }
    return result;
  }

  async escalateToHuman(reason: string, summary: string): Promise<Record<string, unknown> | ShopError> {
    this.context.requireCustomerId();
    if (!reason?.trim() || !summary?.trim()) {
      return fail('INVALID_ARGUMENT', 'reason and summary required');
    }
    const saved = await this.escalations.save(
      this.escalations.create({
        customerId: this.context.customerId,
        reason,
        summary,
      }),
    );
    return ok({
      escalated: true,
      queue: '상담원',
      ticket_id: `H-${saved.id}`,
    });
  }
}
