import { ApiError, invalidResponse, isRecord, request } from '../../lib/api';
import { parseRoomTypes } from '../hotels/room-types';
import type { RoomType } from '../hotels/room-types';
export type { RoomType } from '../hotels/room-types';

export interface AvailableRoom { id: string; roomTypeId: string; name: string; status: 'ACTIVE' | 'INACTIVE' }
export interface BookingInput { roomId: string; guestCount: number; startTime: string; endTime: string }

export async function getRoomTypes(hotelId: string, signal: AbortSignal): Promise<RoomType[]> {
  let data: unknown;
  try { data = await request(`/hotels/${encodeURIComponent(hotelId)}/room-types`, { signal }); }
  catch (error) {
    if (error instanceof ApiError && error.status === 404 && error.message === 'Khách sạn chưa có loại phòng nào') return [];
    throw error;
  }
  return parseRoomTypes(data, hotelId);
}

export async function getAvailableRooms(roomTypeId: string, startTime: string, endTime: string, signal: AbortSignal): Promise<AvailableRoom[]> {
  const query = new URLSearchParams({ startTime, endTime });
  const data = await request(`/bookings/room-types/${encodeURIComponent(roomTypeId)}/availability?${query}`, { signal });
  if (!Array.isArray(data)) invalidResponse();
  return data.map((value: unknown): AvailableRoom => {
    if (!isRecord(value) || typeof value.id !== 'string' || value.roomTypeId !== roomTypeId ||
      typeof value.name !== 'string' || (value.status !== 'ACTIVE' && value.status !== 'INACTIVE')) invalidResponse();
    return { id: value.id, roomTypeId, name: value.name, status: value.status };
  }).filter(room => room.status === 'ACTIVE');
}

export async function createBooking(input: BookingInput, token: string, signal: AbortSignal): Promise<string> {
  const data = await request('/bookings', { method: 'POST', body: input, token, signal });
  if (typeof data !== 'string' || !data.trim()) invalidResponse();
  return data;
}

export function formatPrice(value: number): string {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value);
}
