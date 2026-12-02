import { HotelStatus } from '../../common/enums/hotel-status.enum';

export class HotelResponeDto {
  id!: string;
  name!: string;
  description!: string | null;
  address!: string;
  city!: string;
  phone!: string;
  status!: HotelStatus;
  freeCancellationHours!: number;
  cancellationFeePercent!: number;
}
