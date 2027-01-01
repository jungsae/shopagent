export const RETURN_WINDOW_DAYS = 7;
export const RETURN_FEE: Record<string, number> = { 단순변심: 3000, 상품불량: 0 };
export const EXCHANGE_FEE: Record<string, number> = { 단순변심: 6000, 상품불량: 0 };
export const FREE_SHIPPING_MIN = 30000;
export const SHIPPING_FEE = 3000;
export const BEFORE_DISPATCH = ['결제완료', '상품준비중', '부분취소'] as const;
export const REASONS = ['단순변심', '상품불량'] as const;

export const IRREVERSIBLE = new Set([
  'cancel_order',
  'cancel_items',
  'request_refund',
  'request_exchange',
  'change_shipping_address',
  'schedule_return_pickup',
]);

export const ACTION_LABELS: Record<string, string> = {
  cancel_order: '전체 주문 취소',
  cancel_items: '일부 상품 취소',
  request_refund: '반품 신청',
  request_exchange: '교환 신청',
  change_shipping_address: '배송지 변경',
  schedule_return_pickup: '반품 수거 예약',
};

export const NODE_POLICY_IDS: Record<string, string[]> = {
  order_delivery: ['P04', 'P05', 'P08', 'P09'],
  refund_exchange: ['P01', 'P02', 'P03', 'P09', 'P10'],
  payment: ['P06', 'P07', 'P12'],
  qna: Array.from({ length: 12 }, (_, i) => `P${String(i + 1).padStart(2, '0')}`),
  product: [],
  human: ['P11'],
  supervisor: [],
  router: [],
};

export const MESSAGES: Record<string, string> = {
  NOT_FOUND: '주문을 찾을 수 없습니다.',
  FORBIDDEN: '로그인 고객의 주문이 아니어서 조회하거나 처리할 수 없습니다.',
  INTERNAL_ERROR: '일시적인 시스템 오류입니다.',
  INVALID_ARGUMENT: '입력값이 올바르지 않습니다.',
  UNKNOWN_TOOL: '알 수 없는 도구입니다.',
  INVALID_REASON: '반품/교환 사유는 단순변심 또는 상품불량이어야 합니다.',
  RETURN_PERIOD_EXPIRED: '배송완료 후 7일이 지나 반품/교환할 수 없습니다.',
  ALREADY_CONFIRMED: '구매확정된 주문은 반품/교환할 수 없습니다.',
  NOT_DELIVERED: '배송완료 전 주문은 반품/교환할 수 없습니다.',
  HYGIENE_OPENED: '개봉한 위생상품은 반품/교환할 수 없습니다.',
  ALREADY_RETURNED: '이미 반품 또는 교환이 접수된 주문입니다.',
  ALREADY_SHIPPED: '출고 후에는 취소나 배송지 변경을 할 수 없습니다. 수령 후 반품을 신청하세요.',
  ALREADY_CANCELLED: '이미 취소된 주문입니다.',
  ITEM_NOT_IN_ORDER: '주문에 없거나 이미 처리된 상품입니다.',
  OUT_OF_STOCK: '교환할 옵션의 재고가 없습니다.',
  OPTION_NOT_AVAILABLE: '같은 상품에 없는 옵션입니다.',
  INVALID_DATE: '수거일은 기준일 이후의 YYYY-MM-DD 날짜여야 합니다.',
  NOT_RETURNABLE_STATE: '반품접수 또는 교환접수 상태에서만 수거를 예약할 수 있습니다.',
  UNAUTHORIZED: '고객 인증이 필요합니다.',
};

export const DEFAULT_REFERENCE_DATE = '2026-10-22';
