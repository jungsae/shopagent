import { IsArray, IsOptional, IsString } from 'class-validator';

export class ReturnDto {
  @IsString()
  reason!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  item_ids?: string[];
}
