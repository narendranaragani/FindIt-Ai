import {
  FieldValue,
  GrpcStatus,
  Timestamp,
  type DocumentData,
  type DocumentSnapshot,
  type WithFieldValue,
} from 'firebase-admin/firestore';
import { db } from '../../config/firebase.js';
import { AppError } from '../../types/errors.js';
import type {
  ListRecoveriesQuery,
  PaginatedRecoveriesResult,
  RecoveryDocument,
  RecoveryStatus,
} from './recovery.types.js';

const RECOVERIES_COLLECTION = 'recoveries';
const MATCHES_COLLECTION = 'matches';
const LOST_ITEMS_COLLECTION = 'lost_items';
const FOUND_ITEMS_COLLECTION = 'found_items';

function isFirestoreAlreadyExists(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  const code = (error as { code: unknown }).code;
  return code === GrpcStatus.ALREADY_EXISTS || code === 'already-exists';
}

function toRecoveryDocument(snapshot: DocumentSnapshot<DocumentData>): RecoveryDocument {
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new AppError(404, `Recovery not found with ID: ${snapshot.id}`, 'RECOVERY_NOT_FOUND');
  }

  return {
    id: snapshot.id,
    matchId: data.matchId as string,
    lostItemId: data.lostItemId as string,
    foundItemId: data.foundItemId as string,
    claimantId: data.claimantId as string,
    finderId: data.finderId as string,
    proposedLocation: (data.proposedLocation as string | null | undefined) ?? null,
    proposedDateTime: (data.proposedDateTime as Timestamp | null | undefined) ?? null,
    proposedBy: (data.proposedBy as string | null | undefined) ?? null,
    status: data.status as RecoveryStatus,
    claimantConfirmed: Boolean(data.claimantConfirmed),
    finderConfirmed: Boolean(data.finderConfirmed),
    createdAt: data.createdAt as Timestamp,
    updatedAt: data.updatedAt as Timestamp,
    completedAt: (data.completedAt as Timestamp | null | undefined) ?? null,
  };
}

export interface CreateRecoveryInput {
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  claimantId: string;
  finderId: string;
}

/**
 * Firestore data access model for the `recoveries` collection.
 */
export class RecoveryModel {
  private static collection() {
    return db.collection(RECOVERIES_COLLECTION);
  }

  /**
   * Creates a recovery record keyed by `matchId` to prevent duplicates atomically.
   */
  static async create(input: CreateRecoveryInput): Promise<RecoveryDocument> {
    const docRef = this.collection().doc(input.matchId);
    const record: WithFieldValue<RecoveryDocument> = {
      id: input.matchId,
      matchId: input.matchId,
      lostItemId: input.lostItemId,
      foundItemId: input.foundItemId,
      claimantId: input.claimantId,
      finderId: input.finderId,
      proposedLocation: null,
      proposedDateTime: null,
      proposedBy: null,
      status: 'INITIATED',
      claimantConfirmed: false,
      finderConfirmed: false,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      completedAt: null,
    };

    try {
      await docRef.create(record);
    } catch (error) {
      if (isFirestoreAlreadyExists(error)) {
        throw new AppError(
          409,
          `Recovery workflow already exists for match "${input.matchId}"`,
          'RECOVERY_ALREADY_EXISTS'
        );
      }
      throw error;
    }

    const created = await docRef.get();
    return toRecoveryDocument(created);
  }

  static async findById(recoveryId: string): Promise<RecoveryDocument | null> {
    const snapshot = await this.collection().doc(recoveryId).get();
    if (!snapshot.exists) {
      return null;
    }
    return toRecoveryDocument(snapshot);
  }

