import { ApiError, invalidResponse, isRecord, request } from '../../lib/api';

export type BookingStatus = 'PENDING' | 'ACCEPT' | 'CANCEL' | 'EXPIRED';
export interface PersonalBooking {
  id: string;
  userId: string;
  userName: string;
  hotelId: string;
  hotelName: string;
  roomId: string;
  roomName: string;
  roomTypeName: string;
  guestCount: number;
  startTime: string;
  endTime: string;
  totalPrice: number;
  status: BookingStatus;
  cancellationFee: number;
  createdAt: string;
  cancelledAt: string | null;
}

export interface CancellationQuote {
  bookingId: string;
  hotelId: string;
  status: 'PENDING' | 'ACCEPT';
  startTime: string;
  totalPrice: number;
  freeCancellationHours: number;
  cancellationFeePercent: number;
  freeCancellationUntil: string;
  estimatedCancellationFee: number;
  quotedAt: string;
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
}

function isMoney(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function parseBooking(data: unknown, userId?: string): PersonalBooking {
  if (!isRecord(data) || typeof data.id !== 'string' || !data.id || typeof data.userId !== 'string' || !data.userId ||
    (userId !== undefined && data.userId !== userId) ||
    typeof data.userName !== 'string' || typeof data.hotelId !== 'string' || !data.hotelId ||
    typeof data.hotelName !== 'string' || !data.hotelName.trim() ||
    typeof data.roomId !== 'string' || !data.roomId || typeof data.roomName !== 'string' ||
    typeof data.roomTypeName !== 'string' || typeof data.guestCount !== 'number' ||
    !Number.isSafeInteger(data.guestCount) || data.guestCount < 1 ||
    !isDate(data.startTime) || !isDate(data.endTime) || Date.parse(data.endTime) <= Date.parse(data.startTime) ||
    !isDate(data.createdAt) || !isMoney(data.totalPrice) || !isMoney(data.cancellationFee) ||
    (data.status !== 'PENDING' && data.status !== 'ACCEPT' && data.status !== 'CANCEL' && data.status !== 'EXPIRED') ||
    (data.cancelledAt !== null && !isDate(data.cancelledAt))) invalidResponse();
  return {
    id: data.id, userId: data.userId, userName: data.userName, hotelId: data.hotelId, hotelName: data.hotelName,
    roomId: data.roomId, roomName: data.roomName, roomTypeName: data.roomTypeName, guestCount: data.guestCount,
    startTime: data.startTime, endTime: data.endTime, totalPrice: data.totalPrice, status: data.status,
    cancellationFee: data.cancellationFee, createdAt: data.createdAt, cancelledAt: data.cancelledAt,
  };
}

export async function getMyBookings(page: number, userId: string, token: string, signal: AbortSignal): Promise<PersonalBooking[]> {
  let data: unknown;
  try { data = await request(`/bookings/me?${new URLSearchParams({ page: String(page) })}`, { token, signal }); }
  catch (error) {
    if (error instanceof ApiError && error.status === 404 && error.message === 'Không có booking nào của bạn ở trang này') return [];
    throw error;
  }
  if (!Array.isArray(data) || data.length > 10) invalidResponse();
  const bookings = data.map((value: unknown) => parseBooking(value, userId));
  if (new Set(bookings.map(booking => booking.id)).size !== bookings.length) invalidResponse();
  return bookings;
}

export async function getCancellationQuote(booking: PersonalBooking, token: string, signal: AbortSignal): Promise<CancellationQuote> {
  const data = await request(`/bookings/${encodeURIComponent(booking.id)}/cancellation-quote`, { token, signal });
  if (!isRecord(data) || data.bookingId !== booking.id || data.hotelId !== booking.hotelId ||
    (data.status !== 'PENDING' && data.status !== 'ACCEPT') || !isDate(data.startTime) ||
    Date.parse(data.startTime) !== Date.parse(booking.startTime) || data.totalPrice !== booking.totalPrice ||
    typeof data.freeCancellationHours !== 'number' || !Number.isInteger(data.freeCancellationHours) || data.freeCancellationHours < 0 || data.freeCancellationHours > 2_147_483_647 ||
    typeof data.cancellationFeePercent !== 'number' || !Number.isInteger(data.cancellationFeePercent) || data.cancellationFeePercent < 0 || data.cancellationFeePercent > 100 ||
    !isDate(data.freeCancellationUntil) || !isDate(data.quotedAt) || !isMoney(data.estimatedCancellationFee) || data.estimatedCancellationFee > booking.totalPrice ||
    Date.parse(data.freeCancellationUntil) !== Date.parse(data.startTime) - data.freeCancellationHours * 3_600_000) invalidResponse();
  return { bookingId: data.bookingId, hotelId: data.hotelId, status: data.status, startTime: data.startTime,
    totalPrice: data.totalPrice, freeCancellationHours: data.freeCancellationHours, cancellationFeePercent: data.cancellationFeePercent,
    freeCancellationUntil: data.freeCancellationUntil, estimatedCancellationFee: data.estimatedCancellationFee, quotedAt: data.quotedAt };
}

export async function cancelMyBooking(booking: PersonalBooking, expectedCancellationFee: number, token: string, signal: AbortSignal): Promise<PersonalBooking> {
  const data = await request(`/bookings/${encodeURIComponent(booking.id)}/cancel`, { method: 'PATCH', body: { expectedCancellationFee }, token, signal });
  const cancelled = parseBooking(data, booking.userId);
  if (cancelled.id !== booking.id || cancelled.hotelId !== booking.hotelId || cancelled.roomId !== booking.roomId ||
    cancelled.status !== 'CANCEL' || cancelled.cancelledAt === null) invalidResponse();
  return cancelled;
}

export const bookingStatusNames: Record<BookingStatus, string> = {
  PENDING: 'Chờ duyệt', ACCEPT: 'Đã duyệt', CANCEL: 'Đã hủy / từ chối', EXPIRED: 'Hết hạn',
};

export function formatBookingTime(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(value));
}
