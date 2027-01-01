import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('customers')
export class Customer {
  @PrimaryColumn({ name: 'customer_id', type: 'varchar', length: 16 })
  customerId!: string;

  @Column({ type: 'varchar', length: 64 })
  name!: string;

  @Column({ type: 'varchar', length: 256 })
  address!: string;

  @Column({ type: 'varchar', length: 32 })
  phone!: string;
}
