import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitShopSchema1735689600000 implements MigrationInterface {
  name = 'InitShopSchema1735689600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS customers (
        customer_id varchar(16) PRIMARY KEY,
        name varchar(64) NOT NULL,
        address varchar(256) NOT NULL,
        phone varchar(32) NOT NULL
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS products (
        product_id varchar(16) PRIMARY KEY,
        name varchar(128) NOT NULL,
        price int NOT NULL,
        category varchar(32) NOT NULL,
        options jsonb NOT NULL,
        hygiene boolean NOT NULL DEFAULT false,
        reviews jsonb NOT NULL DEFAULT '[]'::jsonb
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS orders (
        order_id varchar(16) PRIMARY KEY,
        customer_id varchar(16) NOT NULL,
        recipient varchar(64) NOT NULL,
        phone varchar(32) NOT NULL,
        address varchar(256) NOT NULL,
        product_id varchar(16) NOT NULL,
        option varchar(64) NOT NULL,
        amount int NOT NULL,
        status varchar(32) NOT NULL,
        ordered_at varchar(16) NOT NULL,
        delivered_at varchar(16) NULL,
        tracking_number varchar(64) NOT NULL DEFAULT '',
        opened boolean NOT NULL DEFAULT false,
        return_reason varchar(32) NOT NULL DEFAULT '',
        refund_amount int NOT NULL DEFAULT 0,
        extra_charge int NOT NULL DEFAULT 0,
        exchange_option varchar(64) NOT NULL DEFAULT '',
        pickup_date varchar(16) NOT NULL DEFAULT '',
        shipping_fee int NOT NULL DEFAULT 0
      );
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        item_id varchar(32) PRIMARY KEY,
        order_id varchar(16) NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
        product_id varchar(16) NOT NULL,
        option varchar(64) NOT NULL,
        amount int NOT NULL,
        status varchar(32) NOT NULL,
        quantity int NOT NULL DEFAULT 1
      );
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS payments (
        order_id varchar(16) PRIMARY KEY,
        customer_id varchar(16) NOT NULL,
        method varchar(32) NOT NULL,
        card_last4 varchar(8) NOT NULL DEFAULT '',
        amount int NOT NULL,
        refunded int NOT NULL DEFAULT 0,
        pending_refund int NOT NULL DEFAULT 0,
        pending_extra_charge int NOT NULL DEFAULT 0,
        refund_status varchar(32) NOT NULL DEFAULT '해당없음',
        receipt_issued boolean NOT NULL DEFAULT false
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS payment_methods (
        id SERIAL PRIMARY KEY,
        name varchar(64) NOT NULL,
        sort_order int NOT NULL DEFAULT 0
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS policies (
        policy_id varchar(16) PRIMARY KEY,
        title varchar(128) NOT NULL,
        text text NOT NULL
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS escalations (
        id SERIAL PRIMARY KEY,
        customer_id varchar(16) NOT NULL,
        reason text NOT NULL,
        summary text NOT NULL
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS idempotency_records (
        id SERIAL PRIMARY KEY,
        customer_id varchar(16) NOT NULL,
        key varchar(128) NOT NULL,
        action_name varchar(64) NOT NULL,
        response jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE(customer_id, key)
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS tool_traces (
        id SERIAL PRIMARY KEY,
        customer_id varchar(16) NOT NULL,
        name varchar(64) NOT NULL,
        turn int NULL,
        arguments jsonb NOT NULL,
        output jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS shop_meta (
        key varchar(64) PRIMARY KEY,
        value text NOT NULL
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS tool_traces`);
    await queryRunner.query(`DROP TABLE IF EXISTS idempotency_records`);
    await queryRunner.query(`DROP TABLE IF EXISTS escalations`);
    await queryRunner.query(`DROP TABLE IF EXISTS policies`);
    await queryRunner.query(`DROP TABLE IF EXISTS payment_methods`);
    await queryRunner.query(`DROP TABLE IF EXISTS payments`);
    await queryRunner.query(`DROP TABLE IF EXISTS order_items`);
    await queryRunner.query(`DROP TABLE IF EXISTS orders`);
    await queryRunner.query(`DROP TABLE IF EXISTS products`);
    await queryRunner.query(`DROP TABLE IF EXISTS customers`);
    await queryRunner.query(`DROP TABLE IF EXISTS shop_meta`);
  }
}
