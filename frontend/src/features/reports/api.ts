import { invalidResponse, isRecord, request } from '../../lib/api';
import { parseBooking } from '../bookings/history-api';
import type { PersonalBooking } from '../bookings/history-api';
import type { BookingFilters } from '../staff/api';

export interface BookingSummary { total: number; pending: number; accepted: number; cancelled: number; expired: number }
export interface BookingReport { hotelId: string; summary: BookingSummary; bookings: PersonalBooking[]; total: number }

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export async function getBookingReport(hotelId: string, filters: BookingFilters, token: string, signal: AbortSignal): Promise<BookingReport> {
  const params = new URLSearchParams({ hotelId, page: String(filters.page) });
  if (filters.status) params.set('status', filters.status);
  if (filters.start) params.set('start', filters.start);
  if (filters.end) params.set('end', filters.end);
  const data = await request(`/reports/bookings?${params}`, { token, signal });
  if (!isRecord(data) || data.hotelId !== hotelId || !isRecord(data.summary) || !isCount(data.total) ||
    !Array.isArray(data.bookings) || data.bookings.length > 10) invalidResponse();
  const summary = data.summary;
  if (!isCount(summary.total) || !isCount(summary.pending) || !isCount(summary.accepted) ||
    !isCount(summary.cancelled) || !isCount(summary.expired) ||
    summary.total !== summary.pending + summary.accepted + summary.cancelled + summary.expired) invalidResponse();
  const bookings = data.bookings.map((value: unknown) => parseBooking(value));
  if (bookings.some(booking => booking.hotelId !== hotelId || (filters.status && booking.status !== filters.status)) ||
    new Set(bookings.map(booking => booking.id)).size !== bookings.length || data.total < bookings.length ||
    (bookings.length > 0 && data.total < (filters.page - 1) * 10 + bookings.length)) invalidResponse();
  return { hotelId, total: data.total, bookings, summary: { total: summary.total, pending: summary.pending, accepted: summary.accepted, cancelled: summary.cancelled, expired: summary.expired } };
}
