import type { Timestamp } from 'firebase-admin/firestore';
import type { PaginationMeta } from '../../types/user.types.js';

export type RecoveryStatus =
  | 'INITIATED'
  | 'PROPOSED'
  | 'ACCEPTED'
  | 'HANDED_OVER'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'DISPUTED';

export type RecoveryRespondAction = 'ACCEPT' | 'COUNTER' | 'CANCEL' | 'DISPUTE';

export interface RecoveryDocument {
  id: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  claimantId: string;
  finderId: string;
  proposedLocation: string | null;
  proposedDateTime: Timestamp | null;
  proposedBy: string | null;
  status: RecoveryStatus;
  claimantConfirmed: boolean;
  finderConfirmed: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  completedAt: Timestamp | null;
}

export interface RecoveryResponse {
  id: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  claimantId: string;
  finderId: string;
  proposedLocation: string | null;
  proposedDateTime: string | null;
  proposedBy: string | null;
  status: RecoveryStatus;
  claimantConfirmed: boolean;
  finderConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface ProposeHandoverInput {
  proposedLocation: string;
  proposedDateTime: Date;
}

export interface RespondHandoverInput {
  action: RecoveryRespondAction;
  proposedLocation?: string;
  proposedDateTime?: Date;
}

export interface ListRecoveriesQuery {
  page: number;
  limit: number;
  status?: RecoveryStatus;
}

export interface PaginatedRecoveriesResult {
  recoveries: RecoveryDocument[];
  pagination: PaginationMeta;
}
