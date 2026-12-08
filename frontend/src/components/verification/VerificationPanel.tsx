import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Lock, ShieldCheck, XCircle } from 'lucide-react';
import { verificationApi } from '../../api/verification.api';
import { ApiError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { qk, useVerificationSession } from '../../hooks/queries';
import type { Match, Verification } from '../../types/api';
import { errorMessage } from '../../utils/errors';
import { formatDateTime } from '../../utils/format';
import { VerificationStatusBadge } from '../common/Badges';
import { Button, Card, CardHeader, Field, Input, Skeleton } from '../common/ui';
import { ErrorState, Notice } from '../common/States';

/**
 * Ownership verification for the claimant. All grading happens on the server; this component only
 * collects answers, sends them, and displays the verdict. Answers live in component state only
 * (never storage) and are cleared after every submission.
 */
export function VerificationPanel({ match, isClaimant }: { match: Match; isClaimant: boolean }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const session = useVerificationSession(match.id);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [lastFailure, setLastFailure] = useState<{ remaining: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  const setSession = (v: Verification) => queryClient.setQueryData(qk.verification(match.id), v);

  const start = useMutation({
    mutationFn: () => verificationApi.start(match.id),
    onSuccess: (v) => { setSession(v); setAnswers({}); setLastFailure(null); },
    onError: (e) => toast.error(e instanceof ApiError && e.code === 'NO_PRIVATE_DETAILS' ? 'The finder has not added private verification details yet. Please try again later.' : errorMessage(e)),
  });

  const submit = useMutation({
    mutationFn: (v: Verification) =>
      verificationApi.submit(v.id, v.questions.map((q) => ({ questionId: q.id, answer: (answers[q.id] ?? '').trim() }))),
    onSuccess: (res) => {
      setSession(res.verification);
      setAnswers({}); // never retain answers after sending
      if (res.passed) {
        setLastFailure(null);
        toast.success('Ownership verified.');
        void queryClient.invalidateQueries({ queryKey: ['matches'] });
        void queryClient.invalidateQueries({ queryKey: ['report'] });
      } else {
        setLastFailure({ remaining: res.attemptsRemaining });
      }
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      void session.refetch();
    },
  });

  if (session.isLoading) return <Skeleton className="h-40" />;
  if (session.error) return <Card><ErrorState error={session.error} onRetry={() => void session.refetch()} /></Card>;

  const v = session.data;
  const expired = v ? v.status === 'EXPIRED' || new Date(v.expiresAt).getTime() <= now : false;
  const coolingDown = v?.cooldownUntil ? new Date(v.cooldownUntil).getTime() > now : false;

  const body = (() => {
    if (!isClaimant) {
      return (
        <Notice tone="info" title="Waiting for the owner">
          Only the person who reported the item lost can verify ownership.{v ? ` Current verification status: ${v.status.toLowerCase()}.` : ''}
        </Notice>
      );
    }

    if (v?.status === 'VERIFIED') {
      return (
        <div className="space-y-3">
          <Notice tone="success" title="Ownership verified"><span className="flex items-center gap-1.5"><CheckCircle2 className="size-4" aria-hidden />Verified {formatDateTime(v.verifiedAt)}. You can now arrange the handover.</span></Notice>
        </div>
      );
    }

    if (!v || expired) {
      return (
        <div className="space-y-4">
          {expired && <Notice tone="warning" title="Your previous session expired">Start a new session to try again.</Notice>}
          <ol className="space-y-2 text-sm text-ink-600">
            <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />The finder wrote questions only the real owner should be able to answer.</li>
            <li className="flex gap-2"><Lock className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />You have a limited number of attempts. After repeated failures the session is locked for a cool-down.</li>
            <li className="flex gap-2"><Clock className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />Sessions expire automatically. Your answers are checked on our servers and are never stored in your browser.</li>
          </ol>
          <Button loading={start.isPending} onClick={() => start.mutate()} icon={<ShieldCheck className="size-4" aria-hidden />}>{expired ? 'Start a new session' : 'Start verification'}</Button>
        </div>
      );
    }

    if (v.status === 'LOCKED' && coolingDown) {
      return (
        <Notice tone="danger" title="Verification locked">
          Too many incorrect attempts. You can try again after {formatDateTime(v.cooldownUntil)}.
        </Notice>
      );
    }

    return (
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!submit.isPending) submit.mutate(v);
        }}
      >
        {lastFailure && (
          <Notice tone="danger" title="Those answers did not match">
            <span className="flex items-center gap-1.5"><XCircle className="size-4" aria-hidden />{lastFailure.remaining > 0 ? `You have ${lastFailure.remaining} attempt${lastFailure.remaining === 1 ? '' : 's'} remaining.` : 'No attempts remaining.'}</span>
          </Notice>
        )}
        {v.status === 'LOCKED' && <Notice tone="warning">The cool-down has ended. You have one more attempt.</Notice>}
        <p className="text-sm text-ink-600">Answer the questions below as precisely as you can. Attempt {Math.min(v.attempts + 1, v.maxAttempts)} of {v.maxAttempts}.</p>
        {v.questions.map((q, i) => (
          <Field key={q.id} label={`${i + 1}. ${q.prompt}`} required>
            {(p) => (
              <Input
                {...p}
                autoComplete="off"
                maxLength={300}
                value={answers[q.id] ?? ''}
                onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                disabled={submit.isPending}
              />
            )}
          </Field>
        ))}
        <Button type="submit" loading={submit.isPending} disabled={v.questions.some((q) => !(answers[q.id] ?? '').trim())} icon={<ShieldCheck className="size-4" aria-hidden />}>Submit answers</Button>
        <p className="text-xs text-ink-500">Session expires {formatDateTime(v.expiresAt)}.</p>
      </form>
    );
  })();

  return (
    <Card>
      <CardHeader title="Ownership verification" action={v ? <VerificationStatusBadge status={v.status} /> : undefined} />
      <div className="p-5">{body}</div>
      {v?.status === 'VERIFIED' && isClaimant && (
        <div className="border-t border-ink-100 px-5 py-3 text-sm"><Link className="font-medium text-brand-700 hover:underline" to={`/app/matches/${match.id}`}>Continue to recovery below ↓</Link></div>
      )}
    </Card>
  );
}
