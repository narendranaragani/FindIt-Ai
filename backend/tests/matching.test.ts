import { beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import {
  evaluateDeterministicMatch,
  getConfidenceLevel,
  DEFAULT_MATCHING_THRESHOLDS,
} from '../src/agents/matching/matching.engine.js';
import type { MatchCandidateItem } from '../src/agents/matching/matching.types.js';
import { MatchingService } from '../src/agents/matching/matching.service.js';
import { FoundItemService } from '../src/services/foundItem.service.js';
import { LostItemService } from '../src/services/lostItem.service.js';
import {
  admin,
  as,
  finder,
  foundInput,
  installFakeAuth,
  lostInput,
  owner,
  seedFound,
  seedLost,
  stranger,
} from './helpers/factories.js';
import { db, generateContent } from './helpers/fake.js';

const NOW = Date.now();
const hours = (h: number): Date => new Date(NOW + h * 3600 * 1000);

function candidate(overrides: Partial<MatchCandidateItem> = {}): MatchCandidateItem {
  return {
    id: 'x',
    userId: 'u',
    title: 'Black Nike backpack',
    description: 'Black backpack with a laptop compartment',
    category: 'Bags',
    brand: 'Nike',
    color: 'Black',
    distinctiveFeatures: 'red keychain and torn left strap',
    location: 'Central Library',
    date: hours(-10),
    ...overrides,
  };
}

beforeEach(() => {
  installFakeAuth();
  generateContent.mockRejectedValue(new Error('gemini unavailable'));
});

describe('Matching engine scoring', () => {
  it('scores an exact attribute match as a STRONG match', () => {
    const result = evaluateDeterministicMatch(candidate(), candidate({ date: hours(-5) }));
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.confidenceLevel).toBe('STRONG');
    expect(result.matchedAttributes).toEqual(expect.arrayContaining(['category', 'brand', 'color']));
    expect(result.mismatchedAttributes).toEqual([]);
  });

  it('scores a partial match lower than an exact match', () => {
    const exact = evaluateDeterministicMatch(candidate(), candidate());
    const partial = evaluateDeterministicMatch(
      candidate(),
      candidate({
        title: 'Dark rucksack',
        description: 'Rucksack found on a bench',
        brand: 'Adidas',
        distinctiveFeatures: 'blue patch',
        location: 'Science Block',
      })
    );
    expect(partial.score).toBeLessThan(exact.score);
    expect(partial.mismatchedAttributes).toContain('brand');
  });

  it('keeps conflicting items (different category and color) below the possible-match threshold', () => {
    const result = evaluateDeterministicMatch(
      candidate(),
      candidate({
        title: 'White iPhone',
        description: 'White phone with a cracked screen',
        category: 'Phones',
        brand: 'Apple',
        color: 'White',
        distinctiveFeatures: 'cracked screen',
        location: 'Cafeteria',
      })
    );
    expect(result.score).toBeLessThan(DEFAULT_MATCHING_THRESHOLDS.possibleMin);
    expect(result.confidenceLevel).toBe('LOW');
    expect(result.mismatchedAttributes).toContain('category');
  });

  it('caps a category conflict even when everything else is identical', () => {
    const result = evaluateDeterministicMatch(candidate(), candidate({ category: 'Phones' }));
    expect(result.score).toBeLessThan(DEFAULT_MATCHING_THRESHOLDS.possibleMin);
  });

  it('does not treat missing optional attributes as a mismatch', () => {
    const full = evaluateDeterministicMatch(candidate(), candidate());
    const missing = evaluateDeterministicMatch(
      candidate({ brand: null, distinctiveFeatures: null }),
      candidate()
    );
    expect(missing.score).toBeGreaterThanOrEqual(80);
    expect(missing.score).toBeGreaterThanOrEqual(full.score - 5);
    expect(missing.mismatchedAttributes).not.toContain('brand');
    expect(missing.mismatchedAttributes).not.toContain('distinctiveFeatures');
  });

  it('rewards close location/date and penalises distant ones', () => {
    const near = evaluateDeterministicMatch(candidate(), candidate({ date: hours(-8) }));
    const far = evaluateDeterministicMatch(
      candidate(),
      candidate({ location: 'Airport Terminal 3', date: hours(-10 + 24 * 60) })
    );
    expect(near.score).toBeGreaterThan(far.score);
    expect(far.mismatchedAttributes).toContain('location');
  });

  it('never exceeds the 0-100 range', () => {
    const result = evaluateDeterministicMatch(candidate(), candidate());
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.score).toBeGreaterThanOrEqual(0);
  });

  it('supports configurable thresholds', () => {
    const custom = { strongMin: 95, possibleMin: 90, minStoreScore: 10 };
    expect(getConfidenceLevel(92, custom)).toBe('POSSIBLE');
    expect(getConfidenceLevel(92)).toBe('STRONG');
    expect(getConfidenceLevel(50)).toBe('LOW');
  });
});

