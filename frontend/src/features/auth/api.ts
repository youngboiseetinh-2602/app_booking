import { invalidResponse, isRecord, request } from '../../lib/api';

export type Role = 'CUSTOMER' | 'STAFF' | 'MANAGER' | 'ADMIN';
export interface User {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: Role;
  status: 'ACTIVE' | 'INACTIVE';
  hotelId: string | null;
}
export interface Credentials { username: string; password: string }
export interface Registration extends Credentials { fullName: string; email: string; phone?: string }
export interface TokenResponse { accessToken: string; expiresIn: number; tokenType: 'Bearer' }
export interface ProfileUpdate { fullName?: string; email?: string; phone?: string | null }

export async function login(credentials: Credentials, signal?: AbortSignal): Promise<TokenResponse> {
  const data = await request('/auth/login', { method: 'POST', body: credentials, signal });
  if (!isRecord(data) || typeof data.accessToken !== 'string' || !data.accessToken ||
    typeof data.expiresIn !== 'number' || !Number.isFinite(data.expiresIn) || data.expiresIn <= 0 ||
    data.expiresIn > 2_147_483 || data.tokenType !== 'Bearer') invalidResponse();
  return { accessToken: data.accessToken, expiresIn: data.expiresIn, tokenType: data.tokenType };
}

export function parseUser(data: unknown): User {
  if (!isRecord(data) || typeof data.id !== 'string' || typeof data.username !== 'string' ||
    typeof data.fullName !== 'string' || typeof data.email !== 'string' ||
    (data.phone !== null && typeof data.phone !== 'string') ||
    (data.hotelId !== null && typeof data.hotelId !== 'string') ||
    (data.role !== 'CUSTOMER' && data.role !== 'STAFF' && data.role !== 'MANAGER' && data.role !== 'ADMIN') ||
    (data.status !== 'ACTIVE' && data.status !== 'INACTIVE')) invalidResponse();
  return { id: data.id, username: data.username, fullName: data.fullName, email: data.email,
    phone: data.phone, role: data.role, status: data.status, hotelId: data.hotelId };
}

export async function getProfile(token: string, signal?: AbortSignal): Promise<User> {
  return parseUser(await request('/users/me', { token, signal }));
}

export async function updateProfile(input: ProfileUpdate, token: string, signal: AbortSignal): Promise<User> {
  return parseUser(await request('/users/me', { method: 'PATCH', body: input, token, signal }));
}

export async function register(data: Registration, signal?: AbortSignal): Promise<void> {
  const response = await request('/users/register', { method: 'POST', body: data, signal });
  if (typeof response !== 'string') invalidResponse();
}
