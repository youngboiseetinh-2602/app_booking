import { ApiError, invalidResponse, isRecord, request } from '../../lib/api';
import { parseRoomTypes } from './room-types';
import type { RoomType } from './room-types';

export interface Hotel {
  id: string;
  name: string;
  description: string | null;
  address: string;
  city: string;
  phone: string;
  status: 'ACTIVE' | 'INACTIVE';
  freeCancellationHours: number;
  cancellationFeePercent: number;
}
export interface HotelQuery { keyword: string; city: string; page: number; name?: string; address?: string; form?: boolean }
export interface HotelDetail extends Hotel { roomTypes: RoomType[] }

// Share a completed lookup briefly with the catalog immediately opened by live search.
// Room availability and booking requests never use this cache.
const recentLookups = new Map<string, { hotels: Hotel[]; expiresAt: number }>();

function rememberLookup(key: string, hotels: Hotel[]): Hotel[] {
  if (recentLookups.size >= 12) {
    const first = recentLookups.keys().next().value;
    if (first !== undefined) recentLookups.delete(first);
  }
  recentLookups.set(key, { hotels, expiresAt: performance.now() + 2000 });
  return hotels;
}

export function parseHotel(data: unknown): Hotel {
  if (!isRecord(data) || typeof data.id !== 'string' || typeof data.name !== 'string' ||
    (data.description !== null && typeof data.description !== 'string') ||
    typeof data.address !== 'string' || typeof data.city !== 'string' || typeof data.phone !== 'string' ||
    (data.status !== 'ACTIVE' && data.status !== 'INACTIVE') ||
    typeof data.freeCancellationHours !== 'number' || !Number.isFinite(data.freeCancellationHours) ||
    typeof data.cancellationFeePercent !== 'number' || !Number.isFinite(data.cancellationFeePercent)) invalidResponse();
  return { id: data.id, name: data.name, description: data.description, address: data.address,
    city: data.city, phone: data.phone, status: data.status,
    freeCancellationHours: data.freeCancellationHours, cancellationFeePercent: data.cancellationFeePercent };
}

export async function getHotel(hotelId: string, signal: AbortSignal): Promise<Hotel> {
  const hotel = parseHotel(await request(`/hotels/${encodeURIComponent(hotelId)}`, { signal }));
  if (hotel.id !== hotelId) invalidResponse();
  return hotel;
}

export async function getHotelDetail(hotelId: string, page: number, signal: AbortSignal): Promise<HotelDetail> {
  const params = new URLSearchParams({ page: String(page) });
  const data = await request(`/hotels/${encodeURIComponent(hotelId)}?${params}`, { signal });
  const hotel = parseHotel(data);
  if (hotel.id !== hotelId || !isRecord(data)) invalidResponse();
  return { ...hotel, roomTypes: parseRoomTypes(data.roomTypes, hotelId) };
}

export async function getHotels(query: HotelQuery, signal: AbortSignal): Promise<Hotel[]> {
  signal.throwIfAborted();
  const params = new URLSearchParams({ page: String(query.page) });
  // The backend combines name, city and address with OR, making them a single keyword search.
  if (query.form) {
    if (query.name) params.set('name', query.name);
    if (query.city) params.set('city', query.city);
    if (query.address) params.set('address', query.address);
  } else if (query.keyword) {
    params.set('name', query.keyword);
    params.set('city', query.keyword);
    params.set('address', query.keyword);
  } else if (query.city) params.set('city', query.city);
  const path = params.size > 1 ? '/hotels/filter' : '/hotels';
  const key = `${path}?${params}`;
  const cached = recentLookups.get(key);
  if (cached && cached.expiresAt > performance.now()) return cached.hotels;
  try {
    const data = await request(key, { signal });
    signal.throwIfAborted();
    if (!Array.isArray(data)) invalidResponse();
    return rememberLookup(key, data.map(parseHotel));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 &&
      ['Không tìm thấy khách sạn phù hợp', 'Không có khách sạn nào ở trang này'].includes(error.message)) return rememberLookup(key, []);
    throw error;
  }
}
