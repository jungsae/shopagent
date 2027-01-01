import { IsOptional, IsString } from 'class-validator';

export class ExchangeDto {
  @IsString()
  option!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}
