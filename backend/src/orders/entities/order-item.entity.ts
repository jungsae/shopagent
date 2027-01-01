import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Order } from './order.entity';

@Entity('order_items')
export class OrderItem {
  @PrimaryColumn({ name: 'item_id', type: 'varchar', length: 32 })
  itemId!: string;

  @Column({ name: 'order_id', type: 'varchar', length: 16 })
  orderId!: string;

  @Column({ name: 'product_id', type: 'varchar', length: 16 })
  productId!: string;

  @Column({ type: 'varchar', length: 64 })
  option!: string;

  @Column({ type: 'int' })
  amount!: number;

  @Column({ type: 'varchar', length: 32 })
  status!: string;

  @Column({ type: 'int', default: 1 })
  quantity!: number;

  @ManyToOne(() => Order, (order) => order.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order!: Order;
}
