import { request } from './client';
import type { PaginatedBy, User, UserRole, UserStatus } from '../types/api';

export interface UserFilters {
  page?: number;
  limit?: number;
  role?: UserRole;
  status?: UserStatus;
}

export const usersApi = {
  updateMe: (input: { fullName?: string; profileImageUrl?: string | null }) =>
    request<{ user: User }>({ method: 'PATCH', url: '/users/me', data: input }).then((d) => d.user),
  list: (params: UserFilters) =>
    request<PaginatedBy<'users', User>>({ method: 'GET', url: '/users', params }),
  get: (uid: string) =>
    request<{ user: User }>({ method: 'GET', url: `/users/${encodeURIComponent(uid)}` }).then((d) => d.user),
  setStatus: (uid: string, status: UserStatus) =>
    request<{ user: User }>({ method: 'PATCH', url: `/users/${encodeURIComponent(uid)}/status`, data: { status } }).then(
      (d) => d.user
    ),
};
