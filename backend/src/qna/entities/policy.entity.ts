import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('policies')
export class Policy {
  @PrimaryColumn({ name: 'policy_id', type: 'varchar', length: 16 })
  policyId!: string;

  @Column({ type: 'varchar', length: 128 })
  title!: string;

  @Column({ type: 'text' })
  text!: string;
}
