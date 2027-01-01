import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('products')
export class Product {
  @PrimaryColumn({ name: 'product_id', type: 'varchar', length: 16 })
  productId!: string;

  @Column({ type: 'varchar', length: 128 })
  name!: string;

  @Column({ type: 'int' })
  price!: number;

  @Column({ type: 'varchar', length: 32 })
  category!: string;

  @Column({ type: 'jsonb' })
  options!: Record<string, number>;

  @Column({ type: 'boolean', default: false })
  hygiene!: boolean;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  reviews!: Array<{ rating: number; text: string }>;
}
