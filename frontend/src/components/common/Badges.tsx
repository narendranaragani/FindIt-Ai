import { Badge, type Tone } from './ui';
import type { MatchConfidence, MatchStatus, RecoveryStatus, Report, UserRole, UserStatus, VerificationStatus } from '../../types/api';
import { statusGroup, statusLabel } from '../../utils/reports';
import { titleCase } from '../../utils/format';

export function ReportStatusBadge({ report }: { report: Pick<Report, 'kind' | 'status'> }) {
  const tone: Record<string, Tone> = { active: 'info', matched: 'warning', recovered: 'success', closed: 'neutral' };
  return <Badge tone={tone[statusGroup(report)] ?? 'neutral'}>{statusLabel(report)}</Badge>;
}

export function KindBadge({ kind }: { kind: 'lost' | 'found' }) {
  return <Badge tone={kind === 'lost' ? 'danger' : 'brand'}>{kind === 'lost' ? 'Lost' : 'Found'}</Badge>;
}

export function MatchStatusBadge({ status }: { status: MatchStatus }) {
  const tone: Record<MatchStatus, Tone> = { PENDING: 'warning', VERIFIED: 'info', REJECTED: 'neutral', COMPLETED: 'success' };
  return <Badge tone={tone[status]}>{titleCase(status)}</Badge>;
}

export function ConfidenceBadge({ level }: { level: MatchConfidence }) {
  const tone: Record<MatchConfidence, Tone> = { STRONG: 'success', POSSIBLE: 'warning', LOW: 'neutral' };
  const label: Record<MatchConfidence, string> = { STRONG: 'Strong match', POSSIBLE: 'Possible match', LOW: 'Low confidence' };
  return <Badge tone={tone[level]}>{label[level]}</Badge>;
}

export function RecoveryStatusBadge({ status }: { status: RecoveryStatus }) {
  const tone: Record<RecoveryStatus, Tone> = {
    INITIATED: 'neutral', PROPOSED: 'info', ACCEPTED: 'brand', HANDED_OVER: 'warning', COMPLETED: 'success', CANCELLED: 'neutral', DISPUTED: 'danger',
  };
  return <Badge tone={tone[status]}>{titleCase(status)}</Badge>;
}

export function VerificationStatusBadge({ status }: { status: VerificationStatus }) {
  const tone: Record<VerificationStatus, Tone> = { PENDING: 'info', VERIFIED: 'success', FAILED: 'danger', EXPIRED: 'neutral', LOCKED: 'danger' };
  return <Badge tone={tone[status]}>{titleCase(status)}</Badge>;
}

export function RoleBadge({ role }: { role: UserRole }) {
  return <Badge tone={role === 'ADMIN' ? 'brand' : 'neutral'}>{titleCase(role)}</Badge>;
}

export function UserStatusBadge({ status }: { status: UserStatus }) {
  return <Badge tone={status === 'ACTIVE' ? 'success' : 'danger'}>{titleCase(status)}</Badge>;
}
