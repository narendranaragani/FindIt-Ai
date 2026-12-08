import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, Check, CheckCircle2, Hourglass, MapPin, X } from 'lucide-react';
import { z } from 'zod';
import { recoveryApi } from '../../api/recovery.api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { qk } from '../../hooks/queries';
import type { Recovery, RecoveryRespondAction } from '../../types/api';
import { errorMessage } from '../../utils/errors';
import { formatDateTime, fromLocalInput, toLocalInputValue } from '../../utils/format';
import { handoverSchema } from '../../utils/schemas';
import { RecoveryStatusBadge } from '../common/Badges';
import { ConfirmDialog, Dialog } from '../common/Dialog';
import { Notice } from '../common/States';
import { Button, Card, CardHeader, Field, Input } from '../common/ui';
import { RecoveryTimeline } from './RecoveryTimeline';

type HandoverValues = z.infer<typeof handoverSchema>;

function Participant({ label, confirmed, you }: { label: string; confirmed: boolean; you: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-ink-200 px-3 py-2.5">
      <span className="text-sm font-medium text-ink-800">{label}{you && <span className="ml-1.5 text-xs font-normal text-ink-400">(you)</span>}</span>
      {confirmed ? (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><CheckCircle2 className="size-4" aria-hidden />Confirmed handover</span>
      ) : (
        <span className="inline-flex items-center gap-1 text-xs text-ink-500"><Hourglass className="size-4" aria-hidden />Pending</span>
      )}
    </div>
  );
}

