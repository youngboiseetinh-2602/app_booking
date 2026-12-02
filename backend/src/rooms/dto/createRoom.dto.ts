import { IsString, MaxLength } from 'class-validator';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';

export class CreateRoomDto {
  @IsNotBlank({
    groups: ['required'],
    message: 'Tên phòng không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Tên phòng phải là chuỗi' })
  @MaxLength(50, {
    groups: ['length'],
    message: 'Tên phòng không được vượt quá 50 ký tự',
  })
  name!: string;
}
