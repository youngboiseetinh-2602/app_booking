import { IsISO8601, IsString, Matches } from 'class-validator';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';

export class OverlapCheckDto {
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
  startTime!: string;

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
  endTime!: string;
}
