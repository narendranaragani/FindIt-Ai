import type { Timestamp } from 'firebase-admin/firestore';

export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'FAILED' | 'EXPIRED' | 'LOCKED';

/** A challenge shown to the claimant. Contains no answer data. */
export interface VerificationQuestion {
  id: string;
  prompt: string;
}

/**
 * Stored session. Expected answers are deliberately NOT copied here: they live only in the
 * finder's private report details and are read server-side at grading time.
 */
export interface VerificationDocument {
  id: string;
  matchId: string;
  foundItemId: string;
  claimantId: string;
  reportOwnerId: string;
  questions: VerificationQuestion[];
  status: VerificationStatus;
  attempts: number;
  maxAttempts: number;
  cooldownUntil: Timestamp | null;
  expiresAt: Timestamp;
  verifiedAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface VerificationResponse {
  id: string;
  matchId: string;
  claimantId: string;
  reportOwnerId: string;
  questions: VerificationQuestion[];
  status: VerificationStatus;
  attempts: number;
  maxAttempts: number;
  cooldownUntil: string | null;
  expiresAt: string;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubmittedVerificationAnswer {
  questionId: string;
  answer: string;
}

export interface VerificationSubmissionResult {
  verification: VerificationResponse;
  passed: boolean;
  attemptsRemaining: number;
}
