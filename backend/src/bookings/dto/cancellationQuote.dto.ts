import { BookingStatus } from '../../common/enums/booking-status.enum';

export class CancellationQuoteDto {
  bookingId!: string;
  hotelId!: string;
  status!: BookingStatus;
  startTime!: Date;
  totalPrice!: number;
  freeCancellationHours!: number;
  cancellationFeePercent!: number;
  freeCancellationUntil!: Date;
  estimatedCancellationFee!: number;
  quotedAt!: Date;
}
