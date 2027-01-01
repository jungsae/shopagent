import { MESSAGES } from './constants';

/** 비즈니스 실패. HTTP는 200으로 두고 본문에 ok:false를 담는다. */
export class ShopError {
  readonly ok = false as const;
  readonly error: string;
  readonly message: string;
  readonly extra: Record<string, unknown>;

  constructor(code: string, message?: string, extra: Record<string, unknown> = {}) {
    this.error = code;
    this.message = message ?? MESSAGES[code] ?? code;
    this.extra = extra;
  }

  toBody(): Record<string, unknown> {
    return { ok: false, error: this.error, message: this.message, ...this.extra };
  }
}

export function fail(code: string, messageOrExtra?: string | Record<string, unknown>, extra: Record<string, unknown> = {}): ShopError {
  if (typeof messageOrExtra === 'string') {
    return new ShopError(code, messageOrExtra, extra);
  }
  return new ShopError(code, undefined, { ...(messageOrExtra ?? {}), ...extra });
}

export function ok(values: Record<string, unknown> = {}): Record<string, unknown> {
  return { ok: true, ...values };
}

export function isShopError(value: unknown): value is ShopError {
  return value instanceof ShopError;
}
