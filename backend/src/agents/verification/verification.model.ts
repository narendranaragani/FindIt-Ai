import {
  FieldValue,
  Timestamp,
  type DocumentData,
  type DocumentSnapshot,
  type WithFieldValue,
} from 'firebase-admin/firestore';
import { db } from '../../config/firebase.js';
import { toFoundItemDocument } from '../../models/foundItem.model.js';
import { AppError } from '../../types/errors.js';
import type { FoundItemDocument } from '../../types/foundItem.types.js';
import type {
  VerificationDocument,
  VerificationQuestion,
  VerificationStatus,
} from './verification.types.js';

const VERIFICATIONS_COLLECTION = 'verifications';
const MATCHES_COLLECTION = 'matches';
const LOST_ITEMS_COLLECTION = 'lost_items';
const FOUND_ITEMS_COLLECTION = 'found_items';

function toVerificationDocument(snapshot: DocumentSnapshot<DocumentData>): VerificationDocument {
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new AppError(
      404,
      `Verification session not found with ID: ${snapshot.id}`,
      'VERIFICATION_NOT_FOUND'
    );
  }

  return {
    id: snapshot.id,
    matchId: data.matchId as string,
    foundItemId: data.foundItemId as string,
    claimantId: data.claimantId as string,
    reportOwnerId: data.reportOwnerId as string,
    questions: (data.questions as VerificationQuestion[]) ?? [],
    status: data.status as VerificationStatus,
    attempts: typeof data.attempts === 'number' ? data.attempts : 0,
    maxAttempts: typeof data.maxAttempts === 'number' ? data.maxAttempts : 3,
    cooldownUntil: (data.cooldownUntil as Timestamp | null | undefined) ?? null,
    expiresAt: data.expiresAt as Timestamp,
    verifiedAt: (data.verifiedAt as Timestamp | null | undefined) ?? null,
    createdAt: data.createdAt as Timestamp,
    updatedAt: data.updatedAt as Timestamp,
  };
}

export interface StartSessionInput {
  matchId: string;
  foundItemId: string;
  claimantId: string;
  reportOwnerId: string;
  questions: VerificationQuestion[];
  maxAttempts: number;
  expiresAt: Date;
}

export type AttemptOutcome =
  | { kind: 'NOT_FOUND' }
  | { kind: 'FORBIDDEN' }
  | { kind: 'ALREADY_VERIFIED' }
  | { kind: 'EXPIRED' }
  | { kind: 'LOCKED'; until: Date }
  | { kind: 'STALE_MATCH' }
  | { kind: 'NO_DETAILS' }
  | { kind: 'PASSED'; verification: VerificationDocument }
  | { kind: 'FAILED'; verification: VerificationDocument };

export interface AttemptPolicy {
  claimantId: string;
  cooldownMs: number;
  /** Grades the answers against the finder's private details (server-side only). */
  grade: (found: FoundItemDocument, verification: VerificationDocument) => boolean;
}

/**
 * Firestore data access model for the `verifications` collection.
 * One session document exists per match (document ID === matchId), which makes
 * concurrent "start" requests idempotent and prevents resetting attempt counters.
 */
export class VerificationModel {
  private static collection() {
    return db.collection(VERIFICATIONS_COLLECTION);
  }

  static async findById(verificationId: string): Promise<VerificationDocument | null> {
    const snapshot = await this.collection().doc(verificationId).get();
    return snapshot.exists ? toVerificationDocument(snapshot) : null;
  }

  /**
   * Atomically returns the live session for the match or creates a fresh one when none exists
   * or the previous one has expired (and is not under an active cooldown).
   */
  static async startOrResume(
    input: StartSessionInput
  ): Promise<{ session: VerificationDocument; created: boolean }> {
    const ref = this.collection().doc(input.matchId);

    const created = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists) {
        const existing = toVerificationDocument(snap);
        const now = Date.now();
        const coolingDown = existing.cooldownUntil && existing.cooldownUntil.toMillis() > now;
        const live = existing.expiresAt.toMillis() > now;
        if (existing.status === 'VERIFIED' || coolingDown || (live && existing.status !== 'EXPIRED')) {
          return false;
        }
      }

