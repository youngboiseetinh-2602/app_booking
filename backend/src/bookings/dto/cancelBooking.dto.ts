import { IsInt, Max, Min, ValidateIf } from 'class-validator';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';

export class CancelBookingDto {
  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Phí hủy dự kiến không được để trống',
  })
  @IsInt({ groups: ['type'], message: 'Phí hủy dự kiến phải là số nguyên' })
  @Min(0, { groups: ['length'], message: 'Phí hủy dự kiến không được âm' })
  @Max(2147483647, {
    groups: ['length'],
    message: 'Phí hủy dự kiến vượt giới hạn cho phép',
  })
  expectedCancellationFee?: number;
}
