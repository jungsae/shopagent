import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('shop_meta')
export class ShopMeta {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  key!: string;

  @Column({ type: 'text' })
  value!: string;
}
