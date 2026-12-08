import { env } from '../../config/env.js';
import { FoundItemModel } from '../../models/foundItem.model.js';
import { LostItemModel } from '../../models/lostItem.model.js';
import type { AuthenticatedUser } from '../../types/auth.types.js';
import { AppError } from '../../types/errors.js';
import { MatchModel } from '../matching/matching.model.js';
import { AgentLogService } from '../shared/agentLog.service.js';
import { gradeAnswers } from './verification.grader.js';
import { VerificationModel } from './verification.model.js';
import type {
  SubmittedVerificationAnswer,
  VerificationDocument,
  VerificationQuestion,
  VerificationResponse,
  VerificationSubmissionResult,
} from './verification.types.js';

function toVerificationResponse(doc: VerificationDocument): VerificationResponse {
  return {
    id: doc.id,
    matchId: doc.matchId,
    claimantId: doc.claimantId,
    reportOwnerId: doc.reportOwnerId,
    questions: doc.questions,
    status: doc.status,
    attempts: doc.attempts,
    maxAttempts: doc.maxAttempts,
    cooldownUntil: doc.cooldownUntil ? doc.cooldownUntil.toDate().toISOString() : null,
    expiresAt: doc.expiresAt.toDate().toISOString(),
    verifiedAt: doc.verifiedAt ? doc.verifiedAt.toDate().toISOString() : null,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
  };
}

/**
 * Verification Agent: challenges the claimant (the lost-item owner) with questions that only the
 * real owner should be able to answer. Expected answers come exclusively from the finder's
 * private details and are never returned by any endpoint or written to logs.
 */
export class VerificationService {
  /**
   * Starts (or resumes) the single verification session of a PENDING match.
   */
  static async startVerification(
    matchId: string,
    actor: AuthenticatedUser
  ): Promise<VerificationResponse> {
    const startMs = Date.now();
    await AgentLogService.record({
      agentType: 'VERIFICATION',
      action: 'START_VERIFICATION',
      status: 'STARTED',
      relatedEntityId: matchId,
    });

    try {
      const match = await MatchModel.findById(matchId);
      if (!match) {
        throw new AppError(404, `Match not found with ID: ${matchId}`, 'MATCH_NOT_FOUND');
      }

      if (match.lostOwnerId === match.foundReporterId) {
        throw new AppError(
          400,
          'Users cannot verify claims on their own found item reports',
          'SELF_VERIFICATION_FORBIDDEN'
        );
      }

      if (match.lostOwnerId !== actor.uid) {
        throw new AppError(
          403,
          'Only the lost item owner may start ownership verification for this match',
          'FORBIDDEN'
        );
      }

      const existing = await VerificationModel.findById(matchId);
      if (existing?.cooldownUntil && existing.cooldownUntil.toMillis() > Date.now()) {
        throw new AppError(
          429,
          'Verification is temporarily locked due to repeated failed attempts. Please try again later.',
          'VERIFICATION_LOCKED'
        );
      }

      if (match.status !== 'PENDING') {
        throw new AppError(
          400,
          `Verification can only be started for PENDING matches (current: ${match.status})`,
          'INVALID_MATCH_STATUS'
        );
      }

      const [lostItem, foundItem] = await Promise.all([
        LostItemModel.findById(match.lostItemId),
        FoundItemModel.findById(match.foundItemId),
      ]);
      if (!lostItem || !foundItem) {
        throw new AppError(404, 'The reports for this match no longer exist', 'REPORT_NOT_FOUND');
      }
      if (lostItem.status !== 'OPEN' || foundItem.status !== 'AVAILABLE') {
        throw new AppError(
          409,
          'One of the reports in this match is no longer available',
          'REPORT_UNAVAILABLE'
        );
      }

      // Challenge questions only come from details the finder kept private.
      const questions: VerificationQuestion[] = foundItem.privateDetails.map((detail) => ({
        id: detail.id,
        prompt: detail.question,
      }));
      if (questions.length === 0) {
        throw new AppError(
          409,
          'The finder has not provided private verification details for this item yet',
          'NO_PRIVATE_DETAILS'
        );
      }

      const { session } = await VerificationModel.startOrResume({
        matchId,
        foundItemId: foundItem.id,
        claimantId: match.lostOwnerId,
        reportOwnerId: match.foundReporterId,
        questions,
        maxAttempts: env.verification.maxAttempts,
        expiresAt: new Date(Date.now() + env.verification.sessionTtlHours * 60 * 60 * 1000),
      });

      await AgentLogService.record({
        agentType: 'VERIFICATION',
        action: 'START_VERIFICATION',
        status: 'COMPLETED',
        relatedEntityId: matchId,
        durationMs: Date.now() - startMs,
      });

      return toVerificationResponse(session);
    } catch (error) {
      await AgentLogService.record({
        agentType: 'VERIFICATION',
        action: 'START_VERIFICATION',
        status: 'FAILED',
        relatedEntityId: matchId,
        durationMs: Date.now() - startMs,
        errorCode: error instanceof AppError ? error.code : 'VERIFICATION_START_FAILED',
      });
      throw error;
    }
  }

