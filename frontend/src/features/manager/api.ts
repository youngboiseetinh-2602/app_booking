import { invalidResponse, isRecord, request } from '../../lib/api';
import type { Registration } from '../auth/api';
import { parseRoomTypes } from '../hotels/room-types';
import { parseUserPage } from '../users/api';
import type { UserPageData } from '../users/api';

export interface HotelUpdate {
  name?: string; address?: string; city?: string; phone?: string; description?: string | null;
  status?: 'ACTIVE' | 'INACTIVE'; freeCancellationHours?: number; cancellationFeePercent?: number;
}
export interface RoomTypeInput { name: string; description: string | null; capacity: number; pricePerHour: number }
export interface RoomTypeUpdate { name?: string; description?: string | null; capacity?: number; pricePerHour?: number; isActive?: boolean }
export type StaffPageData = UserPageData;

function parseMessage(data: unknown): string {
  if (typeof data !== 'string' || !data.trim()) invalidResponse();
  return data;
}

export async function updateHotel(hotelId: string, input: HotelUpdate, token: string, signal: AbortSignal): Promise<string> {
  return parseMessage(await request(`/hotels/${encodeURIComponent(hotelId)}/status`, { method: 'PATCH', body: input, token, signal }));
}

export async function createRoomType(hotelId: string, input: RoomTypeInput, token: string, signal: AbortSignal): Promise<string> {
  const data = await request('/room-types', { method: 'POST', body: input, token, signal });
  const type = parseRoomTypes([data], hotelId)[0];
  if (!type || !type.id || !type.isActive) invalidResponse();
  return `Đã tạo loại phòng ${type.name}.`;
}

export async function updateRoomType(roomTypeId: string, input: RoomTypeUpdate, token: string, signal: AbortSignal): Promise<string> {
  return parseMessage(await request(`/room-types/${encodeURIComponent(roomTypeId)}`, { method: 'PATCH', body: input, token, signal }));
}

export async function createRooms(roomTypeId: string, names: string[], token: string, signal: AbortSignal): Promise<string> {
  const data = await request(`/room-types/${encodeURIComponent(roomTypeId)}/rooms`, { method: 'POST', body: names.map(name => ({ name })), token, signal });
  if (!Array.isArray(data) || data.length !== names.length) invalidResponse();
  const ids = new Set<string>();
  const returnedNames = new Set<string>();
  for (const value of data) {
    if (!isRecord(value) || typeof value.id !== 'string' || !value.id || ids.has(value.id) || value.roomTypeId !== roomTypeId ||
      typeof value.name !== 'string' || !names.includes(value.name) || returnedNames.has(value.name) || value.status !== 'ACTIVE') invalidResponse();
    ids.add(value.id); returnedNames.add(value.name);
  }
  return `Đã tạo ${data.length} phòng. Danh sách đã được làm mới.`;
}

export async function getHotelStaff(hotelId: string, page: number, token: string, signal: AbortSignal): Promise<StaffPageData> {
  const data = await request(`/users/staff?page=${page}`, { token, signal });
  const result = parseUserPage(data, page);
  if (result.users.some(user => user.role !== 'STAFF' || user.hotelId !== hotelId)) invalidResponse();
  return result;
}

export async function createStaff(input: Registration, token: string, signal: AbortSignal): Promise<string> {
  return parseMessage(await request('/users/staff', { method: 'POST', body: input, token, signal }));
}
