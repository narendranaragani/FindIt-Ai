import type { Timestamp } from 'firebase-admin/firestore';
import type { PaginationMeta } from './user.types.js';

export type FoundItemStatus = 'AVAILABLE' | 'CLAIMED' | 'RETURNED' | 'CLOSED';

/**
 * Finder-supplied detail known only to the finder, used by the Verification Agent.
 * Never included in any API response.
 */
export interface FoundItemPrivateDetail {
  id: string;
  question: string;
  answer: string;
}

export interface FoundItemPrivateDetailInput {
  question: string;
  answer: string;
}

export interface FoundItemDocument {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  foundLocation: string;
  foundDate: Timestamp;
  imageUrls: string[];
  /** Private; server-side only. */
  privateDetails: FoundItemPrivateDetail[];
  status: FoundItemStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FoundItemResponse {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  foundLocation: string;
  foundDate: string;
  imageUrls: string[];
  status: FoundItemStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFoundItemInput {
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  foundLocation: string;
  foundDate: Date;
  privateDetails?: FoundItemPrivateDetailInput[];
  /** Optional owned Firebase Storage path to analyse with the Vision Agent (best-effort). */
  imagePath?: string;
}

export interface UpdateFoundItemInput {
  title?: string;
  description?: string;
  category?: string;
  brand?: string | null;
  color?: string;
  distinctiveFeatures?: string | null;
  foundLocation?: string;
  foundDate?: Date;
  privateDetails?: FoundItemPrivateDetailInput[];
}

export interface ListFoundItemsQuery {
  page: number;
  limit: number;
  category?: string;
  status?: FoundItemStatus;
  userId?: string;
}

export interface PaginatedFoundItemsResult {
  items: FoundItemDocument[];
  pagination: PaginationMeta;
}
