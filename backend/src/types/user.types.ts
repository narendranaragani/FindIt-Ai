import type { Timestamp } from 'firebase-admin/firestore';

export type UserRole = 'USER' | 'ADMIN';

export type UserStatus = 'ACTIVE' | 'DISABLED';

export interface UserDocument {
  uid: string;
  fullName: string;
  email: string;
  role: UserRole;
  profileImageUrl: string | null;
  status: UserStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CreateUserInput {
  fullName: string;
  email: string;
  profileImageUrl?: string | null;
}

export interface UpdateUserProfileInput {
  fullName?: string;
  profileImageUrl?: string | null;
}

export interface ListUsersQuery {
  page: number;
  limit: number;
  role?: UserRole;
  status?: UserStatus;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedUsersResult {
  users: UserDocument[];
  pagination: PaginationMeta;
}
