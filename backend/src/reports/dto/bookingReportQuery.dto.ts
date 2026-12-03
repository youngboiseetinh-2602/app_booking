import { IsNotEmpty, IsString, IsUUID, ValidateIf } from 'class-validator';
import { HotelBookingFilterDto } from '../../bookings/dto/hotelBookingFilter.dto';

export class BookingReportQueryDto extends HotelBookingFilterDto {
  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotEmpty({
    groups: ['required'],
    message: 'Mã khách sạn không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Mã khách sạn phải là chuỗi' })
  @IsUUID('all', {
    groups: ['format'],
    message: 'Mã khách sạn phải là UUID hợp lệ',
  })
  hotelId?: string;
}
