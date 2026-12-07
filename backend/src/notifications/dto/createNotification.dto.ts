import { IsString, MaxLength } from 'class-validator';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';

export class CreateNotificationDto {
  @IsNotBlank({
    groups: ['required'],
    message: 'Tiêu đề thông báo không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Tiêu đề thông báo phải là chuỗi' })
  @MaxLength(255, {
    groups: ['length'],
    message: 'Tiêu đề thông báo không được vượt quá 255 ký tự',
  })
  title!: string;

  @IsNotBlank({
    groups: ['required'],
    message: 'Nội dung thông báo không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Nội dung thông báo phải là chuỗi' })
  message!: string;
}
