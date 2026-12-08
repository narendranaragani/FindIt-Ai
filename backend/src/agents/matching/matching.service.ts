import { FoundItemModel } from '../../models/foundItem.model.js';
import { LostItemModel } from '../../models/lostItem.model.js';
import type { AuthenticatedUser } from '../../types/auth.types.js';
import { AppError } from '../../types/errors.js';
import type { FoundItemDocument } from '../../types/foundItem.types.js';
import type { LostItemDocument } from '../../types/lostItem.types.js';
import type { PaginationMeta } from '../../types/user.types.js';
import { AgentLogService } from '../shared/agentLog.service.js';
import {
  DEFAULT_MATCHING_THRESHOLDS,
  evaluateDeterministicMatch,
  isAmbiguousScore,
  MAX_GEMINI_REFINEMENTS_PER_RUN,
  refineWithGemini,
} from './matching.engine.js';
import { MatchModel } from './matching.model.js';
import type {
  ListMatchesQuery,
  MatchCandidateItem,
  MatchDocument,
  MatchResponse,
  MatchStatus,
  RunMatchingInput,
} from './matching.types.js';

export interface PaginatedMatchesResponse {
  matches: MatchResponse[];
  pagination: PaginationMeta;
}

function toMatchResponse(doc: MatchDocument): MatchResponse {
  return {
    id: doc.id,
    lostItemId: doc.lostItemId,
    foundItemId: doc.foundItemId,
    lostOwnerId: doc.lostOwnerId,
    foundReporterId: doc.foundReporterId,
    score: doc.score,
    confidenceLevel: doc.confidenceLevel,
    matchedAttributes: doc.matchedAttributes,
    mismatchedAttributes: doc.mismatchedAttributes,
    explanation: doc.explanation,
    status: doc.status,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
  };
}

const MAX_CANDIDATES = 100;

function lostToCandidate(doc: LostItemDocument): MatchCandidateItem {
  return {
    id: doc.id,
    userId: doc.userId,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    brand: doc.brand,
    color: doc.color,
    distinctiveFeatures: doc.distinctiveFeatures,
    location: doc.lastSeenLocation,
    date: doc.lastSeenDate.toDate(),
  };
}

function foundToCandidate(doc: FoundItemDocument): MatchCandidateItem {
  return {
    id: doc.id,
    userId: doc.userId,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    brand: doc.brand,
    color: doc.color,
    distinctiveFeatures: doc.distinctiveFeatures,
    location: doc.foundLocation,
    date: doc.foundDate.toDate(),
  };
}

function assertParticipantOrAdmin(match: MatchDocument, actor: AuthenticatedUser): void {
  const isParticipant =
    match.lostOwnerId === actor.uid || match.foundReporterId === actor.uid;
  if (!isParticipant && actor.role !== 'ADMIN') {
    throw new AppError(403, 'You do not have permission to access this match', 'FORBIDDEN');
  }
}

type MatchSubject = { kind: 'LOST'; item: LostItemDocument } | { kind: 'FOUND'; item: FoundItemDocument };

/**
 * Intelligent Matching Agent service connecting lost and found item reports.
 */
export class MatchingService {
  /**
   * Scores an OPEN lost item against AVAILABLE found items and stores qualifying matches.
   */
  static async findMatchesForLostItem(
    lostItem: LostItemDocument,
    options?: { allowGemini?: boolean }
  ): Promise<MatchResponse[]> {
    return this.runMatching({ kind: 'LOST', item: lostItem }, options);
  }

  /**
   * Scores an AVAILABLE found item against OPEN lost items and stores qualifying matches.
   */
  static async findMatchesForFoundItem(
    foundItem: FoundItemDocument,
    options?: { allowGemini?: boolean }
  ): Promise<MatchResponse[]> {
    return this.runMatching({ kind: 'FOUND', item: foundItem }, options);
  }

