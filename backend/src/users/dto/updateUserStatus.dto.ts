import { IsEnum, IsString } from 'class-validator';
import { UserStatus } from '../../common/enums/user-status.enum';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';

export class UpdateUserStatusDto {
  @IsNotBlank({
    groups: ['required'],
    message: 'Trạng thái không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Trạng thái phải là chuỗi' })
  @IsEnum(UserStatus, {
    groups: ['format'],
    message: 'Trạng thái chỉ được là ACTIVE hoặc INACTIVE',
  })
  status!: UserStatus;
}
