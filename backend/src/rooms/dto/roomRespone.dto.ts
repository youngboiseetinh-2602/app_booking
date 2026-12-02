import { RoomStatus } from '../../common/enums/room-status.enum';

export class RoomResponeDto {
  id!: string;
  roomTypeId!: string;
  name!: string;
  status!: RoomStatus;
}
