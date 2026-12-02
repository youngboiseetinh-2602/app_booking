import { createContext, useContext } from 'react';
import type { Credentials, ProfileUpdate, User } from './api';
import type { Session } from './session';

export type AuthState =
  | { status: 'loading' }
  | { status: 'guest' }
  | { status: 'authenticated'; user: User; session: Session };

export interface AuthContextValue {
  state: AuthState;
  notice: string;
  signIn: (credentials: Credentials, signal: AbortSignal) => Promise<void>;
  signOut: () => void;
  saveProfile: (input: ProfileUpdate, signal: AbortSignal) => Promise<void>;
  dismissNotice: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is required');
  return value;
}
