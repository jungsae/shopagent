import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('escalations')
export class Escalation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'customer_id', type: 'varchar', length: 16 })
  customerId!: string;

  @Column({ type: 'text' })
  reason!: string;

  @Column({ type: 'text' })
  summary!: string;
}
