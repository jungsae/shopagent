# Shop NestJS Backend

LangGraph가 쓰는 mock `Shop` 도구 21개를 PostgreSQL + NestJS REST로 구현한 백엔드입니다.

## 모듈 맵

| 모듈 | 담당 | 주요 경로 |
| --- | --- | --- |
| `auth` | 고객 식별 (`X-Customer-Id`) | `GET /auth/me` |
| `products` | 상품 검색/상세/재고/리뷰 | `GET /products...` |
| `orders` | 주문·배송·취소·주소 | `GET/PATCH/POST /orders...` |
| `refunds` | 반품·교환·수거 | `.../return-eligibility`, `/returns`, `/exchanges`, `/pickup` |
| `payments` | 결제·환불·영수증·결제수단 | `/payment`, `/refund`, `/receipt`, `/payment-methods` |
| `qna` | FAQ·정책·상담원 티켓 | `/faq`, `/policies/:id`, `/tickets` |
| `actions` | 동의 확인 미리보기 | `POST /actions/preview` |
| `common` | 에러 봉투, 기준일, 멱등키 | 글로벌 필터 / `RequestContext` |

## 실행

```bash
# Postgres (Docker가 있으면)
docker compose up -d

# 또는 로컬 Postgres에 DB/유저 shop/shop 생성 후
cp .env.example .env
npm install
npm run migration:run
npm run seed
npm run start

# 검증
npm run build
npm run test:e2e
python3 scripts/parity_check.py   # API가 :3000에서 떠 있어야 함
```

헤더:

- `X-Customer-Id` (필수, mock의 customer_id)
- `X-Reference-Date` (선택, 기본 `REFERENCE_DATE` / 시드값)
- `Idempotency-Key` (변경 API 6개)

## Python 어댑터

저장소 루트의 `shop/http_shop.py`:

- `HttpShop`: `invoke` / `confirmation_card` / `policy_context` / `order_summary` / `trace`
- `create_shop(...)`: `SHOP_API_URL`이 있으면 HttpShop, 없으면 mock `Shop` (기본)

mock `Shop`, grader, graph, 프롬프트는 변경하지 않습니다.
