import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { HotelStatus } from '../../common/enums/hotel-status.enum';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';

export class UpdateHotelDto {
  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Tên khách sạn không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Tên khách sạn phải là chuỗi' })
  @MaxLength(150, {
    groups: ['length'],
    message: 'Tên khách sạn không được vượt quá 150 ký tự',
  })
  name?: string;

  @IsOptional({ always: true })
  @IsString({ groups: ['type'], message: 'Mô tả phải là chuỗi' })
  description?: string | null;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({ groups: ['required'], message: 'Địa chỉ không được để trống' })
  @IsString({ groups: ['type'], message: 'Địa chỉ phải là chuỗi' })
  @MaxLength(255, {
    groups: ['length'],
    message: 'Địa chỉ không được vượt quá 255 ký tự',
  })
  address?: string;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Thành phố không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Thành phố phải là chuỗi' })
  @MaxLength(100, {
    groups: ['length'],
    message: 'Thành phố không được vượt quá 100 ký tự',
  })
  city?: string;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Số điện thoại không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Số điện thoại phải là chuỗi' })
  @MaxLength(15, {
    groups: ['length'],
    message: 'Số điện thoại không được vượt quá 15 ký tự',
  })
  phone?: string;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Trạng thái không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Trạng thái phải là chuỗi' })
  @IsEnum(HotelStatus, {
    groups: ['format'],
    message: 'Trạng thái chỉ được là ACTIVE hoặc INACTIVE',
  })
  status?: HotelStatus;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Số giờ hủy miễn phí không được để trống',
  })
  @IsInt({ groups: ['type'], message: 'Số giờ hủy miễn phí phải là số nguyên' })
  @Min(0, { groups: ['length'], message: 'Số giờ hủy miễn phí không được âm' })
  @Max(2147483647, {
    groups: ['length'],
    message: 'Số giờ hủy miễn phí vượt giới hạn cho phép',
  })
  freeCancellationHours?: number;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Phần trăm phí hủy không được để trống',
  })
  @IsInt({ groups: ['type'], message: 'Phần trăm phí hủy phải là số nguyên' })
  @Min(0, {
    groups: ['length'],
    message: 'Phần trăm phí hủy phải từ 0 đến 100',
  })
  @Max(100, {
    groups: ['length'],
    message: 'Phần trăm phí hủy phải từ 0 đến 100',
  })
  cancellationFeePercent?: number;
}
