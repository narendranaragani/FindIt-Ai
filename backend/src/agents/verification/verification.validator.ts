import { AppError } from '../../types/errors.js';
import type { SubmittedVerificationAnswer } from './verification.types.js';

const MAX_ID_LENGTH = 260;
const MAX_ANSWER_LENGTH = 300;
const MAX_ANSWERS = 10;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateVerificationIdParam(rawId: unknown): string {
  if (typeof rawId !== 'string') {
    throw new AppError(400, 'A valid verificationId parameter is required', 'INVALID_VERIFICATION_ID');
  }
  const trimmed = rawId.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_ID_LENGTH || trimmed.includes('/')) {
    throw new AppError(400, 'Invalid verificationId format', 'INVALID_VERIFICATION_ID');
  }
  return trimmed;
}

export function validateSubmitAnswersBody(body: unknown): SubmittedVerificationAnswer[] {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'Request body must be a JSON object', 'INVALID_REQUEST_BODY');
  }

  if (!Array.isArray(body.answers) || body.answers.length === 0 || body.answers.length > MAX_ANSWERS) {
    throw new AppError(
      400,
      'answers must be a non-empty array of { questionId, answer } objects',
      'INVALID_VERIFICATION_ANSWERS'
    );
  }

  const normalized: SubmittedVerificationAnswer[] = [];
  const seenQuestionIds = new Set<string>();

  for (const item of body.answers) {
    if (!isPlainObject(item)) {
      throw new AppError(
        400,
        'Each answer entry must be an object with questionId and answer',
        'INVALID_VERIFICATION_ANSWERS'
      );
    }

    if (typeof item.questionId !== 'string' || item.questionId.trim().length === 0) {
      throw new AppError(400, 'Each answer must include a valid questionId', 'INVALID_VERIFICATION_ANSWERS');
    }
    if (
      typeof item.answer !== 'string' ||
      item.answer.trim().length === 0 ||
      item.answer.trim().length > MAX_ANSWER_LENGTH
    ) {
      throw new AppError(
        400,
        `Each answer must be a non-empty string of at most ${MAX_ANSWER_LENGTH} characters`,
        'INVALID_VERIFICATION_ANSWERS'
      );
    }

    const qId = item.questionId.trim();
    if (seenQuestionIds.has(qId)) {
      throw new AppError(400, `Duplicate answer for questionId "${qId}"`, 'INVALID_VERIFICATION_ANSWERS');
    }
    seenQuestionIds.add(qId);

    normalized.push({
      questionId: qId,
      answer: item.answer.trim(),
    });
  }

  return normalized;
}
