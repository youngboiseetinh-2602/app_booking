import { RoomTypeResponeDto } from './roomTypeRespone.dto';
import { RoomResponeDto } from '../../rooms/dto/roomRespone.dto';

export class RoomTypeDetailResponeDto extends RoomTypeResponeDto {
  rooms!: RoomResponeDto[];
}
