import { isRecord } from '../../lib/api';

export interface Session { token: string; expiresAt: number }
const key = 'la-stay:session';

export function saveSession(session: Session | null): void {
  try {
    if (session) sessionStorage.setItem(key, JSON.stringify(session));
    else sessionStorage.removeItem(key);
  } catch { /* A memory-only session still works when storage is disabled. */ }
}

export function readSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (isRecord(data) && typeof data.token === 'string' && data.token &&
      typeof data.expiresAt === 'number' && Number.isFinite(data.expiresAt) &&
      data.expiresAt > Date.now() && data.expiresAt - Date.now() <= 2_147_483_647) {
      return { token: data.token, expiresAt: data.expiresAt };
    }
    saveSession(null);
  } catch { saveSession(null); }
  return null;
}
