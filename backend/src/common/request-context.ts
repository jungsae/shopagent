import { Inject, Injectable, Scope, UnauthorizedException } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { Request } from 'express';
import { DEFAULT_REFERENCE_DATE } from './constants';

/** 요청 헤더에서 고객·기준일·멱등키를 읽는다. */
@Injectable({ scope: Scope.REQUEST })
export class RequestContext {
  constructor(@Inject(REQUEST) private readonly request: Request) {}

  get customerId(): string {
    return this.request.header('x-customer-id') ?? '';
  }

  get referenceDate(): string {
    return (
      this.request.header('x-reference-date') ??
      process.env.REFERENCE_DATE ??
      DEFAULT_REFERENCE_DATE
    );
  }

  get idempotencyKey(): string | null {
    return this.request.header('idempotency-key') ?? null;
  }

  requireCustomerId(): string {
    if (!this.customerId) {
      throw new UnauthorizedException({
        ok: false,
        error: 'UNAUTHORIZED',
        message: 'X-Customer-Id 헤더가 필요합니다.',
      });
    }
    return this.customerId;
  }
}
