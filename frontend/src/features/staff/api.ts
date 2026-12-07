import { invalidResponse, isRecord, request } from '../../lib/api';
import { parseBooking } from '../bookings/history-api';
import type { BookingStatus, PersonalBooking } from '../bookings/history-api';
import { parseRoomTypes } from '../hotels/room-types';

export interface BookingFilters { page: number; status: BookingStatus | ''; start: string; end: string }
export interface HotelBookings { bookings: PersonalBooking[]; total: number }
export interface StaffRoom { id: string; roomTypeId: string; name: string; status: 'ACTIVE' | 'INACTIVE' }
export interface RoomUpdate { name?: string; status?: 'ACTIVE' | 'INACTIVE' }
export interface BookingDecisionInput { status: 'ACCEPT' | 'CANCEL'; title: string; message: string }

export function isBookingStatus(value: string): value is BookingStatus {
  return value === 'PENDING' || value === 'ACCEPT' || value === 'CANCEL' || value === 'EXPIRED';
}

export async function getHotelBookings(hotelId: string, filters: BookingFilters, token: string, signal: AbortSignal): Promise<HotelBookings> {
  const params = new URLSearchParams({ page: String(filters.page) });
  if (filters.status) params.set('status', filters.status);
  if (filters.start) params.set('start', filters.start);
  if (filters.end) params.set('end', filters.end);
  const data = await request(`/bookings/hotel?${params}`, { token, signal });
  if (!isRecord(data) || !Array.isArray(data.bookings) || data.bookings.length > 10 ||
    typeof data.total !== 'number' || !Number.isSafeInteger(data.total) || data.total < data.bookings.length) invalidResponse();
  const bookings = data.bookings.map((value: unknown) => parseBooking(value));
  if (new Set(bookings.map(booking => booking.id)).size !== bookings.length ||
    bookings.some(booking => booking.hotelId !== hotelId || (filters.status && booking.status !== filters.status)) ||
    (bookings.length > 0 && data.total < (filters.page - 1) * 10 + bookings.length)) invalidResponse();
  return { bookings, total: data.total };
}

export async function decideBooking(bookingId: string, input: BookingDecisionInput, token: string, signal: AbortSignal): Promise<string> {
  const data = await request(`/bookings/${encodeURIComponent(bookingId)}/status`, { method: 'PATCH', body: input, token, signal });
  if (typeof data !== 'string' || !data.trim()) invalidResponse();
  return data;
}

export async function getRoomTypeRooms(hotelId: string, roomTypeId: string, page: number, signal: AbortSignal): Promise<StaffRoom[]> {
  const data = await request(`/room-types/${encodeURIComponent(roomTypeId)}?page=${page}`, { signal });
  if (!isRecord(data) || data.id !== roomTypeId || !Array.isArray(data.rooms) || data.rooms.length > 10) invalidResponse();
  parseRoomTypes([data], hotelId);
  const rooms = data.rooms.map((value: unknown): StaffRoom => {
    if (!isRecord(value) || typeof value.id !== 'string' || !value.id || value.roomTypeId !== roomTypeId ||
      typeof value.name !== 'string' || !value.name.trim() || (value.status !== 'ACTIVE' && value.status !== 'INACTIVE')) invalidResponse();
    return { id: value.id, roomTypeId, name: value.name, status: value.status };
  });
  if (new Set(rooms.map(room => room.id)).size !== rooms.length) invalidResponse();
  return rooms;
}

export async function updateRoom(roomId: string, input: RoomUpdate, token: string, signal: AbortSignal): Promise<string> {
  const data = await request(`/rooms/${encodeURIComponent(roomId)}/status`, { method: 'PATCH', body: input, token, signal });
  if (typeof data !== 'string' || !data.trim()) invalidResponse();
  return data;
}
