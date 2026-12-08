/** Types mirror the backend response shapes exactly (see backend/README.md). */

export type UserRole = 'USER' | 'ADMIN';
export type UserStatus = 'ACTIVE' | 'DISABLED';

export interface User {
  uid: string;
  fullName: string;
  email: string;
  role: UserRole;
  profileImageUrl: string | null;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export type LostStatus = 'OPEN' | 'MATCHED' | 'RECOVERED' | 'CLOSED';
export type FoundStatus = 'AVAILABLE' | 'CLAIMED' | 'RETURNED' | 'CLOSED';
export type ReportKind = 'lost' | 'found';

export interface LostItem {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  lastSeenLocation: string;
  lastSeenDate: string;
  imageUrls: string[];
  status: LostStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FoundItem {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  foundLocation: string;
  foundDate: string;
  imageUrls: string[];
  status: FoundStatus;
  createdAt: string;
  updatedAt: string;
}

/** Normalised view used by shared UI so lost/found reports render with one component. */
export interface Report {
  kind: ReportKind;
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  location: string;
  date: string;
  imageUrls: string[];
  status: LostStatus | FoundStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ReportFilters {
  page?: number;
  limit?: number;
  category?: string;
  status?: string;
  userId?: string;
}

export interface PrivateDetailInput {
  question: string;
  answer: string;
}

export interface LostItemInput {
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  lastSeenLocation: string;
  lastSeenDate: string;
  imagePath?: string;
}

export interface FoundItemInput {
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  distinctiveFeatures: string | null;
  foundLocation: string;
  foundDate: string;
  privateDetails?: PrivateDetailInput[];
  imagePath?: string;
}

export interface UploadedImage {
  storagePath: string;
  url: string;
  contentType: string;
  sizeBytes: number;
}

export interface VisionAnalysis {
  storagePath: string;
  model: string;
  itemName: string;
  category: string;
  brand: string | null;
  primaryColor: string;
  secondaryColors: string[];
  visibleText: string[];
  distinctiveFeatures: string[];
  physicalCharacteristics: string[];
  aiDescription: string;
  isClear: boolean;
  confidence: number;
  uncertaintyNotes: string[];
}

export type MatchStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'COMPLETED';
export type MatchConfidence = 'STRONG' | 'POSSIBLE' | 'LOW';

export interface Match {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostOwnerId: string;
  foundReporterId: string;
  score: number;
  confidenceLevel: MatchConfidence;
  matchedAttributes: string[];
  mismatchedAttributes: string[];
  explanation: string;
  status: MatchStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReportResult<T> {
  item: T;
  matches: Match[];
  visionAnalysis: VisionAnalysis | null;
}

export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'FAILED' | 'EXPIRED' | 'LOCKED';

export interface Verification {
  id: string;
  matchId: string;
  claimantId: string;
  reportOwnerId: string;
  questions: Array<{ id: string; prompt: string }>;
  status: VerificationStatus;
  attempts: number;
  maxAttempts: number;
  cooldownUntil: string | null;
  expiresAt: string;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationSubmission {
  verification: Verification;
  passed: boolean;
  attemptsRemaining: number;
}

export type RecoveryStatus =
  | 'INITIATED'
  | 'PROPOSED'
  | 'ACCEPTED'
  | 'HANDED_OVER'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'DISPUTED';

export type RecoveryRespondAction = 'ACCEPT' | 'COUNTER' | 'CANCEL' | 'DISPUTE';

export interface Recovery {
  id: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  claimantId: string;
  finderId: string;
  proposedLocation: string | null;
  proposedDateTime: string | null;
  proposedBy: string | null;
  status: RecoveryStatus;
  claimantConfirmed: boolean;
  finderConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export type AgentType = 'VISION' | 'MATCHING' | 'VERIFICATION' | 'RECOVERY';
export type AgentLogStatus = 'STARTED' | 'COMPLETED' | 'FAILED';

export interface AgentLog {
  id: string;
  agentType: AgentType;
  action: string;
  status: AgentLogStatus;
  relatedEntityId: string;
  durationMs: number;
  errorCode: string | null;
  createdAt: string;
}

export type PaginatedBy<K extends string, T> = { pagination: Pagination } & { [P in K]: T[] };
