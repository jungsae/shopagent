import { IsString } from 'class-validator';

export class PickupDto {
  @IsString()
  pickup_date!: string;
}
