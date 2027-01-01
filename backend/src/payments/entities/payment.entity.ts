import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('payments')
export class Payment {
  @PrimaryColumn({ name: 'order_id', type: 'varchar', length: 16 })
  orderId!: string;

  @Column({ name: 'customer_id', type: 'varchar', length: 16 })
  customerId!: string;

  @Column({ type: 'varchar', length: 32 })
  method!: string;

  @Column({ name: 'card_last4', type: 'varchar', length: 8, default: '' })
  cardLast4!: string;

  @Column({ type: 'int' })
  amount!: number;

  @Column({ type: 'int', default: 0 })
  refunded!: number;

  @Column({ name: 'pending_refund', type: 'int', default: 0 })
  pendingRefund!: number;

  @Column({ name: 'pending_extra_charge', type: 'int', default: 0 })
  pendingExtraCharge!: number;

  @Column({ name: 'refund_status', type: 'varchar', length: 32, default: '해당없음' })
  refundStatus!: string;

  @Column({ name: 'receipt_issued', type: 'boolean', default: false })
  receiptIssued!: boolean;
}