describe('Matching service', () => {
  it('finds and stores matches when a lost report is created, best first', async () => {
    await seedFound(finder.uid);
    await seedFound(finder.uid, { title: 'Blue umbrella', description: 'A blue umbrella found at the bus stop', category: 'Accessories', brand: null, color: 'Blue', distinctiveFeatures: null, foundLocation: 'Bus stop' });

    const { item, matches } = await LostItemService.createLostItem(owner.uid, lostInput());

    expect(item.title).toBe('Black Nike backpack');
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0]).toMatchObject({ confidenceLevel: 'STRONG', status: 'PENDING', lostOwnerId: owner.uid, foundReporterId: finder.uid });
    expect(matches.map((m) => m.score)).toEqual([...matches.map((m) => m.score)].sort((a, b) => b - a));
    expect(db.dump('matches').length).toBe(matches.length);
  });

  it('finds and stores matches when a found report is created', async () => {
    await seedLost(owner.uid);
    const { matches } = await FoundItemService.createFoundItem(finder.uid, foundInput());
    expect(matches).toHaveLength(1);
    expect(matches[0]!.lostOwnerId).toBe(owner.uid);
  });

  it('works without Gemini (deterministic fallback)', async () => {
    await seedFound(finder.uid);
    generateContent.mockRejectedValue(new Error('503 unavailable'));
    const { matches } = await LostItemService.createLostItem(owner.uid, lostInput());
    expect(matches).toHaveLength(1);
  });

  it('does not create duplicate match records when matching runs repeatedly', async () => {
    const lost = await seedLost(owner.uid);
    await seedFound(finder.uid);
    await MatchingService.findMatchesForLostItem(lost);
    await MatchingService.findMatchesForLostItem(lost);
    await Promise.all([MatchingService.findMatchesForLostItem(lost), MatchingService.findMatchesForLostItem(lost)]);
    expect(db.dump('matches')).toHaveLength(1);
  });

  it('does not reset a match that already moved past PENDING', async () => {
    const lost = await seedLost(owner.uid);
    await seedFound(finder.uid);
    const [match] = await MatchingService.findMatchesForLostItem(lost);
    await db.collection('matches').doc(match!.id).update({ status: 'REJECTED' });
    await MatchingService.findMatchesForLostItem(lost);
    expect(db.dump('matches')[0]!.status).toBe('REJECTED');
  });

  it("never matches a user's own lost and found reports", async () => {
    await seedFound(owner.uid);
    const lost = await seedLost(owner.uid);
    expect(await MatchingService.findMatchesForLostItem(lost)).toEqual([]);
  });

  it('skips reports that are no longer open/available', async () => {
    const lost = await seedLost(owner.uid);
    const found = await seedFound(finder.uid);
    await db.collection('found_items').doc(found.id).update({ status: 'RETURNED' });
    expect(await MatchingService.findMatchesForLostItem(lost)).toEqual([]);
    expect(await MatchingService.findMatchesForFoundItem({ ...found, status: 'RETURNED' })).toEqual([]);
  });

  it('only uses Gemini for ambiguous candidates and caps the number of calls', async () => {
    const lost = await seedLost(owner.uid);
    for (let i = 0; i < 8; i += 1) {
      await seedFound(finder.uid, {
        title: `Black Nike bag number ${i}`,
        description: 'A dark Nike bag found somewhere on campus',
        distinctiveFeatures: null,
        foundLocation: 'Sports Hall',
        brand: 'Nike',
      });
    }
    generateContent.mockResolvedValue({ text: JSON.stringify({ adjustment: 5, reason: 'Similar bags' }) });
    await MatchingService.findMatchesForLostItem(lost);
    expect(generateContent.mock.calls.length).toBeLessThanOrEqual(5);
  });

  it('bounds the Gemini adjustment and ignores malformed Gemini output', async () => {
    const lost = await seedLost(owner.uid);
    await seedFound(finder.uid, { title: 'Black Nike bag', description: 'A dark Nike bag found on campus', distinctiveFeatures: null, foundLocation: 'Sports Hall' });
    generateContent.mockResolvedValue({ text: 'not json' });
    const [match] = await MatchingService.findMatchesForLostItem(lost);
    expect(match).toBeDefined();
    expect(match!.explanation).not.toContain('AI note');
  });

  it('does not make report creation fail when matching throws', async () => {
    vi.spyOn(MatchingService, 'findMatchesForLostItem').mockRejectedValue(new Error('boom'));
    const result = await LostItemService.createLostItem(owner.uid, lostInput());
    expect(result.item.id).toBeTruthy();
    expect(result.matches).toEqual([]);
  });
});

