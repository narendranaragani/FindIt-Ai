import {
  FieldValue,
  GrpcStatus,
  type DocumentData,
  type DocumentSnapshot,
  type Timestamp,
  type WithFieldValue,
} from 'firebase-admin/firestore';
import { db } from '../../config/firebase.js';
import { AppError } from '../../types/errors.js';
import type {
  ListMatchesQuery,
  MatchConfidenceLevel,
  MatchDocument,
  MatchStatus,
  PaginatedMatchesResult,
} from './matching.types.js';

const MATCHES_COLLECTION = 'matches';

function isFirestoreAlreadyExists(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  const code = (error as { code: unknown }).code;
  return code === GrpcStatus.ALREADY_EXISTS || code === 'already-exists';
}

function toMatchDocument(snapshot: DocumentSnapshot<DocumentData>): MatchDocument {
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new AppError(404, `Match not found with ID: ${snapshot.id}`, 'MATCH_NOT_FOUND');
  }

  return {
    id: snapshot.id,
    lostItemId: data.lostItemId as string,
    foundItemId: data.foundItemId as string,
    lostOwnerId: data.lostOwnerId as string,
    foundReporterId: data.foundReporterId as string,
    score: data.score as number,
    confidenceLevel: data.confidenceLevel as MatchConfidenceLevel,
    matchedAttributes: Array.isArray(data.matchedAttributes)
      ? (data.matchedAttributes as string[])
      : [],
    mismatchedAttributes: Array.isArray(data.mismatchedAttributes)
      ? (data.mismatchedAttributes as string[])
      : [],
    explanation: data.explanation as string,
    status: data.status as MatchStatus,
    createdAt: data.createdAt as Timestamp,
    updatedAt: data.updatedAt as Timestamp,
  };
}

export interface UpsertMatchInput {
  lostItemId: string;
  foundItemId: string;
  lostOwnerId: string;
  foundReporterId: string;
  score: number;
  confidenceLevel: MatchConfidenceLevel;
  matchedAttributes: string[];
  mismatchedAttributes: string[];
  explanation: string;
}

/**
 * Firestore data access model for the `matches` collection.
 */
export class MatchModel {
  private static collection() {
    return db.collection(MATCHES_COLLECTION);
  }

  static buildMatchId(lostItemId: string, foundItemId: string): string {
    return `${lostItemId}__${foundItemId}`;
  }

  /**
   * Creates a match record using deterministic pair ID `<lostItemId>__<foundItemId>` to prevent duplicates.
   * If a PENDING match already exists for the pair, refreshes its score and explanation without duplicating.
   */
  static async upsertPendingMatch(input: UpsertMatchInput): Promise<MatchDocument> {
    const matchId = this.buildMatchId(input.lostItemId, input.foundItemId);
    const docRef = this.collection().doc(matchId);

    const existing = await docRef.get();
    if (!existing.exists) {
      const record: WithFieldValue<MatchDocument> = {
        id: matchId,
        lostItemId: input.lostItemId,
        foundItemId: input.foundItemId,
        lostOwnerId: input.lostOwnerId,
        foundReporterId: input.foundReporterId,
        score: input.score,
        confidenceLevel: input.confidenceLevel,
        matchedAttributes: input.matchedAttributes,
        mismatchedAttributes: input.mismatchedAttributes,
        explanation: input.explanation,
        status: 'PENDING',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      try {
        await docRef.create(record);
      } catch (error) {
        // A concurrent run created the same pair first; that record is the single source of truth.
        if (!isFirestoreAlreadyExists(error)) throw error;
      }
    } else {
      const current = toMatchDocument(existing);
      if (current.status === 'PENDING') {
        await docRef.update({
          score: input.score,
          confidenceLevel: input.confidenceLevel,
          matchedAttributes: input.matchedAttributes,
          mismatchedAttributes: input.mismatchedAttributes,
          explanation: input.explanation,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    }

    const updated = await docRef.get();
    return toMatchDocument(updated);
  }

  static async findById(matchId: string): Promise<MatchDocument | null> {
    const snapshot = await this.collection().doc(matchId).get();
    if (!snapshot.exists) {
      return null;
    }
    return toMatchDocument(snapshot);
  }

  static async findAllForUser(
    query: ListMatchesQuery,
    actorUid: string | null
  ): Promise<PaginatedMatchesResult> {
    const { page, limit, status, confidenceLevel } = query;
    const offset = (page - 1) * limit;

    let matches: MatchDocument[];

    if (actorUid === null) {
      // Admin: query all (or by single status/confidenceLevel filter)
      const firestoreQuery = status
        ? this.collection().where('status', '==', status)
        : confidenceLevel
          ? this.collection().where('confidenceLevel', '==', confidenceLevel)
          : this.collection().orderBy('createdAt', 'desc');
      const snapshot = await firestoreQuery.get();
      matches = snapshot.docs.map((doc) => toMatchDocument(doc));
    } else {
      // Participant: query lostOwnerId and foundReporterId separately and merge uniquely
      const [lostSnap, foundSnap] = await Promise.all([
        this.collection().where('lostOwnerId', '==', actorUid).get(),
        this.collection().where('foundReporterId', '==', actorUid).get(),
      ]);

      const byId = new Map<string, MatchDocument>();
      for (const doc of lostSnap.docs) {
        byId.set(doc.id, toMatchDocument(doc));
      }
      for (const doc of foundSnap.docs) {
        byId.set(doc.id, toMatchDocument(doc));
      }
      matches = Array.from(byId.values());
    }

    if (status) {
      matches = matches.filter((m) => m.status === status);
    }
    if (confidenceLevel) {
      matches = matches.filter((m) => m.confidenceLevel === confidenceLevel);
    }

    matches.sort((a, b) => b.score - a.score || b.createdAt.toMillis() - a.createdAt.toMillis());

    const total = matches.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
      matches: matches.slice(offset, offset + limit),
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
   * Atomically moves a match to `status` only if its current status is one of `allowedFrom`.
   */
  static async transitionStatus(
    matchId: string,
    allowedFrom: MatchStatus[],
    status: MatchStatus
  ): Promise<MatchDocument> {
    const docRef = this.collection().doc(matchId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) {
        throw new AppError(404, `Match not found with ID: ${matchId}`, 'MATCH_NOT_FOUND');
      }
      const current = toMatchDocument(snap);
      if (!allowedFrom.includes(current.status)) {
        throw new AppError(
          400,
          `Cannot change match status from "${current.status}" to "${status}"`,
          'INVALID_STATE_TRANSITION'
        );
      }
      tx.update(docRef, { status, updatedAt: FieldValue.serverTimestamp() });
    });

    return toMatchDocument(await docRef.get());
  }
}
