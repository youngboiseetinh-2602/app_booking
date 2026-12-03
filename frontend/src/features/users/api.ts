import { invalidResponse, isRecord, request } from '../../lib/api';
import { parseUser } from '../auth/api';
import type { User } from '../auth/api';

export interface UserPageData { users: User[]; total: number }
export type UserStatus = User['status'];
export interface UserFilters { role?: User['role']; status?: UserStatus; hotelId?: string }

export function parseUserPage(data: unknown, page: number): UserPageData {
  if (!isRecord(data) || !Array.isArray(data.users) || data.users.length > 10 ||
    typeof data.total !== 'number' || !Number.isSafeInteger(data.total) || data.total < data.users.length) invalidResponse();
  const users = data.users.map((value: unknown) => parseUser(value));
  if (users.some(user => !user.id || !user.username) || new Set(users.map(user => user.id)).size !== users.length ||
    (users.length > 0 && data.total < (page - 1) * 10 + users.length)) invalidResponse();
  return { users, total: data.total };
}

export async function getAllUsers(page: number, token: string, signal: AbortSignal, filters: UserFilters = {}): Promise<UserPageData> {
  const params = new URLSearchParams({ page: String(page) });
  if (filters.role) params.set('role', filters.role);
  if (filters.status) params.set('status', filters.status);
  if (filters.hotelId) params.set('hotelId', filters.hotelId);
  const result = parseUserPage(await request(`/users?${params}`, { token, signal }), page);
  if (result.users.some(user => (filters.role && user.role !== filters.role) || (filters.status && user.status !== filters.status) || (filters.hotelId && user.hotelId !== filters.hotelId))) invalidResponse();
  return result;
}

export async function updateUserStatusByAdmin(userId: string, status: UserStatus, token: string, signal: AbortSignal): Promise<string> {
  return updateStatus(`/users/${encodeURIComponent(userId)}/status`, status, token, signal);
}

export async function updateStaffStatus(userId: string, status: UserStatus, token: string, signal: AbortSignal): Promise<string> {
  return updateStatus(`/users/staff/${encodeURIComponent(userId)}/status`, status, token, signal);
}

async function updateStatus(path: string, status: UserStatus, token: string, signal: AbortSignal): Promise<string> {
  const data = await request(path, { method: 'PATCH', body: { status }, token, signal });
  if (typeof data !== 'string' || !data.trim()) invalidResponse();
  return data;
}
