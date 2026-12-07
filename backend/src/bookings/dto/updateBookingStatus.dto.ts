import { IsIn, IsString } from 'class-validator';
import { BookingStatus } from '../../common/enums/booking-status.enum';
import { IsNotBlank } from '../../common/validators/is-not-blank.decorator';
import { CreateNotificationDto } from '../../notifications/dto/createNotification.dto';

export class UpdateBookingStatusDto extends CreateNotificationDto {
  @IsNotBlank({
    groups: ['required'],
    message: 'Trạng thái booking không được để trống',
  })
  @IsString({ groups: ['type'], message: 'Trạng thái booking phải là chuỗi' })
  @IsIn([BookingStatus.ACCEPT, BookingStatus.CANCEL], {
    groups: ['format'],
    message: 'Trạng thái chỉ được là ACCEPT hoặc CANCEL',
  })
  status!: BookingStatus;
}
