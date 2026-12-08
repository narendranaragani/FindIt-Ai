import { request } from './client';
import type { Verification, VerificationSubmission } from '../types/api';

export const verificationApi = {
  start: (matchId: string) =>
    request<{ verification: Verification }>({
      method: 'POST',
      url: `/agents/verification/${encodeURIComponent(matchId)}/start`,
    }).then((d) => d.verification),
  /** A match has exactly one verification session whose id equals the match id. */
  get: (verificationId: string) =>
    request<{ verification: Verification }>({
      method: 'GET',
      url: `/agents/verification/${encodeURIComponent(verificationId)}`,
    }).then((d) => d.verification),
  submit: (verificationId: string, answers: Array<{ questionId: string; answer: string }>) =>
    request<VerificationSubmission>({
      method: 'POST',
      url: `/agents/verification/${encodeURIComponent(verificationId)}/submit`,
      data: { answers },
    }),
};
