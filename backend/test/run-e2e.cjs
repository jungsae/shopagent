/* eslint-disable no-console */
require('dotenv/config');
const { execSync } = require('child_process');
const assert = require('assert');
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');
const { AppModule } = require('../dist/app.module');
const { ShopExceptionFilter } = require('../dist/common/filters/shop-exception.filter');
const { DataSource } = require('typeorm');

async function seed() {
  execSync('npm run seed', { cwd: __dirname + '/..', stdio: 'pipe' });
}

async function request(app, method, path, { headers = {}, body, query } = {}) {
  const server = app.getHttpServer();
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  let url = `http://127.0.0.1:${port}${path}`;
  if (query) {
    url += '?' + new URLSearchParams(query).toString();
  }
  const response = await fetch(url, {
    method,
    headers: {
      'content-type': 'application/json',
      'X-Customer-Id': 'C01',
      'X-Reference-Date': '2026-10-22',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const json = text ? JSON.parse(text) : null;
  return { status: response.status, body: json };
}

async function main() {
  execSync('npm run migration:run', { cwd: __dirname + '/..', stdio: 'inherit' });
  await seed();

  const app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new ShopExceptionFilter());
  await app.listen(0);

  const tests = [];
  const check = (name, fn) => tests.push({ name, fn });

  check('search_products', async () => {
    const res = await request(app, 'GET', '/products', { query: { query: '티셔츠' } });
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.equal(res.body[0].product_id, 'S01');
  });

  check('get_product', async () => {
    const res = await request(app, 'GET', '/products/S01');
    assert.equal(res.body.ok, true);
    assert.equal(res.body.product_id, 'S01');
  });

  check('check_stock', async () => {
    const res = await request(app, 'GET', '/products/S01/stock', { query: { option: 'M' } });
    assert.deepEqual(res.body, { ok: true, product_id: 'S01', option: 'M', stock: 8 });
  });

  check('get_reviews', async () => {
    const res = await request(app, 'GET', '/products/S01/reviews');
    assert.ok(Array.isArray(res.body));
    assert.equal(res.body[0].rating, 5);
  });

  check('list_orders', async () => {
    const res = await request(app, 'GET', '/orders');
    assert.ok(Array.isArray(res.body));
    assert.ok(res.body.every((row) => row.customer_id === 'C01'));
  });

  check('get_order ownership', async () => {
    const ok = await request(app, 'GET', '/orders/O001');
    assert.equal(ok.body.ok, true);
    const forbidden = await request(app, 'GET', '/orders/O001', { headers: { 'X-Customer-Id': 'C02' } });
    assert.equal(forbidden.body.error, 'FORBIDDEN');
    const missing = await request(app, 'GET', '/orders/O999');
    assert.equal(missing.body.error, 'NOT_FOUND');
  });

  check('track_shipment', async () => {
    const res = await request(app, 'GET', '/orders/O001/shipment');
    assert.equal(res.body.ok, true);
  });

  check('check_cancel_items', async () => {
    await seed();
    const res = await request(app, 'POST', '/orders/O001/cancel-items/preview', { body: { item_ids: ['O001-1'] } });
    assert.equal(res.body.ok, true);
    assert.equal(res.body.cancellable, true);
  });

  check('change_shipping_address idempotent', async () => {
    await seed();
    const res = await request(app, 'PATCH', '/orders/O001/address', {
      headers: { 'Idempotency-Key': 'addr-1' },
      body: { address: '서울시 테스트구 1' },
    });
    assert.equal(res.body.changed, true);
    const again = await request(app, 'PATCH', '/orders/O001/address', {
      headers: { 'Idempotency-Key': 'addr-1' },
      body: { address: '다른주소' },
    });
    assert.equal(again.body.address, '서울시 테스트구 1');
  });

  check('cancel_order', async () => {
    await seed();
    const res = await request(app, 'POST', '/orders/O001/cancel', { headers: { 'Idempotency-Key': 'cancel-1' } });
    assert.equal(res.body.status, '취소');
    assert.equal(res.body.refunded, 30000);
  });

  check('cancel_items', async () => {
    await seed();
    const res = await request(app, 'POST', '/orders/O008/cancel-items', {
      headers: { 'Idempotency-Key': 'cancel-items-1' },
      body: { item_ids: ['O008-2'] },
    });
    assert.equal(res.body.ok, true);
    assert.equal(res.body.status, '취소');
  });

  check('check_refund_eligibility', async () => {
    await seed();
    const res = await request(app, 'GET', '/orders/O004/return-eligibility', { query: { reason: '단순변심' } });
    assert.equal(res.body.eligible, true);
  });

  check('request_refund', async () => {
    await seed();
    const res = await request(app, 'POST', '/orders/O004/returns', {
      headers: { 'Idempotency-Key': 'refund-1' },
      body: { reason: '단순변심' },
    });
    assert.equal(res.body.status, '반품접수');
  });

  check('request_exchange', async () => {
    await seed();
    const res = await request(app, 'POST', '/orders/O004/exchanges', {
      headers: { 'Idempotency-Key': 'ex-1' },
      body: { option: 'L', reason: '단순변심' },
    });
    assert.equal(res.body.status, '교환접수');
  });

  check('schedule_return_pickup', async () => {
    await seed();
    await request(app, 'POST', '/orders/O004/returns', {
      headers: { 'Idempotency-Key': 'refund-2' },
      body: { reason: '상품불량' },
    });
    const res = await request(app, 'POST', '/orders/O004/pickup', {
      headers: { 'Idempotency-Key': 'pickup-1' },
      body: { pickup_date: '2026-10-25' },
    });
    assert.equal(res.body.pickup_date, '2026-10-25');
  });

  check('payments', async () => {
    await seed();
    const payment = await request(app, 'GET', '/orders/O001/payment');
    assert.equal(payment.body.method, '신용카드');
    const refund = await request(app, 'GET', '/orders/O001/refund');
    assert.equal(refund.body.ok, true);
    const receipt = await request(app, 'POST', '/orders/O001/receipt');
    assert.equal(receipt.body.receipt_id, 'R-O001');
    const methods = await request(app, 'GET', '/payment-methods');
    assert.deepEqual(methods.body, ['신용카드', '계좌이체', '간편결제']);
  });

  check('faq policy tickets', async () => {
    await seed();
    const faq = await request(app, 'GET', '/faq', { query: { query: '영수증' } });
    assert.ok(Array.isArray(faq.body));
    const policy = await request(app, 'GET', '/policies/P01');
    assert.equal(policy.body.ok, true);
    const ticket = await request(app, 'POST', '/tickets', { body: { reason: '테스트', summary: '요약' } });
    assert.equal(ticket.body.escalated, true);
    assert.match(String(ticket.body.ticket_id), /^H-\d+$/);
  });

  check('actions preview', async () => {
    await seed();
    const res = await request(app, 'POST', '/actions/preview', {
      body: { action: 'cancel_order', arguments: { order_id: 'O001' } },
    });
    assert.equal(res.body.ok, true);
    assert.match(res.body.confirmation_card, /전체 주문 취소/);
  });

  check('auth me', async () => {
    const unauthorized = await request(app, 'GET', '/auth/me', { headers: { 'X-Customer-Id': '' } });
    // empty header still sent; clear by override
    const server = app.getHttpServer();
    const port = server.address().port;
    const raw = await fetch(`http://127.0.0.1:${port}/auth/me`);
    assert.equal(raw.status, 401);
    const me = await request(app, 'GET', '/auth/me');
    assert.equal(me.body.customer_id, 'C01');
  });

  let failed = 0;
  for (const test of tests) {
    try {
      await test.fn();
      console.log('PASS', test.name);
    } catch (error) {
      failed += 1;
      console.error('FAIL', test.name, error && error.stack ? error.stack : error);
    }
  }

  const dataSource = app.get(DataSource);
  await app.close();
  if (dataSource.isInitialized) {
    await dataSource.destroy();
  }

  console.log(failed === 0 ? `OK ${tests.length} tests` : `FAILED ${failed}/${tests.length}`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
