import { IsOptional, IsString } from 'class-validator';

export class SearchProductsDto {
  @IsString()
  query!: string;

  @IsOptional()
  @IsString()
  category?: string;
}
