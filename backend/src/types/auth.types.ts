import type { UserRole, UserStatus } from './user.types.js';

export interface AuthenticatedUser {
  uid: string;
  fullName: string;
  email: string;
  role: UserRole;
  profileImageUrl: string | null;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  profileImageUrl: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}
