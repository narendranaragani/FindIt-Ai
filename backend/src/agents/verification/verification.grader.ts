import type { SubmittedVerificationAnswer } from './verification.types.js';

/** Fraction of questions that must be answered correctly for verification to pass. */
export const PASSING_RATIO = 0.65;

const STOP_WORDS = new Set(['the', 'a', 'an', 'and', 'of', 'on', 'in', 'at', 'it', 'its', 'is', 'was', 'with']);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0 && !STOP_WORDS.has(token));
}

/**
 * Compares a claimant answer with the private expected answer.
 *
 * Deliberately strict to resist guessing: every meaningful expected token must be present
 * (single/double-token answers need all tokens, longer ones at least 75%), and the answer
 * may not simply dump many unrelated words. Substring containment in either direction is
 * NOT accepted, so short inputs such as "a" can never match.
 */
export function isAnswerCorrect(submitted: string, expected: string): boolean {
  const expectedTokens = tokenize(expected);
  const submittedTokens = tokenize(submitted);
  if (expectedTokens.length === 0 || submittedTokens.length === 0) {
    return false;
  }
  if (submittedTokens.length > expectedTokens.length * 2 + 2) {
    return false;
  }

  const submittedSet = new Set(submittedTokens);
  const hits = expectedTokens.filter((token) => submittedSet.has(token)).length;
  const required = expectedTokens.length <= 2 ? 1 : 0.75;
  return hits / expectedTokens.length >= required;
}

/**
 * Grades submitted answers against expected answers keyed by question id.
 * Unanswered questions count as incorrect.
 */
export function gradeAnswers(
  expected: Array<{ id: string; answer: string }>,
  submitted: SubmittedVerificationAnswer[]
): { passed: boolean; correct: number; total: number } {
  const byId = new Map(submitted.map((entry) => [entry.questionId, entry.answer]));
  let correct = 0;
  for (const item of expected) {
    const answer = byId.get(item.id);
    if (answer !== undefined && isAnswerCorrect(answer, item.answer)) {
      correct += 1;
    }
  }
  const total = expected.length;
  return { passed: total > 0 && correct / total >= PASSING_RATIO, correct, total };
}
