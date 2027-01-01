import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('tool_traces')
export class ToolTrace {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'customer_id', type: 'varchar', length: 16 })
  customerId!: string;

  @Column({ type: 'varchar', length: 64 })
  name!: string;

  @Column({ type: 'int', nullable: true })
  turn!: number | null;

  @Column({ type: 'jsonb' })
  arguments!: Record<string, unknown>;

  @Column({ type: 'jsonb' })
  output!: Record<string, unknown> | unknown[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
