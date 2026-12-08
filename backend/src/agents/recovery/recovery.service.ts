import type { AuthenticatedUser } from '../../types/auth.types.js';
import { AppError } from '../../types/errors.js';
import type { PaginationMeta } from '../../types/user.types.js';
import { MatchModel } from '../matching/matching.model.js';
import { AgentLogService } from '../shared/agentLog.service.js';
import { RecoveryModel } from './recovery.model.js';
import type {
  ListRecoveriesQuery,
  ProposeHandoverInput,
  RecoveryDocument,
  RecoveryResponse,
  RecoveryStatus,
  RespondHandoverInput,
} from './recovery.types.js';

export interface PaginatedRecoveriesResponse {
  recoveries: RecoveryResponse[];
  pagination: PaginationMeta;
}

function toRecoveryResponse(doc: RecoveryDocument): RecoveryResponse {
  return {
    id: doc.id,
    matchId: doc.matchId,
    lostItemId: doc.lostItemId,
    foundItemId: doc.foundItemId,
    claimantId: doc.claimantId,
    finderId: doc.finderId,
    proposedLocation: doc.proposedLocation,
    proposedDateTime: doc.proposedDateTime ? doc.proposedDateTime.toDate().toISOString() : null,
    proposedBy: doc.proposedBy,
    status: doc.status,
    claimantConfirmed: doc.claimantConfirmed,
    finderConfirmed: doc.finderConfirmed,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
    completedAt: doc.completedAt ? doc.completedAt.toDate().toISOString() : null,
  };
}

function assertParticipant(recovery: RecoveryDocument, actor: AuthenticatedUser): void {
  if (recovery.claimantId !== actor.uid && recovery.finderId !== actor.uid) {
    throw new AppError(
      403,
      'Only the verified claimant or finder can perform this recovery action',
      'FORBIDDEN'
    );
  }
}

function assertParticipantOrAdmin(recovery: RecoveryDocument, actor: AuthenticatedUser): void {
  const isParticipant = recovery.claimantId === actor.uid || recovery.finderId === actor.uid;
  if (!isParticipant && actor.role !== 'ADMIN') {
    throw new AppError(403, 'You do not have permission to access this recovery', 'FORBIDDEN');
  }
}

const TERMINAL_STATUSES: RecoveryStatus[] = ['COMPLETED', 'CANCELLED', 'DISPUTED'];

function invalidTransition(message: string): AppError {
  return new AppError(400, message, 'INVALID_STATE_TRANSITION');
}

/**
 * Recovery Agent service coordinating verified item handovers and mutual confirmation.
 * Every state change is validated against the current stored state inside a Firestore
 * transaction, so concurrent or repeated requests cannot skip steps.
 */
export class RecoveryService {
  /**
   * Starts a recovery workflow for a VERIFIED match. Only the two match participants may do so.
   */
  static async startRecovery(matchId: string, actor: AuthenticatedUser): Promise<RecoveryResponse> {
    return AgentLogService.track('RECOVERY', 'START_RECOVERY', matchId, async () => {
      const match = await MatchModel.findById(matchId);
      if (!match) {
        throw new AppError(404, `Match not found with ID: ${matchId}`, 'MATCH_NOT_FOUND');
      }

      if (match.lostOwnerId !== actor.uid && match.foundReporterId !== actor.uid) {
        throw new AppError(
          403,
          'Only the participants of a verified match can initiate recovery',
          'FORBIDDEN'
        );
      }

      if (match.status !== 'VERIFIED') {
        throw new AppError(
          400,
          `Recovery can only be started after verification succeeds (match status: ${match.status})`,
          'MATCH_NOT_VERIFIED'
        );
      }

      // Keyed by matchId, so a second start fails with 409 (RECOVERY_ALREADY_EXISTS).
      const created = await RecoveryModel.create({
        matchId: match.id,
        lostItemId: match.lostItemId,
        foundItemId: match.foundItemId,
        claimantId: match.lostOwnerId,
        finderId: match.foundReporterId,
      });
      return toRecoveryResponse(created);
    });
  }

  /**
   * Proposes a handover location and time (before or instead of an accepted plan).
   */
  static async proposeHandover(
    recoveryId: string,
    input: ProposeHandoverInput,
    actor: AuthenticatedUser
  ): Promise<RecoveryResponse> {
    const updated = await RecoveryModel.applyTransition(recoveryId, (recovery) => {
      assertParticipant(recovery, actor);
      if (!['INITIATED', 'PROPOSED', 'ACCEPTED'].includes(recovery.status)) {
        throw invalidTransition(`Cannot propose handover when recovery status is "${recovery.status}"`);
      }
      return {
        fields: {
          status: 'PROPOSED',
          proposedLocation: input.proposedLocation,
          proposedDateTime: input.proposedDateTime,
          proposedBy: actor.uid,
        },
      };
    });
    return toRecoveryResponse(updated);
  }

