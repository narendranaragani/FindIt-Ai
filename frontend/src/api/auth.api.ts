import { request } from './client';
import type { User } from '../types/api';

export const authApi = {
  register: (input: { fullName: string; email: string; password: string }) =>
    request<{ user: User }>({ method: 'POST', url: '/auth/register', data: input }).then((d) => d.user),
  /** Uses the Firebase ID token attached by the client interceptor. */
  login: () => request<{ user: User }>({ method: 'POST', url: '/auth/login' }).then((d) => d.user),
  logout: () => request<unknown>({ method: 'POST', url: '/auth/logout' }),
  me: () => request<{ user: User }>({ method: 'GET', url: '/auth/me' }).then((d) => d.user),
};
