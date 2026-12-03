import { ApiError, invalidResponse, request } from '../../lib/api';
import type { Registration } from '../auth/api';
import { parseHotel } from '../hotels/api';
import type { Hotel } from '../hotels/api';

export interface CreateHotelInput {
  name: string; city: string; address: string; phone: string; description: string | null;
  freeCancellationHours: number; cancellationFeePercent: number;
}
export const hotelIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseAdminHotel(data: unknown): Hotel {
  const hotel = parseHotel(data);
  if (!hotelIdPattern.test(hotel.id) || !hotel.name.trim() || !hotel.address.trim() || !hotel.city.trim() ||
    !Number.isSafeInteger(hotel.freeCancellationHours) || hotel.freeCancellationHours < 0 || hotel.freeCancellationHours > 2_147_483_647 ||
    !Number.isInteger(hotel.cancellationFeePercent) || hotel.cancellationFeePercent < 0 || hotel.cancellationFeePercent > 100) invalidResponse();
  return hotel;
}

export async function getAdminHotels(page: number, keyword: string, signal: AbortSignal): Promise<Hotel[]> {
  const params = new URLSearchParams({ page: String(page) });
  if (keyword) { params.set('name', keyword); params.set('city', keyword); params.set('address', keyword); }
  try {
    const data = await request(`${keyword ? '/hotels/filter' : '/hotels'}?${params}`, { signal });
    if (!Array.isArray(data) || data.length > 10) invalidResponse();
    const hotels = data.map(parseAdminHotel);
    if (new Set(hotels.map(hotel => hotel.id)).size !== hotels.length) invalidResponse();
    return hotels;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && ['Không tìm thấy khách sạn phù hợp', 'Không có khách sạn nào ở trang này'].includes(error.message)) return [];
    throw error;
  }
}

export async function getAdminHotel(hotelId: string, signal: AbortSignal): Promise<Hotel> {
  const hotel = parseAdminHotel(await request(`/hotels/${encodeURIComponent(hotelId)}`, { signal }));
  if (hotel.id !== hotelId) invalidResponse();
  return hotel;
}

export async function createHotel(input: CreateHotelInput, token: string, signal: AbortSignal): Promise<Hotel> {
  const hotel = parseAdminHotel(await request('/hotels', { method: 'POST', body: input, token, signal }));
  if (hotel.status !== 'ACTIVE') invalidResponse();
  return hotel;
}

export async function createManager(hotelId: string, input: Registration, token: string, signal: AbortSignal): Promise<string> {
  const data = await request(`/hotels/${encodeURIComponent(hotelId)}/managers`, { method: 'POST', body: input, token, signal });
  if (typeof data !== 'string' || !data.trim()) invalidResponse();
  return data;
}
