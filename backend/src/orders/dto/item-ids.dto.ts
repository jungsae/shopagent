import { IsArray, IsString } from 'class-validator';

export class ItemIdsDto {
  @IsArray()
  @IsString({ each: true })
  item_ids!: string[];
}
