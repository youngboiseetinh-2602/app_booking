import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';

export class UpdateRoomTypeDto {
  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Tên loại phòng không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Tên loại phòng phải là chuỗi' })
  @MaxLength(100, {
    groups: ['length'],
    message: 'Tên loại phòng không được vượt quá 100 ký tự',
  })
  name?: string;

  @IsOptional({ always: true })
  @IsString({ groups: ['type'], message: 'Mô tả phải là chuỗi' })
  description?: string | null;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({ groups: ['required'], message: 'Sức chứa không được để trống' })
  @IsInt({ groups: ['type'], message: 'Sức chứa phải là số nguyên' })
  @Min(1, { groups: ['length'], message: 'Sức chứa phải lớn hơn 0' })
  @Max(2147483647, {
    groups: ['length'],
    message: 'Sức chứa vượt giới hạn cho phép',
  })
  capacity?: number;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Giá theo giờ không được để trống',
  })
  @IsInt({ groups: ['type'], message: 'Giá theo giờ phải là số nguyên' })
  @Min(0, { groups: ['length'], message: 'Giá theo giờ không được âm' })
  @Max(2147483647, {
    groups: ['length'],
    message: 'Giá theo giờ vượt giới hạn cho phép',
  })
  pricePerHour?: number;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Trạng thái loại phòng không được để trống',
  })
  @IsBoolean({
    groups: ['type'],
    message: 'Trạng thái loại phòng phải là boolean',
  })
  isActive?: boolean;
}
