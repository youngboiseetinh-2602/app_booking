import { invalidResponse, isRecord } from '../../lib/api';

export interface RoomType {
  id: string; hotelId: string; name: string; description: string | null;
  capacity: number; pricePerHour: number; isActive: boolean;
}

export function parseRoomTypes(data: unknown, hotelId: string): RoomType[] {
  if (!Array.isArray(data)) invalidResponse();
  return data.map((value: unknown): RoomType => {
    if (!isRecord(value) || typeof value.id !== 'string' || value.hotelId !== hotelId ||
      typeof value.name !== 'string' || (value.description !== null && typeof value.description !== 'string') ||
      typeof value.capacity !== 'number' || !Number.isSafeInteger(value.capacity) || value.capacity < 1 ||
      typeof value.pricePerHour !== 'number' || !Number.isSafeInteger(value.pricePerHour) || value.pricePerHour < 0 ||
      typeof value.isActive !== 'boolean') invalidResponse();
    return { id: value.id, hotelId, name: value.name, description: value.description,
      capacity: value.capacity, pricePerHour: value.pricePerHour, isActive: value.isActive };
  });
}
