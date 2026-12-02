import type { BookingFilters } from './api';
import { isBookingStatus } from './api';

export function parsePage(search: string): number {
  const page = Number(new URLSearchParams(search).get('page') || 1);
  return Number.isSafeInteger(page) && page > 0 && page <= 100_000 ? page : 1;
}

function isZonedDate(value: string): boolean {
  return /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
}

export function readBookingFilters(search: string): { filters: BookingFilters; problem: string } {
  const params = new URLSearchParams(search);
  const status = params.get('status') || '';
  const start = params.get('start') || '';
  const end = params.get('end') || '';
  let problem = '';
  if (status && !isBookingStatus(status)) problem = 'Trạng thái trong bộ lọc không hợp lệ. Hãy chọn lại hoặc xóa bộ lọc.';
  else if ((start && !end) || (!start && end)) problem = 'Vui lòng cung cấp cả hai mốc ngày tạo.';
  else if (start && (!isZonedDate(start) || !isZonedDate(end) || Date.parse(end) <= Date.parse(start))) problem = 'Khoảng ngày tạo không hợp lệ. Mốc kết thúc phải sau mốc bắt đầu.';
  return { filters: { page: parsePage(search), status: isBookingStatus(status) ? status : '', start, end }, problem };
}

export function toLocalInput(value: string): string {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  const date = new Date(value);
  const pad = (number: number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
