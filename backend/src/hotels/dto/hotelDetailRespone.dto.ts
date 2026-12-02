import { HotelResponeDto } from './hotelRespone.dto';
import { RoomTypeResponeDto } from '../../room-types/dto/roomTypeRespone.dto';

export class HotelDetailResponeDto extends HotelResponeDto {
  roomTypes!: RoomTypeResponeDto[];
}
