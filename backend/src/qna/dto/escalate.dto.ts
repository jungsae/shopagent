import { IsString } from 'class-validator';

export class EscalateDto {
  @IsString()
  reason!: string;

  @IsString()
  summary!: string;
}