  /**
   * Grades claimant answers on the server. The outcome never reveals which answers were wrong.
   */
  static async submitAnswers(
    verificationId: string,
    answers: SubmittedVerificationAnswer[],
    actor: AuthenticatedUser
  ): Promise<VerificationSubmissionResult> {
    const startMs = Date.now();
    await AgentLogService.record({
      agentType: 'VERIFICATION',
      action: 'SUBMIT_VERIFICATION',
      status: 'STARTED',
      relatedEntityId: verificationId,
    });

    try {
      const outcome = await VerificationModel.submitAttempt(verificationId, {
        claimantId: actor.uid,
        cooldownMs: env.verification.cooldownMinutes * 60 * 1000,
        grade: (found) =>
          gradeAnswers(
            found.privateDetails.map((detail) => ({ id: detail.id, answer: detail.answer })),
            answers
          ).passed,
      });

      switch (outcome.kind) {
        case 'NOT_FOUND':
          throw new AppError(
            404,
            `Verification session not found with ID: ${verificationId}`,
            'VERIFICATION_NOT_FOUND'
          );
        case 'FORBIDDEN':
          throw new AppError(
            403,
            'Only the claimant may submit answers for this verification session',
            'FORBIDDEN'
          );
        case 'ALREADY_VERIFIED':
          throw new AppError(400, 'This verification session is already verified', 'ALREADY_VERIFIED');
        case 'EXPIRED':
          throw new AppError(400, 'Verification session has expired', 'VERIFICATION_EXPIRED');
        case 'LOCKED':
          throw new AppError(
            429,
            'Verification is locked due to repeated failed attempts. Please wait for the cooldown.',
            'VERIFICATION_LOCKED'
          );
        case 'STALE_MATCH':
          throw new AppError(
            409,
            'This match is no longer available for verification',
            'REPORT_UNAVAILABLE'
          );
        case 'NO_DETAILS':
          throw new AppError(
            409,
            'The finder has not provided private verification details for this item',
            'NO_PRIVATE_DETAILS'
          );
        default:
          break;
      }

      const latest = await VerificationModel.findById(verificationId);
      const verification = toVerificationResponse(latest ?? outcome.verification);
      const passed = outcome.kind === 'PASSED';

      await AgentLogService.record({
        agentType: 'VERIFICATION',
        action: 'SUBMIT_VERIFICATION',
        status: 'COMPLETED',
        relatedEntityId: verificationId,
        durationMs: Date.now() - startMs,
      });

      return {
        verification,
        passed,
        attemptsRemaining: Math.max(0, verification.maxAttempts - verification.attempts),
      };
    } catch (error) {
      await AgentLogService.record({
        agentType: 'VERIFICATION',
        action: 'SUBMIT_VERIFICATION',
        status: 'FAILED',
        relatedEntityId: verificationId,
        durationMs: Date.now() - startMs,
        errorCode: error instanceof AppError ? error.code : 'VERIFICATION_SUBMIT_FAILED',
      });
      throw error;
    }
  }

  /**
   * Returns a sanitized session. Only the two participants (or an admin) may read it.
   */
  static async getVerificationById(
    verificationId: string,
    actor: AuthenticatedUser
  ): Promise<VerificationResponse> {
    const verification = await VerificationModel.findById(verificationId);
    if (!verification) {
      throw new AppError(
        404,
        `Verification session not found with ID: ${verificationId}`,
        'VERIFICATION_NOT_FOUND'
      );
    }

    const isParticipant =
      verification.claimantId === actor.uid || verification.reportOwnerId === actor.uid;
    if (!isParticipant && actor.role !== 'ADMIN') {
      throw new AppError(
        403,
        'You do not have permission to access this verification session',
        'FORBIDDEN'
      );
    }

    return toVerificationResponse(verification);
  }
}
