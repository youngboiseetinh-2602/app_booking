import type { User } from '../auth/api';
import type { UserFilters } from '../users/api';
import { hotelIdPattern } from './api';

export const userRoles: User['role'][] = ['CUSTOMER', 'STAFF', 'MANAGER', 'ADMIN'];
export function isUserRole(value: string): value is User['role'] { return userRoles.some(role => role === value); }

export function readUserFilters(search: string): { filters: UserFilters; problem: string } {
  const params = new URLSearchParams(search);
  const role = params.get('role') || '';
  const status = params.get('status') || '';
  const hotelId = params.get('hotelId') || '';
  const filters: UserFilters = {};
  let problem = '';
  if (role && !isUserRole(role)) problem = 'Vai trò trong bộ lọc không hợp lệ. Hãy chọn lại hoặc xóa bộ lọc.';
  if (status && status !== 'ACTIVE' && status !== 'INACTIVE') problem = 'Trạng thái trong bộ lọc không hợp lệ. Hãy chọn lại hoặc xóa bộ lọc.';
  if (hotelId && !hotelIdPattern.test(hotelId)) problem = 'Mã khách sạn trong bộ lọc không hợp lệ. Hãy chọn khách sạn khác hoặc xóa bộ lọc.';
  if (isUserRole(role)) filters.role = role;
  if (status === 'ACTIVE' || status === 'INACTIVE') filters.status = status;
  if (hotelId) filters.hotelId = hotelId;
  return { filters, problem };
}

export function userPageUrl(page: number, filters: UserFilters): string {
  const params = new URLSearchParams({ page: String(page) });
  if (filters.role) params.set('role', filters.role);
  if (filters.status) params.set('status', filters.status);
  if (filters.hotelId) params.set('hotelId', filters.hotelId);
  return `/quan-tri/nguoi-dung?${params}`;
}
