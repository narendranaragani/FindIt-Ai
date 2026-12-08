import { Timestamp } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { MatchingService } from '../src/agents/matching/matching.service.js';
import { gradeAnswers, isAnswerCorrect } from '../src/agents/verification/verification.grader.js';
import { as, finder, installFakeAuth, owner, seedFound, seedLost, stranger } from './helpers/factories.js';
import { db, generateContent } from './helpers/fake.js';

const SECRETS = ['Rahul', 'Milton'];

async function setup(foundOverrides = {}) {
  const lost = await seedLost(owner.uid);
  const found = await seedFound(finder.uid, foundOverrides);
  const [match] = await MatchingService.findMatchesForLostItem(lost);
  return { lost, found, match: match! };
}

async function start(matchId: string, uid = owner.uid) {
  return as(app, uid).post(`/api/v1/agents/verification/${matchId}/start`);
}

function answersFor(session: { questions: Array<{ id: string }> }, texts: string[]) {
  return { answers: session.questions.map((q, i) => ({ questionId: q.id, answer: texts[i] ?? 'unknown' })) };
}

const RIGHT = ['Property of Rahul Sharma', 'Milton steel bottle'];
const WRONG = ['nothing special', 'a plastic cup'];

beforeEach(() => {
  installFakeAuth();
  generateContent.mockRejectedValue(new Error('off'));
});

describe('answer grading', () => {
  it('accepts equivalent answers and rejects guesses', () => {
    expect(isAnswerCorrect('property of rahul sharma', 'Property of Rahul Sharma')).toBe(true);
    // a partial two-word answer is not enough
    expect(isAnswerCorrect('rahul', 'Rahul Sharma')).toBe(false);
    expect(isAnswerCorrect('a', 'Rahul Sharma')).toBe(false);
    expect(isAnswerCorrect('', 'Rahul Sharma')).toBe(false);
    // dumping many words to hit the answer is rejected
    expect(isAnswerCorrect('rahul bag pen book phone key wallet card cap shoe sock hat', 'Rahul')).toBe(false);
    // reverse containment must not pass
    expect(isAnswerCorrect('the', 'the red bag with the strap')).toBe(false);
  });

  it('requires most questions to be right', () => {
    const exp = [{ id: 'a', answer: 'red' }, { id: 'b', answer: 'blue' }];
    expect(gradeAnswers(exp, [{ questionId: 'a', answer: 'red' }]).passed).toBe(false);
    expect(gradeAnswers(exp, [{ questionId: 'a', answer: 'red' }, { questionId: 'b', answer: 'blue' }]).passed).toBe(true);
  });
});

