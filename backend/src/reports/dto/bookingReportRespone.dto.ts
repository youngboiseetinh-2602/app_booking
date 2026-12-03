import { BookingResponeDto } from '../../bookings/dto/bookingRespone.dto';

export class BookingReportSummaryDto {
  total!: number;
  pending!: number;
  accepted!: number;
  cancelled!: number;
  expired!: number;
}

export class BookingReportResponeDto {
  hotelId!: string;
  summary!: BookingReportSummaryDto;
  bookings!: BookingResponeDto[];
  total!: number;
}
