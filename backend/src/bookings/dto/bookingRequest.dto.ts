import { IsInt, IsString, IsUUID, Min } from 'class-validator';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';
import { OverlapCheckDto } from './overlapCheck.dto';

export class BookingRequestDto extends OverlapCheckDto {
  @IsNotBlank({ groups: ['required'], message: 'Phòng không được để trống' })
  @IsString({ groups: ['type'], message: 'Mã phòng phải là chuỗi' })
  @IsUUID('all', {
    groups: ['format'],
    message: 'Mã phòng phải là UUID hợp lệ',
  })
  roomId!: string;

  @IsNotBlank({ groups: ['required'], message: 'Số khách không được để trống' })
  @IsInt({ groups: ['type'], message: 'Số khách phải là số nguyên' })
  @Min(1, { groups: ['length'], message: 'Số khách phải lớn hơn 0' })
  guestCount!: number;
}