  /**
   * Responds to a handover proposal (ACCEPT, COUNTER) or ends/escalates the workflow (CANCEL, DISPUTE).
   */
  static async respondHandover(
    recoveryId: string,
    input: RespondHandoverInput,
    actor: AuthenticatedUser
  ): Promise<RecoveryResponse> {
    const updated = await RecoveryModel.applyTransition(recoveryId, (recovery) => {
      assertParticipant(recovery, actor);
      if (TERMINAL_STATUSES.includes(recovery.status)) {
        throw invalidTransition(
          `Cannot respond to recovery with terminal status "${recovery.status}"`
        );
      }

      switch (input.action) {
        case 'ACCEPT':
          if (recovery.status !== 'PROPOSED') {
            throw invalidTransition(
              `Cannot accept handover unless status is "PROPOSED" (current: ${recovery.status})`
            );
          }
          if (recovery.proposedBy === actor.uid) {
            throw new AppError(
              400,
              'You cannot accept your own handover proposal; the other participant must accept it',
              'CANNOT_ACCEPT_OWN_PROPOSAL'
            );
          }
          return { fields: { status: 'ACCEPTED' } };

        case 'COUNTER':
          if (recovery.status !== 'PROPOSED') {
            throw invalidTransition(
              `Cannot counter-propose when status is "${recovery.status}"`
            );
          }
          if (recovery.proposedBy === actor.uid) {
            throw new AppError(
              400,
              'You cannot counter your own proposal; wait for the other participant to respond',
              'CANNOT_RESPOND_TO_OWN_PROPOSAL'
            );
          }
          return {
            fields: {
              status: 'PROPOSED',
              proposedLocation: input.proposedLocation as string,
              proposedDateTime: input.proposedDateTime as Date,
              proposedBy: actor.uid,
            },
          };

        case 'CANCEL':
          if (recovery.status === 'HANDED_OVER') {
            throw invalidTransition('A handover is already partially confirmed; raise a dispute instead');
          }
          return { fields: { status: 'CANCELLED' }, effect: 'CANCEL' };

        case 'DISPUTE':
          if (recovery.status !== 'ACCEPTED' && recovery.status !== 'HANDED_OVER') {
            throw invalidTransition(
              `A dispute can only be raised once a handover is accepted (current: ${recovery.status})`
            );
          }
          return { fields: { status: 'DISPUTED' } };
      }
    });
    return toRecoveryResponse(updated);
  }

  /**
   * Confirms the physical handover. BOTH the claimant and the finder must confirm before the
   * recovery completes; the first confirmation only moves the workflow to HANDED_OVER.
   */
  static async confirmHandover(
    recoveryId: string,
    actor: AuthenticatedUser
  ): Promise<RecoveryResponse> {
    const startMs = Date.now();
    const updated = await RecoveryModel.applyTransition(recoveryId, (recovery) => {
      assertParticipant(recovery, actor);
      if (recovery.status !== 'ACCEPTED' && recovery.status !== 'HANDED_OVER') {
        throw invalidTransition(
          `Handover can only be confirmed when status is ACCEPTED or HANDED_OVER (current: ${recovery.status})`
        );
      }

      const isClaimant = recovery.claimantId === actor.uid;
      const claimantConfirmed = recovery.claimantConfirmed || isClaimant;
      const finderConfirmed = recovery.finderConfirmed || !isClaimant;

      if (claimantConfirmed && finderConfirmed) {
        return {
          fields: { status: 'COMPLETED', claimantConfirmed, finderConfirmed },
          effect: 'COMPLETE',
        };
      }
      return { fields: { status: 'HANDED_OVER', claimantConfirmed, finderConfirmed } };
    });

    if (updated.status === 'COMPLETED') {
      await AgentLogService.record({
        agentType: 'RECOVERY',
        action: 'COMPLETE_RECOVERY',
        status: 'COMPLETED',
        relatedEntityId: recoveryId,
        durationMs: Date.now() - startMs,
      });
    }
    return toRecoveryResponse(updated);
  }

  static async getRecoveryById(
    recoveryId: string,
    actor: AuthenticatedUser
  ): Promise<RecoveryResponse> {
    const recovery = await RecoveryModel.findById(recoveryId);
    if (!recovery) {
      throw new AppError(404, `Recovery not found with ID: ${recoveryId}`, 'RECOVERY_NOT_FOUND');
    }
    assertParticipantOrAdmin(recovery, actor);
    return toRecoveryResponse(recovery);
  }

  static async listRecoveries(
    query: ListRecoveriesQuery,
    actor: AuthenticatedUser
  ): Promise<PaginatedRecoveriesResponse> {
    const actorUid = actor.role === 'ADMIN' ? null : actor.uid;
    const result = await RecoveryModel.findAllForUser(query, actorUid);
    return {
      recoveries: result.recoveries.map(toRecoveryResponse),
      pagination: result.pagination,
    };
  }
}