  static async findAllForUser(
    query: ListRecoveriesQuery,
    actorUid: string | null
  ): Promise<PaginatedRecoveriesResult> {
    const { page, limit, status } = query;
    const offset = (page - 1) * limit;

    let recoveries: RecoveryDocument[];

    if (actorUid === null) {
      const firestoreQuery = status
        ? this.collection().where('status', '==', status)
        : this.collection().orderBy('createdAt', 'desc');
      const snapshot = await firestoreQuery.get();
      recoveries = snapshot.docs.map((doc) => toRecoveryDocument(doc));
    } else {
      const [claimantSnap, finderSnap] = await Promise.all([
        this.collection().where('claimantId', '==', actorUid).get(),
        this.collection().where('finderId', '==', actorUid).get(),
      ]);

      const byId = new Map<string, RecoveryDocument>();
      for (const doc of claimantSnap.docs) {
        byId.set(doc.id, toRecoveryDocument(doc));
      }
      for (const doc of finderSnap.docs) {
        byId.set(doc.id, toRecoveryDocument(doc));
      }
      recoveries = Array.from(byId.values());
    }

    if (status) {
      recoveries = recoveries.filter((r) => r.status === status);
    }

    recoveries.sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());

    const total = recoveries.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
      recoveries: recoveries.slice(offset, offset + limit),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && total > 0,
      },
    };
  }

  /**
   * Applies a state transition atomically. `decide` receives the current document (inside the
   * transaction), validates the transition and returns the fields to write plus an optional
   * side effect on the match and both reports. If it throws, nothing is written.
   */
  static async applyTransition(
    recoveryId: string,
    decide: (current: RecoveryDocument) => RecoveryTransition
  ): Promise<RecoveryDocument> {
    const recoveryRef = this.collection().doc(recoveryId);

    await db.runTransaction(async (tx) => {
      const recSnap = await tx.get(recoveryRef);
      if (!recSnap.exists) {
        throw new AppError(404, `Recovery not found with ID: ${recoveryId}`, 'RECOVERY_NOT_FOUND');
      }
      const current = toRecoveryDocument(recSnap);
      const transition = decide(current);

      const matchRef = db.collection(MATCHES_COLLECTION).doc(current.matchId);
      const lostItemRef = db.collection(LOST_ITEMS_COLLECTION).doc(current.lostItemId);
      const foundItemRef = db.collection(FOUND_ITEMS_COLLECTION).doc(current.foundItemId);

      if (transition.effect) {
        // All reads happen before any write.
        const [matchSnap, lostSnap, foundSnap] = await Promise.all([
          tx.get(matchRef),
          tx.get(lostItemRef),
          tx.get(foundItemRef),
        ]);
        if (!matchSnap.exists || !lostSnap.exists || !foundSnap.exists) {
          throw new AppError(
            404,
            'Related match or item records could not be found',
            'NOT_FOUND'
          );
        }
      }

      const fields: Record<string, unknown> = { ...transition.fields, updatedAt: FieldValue.serverTimestamp() };
      if (transition.fields.proposedDateTime) {
        fields.proposedDateTime = Timestamp.fromDate(transition.fields.proposedDateTime);
      }
      if (transition.effect === 'COMPLETE') {
        fields.completedAt = FieldValue.serverTimestamp();
      }
      tx.update(recoveryRef, fields);

      if (transition.effect === 'COMPLETE') {
        tx.update(matchRef, { status: 'COMPLETED', updatedAt: FieldValue.serverTimestamp() });
        tx.update(lostItemRef, { status: 'RECOVERED', updatedAt: FieldValue.serverTimestamp() });
        tx.update(foundItemRef, { status: 'RETURNED', updatedAt: FieldValue.serverTimestamp() });
      } else if (transition.effect === 'CANCEL') {
        // Release both reports so they can be matched again.
        tx.update(matchRef, { status: 'REJECTED', updatedAt: FieldValue.serverTimestamp() });
        tx.update(lostItemRef, { status: 'OPEN', updatedAt: FieldValue.serverTimestamp() });
        tx.update(foundItemRef, { status: 'AVAILABLE', updatedAt: FieldValue.serverTimestamp() });
      }
    });

    return toRecoveryDocument(await recoveryRef.get());
  }
}

export interface RecoveryTransition {
  fields: {
    status: RecoveryStatus;
    proposedLocation?: string;
    proposedDateTime?: Date;
    proposedBy?: string;
    claimantConfirmed?: boolean;
    finderConfirmed?: boolean;
  };
  /** COMPLETE: match COMPLETED, lost RECOVERED, found RETURNED. CANCEL: release the reports. */
  effect?: 'COMPLETE' | 'CANCEL';
}
