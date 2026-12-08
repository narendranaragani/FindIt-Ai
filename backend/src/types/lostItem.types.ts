import type { Timestamp } from 'firebase-admin/firestore';
import type { PaginationMeta } from './user.types.js';

export type LostItemStatus = 'OPEN' | 'MATCHED' | 'RECOVERED' | 'CLOSED';

export interface LostItemDocument {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  lastSeenLocation: string;
  lastSeenDate: Timestamp;
  imageUrls: string[];
  status: LostItemStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LostItemResponse {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  lastSeenLocation: string;
  lastSeenDate: string;
  imageUrls: string[];
  status: LostItemStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLostItemInput {
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  lastSeenLocation: string;
  lastSeenDate: Date;
  /** Optional owned Firebase Storage path to analyse with the Vision Agent (best-effort). */
  imagePath?: string;
}

export interface UpdateLostItemInput {
  title?: string;
  description?: string;
  category?: string;
  brand?: string | null;
  color?: string;
  distinctiveFeatures?: string | null;
  lastSeenLocation?: string;
  lastSeenDate?: Date;
}

export interface ListLostItemsQuery {
  page: number;
  limit: number;
  category?: string;
  status?: LostItemStatus;
  userId?: string;
}

export interface PaginatedLostItemsResult {
  items: LostItemDocument[];
  pagination: PaginationMeta;
}
