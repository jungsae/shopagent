import { Column, Entity, OneToMany, PrimaryColumn } from 'typeorm';
import { OrderItem } from './order-item.entity';

@Entity('orders')
export class Order {
  @PrimaryColumn({ name: 'order_id', type: 'varchar', length: 16 })
  orderId!: string;

  @Column({ name: 'customer_id', type: 'varchar', length: 16 })
  customerId!: string;

  @Column({ type: 'varchar', length: 64 })
  recipient!: string;

  @Column({ type: 'varchar', length: 32 })
  phone!: string;

  @Column({ type: 'varchar', length: 256 })
  address!: string;

  @Column({ name: 'product_id', type: 'varchar', length: 16 })
  productId!: string;

  @Column({ type: 'varchar', length: 64 })
  option!: string;

  @Column({ type: 'int' })
  amount!: number;

  @Column({ type: 'varchar', length: 32 })
  status!: string;

  @Column({ name: 'ordered_at', type: 'varchar', length: 16 })
  orderedAt!: string;

  @Column({ name: 'delivered_at', type: 'varchar', length: 16, nullable: true })
  deliveredAt!: string | null;

  @Column({ name: 'tracking_number', type: 'varchar', length: 64, default: '' })
  trackingNumber!: string;

  @Column({ type: 'boolean', default: false })
  opened!: boolean;

  @Column({ name: 'return_reason', type: 'varchar', length: 32, default: '' })
  returnReason!: string;

  @Column({ name: 'refund_amount', type: 'int', default: 0 })
  refundAmount!: number;

  @Column({ name: 'extra_charge', type: 'int', default: 0 })
  extraCharge!: number;

  @Column({ name: 'exchange_option', type: 'varchar', length: 64, default: '' })
  exchangeOption!: string;

  @Column({ name: 'pickup_date', type: 'varchar', length: 16, default: '' })
  pickupDate!: string;

  @Column({ name: 'shipping_fee', type: 'int', default: 0 })
  shippingFee!: number;

  @OneToMany(() => OrderItem, (item) => item.order, { cascade: true, eager: true })
  items!: OrderItem[];
}
