import { IsEnum, IsString, MaxLength, ValidateIf } from 'class-validator';
import { RoomStatus } from '../../common/enums/room-status.enum';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';

export class UpdateRoomDto {
  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Tên phòng không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Tên phòng phải là chuỗi' })
  @MaxLength(50, {
    groups: ['length'],
    message: 'Tên phòng không được vượt quá 50 ký tự',
  })
  name?: string;

  @ValidateIf(
    (_object: unknown, value: unknown): boolean => value !== undefined,
    { always: true },
  )
  @IsNotBlank({
    groups: ['required'],
    message: 'Trạng thái không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Trạng thái phải là chuỗi' })
  @IsEnum(RoomStatus, {
    groups: ['format'],
    message: 'Trạng thái chỉ được là ACTIVE hoặc INACTIVE',
  })
  status?: RoomStatus;
}
