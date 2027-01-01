import { IsObject, IsString } from 'class-validator';

export class PreviewDto {
  @IsString()
  action!: string;

  @IsObject()
  arguments!: Record<string, unknown>;
}
