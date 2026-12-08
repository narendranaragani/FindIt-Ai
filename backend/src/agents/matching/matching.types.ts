import type { Timestamp } from 'firebase-admin/firestore';
import type { PaginationMeta } from '../../types/user.types.js';

export type MatchStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'COMPLETED';

export type MatchConfidenceLevel = 'STRONG' | 'POSSIBLE' | 'LOW';

export interface MatchingWeights {
  category: number;
  brand: number;
  color: number;
  distinctiveFeatures: number;
  descriptionSimilarity: number;
  location: number;
  dateTime: number;
}

export interface MatchingThresholds {
  strongMin: number;
  possibleMin: number;
  minStoreScore: number;
}

export interface MatchCandidateItem {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  location: string;
  date: Date;
}

export interface MatchEvaluationResult {
  score: number;
  confidenceLevel: MatchConfidenceLevel;
  matchedAttributes: string[];
  mismatchedAttributes: string[];
  explanation: string;
  usedGeminiAssistance: boolean;
}

export interface MatchDocument {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostOwnerId: string;
  foundReporterId: string;
  score: number;
  confidenceLevel: MatchConfidenceLevel;
  matchedAttributes: string[];
  mismatchedAttributes: string[];
  explanation: string;
  status: MatchStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MatchResponse {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostOwnerId: string;
  foundReporterId: string;
  score: number;
  confidenceLevel: MatchConfidenceLevel;
  matchedAttributes: string[];
  mismatchedAttributes: string[];
  explanation: string;
  status: MatchStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RunMatchingInput {
  lostItemId?: string;
  foundItemId?: string;
}

export interface ListMatchesQuery {
  page: number;
  limit: number;
  status?: MatchStatus;
  confidenceLevel?: MatchConfidenceLevel;
}

export interface PaginatedMatchesResult {
  matches: MatchDocument[];
  pagination: PaginationMeta;
}
