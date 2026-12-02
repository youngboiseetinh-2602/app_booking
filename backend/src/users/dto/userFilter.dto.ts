import { IsEnum, IsString, IsUUID, ValidateIf } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/paginationQuery.dto';
import { Role } from '../../common/enums/role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';

export class UserFilterDto extends PaginationQueryDto {
  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({ groups: ['required'], message: 'Vai trò không được để trống' })
  @IsString({ groups: ['type'], message: 'Vai trò phải là chuỗi' })
  @IsEnum(Role, {
    groups: ['format'],
    message: 'Vai trò chỉ được là CUSTOMER, STAFF, MANAGER hoặc ADMIN',
  })
  role?: Role;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Trạng thái không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Trạng thái phải là chuỗi' })
  @IsEnum(UserStatus, {
    groups: ['format'],
    message: 'Trạng thái chỉ được là ACTIVE hoặc INACTIVE',
  })
  status?: UserStatus;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Mã khách sạn không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Mã khách sạn phải là chuỗi' })
  @IsUUID(undefined, {
    groups: ['format'],
    message: 'Mã khách sạn phải là UUID hợp lệ',
  })
  hotelId?: string;
}