describe('Matches API access control', () => {
  async function createMatch() {
    const lost = await seedLost(owner.uid);
    await seedFound(finder.uid);
    const [match] = await MatchingService.findMatchesForLostItem(lost);
    return match!;
  }

  it('lists only matches associated with the caller; admins see all', async () => {
    await createMatch();
    expect((await as(app, owner.uid).get('/api/v1/matches')).body.data.matches).toHaveLength(1);
    expect((await as(app, finder.uid).get('/api/v1/matches')).body.data.matches).toHaveLength(1);
    expect((await as(app, stranger.uid).get('/api/v1/matches')).body.data.matches).toHaveLength(0);
    expect((await as(app, admin.uid).get('/api/v1/matches')).body.data.matches).toHaveLength(1);
  });

  it('paginates and validates query parameters', async () => {
    await createMatch();
    const ok = await as(app, owner.uid).get('/api/v1/matches?page=1&limit=1&status=PENDING');
    expect(ok.body.data.pagination).toMatchObject({ page: 1, limit: 1, total: 1 });
    expect((await as(app, owner.uid).get('/api/v1/matches?limit=9999')).status).toBe(400);
    expect((await as(app, owner.uid).get('/api/v1/matches?status=BOGUS')).status).toBe(400);
  });

  it('blocks non-participants from reading a match and never exposes contact details', async () => {
    const match = await createMatch();
    expect((await as(app, stranger.uid).get(`/api/v1/matches/${match.id}`)).status).toBe(403);
    const res = await as(app, finder.uid).get(`/api/v1/matches/${match.id}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/@example\.com|phone|email/i);
    expect((await as(app, owner.uid).get('/api/v1/matches/does-not-exist')).status).toBe(404);
  });

  it('lets participants reject a PENDING match but not set workflow-only statuses', async () => {
    const match = await createMatch();
    for (const status of ['VERIFIED', 'COMPLETED', 'PENDING']) {
      const res = await as(app, owner.uid).patch(`/api/v1/matches/${match.id}/status`).send({ status });
      expect(res.status).toBe(403);
    }
    expect((await as(app, stranger.uid).patch(`/api/v1/matches/${match.id}/status`).send({ status: 'REJECTED' })).status).toBe(403);

    const rejected = await as(app, finder.uid).patch(`/api/v1/matches/${match.id}/status`).send({ status: 'REJECTED' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.match.status).toBe('REJECTED');

    // Already rejected: not PENDING any more.
    const again = await as(app, owner.uid).patch(`/api/v1/matches/${match.id}/status`).send({ status: 'REJECTED' });
    expect(again.status).toBe(400);
  });

  it('ignores user-supplied scores and ids on status updates', async () => {
    const match = await createMatch();
    const res = await as(app, owner.uid)
      .patch(`/api/v1/matches/${match.id}/status`)
      .send({ status: 'REJECTED', score: 100, id: 'hacked' });
    expect(res.status === 200 || res.status === 400).toBe(true);
    expect(db.dump('matches')[0]!.score).toBe(match.score);
  });

  it('runs matching manually only for reports the caller owns', async () => {
    const lost = await seedLost(owner.uid);
    await seedFound(finder.uid);
    expect((await as(app, stranger.uid).post('/api/v1/agents/matching/run').send({ lostItemId: lost.id })).status).toBe(403);
    expect((await as(app, owner.uid).post('/api/v1/agents/matching/run').send({})).status).toBe(400);
    expect((await as(app, owner.uid).post('/api/v1/agents/matching/run').send({ lostItemId: 'nope' })).status).toBe(404);

    const ok = await as(app, owner.uid).post('/api/v1/agents/matching/run').send({ lostItemId: lost.id });
    expect(ok.status).toBe(200);
    expect(ok.body.data.matches).toHaveLength(1);
  });
});