describe('Verification Agent', () => {
  it('starts a session with finder-private questions and exposes no answers', async () => {
    const { match } = await setup();
    const res = await start(match.id);
    expect(res.status).toBe(201);
    const session = res.body.data.verification;
    expect(session.questions.map((q: { prompt: string }) => q.prompt)).toContain('What is written inside the front pocket?');
    for (const s of SECRETS) expect(JSON.stringify(res.body)).not.toContain(s);
    expect(JSON.stringify(db.dump('verifications'))).not.toContain('Rahul');
  });

  it('does not build questions from public report fields', async () => {
    const { match } = await setup();
    const res = await start(match.id);
    const prompts = JSON.stringify(res.body.data.verification.questions);
    expect(prompts).not.toMatch(/Nike|red keychain|Central Library/);
  });

  it('refuses to start when the finder gave no private details', async () => {
    const { match } = await setup({ privateDetails: [] });
    const res = await start(match.id);
    expect(res.status).toBe(409);
    expect(res.body.error?.code ?? res.body.code).toBe('NO_PRIVATE_DETAILS');
  });

  it('only the lost owner can start; finder and strangers cannot', async () => {
    const { match } = await setup();
    expect((await start(match.id, finder.uid)).status).toBe(403);
    expect((await start(match.id, stranger.uid)).status).toBe(403);
  });

  it('blocks self-verification', async () => {
    const { match } = await setup();
    await db.collection('matches').doc(match.id).update({ foundReporterId: owner.uid });
    const res = await start(match.id);
    expect(res.status).toBe(400);
    expect(res.body.error?.code ?? res.body.code).toBe('SELF_VERIFICATION_FORBIDDEN');
  });

  it('is idempotent: starting twice returns the same session', async () => {
    const { match } = await setup();
    const a = await start(match.id);
    const b = await start(match.id);
    expect(b.body.data.verification.id).toBe(a.body.data.verification.id);
    expect(db.dump('verifications')).toHaveLength(1);
  });

  it('verifies correct answers and updates match and reports', async () => {
    const { match, lost, found } = await setup();
    const session = (await start(match.id)).body.data.verification;
    const res = await as(app, owner.uid)
      .post(`/api/v1/agents/verification/${session.id}/submit`)
      .send(answersFor(session, RIGHT));
    expect(res.status).toBe(200);
    expect(res.body.data.passed).toBe(true);
    expect(res.body.data.verification.status).toBe('VERIFIED');
    expect(db.dump('matches')[0]!.status).toBe('VERIFIED');
    expect(db.dump('lost_items').find((d) => d.id === lost.id)!.status).toBe('MATCHED');
    expect(db.dump('found_items').find((d) => d.id === found.id)!.status).toBe('CLAIMED');
  });

  it('rejects wrong answers without revealing anything and without changing the match', async () => {
    const { match } = await setup();
    const session = (await start(match.id)).body.data.verification;
    const res = await as(app, owner.uid)
      .post(`/api/v1/agents/verification/${session.id}/submit`)
      .send(answersFor(session, WRONG));
    expect(res.body.data.passed).toBe(false);
    expect(res.body.data.attemptsRemaining).toBe(2);
    expect(res.body.data).not.toHaveProperty('matchedCount');
    for (const s of SECRETS) expect(JSON.stringify(res.body)).not.toContain(s);
    expect(db.dump('matches')[0]!.status).toBe('PENDING');
  });

  it('ignores a frontend-supplied verified/passed flag', async () => {
    const { match } = await setup();
    const session = (await start(match.id)).body.data.verification;
    const res = await as(app, owner.uid)
      .post(`/api/v1/agents/verification/${session.id}/submit`)
      .send({ ...answersFor(session, WRONG), passed: true, status: 'VERIFIED' });
    expect(res.body.data.passed).toBe(false);
    expect(db.dump('matches')[0]!.status).toBe('PENDING');
  });

  it('locks after repeated failures, then allows one attempt per cooldown', async () => {
    const { match } = await setup();
    const session = (await start(match.id)).body.data.verification;
    const submit = (texts: string[]) =>
      as(app, owner.uid).post(`/api/v1/agents/verification/${session.id}/submit`).send(answersFor(session, texts));

    for (let i = 0; i < 3; i += 1) await submit(WRONG);
    expect(db.dump('verifications')[0]!.status).toBe('LOCKED');

    const locked = await submit(RIGHT);
    expect(locked.status).toBe(429);
    expect((await start(match.id)).status).toBe(429);
    expect(db.dump('matches')[0]!.status).toBe('PENDING');

    // cooldown elapsed: restarting must NOT reset attempts
    await db.collection('verifications').doc(session.id).update({ cooldownUntil: Timestamp.fromMillis(Date.now() - 1000) });
    const resumed = await start(match.id);
    expect(resumed.body.data.verification.attempts).toBe(3);

    const failAgain = await submit(WRONG);
    expect(failAgain.body.data.verification.status).toBe('LOCKED');

    await db.collection('verifications').doc(session.id).update({ cooldownUntil: Timestamp.fromMillis(Date.now() - 1000) });
    expect((await submit(RIGHT)).body.data.passed).toBe(true);
  });

  it('counts concurrent attempts atomically', async () => {
    const { match } = await setup();
    const session = (await start(match.id)).body.data.verification;
    await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        as(app, owner.uid).post(`/api/v1/agents/verification/${session.id}/submit`).send(answersFor(session, WRONG))
      )
    );
    expect(db.dump('verifications')[0]!.attempts).toBe(3);
  });

  it('rejects submissions on an expired session and allows a fresh start', async () => {
    const { match } = await setup();
    const session = (await start(match.id)).body.data.verification;
    await db.collection('verifications').doc(session.id).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
    const res = await as(app, owner.uid)
      .post(`/api/v1/agents/verification/${session.id}/submit`)
      .send(answersFor(session, RIGHT));
    expect(res.status).toBe(400);
    expect(res.body.error?.code ?? res.body.code).toBe('VERIFICATION_EXPIRED');

    const fresh = await start(match.id);
    expect(fresh.body.data.verification.attempts).toBe(0);
    expect(fresh.body.data.verification.status).toBe('PENDING');
  });

  it('restricts submit and read access to participants', async () => {
    const { match } = await setup();
    const session = (await start(match.id)).body.data.verification;
    const url = `/api/v1/agents/verification/${session.id}`;
    expect((await as(app, finder.uid).post(`${url}/submit`).send(answersFor(session, RIGHT))).status).toBe(403);
    expect((await as(app, stranger.uid).post(`${url}/submit`).send(answersFor(session, RIGHT))).status).toBe(403);
    expect((await as(app, stranger.uid).get(url)).status).toBe(403);
    const asFinder = await as(app, finder.uid).get(url);
    expect(asFinder.status).toBe(200);
    for (const s of SECRETS) expect(JSON.stringify(asFinder.body)).not.toContain(s);
    expect((await as(app, owner.uid).get(`${url}-missing`)).status).toBe(404);
  });

  it('validates submitted answers', async () => {
    const { match } = await setup();
    const session = (await start(match.id)).body.data.verification;
    const url = `/api/v1/agents/verification/${session.id}/submit`;
    expect((await as(app, owner.uid).post(url).send({})).status).toBe(400);
    expect((await as(app, owner.uid).post(url).send({ answers: [{ questionId: 'x', answer: 'y'.repeat(400) }] })).status).toBe(400);
  });

  it('never writes private answers to agent logs', async () => {
    const { match } = await setup();
    const session = (await start(match.id)).body.data.verification;
    await as(app, owner.uid).post(`/api/v1/agents/verification/${session.id}/submit`).send(answersFor(session, RIGHT));
    const logs = JSON.stringify(db.dump('agent_logs'));
    expect(logs).toContain('VERIFICATION');
    for (const s of SECRETS) expect(logs).not.toContain(s);
  });

  it('keeps private details out of found-item API responses', async () => {
    const found = await seedFound(finder.uid);
    for (const url of [`/api/v1/found-items/${found.id}`, '/api/v1/found-items']) {
      const res = await as(app, stranger.uid).get(url);
      expect(JSON.stringify(res.body)).not.toMatch(/Rahul|Milton|privateDetails/);
    }
  });
});