/** Shows the recovery workflow and only the actions the backend's state machine allows for this user. */
export function RecoveryPanel({ recovery }: { recovery: Recovery }) {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [handover, setHandover] = useState<'propose' | 'counter' | null>(null);
  const [confirmAction, setConfirmAction] = useState<null | 'CANCEL' | 'DISPUTE' | 'CONFIRM'>(null);

  const me = user!.uid;
  const isClaimant = recovery.claimantId === me;
  const isParticipant = isClaimant || recovery.finderId === me;
  const myConfirmed = isClaimant ? recovery.claimantConfirmed : recovery.finderConfirmed;
  const iProposed = recovery.proposedBy === me;
  const s = recovery.status;

  const done = (next: Recovery, message: string) => {
    queryClient.setQueryData(qk.recovery(recovery.matchId), next);
    void queryClient.invalidateQueries({ queryKey: ['recoveries'] });
    void queryClient.invalidateQueries({ queryKey: ['matches'] });
    void queryClient.invalidateQueries({ queryKey: ['report'] });
    toast.success(message);
    setHandover(null);
    setConfirmAction(null);
  };
  const failed = (e: unknown) => { toast.error(errorMessage(e)); setConfirmAction(null); void queryClient.invalidateQueries({ queryKey: qk.recovery(recovery.matchId) }); };

  const propose = useMutation({
    mutationFn: (v: HandoverValues) => recoveryApi.propose(recovery.id, { proposedLocation: v.location, proposedDateTime: fromLocalInput(v.dateTime) }),
    onSuccess: (r) => done(r, 'Handover proposal sent.'),
    onError: failed,
  });
  const counter = useMutation({
    mutationFn: (v: HandoverValues) => recoveryApi.respond(recovery.id, { action: 'COUNTER', proposedLocation: v.location, proposedDateTime: fromLocalInput(v.dateTime) }),
    onSuccess: (r) => done(r, 'Counter-proposal sent.'),
    onError: failed,
  });
  const respond = useMutation({
    mutationFn: (action: Exclude<RecoveryRespondAction, 'COUNTER'>) => recoveryApi.respond(recovery.id, { action }),
    onSuccess: (r, action) => done(r, action === 'ACCEPT' ? 'Handover accepted.' : action === 'CANCEL' ? 'Recovery cancelled.' : 'Dispute raised.'),
    onError: failed,
  });
  const confirm = useMutation({
    mutationFn: () => recoveryApi.confirm(recovery.id),
    onSuccess: (r) => done(r, r.status === 'COMPLETED' ? 'Both sides confirmed — item recovered!' : 'Your confirmation was recorded.'),
    onError: failed,
  });

  const canPropose = isParticipant && (s === 'INITIATED' || s === 'PROPOSED' || s === 'ACCEPTED');
  const canAccept = isParticipant && s === 'PROPOSED' && !iProposed;
  const canCounter = canAccept;
  const canConfirm = isParticipant && (s === 'ACCEPTED' || s === 'HANDED_OVER') && !myConfirmed;
  const canCancel = isParticipant && s !== 'COMPLETED' && s !== 'CANCELLED' && s !== 'DISPUTED' && s !== 'HANDED_OVER';
  const canDispute = isParticipant && (s === 'ACCEPTED' || s === 'HANDED_OVER');
  const busy = propose.isPending || counter.isPending || respond.isPending || confirm.isPending;

  return (
    <Card>
      <CardHeader title="Recovery" description="Coordinate a safe handover. The item is only marked returned after both of you confirm." action={<RecoveryStatusBadge status={s} />} />
      <div className="space-y-6 p-5">
        <RecoveryTimeline status={s} />

        {recovery.proposedLocation && recovery.proposedDateTime && (
          <div className="rounded-xl bg-ink-50 p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">{s === 'ACCEPTED' || s === 'HANDED_OVER' || s === 'COMPLETED' ? 'Agreed handover' : 'Proposed handover'}</p>
            <p className="flex items-center gap-2 text-sm font-medium text-ink-900"><MapPin className="size-4 text-brand-600" aria-hidden />{recovery.proposedLocation}</p>
            <p className="mt-1 flex items-center gap-2 text-sm text-ink-700"><CalendarClock className="size-4 text-brand-600" aria-hidden />{formatDateTime(recovery.proposedDateTime)}</p>
            {s === 'PROPOSED' && <p className="mt-2 text-xs text-ink-500">{iProposed ? 'Waiting for the other person to respond.' : 'The other person proposed this. Accept it or suggest a change.'}</p>}
          </div>
        )}

        {s === 'INITIATED' && <Notice tone="info">Propose a public, well-lit place and a time that suits you. The other person can accept or suggest a change.</Notice>}
        {s === 'HANDED_OVER' && !myConfirmed && <Notice tone="warning">The other person confirmed the handover. Confirm too once you have {isClaimant ? 'received your item' : 'handed it over'}.</Notice>}
        {s === 'HANDED_OVER' && myConfirmed && <Notice tone="info">You confirmed. Waiting for the other person to confirm.</Notice>}
        {s === 'COMPLETED' && <Notice tone="success" title="Item recovered"><span className="flex items-center gap-1.5"><CheckCircle2 className="size-4" aria-hidden />Completed {formatDateTime(recovery.completedAt)}. Both reports are now closed as recovered.</span></Notice>}
        {s === 'DISPUTED' && <Notice tone="danger" title="Disputed">A participant raised a dispute. No further action is possible here; contact your administrator.</Notice>}

        <div className="grid gap-2 sm:grid-cols-2">
          <Participant label="Owner" confirmed={recovery.claimantConfirmed} you={isClaimant} />
          <Participant label="Finder" confirmed={recovery.finderConfirmed} you={recovery.finderId === me} />
        </div>

        {isParticipant ? (
          <div className="flex flex-wrap gap-2">
            {canAccept && <Button loading={respond.isPending && respond.variables === 'ACCEPT'} disabled={busy} icon={<Check className="size-4" aria-hidden />} onClick={() => respond.mutate('ACCEPT')}>Accept proposal</Button>}
            {canCounter && <Button variant="secondary" disabled={busy} onClick={() => setHandover('counter')}>Suggest a change</Button>}
            {canPropose && !canAccept && <Button variant={s === 'INITIATED' ? 'primary' : 'secondary'} disabled={busy} icon={<CalendarClock className="size-4" aria-hidden />} onClick={() => setHandover('propose')}>{s === 'INITIATED' ? 'Propose handover' : 'Change proposal'}</Button>}
            {canConfirm && <Button disabled={busy} icon={<CheckCircle2 className="size-4" aria-hidden />} onClick={() => setConfirmAction('CONFIRM')}>{isClaimant ? 'I received my item' : 'I handed over the item'}</Button>}
            {canDispute && <Button variant="secondary" disabled={busy} className="text-red-700" icon={<AlertTriangle className="size-4" aria-hidden />} onClick={() => setConfirmAction('DISPUTE')}>Raise dispute</Button>}
            {canCancel && <Button variant="ghost" disabled={busy} icon={<X className="size-4" aria-hidden />} onClick={() => setConfirmAction('CANCEL')}>Cancel recovery</Button>}
          </div>
        ) : (
          <Notice tone="info">You are viewing this recovery as an administrator. Only the two participants can act on it.</Notice>
        )}
      </div>

      {handover && (
        <HandoverDialog
          title={handover === 'propose' ? 'Propose a handover' : 'Suggest a different handover'}
          loading={propose.isPending || counter.isPending}
          initial={recovery.proposedLocation ?? ''}
          onClose={() => setHandover(null)}
          onSubmit={(v) => (handover === 'propose' ? propose.mutate(v) : counter.mutate(v))}
        />
      )}
      <ConfirmDialog
        open={confirmAction === 'CONFIRM'}
        title="Confirm the handover?"
        description={isClaimant ? 'Only confirm if you have physically received your item.' : 'Only confirm if you have physically handed the item to its owner.'}
        confirmLabel="Yes, confirm"
        loading={confirm.isPending}
        onConfirm={() => confirm.mutate()}
        onClose={() => setConfirmAction(null)}
      />
      <ConfirmDialog
        open={confirmAction === 'CANCEL'}
        title="Cancel this recovery?"
        description="Both reports will be released and this match will be rejected. This cannot be undone."
        confirmLabel="Cancel recovery"
        destructive
        loading={respond.isPending}
        onConfirm={() => respond.mutate('CANCEL')}
        onClose={() => setConfirmAction(null)}
      />
      <ConfirmDialog
        open={confirmAction === 'DISPUTE'}
        title="Raise a dispute?"
        description="Use this if something went wrong with the handover. The recovery will be paused and no further steps will be possible."
        confirmLabel="Raise dispute"
        destructive
        loading={respond.isPending}
        onConfirm={() => respond.mutate('DISPUTE')}
        onClose={() => setConfirmAction(null)}
      />
    </Card>
  );
}

function HandoverDialog({ title, initial, loading, onClose, onSubmit }: { title: string; initial: string; loading: boolean; onClose: () => void; onSubmit: (v: HandoverValues) => void }) {
  const { register, handleSubmit, formState } = useForm<HandoverValues>({
    resolver: zodResolver(handoverSchema),
    defaultValues: { location: initial, dateTime: toLocalInputValue(new Date(Date.now() + 24 * 3600 * 1000)) },
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      description="Choose a public, busy place such as a reception desk, library or campus gate."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="handover-form" loading={loading}>Send</Button></>}
    >
      <form id="handover-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Location" error={formState.errors.location?.message} required>{(p) => <Input {...p} placeholder="e.g. Main reception desk" {...register('location')} />}</Field>
        <Field label="Date and time" error={formState.errors.dateTime?.message} required>{(p) => <Input {...p} type="datetime-local" min={toLocalInputValue(new Date())} {...register('dateTime')} />}</Field>
      </form>
    </Dialog>
  );
}
