import {
  IsEnum,
  IsISO8601,
  IsString,
  Matches,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/paginationQuery.dto';
import { BookingStatus } from '../../common/enums/booking-status.enum';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';

export class HotelBookingFilterDto extends PaginationQueryDto {
  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Thời gian bắt đầu không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Thời gian bắt đầu phải là chuỗi' })
  @IsISO8601(
    { strict: true, strictSeparator: true },
    {
      groups: ['format'],
      message: 'Thời gian bắt đầu phải đúng định dạng ISO 8601',
    },
  )
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/, {
    groups: ['format'],
    message: 'Thời gian bắt đầu phải có múi giờ Z hoặc ±HH:mm',
  })
  start?: string;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Thời gian kết thúc không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Thời gian kết thúc phải là chuỗi' })
  @IsISO8601(
    { strict: true, strictSeparator: true },
    {
      groups: ['format'],
      message: 'Thời gian kết thúc phải đúng định dạng ISO 8601',
    },
  )
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/, {
    groups: ['format'],
    message: 'Thời gian kết thúc phải có múi giờ Z hoặc ±HH:mm',
  })
  end?: string;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Trạng thái booking không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Trạng thái booking phải là chuỗi' })
  @IsEnum(BookingStatus, {
    groups: ['format'],
    message:
      'Trạng thái booking chỉ được là PENDING, ACCEPT, CANCEL hoặc EXPIRED',
  })
  status?: BookingStatus;
}