  private static async runMatching(
    subject: MatchSubject,
    options?: { allowGemini?: boolean }
  ): Promise<MatchResponse[]> {
    const startMs = Date.now();
    const action = subject.kind === 'LOST' ? 'MATCH_LOST_ITEM' : 'MATCH_FOUND_ITEM';
    const entityId = subject.item.id;
    await AgentLogService.record({
      agentType: 'MATCHING',
      action,
      status: 'STARTED',
      relatedEntityId: entityId,
    });

    try {
      const eligible =
        subject.kind === 'LOST' ? subject.item.status === 'OPEN' : subject.item.status === 'AVAILABLE';
      if (!eligible) {
        await AgentLogService.record({
          agentType: 'MATCHING',
          action,
          status: 'COMPLETED',
          relatedEntityId: entityId,
          durationMs: Date.now() - startMs,
        });
        return [];
      }

      // Pairs are always (lost, found); users never match against their own reports.
      const pairs: Array<{ lost: LostItemDocument; found: FoundItemDocument }> = [];
      if (subject.kind === 'LOST') {
        const { items } = await FoundItemModel.findAll({ page: 1, limit: MAX_CANDIDATES, status: 'AVAILABLE' });
        for (const found of items) {
          if (found.userId !== subject.item.userId) pairs.push({ lost: subject.item, found });
        }
      } else {
        const { items } = await LostItemModel.findAll({ page: 1, limit: MAX_CANDIDATES, status: 'OPEN' });
        for (const lost of items) {
          if (lost.userId !== subject.item.userId) pairs.push({ lost, found: subject.item });
        }
      }

      // 1. Deterministic scoring for every candidate (works without Gemini).
      const scored = pairs
        .map((pair) => {
          const lostCandidate = lostToCandidate(pair.lost);
          const foundCandidate = foundToCandidate(pair.found);
          return {
            pair,
            lostCandidate,
            foundCandidate,
            evaluation: evaluateDeterministicMatch(lostCandidate, foundCandidate),
          };
        })
        .sort((x, y) => y.evaluation.score - x.evaluation.score);

      // 2. Gemini only for the few best ambiguous candidates; failures fall back silently.
      if (options?.allowGemini !== false) {
        let refined = 0;
        for (const entry of scored) {
          if (refined >= MAX_GEMINI_REFINEMENTS_PER_RUN) break;
          if (!isAmbiguousScore(entry.evaluation.score, DEFAULT_MATCHING_THRESHOLDS)) continue;
          entry.evaluation = await refineWithGemini(
            entry.lostCandidate,
            entry.foundCandidate,
            entry.evaluation
          );
          refined += 1;
        }
      }

      // 3. Persist qualifying matches (deterministic IDs prevent duplicates).
      const stored: MatchDocument[] = [];
      for (const { pair, evaluation } of scored) {
        if (evaluation.score < DEFAULT_MATCHING_THRESHOLDS.minStoreScore) continue;
        stored.push(
          await MatchModel.upsertPendingMatch({
            lostItemId: pair.lost.id,
            foundItemId: pair.found.id,
            lostOwnerId: pair.lost.userId,
            foundReporterId: pair.found.userId,
            score: evaluation.score,
            confidenceLevel: evaluation.confidenceLevel,
            matchedAttributes: evaluation.matchedAttributes,
            mismatchedAttributes: evaluation.mismatchedAttributes,
            explanation: evaluation.explanation,
          })
        );
      }
      stored.sort((a, b) => b.score - a.score);

      await AgentLogService.record({
        agentType: 'MATCHING',
        action,
        status: 'COMPLETED',
        relatedEntityId: entityId,
        durationMs: Date.now() - startMs,
      });

      return stored.map(toMatchResponse);
    } catch (error) {
      await AgentLogService.record({
        agentType: 'MATCHING',
        action,
        status: 'FAILED',
        relatedEntityId: entityId,
        durationMs: Date.now() - startMs,
        errorCode: error instanceof AppError ? error.code : 'MATCHING_FAILED',
      });
      throw error;
    }
  }

  /**
   * Manually triggers matching for an owned or admin-managed lost/found report.
   */
  static async runManualMatching(
    input: RunMatchingInput,
    actor: AuthenticatedUser
  ): Promise<MatchResponse[]> {
    if (input.lostItemId) {
      const lostItem = await LostItemModel.findById(input.lostItemId);
      if (!lostItem) {
        throw new AppError(
          404,
          `Lost item not found with ID: ${input.lostItemId}`,
          'LOST_ITEM_NOT_FOUND'
        );
      }
      if (lostItem.userId !== actor.uid && actor.role !== 'ADMIN') {
        throw new AppError(403, 'You do not have permission to match this report', 'FORBIDDEN');
      }
      return this.findMatchesForLostItem(lostItem);
    }

    const foundItem = await FoundItemModel.findById(input.foundItemId as string);
    if (!foundItem) {
      throw new AppError(
        404,
        `Found item not found with ID: ${input.foundItemId}`,
        'FOUND_ITEM_NOT_FOUND'
      );
    }
    if (foundItem.userId !== actor.uid && actor.role !== 'ADMIN') {
      throw new AppError(403, 'You do not have permission to match this report', 'FORBIDDEN');
    }
    return this.findMatchesForFoundItem(foundItem);
  }

  static async listMatches(
    query: ListMatchesQuery,
    actor: AuthenticatedUser
  ): Promise<PaginatedMatchesResponse> {
    const actorUid = actor.role === 'ADMIN' ? null : actor.uid;
    const result = await MatchModel.findAllForUser(query, actorUid);
    return {
      matches: result.matches.map(toMatchResponse),
      pagination: result.pagination,
    };
  }

  static async getMatchById(matchId: string, actor: AuthenticatedUser): Promise<MatchResponse> {
    const match = await MatchModel.findById(matchId);
    if (!match) {
      throw new AppError(404, `Match not found with ID: ${matchId}`, 'MATCH_NOT_FOUND');
    }
    assertParticipantOrAdmin(match, actor);
    return toMatchResponse(match);
  }

  static async updateMatchStatus(
    matchId: string,
    targetStatus: MatchStatus,
    actor: AuthenticatedUser
  ): Promise<MatchResponse> {
    const match = await MatchModel.findById(matchId);
    if (!match) {
      throw new AppError(404, `Match not found with ID: ${matchId}`, 'MATCH_NOT_FOUND');
    }

    assertParticipantOrAdmin(match, actor);

    if (actor.role !== 'ADMIN') {
      if (targetStatus !== 'REJECTED') {
        throw new AppError(
          403,
          'Only administrators or automated verification/recovery workflows may set this status',
          'FORBIDDEN_STATUS_TRANSITION'
        );
      }
      if (match.status !== 'PENDING') {
        throw new AppError(
          400,
          `Cannot reject a match with current status "${match.status}"`,
          'INVALID_STATE_TRANSITION'
        );
      }
    }

    const allowedFrom: MatchStatus[] =
      actor.role === 'ADMIN' ? ['PENDING', 'VERIFIED', 'REJECTED', 'COMPLETED'] : ['PENDING'];
    const updated = await MatchModel.transitionStatus(matchId, allowedFrom, targetStatus);
    return toMatchResponse(updated);
  }
}