      const record: WithFieldValue<VerificationDocument> = {
        id: input.matchId,
        matchId: input.matchId,
        foundItemId: input.foundItemId,
        claimantId: input.claimantId,
        reportOwnerId: input.reportOwnerId,
        questions: input.questions,
        status: 'PENDING',
        attempts: 0,
        maxAttempts: input.maxAttempts,
        cooldownUntil: null,
        expiresAt: Timestamp.fromDate(input.expiresAt),
        verifiedAt: null,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      tx.set(ref, record);
      return true;
    });

    return { session: toVerificationDocument(await ref.get()), created };
  }

  /**
   * Evaluates one answer attempt atomically: increments the attempt counter, applies lockout
   * and, on success, moves the match to VERIFIED and reserves both reports in the same transaction.
   */
  static async submitAttempt(
    verificationId: string,
    policy: AttemptPolicy
  ): Promise<AttemptOutcome> {
    const verificationRef = this.collection().doc(verificationId);

    return db.runTransaction(async (tx): Promise<AttemptOutcome> => {
      const verSnap = await tx.get(verificationRef);
      if (!verSnap.exists) return { kind: 'NOT_FOUND' };
      const verification = toVerificationDocument(verSnap);

      if (verification.claimantId !== policy.claimantId) return { kind: 'FORBIDDEN' };
      if (verification.status === 'VERIFIED') return { kind: 'ALREADY_VERIFIED' };

      const now = Date.now();
      if (verification.status === 'EXPIRED' || verification.expiresAt.toMillis() <= now) {
        if (verification.status !== 'EXPIRED') {
          tx.update(verificationRef, { status: 'EXPIRED', updatedAt: FieldValue.serverTimestamp() });
        }
        return { kind: 'EXPIRED' };
      }
      if (verification.cooldownUntil && verification.cooldownUntil.toMillis() > now) {
        return { kind: 'LOCKED', until: verification.cooldownUntil.toDate() };
      }

      const matchRef = db.collection(MATCHES_COLLECTION).doc(verification.matchId);
      const foundRef = db.collection(FOUND_ITEMS_COLLECTION).doc(verification.foundItemId);
      const [matchSnap, foundSnap] = await Promise.all([tx.get(matchRef), tx.get(foundRef)]);
      if (!matchSnap.exists || !foundSnap.exists) return { kind: 'NOT_FOUND' };

      const lostRef = db.collection(LOST_ITEMS_COLLECTION).doc(matchSnap.data()!.lostItemId as string);
      const lostSnap = await tx.get(lostRef);
      const found = toFoundItemDocument(foundSnap);

      if (
        matchSnap.data()!.status !== 'PENDING' ||
        !lostSnap.exists ||
        lostSnap.data()!.status !== 'OPEN' ||
        found.status !== 'AVAILABLE'
      ) {
        return { kind: 'STALE_MATCH' };
      }
      if (found.privateDetails.length === 0) return { kind: 'NO_DETAILS' };

      const attempts = verification.attempts + 1;
      if (policy.grade(found, verification)) {
        tx.update(verificationRef, {
          attempts,
          status: 'VERIFIED',
          cooldownUntil: null,
          verifiedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.update(matchRef, { status: 'VERIFIED', updatedAt: FieldValue.serverTimestamp() });
        tx.update(lostRef, { status: 'MATCHED', updatedAt: FieldValue.serverTimestamp() });
        tx.update(foundRef, { status: 'CLAIMED', updatedAt: FieldValue.serverTimestamp() });
        return {
          kind: 'PASSED',
          verification: { ...verification, attempts, status: 'VERIFIED' },
        };
      }

      const locked = attempts >= verification.maxAttempts;
      const cooldownUntil = locked ? Timestamp.fromMillis(now + policy.cooldownMs) : null;
      tx.update(verificationRef, {
        attempts,
        status: locked ? 'LOCKED' : 'PENDING',
        cooldownUntil,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return {
        kind: 'FAILED',
        verification: {
          ...verification,
          attempts,
          status: locked ? 'LOCKED' : 'PENDING',
          cooldownUntil,
        },
      };
    });
  }
}
