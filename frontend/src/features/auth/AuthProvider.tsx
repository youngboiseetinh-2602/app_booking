import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError, invalidResponse } from '../../lib/api';
import { getProfile, login, updateProfile } from './api';
import type { Credentials, ProfileUpdate } from './api';
import { AuthContext } from './auth-context';
import type { AuthState } from './auth-context';
import { readSession, saveSession } from './session';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [initialSession] = useState(readSession);
  const [state, setState] = useState<AuthState>(initialSession ? { status: 'loading' } : { status: 'guest' });
  const [notice, setNotice] = useState('');
  const revision = useRef(0);

  useEffect(() => {
    if (!initialSession) return;
    const controller = new AbortController();
    const current = revision.current;
    getProfile(initialSession.token, controller.signal).then(user => {
      if (controller.signal.aborted || revision.current !== current) return;
      if (user.status !== 'ACTIVE' || initialSession.expiresAt <= Date.now()) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn.');
      setState({ status: 'authenticated', user, session: initialSession });
    }).catch(error => {
      if (controller.signal.aborted || revision.current !== current) return;
      saveSession(null);
      setState({ status: 'guest' });
      setNotice(error instanceof ApiError && error.status === 401
        ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
        : 'Không thể khôi phục phiên. Vui lòng đăng nhập lại.');
    });
    return () => controller.abort();
  }, [initialSession]);

  useEffect(() => {
    if (state.status !== 'authenticated') return;
    const { session } = state;
    function expire() {
      revision.current++;
      saveSession(null);
      setState({ status: 'guest' });
      setNotice('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }
    function unauthorized(event: Event) {
      if (event instanceof CustomEvent && event.detail === session.token) expire();
    }
    function checkExpiry() { if (Date.now() >= session.expiresAt) expire(); }
    const timeout = window.setTimeout(expire, Math.max(0, session.expiresAt - Date.now()));
    window.addEventListener('session:unauthorized', unauthorized);
    window.addEventListener('focus', checkExpiry);
    document.addEventListener('visibilitychange', checkExpiry);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('session:unauthorized', unauthorized);
      window.removeEventListener('focus', checkExpiry);
      document.removeEventListener('visibilitychange', checkExpiry);
    };
  }, [state]);

  async function signIn(credentials: Credentials, signal: AbortSignal): Promise<void> {
    const current = ++revision.current;
    const token = await login(credentials, signal);
    const expiresAt = Date.now() + token.expiresIn * 1000;
    const user = await getProfile(token.accessToken, signal);
    signal.throwIfAborted();
    if (current !== revision.current) throw new DOMException('Session changed', 'AbortError');
    if (user.status !== 'ACTIVE') throw new ApiError(401, 'Tài khoản hiện không hoạt động.');
    if (expiresAt <= Date.now()) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng thử lại.');
    const session = { token: token.accessToken, expiresAt };
    saveSession(session);
    setState({ status: 'authenticated', user, session });
    setNotice('');
  }

  function signOut(): void {
    revision.current++;
    saveSession(null);
    setState({ status: 'guest' });
    setNotice('Bạn đã đăng xuất. Hẹn gặp lại!');
  }

  async function saveProfile(input: ProfileUpdate, signal: AbortSignal): Promise<void> {
    if (state.status !== 'authenticated') throw new ApiError(401, 'Vui lòng đăng nhập để cập nhật hồ sơ.');
    const current = revision.current;
    const { session, user: previousUser } = state;
    const user = await updateProfile(input, session.token, signal);
    signal.throwIfAborted();
    if (current !== revision.current || Date.now() >= session.expiresAt) throw new DOMException('Session changed', 'AbortError');
    if (user.id !== previousUser.id || user.status !== 'ACTIVE') invalidResponse();
    setState(previous => previous.status === 'authenticated' && previous.session.token === session.token
      ? { ...previous, user } : previous);
  }

  return <AuthContext.Provider value={{ state, notice, signIn, signOut, saveProfile, dismissNotice: () => setNotice('') }}>{children}</AuthContext.Provider>;
}
