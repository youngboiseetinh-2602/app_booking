import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/paginationQuery.dto';

export class HotelFilterDto extends PaginationQueryDto {
  @IsOptional({ always: true })
  @IsString({ groups: ['type'], message: 'Tên khách sạn phải là chuỗi' })
  @MaxLength(150, {
    groups: ['length'],
    message: 'Tên khách sạn không được vượt quá 150 ký tự',
  })
  name?: string | null;

  @IsOptional({ always: true })
  @IsString({ groups: ['type'], message: 'Thành phố phải là chuỗi' })
  @MaxLength(100, {
    groups: ['length'],
    message: 'Thành phố không được vượt quá 100 ký tự',
  })
  city?: string | null;

  @IsOptional({ always: true })
  @IsString({ groups: ['type'], message: 'Địa chỉ phải là chuỗi' })
  @MaxLength(255, {
    groups: ['length'],
    message: 'Địa chỉ không được vượt quá 255 ký tự',
  })
  address?: string | null;
}
