export class RoomTypeResponeDto {
  id!: string;
  hotelId!: string;
  name!: string;
  description!: string | null;
  capacity!: number;
  pricePerHour!: number;
  isActive!: boolean;
}
