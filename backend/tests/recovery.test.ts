import { beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { as, admin, finder, installFakeAuth, owner, seedFound, seedLost, stranger } from './helpers/factories.js';
import { db } from './helpers/fake.js';

const future = () => new Date(Date.now() + 24 * 3600 * 1000).toISOString();

async function verifiedMatch() {
  const lost = await seedLost(owner.uid);
  const found = await seedFound(finder.uid);
  const matchId = `${lost.id}__${found.id}`;
  await db.collection('matches').doc(matchId).set({
    id: matchId, lostItemId: lost.id, foundItemId: found.id, lostOwnerId: owner.uid,
    foundReporterId: finder.uid, score: 90, confidenceLevel: 'STRONG', matchedAttributes: [],
    mismatchedAttributes: [], explanation: '', status: 'VERIFIED',
  });
  await db.collection('lost_items').doc(lost.id).update({ status: 'MATCHED' });
  await db.collection('found_items').doc(found.id).update({ status: 'CLAIMED' });
  return { lost, found, matchId };
}

const rec = (uid: string, path = '') => `/api/v1/agents/recovery/${path}`;
async function started() {
  const ctx = await verifiedMatch();
  const res = await as(app, owner.uid).post(`/api/v1/agents/recovery/${ctx.matchId}/start`);
  return { ...ctx, id: res.body.data.recovery.id as string };
}
const status = (uid: string, id: string) => as(app, uid).get(`/api/v1/agents/recovery/${id}`).then((r) => r.body.data.recovery.status);
async function toAccepted(id: string) {
  await as(app, finder.uid).patch(rec('', `${id}/propose`)).send({ proposedLocation: 'Library gate', proposedDateTime: future() });
  await as(app, owner.uid).patch(rec('', `${id}/respond`)).send({ action: 'ACCEPT' });
}

beforeEach(() => installFakeAuth());

describe('Recovery Agent', () => {
  it('runs the full workflow: propose, accept, both confirm, everything completed', async () => {
    const { id, matchId, lost, found } = await started();
    expect(await status(owner.uid, id)).toBe('INITIATED');

    const proposed = await as(app, finder.uid).patch(rec('', `${id}/propose`)).send({ proposedLocation: 'Library gate', proposedDateTime: future() });
    expect(proposed.body.data.recovery).toMatchObject({ status: 'PROPOSED', proposedBy: finder.uid });
    expect((await as(app, owner.uid).patch(rec('', `${id}/respond`)).send({ action: 'ACCEPT' })).body.data.recovery.status).toBe('ACCEPTED');

    const first = await as(app, owner.uid).patch(rec('', `${id}/confirm`));
    expect(first.body.data.recovery).toMatchObject({ status: 'HANDED_OVER', claimantConfirmed: true, finderConfirmed: false });
    // not recovered yet
    expect(db.dump('lost_items').find((d) => d.id === lost.id)!.status).toBe('MATCHED');

    const second = await as(app, finder.uid).patch(rec('', `${id}/confirm`));
    expect(second.body.data.recovery.status).toBe('COMPLETED');
    expect(second.body.data.recovery.completedAt).toBeTruthy();
    expect(db.dump('matches').find((d) => d.id === matchId)!.status).toBe('COMPLETED');
    expect(db.dump('lost_items').find((d) => d.id === lost.id)!.status).toBe('RECOVERED');
    expect(db.dump('found_items').find((d) => d.id === found.id)!.status).toBe('RETURNED');
    expect(db.dump('agent_logs').some((l) => l.action === 'COMPLETE_RECOVERY')).toBe(true);
  });

  it('one participant cannot complete the handover alone, even by repeating', async () => {
    const { id } = await started();
    await toAccepted(id);
    for (let i = 0; i < 3; i += 1) await as(app, owner.uid).patch(rec('', `${id}/confirm`));
    expect(await status(owner.uid, id)).toBe('HANDED_OVER');
  });

  it('handles simultaneous confirmations from both parties', async () => {
    const { id } = await started();
    await toAccepted(id);
    await Promise.all([as(app, owner.uid).patch(rec('', `${id}/confirm`)), as(app, finder.uid).patch(rec('', `${id}/confirm`))]);
    expect(await status(owner.uid, id)).toBe('COMPLETED');
  });

  it('requires a verified match and participant, and prevents duplicates', async () => {
    const lost = await seedLost(owner.uid);
    const found = await seedFound(finder.uid);
    const pendingId = `${lost.id}__${found.id}`;
    await db.collection('matches').doc(pendingId).set({ lostItemId: lost.id, foundItemId: found.id, lostOwnerId: owner.uid, foundReporterId: finder.uid, status: 'PENDING' });
    expect((await as(app, owner.uid).post(`/api/v1/agents/recovery/${pendingId}/start`)).status).toBe(400);

    const { matchId } = await verifiedMatch();
    expect((await as(app, stranger.uid).post(`/api/v1/agents/recovery/${matchId}/start`)).status).toBe(403);
    expect((await as(app, admin.uid).post(`/api/v1/agents/recovery/${matchId}/start`)).status).toBe(403);
    expect((await as(app, finder.uid).post(`/api/v1/agents/recovery/${matchId}/start`)).status).toBe(201);
    const dup = await as(app, owner.uid).post(`/api/v1/agents/recovery/${matchId}/start`);
    expect(dup.status).toBe(409);
    expect(db.dump('recoveries')).toHaveLength(1);
    expect((await as(app, owner.uid).post('/api/v1/agents/recovery/nope/start')).status).toBe(404);
  });

  it('blocks non-participants from every action and from reading', async () => {
    const { id } = await started();
    await toAccepted(id);
    const body = { proposedLocation: 'X place', proposedDateTime: future() };
    expect((await as(app, stranger.uid).patch(rec('', `${id}/propose`)).send(body)).status).toBe(403);
    expect((await as(app, stranger.uid).patch(rec('', `${id}/respond`)).send({ action: 'CANCEL' })).status).toBe(403);
    expect((await as(app, stranger.uid).patch(rec('', `${id}/confirm`))).status).toBe(403);
    expect((await as(app, stranger.uid).get(rec('', id))).status).toBe(403);
    expect((await as(app, admin.uid).get(rec('', id))).status).toBe(200);
    expect(await status(owner.uid, id)).toBe('ACCEPTED');
  });

  it('rejects invalid state transitions', async () => {
    const { id } = await started();
    expect((await as(app, owner.uid).patch(rec('', `${id}/confirm`))).status).toBe(400); // INITIATED
    expect((await as(app, owner.uid).patch(rec('', `${id}/respond`)).send({ action: 'ACCEPT' })).status).toBe(400);

    await as(app, finder.uid).patch(rec('', `${id}/propose`)).send({ proposedLocation: 'Library gate', proposedDateTime: future() });
    const own = await as(app, finder.uid).patch(rec('', `${id}/respond`)).send({ action: 'ACCEPT' });
    expect(own.status).toBe(400);
    expect((await as(app, owner.uid).patch(rec('', `${id}/confirm`))).status).toBe(400); // PROPOSED, not accepted

    await as(app, owner.uid).patch(rec('', `${id}/respond`)).send({ action: 'ACCEPT' });
    await as(app, owner.uid).patch(rec('', `${id}/confirm`));
    await as(app, finder.uid).patch(rec('', `${id}/confirm`));
    // terminal
    expect((await as(app, owner.uid).patch(rec('', `${id}/propose`)).send({ proposedLocation: 'Elsewhere', proposedDateTime: future() })).status).toBe(400);
    expect((await as(app, owner.uid).patch(rec('', `${id}/respond`)).send({ action: 'CANCEL' })).status).toBe(400);
    expect(await status(owner.uid, id)).toBe('COMPLETED');
  });

  it('validates proposals and actions', async () => {
    const { id } = await started();
    const url = rec('', `${id}/propose`);
    expect((await as(app, owner.uid).patch(url).send({ proposedLocation: 'Gate', proposedDateTime: '2001-01-01T00:00:00Z' })).status).toBe(400);
    expect((await as(app, owner.uid).patch(url).send({ proposedLocation: 'Gate', proposedDateTime: 'garbage' })).status).toBe(400);
    expect((await as(app, owner.uid).patch(url).send({ proposedLocation: '', proposedDateTime: future() })).status).toBe(400);
    expect((await as(app, owner.uid).patch(rec('', `${id}/respond`)).send({ action: 'EXPLODE' })).status).toBe(400);
  });

  it('supports counter-proposals by the other party only', async () => {
    const { id } = await started();
    await as(app, finder.uid).patch(rec('', `${id}/propose`)).send({ proposedLocation: 'Library gate', proposedDateTime: future() });
    const own = await as(app, finder.uid).patch(rec('', `${id}/respond`)).send({ action: 'COUNTER', proposedLocation: 'Cafe', proposedDateTime: future() });
    expect(own.status).toBe(400);
    const counter = await as(app, owner.uid).patch(rec('', `${id}/respond`)).send({ action: 'COUNTER', proposedLocation: 'Cafe', proposedDateTime: future() });
    expect(counter.body.data.recovery).toMatchObject({ status: 'PROPOSED', proposedBy: owner.uid, proposedLocation: 'Cafe' });
  });

  it('cancelling releases the reports for matching again', async () => {
    const { id, lost, found, matchId } = await started();
    const res = await as(app, finder.uid).patch(rec('', `${id}/respond`)).send({ action: 'CANCEL' });
    expect(res.body.data.recovery.status).toBe('CANCELLED');
    expect(db.dump('lost_items').find((d) => d.id === lost.id)!.status).toBe('OPEN');
    expect(db.dump('found_items').find((d) => d.id === found.id)!.status).toBe('AVAILABLE');
    expect(db.dump('matches').find((d) => d.id === matchId)!.status).toBe('REJECTED');
  });

  it('allows a dispute only after the handover is accepted', async () => {
    const { id } = await started();
    expect((await as(app, owner.uid).patch(rec('', `${id}/respond`)).send({ action: 'DISPUTE' })).status).toBe(400);
    await toAccepted(id);
    const res = await as(app, owner.uid).patch(rec('', `${id}/respond`)).send({ action: 'DISPUTE' });
    expect(res.body.data.recovery.status).toBe('DISPUTED');
    expect((await as(app, finder.uid).patch(rec('', `${id}/confirm`))).status).toBe(400);
  });

  it('lists only own recoveries; admin sees all; contact details never exposed', async () => {
    const { id } = await started();
    expect((await as(app, owner.uid).get('/api/v1/recoveries')).body.data.recoveries).toHaveLength(1);
    expect((await as(app, stranger.uid).get('/api/v1/recoveries')).body.data.recoveries).toHaveLength(0);
    const adminList = await as(app, admin.uid).get('/api/v1/recoveries?limit=5&status=INITIATED');
    expect(adminList.body.data.recoveries).toHaveLength(1);
    expect(adminList.body.data.pagination.total).toBe(1);
    expect(JSON.stringify((await as(app, owner.uid).get(rec('', id))).body)).not.toMatch(/@example\.com|phone|email/i);
    expect((await as(app, owner.uid).get('/api/v1/recoveries?status=NOPE')).status).toBe(400);
  });
});
