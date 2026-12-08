import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { as, admin, finder, foundInput, installFakeAuth, lostInput, owner } from './helpers/factories.js';
import { db, generateContent } from './helpers/fake.js';

beforeEach(() => {
  installFakeAuth();
  generateContent.mockRejectedValue(new Error('off'));
});

describe('route mounting', () => {
  it.each([
    ['post', '/api/v1/agents/vision/analyze'],
    ['post', '/api/v1/agents/matching/run'],
    ['get', '/api/v1/matches'],
    ['get', '/api/v1/matches/abc'],
    ['patch', '/api/v1/matches/abc/status'],
    ['post', '/api/v1/agents/verification/abc/start'],
    ['post', '/api/v1/agents/verification/abc/submit'],
    ['get', '/api/v1/agents/verification/abc'],
    ['post', '/api/v1/agents/recovery/abc/start'],
    ['patch', '/api/v1/agents/recovery/abc/propose'],
    ['patch', '/api/v1/agents/recovery/abc/respond'],
    ['patch', '/api/v1/agents/recovery/abc/confirm'],
    ['get', '/api/v1/agents/recovery/abc'],
    ['get', '/api/v1/recoveries'],
    ['get', '/api/v1/agents/logs'],
  ] as const)('%s %s is mounted and requires authentication', async (method, url) => {
    const res = await request(app)[method](url);
    expect(res.status).toBe(401);
  });

  it('keeps existing endpoints working', async () => {
    expect((await request(app).get('/api/v1/health')).status).toBe(200);
    const lost = await as(app, owner.uid).post('/api/v1/lost-items').send({ ...lostInput(), lastSeenDate: lostInput().lastSeenDate.toISOString() });
    expect(lost.status).toBe(201);
    expect(lost.body.data.item.title).toBe('Black Nike backpack');
    const found = await as(app, finder.uid).post('/api/v1/found-items').send({ ...foundInput(), foundDate: foundInput().foundDate.toISOString() });
    expect(found.status).toBe(201);
    expect(found.body.data.matches).toHaveLength(1);
    expect(JSON.stringify(found.body)).not.toMatch(/Rahul|privateDetails/);
    expect((await as(app, owner.uid).get('/api/v1/lost-items')).status).toBe(200);
    expect((await as(app, owner.uid).get(`/api/v1/found-items/${found.body.data.item.id}`)).status).toBe(200);
  });

  it('rejects malformed private details on found items', async () => {
    const res = await as(app, finder.uid).post('/api/v1/found-items').send({
      ...foundInput(), foundDate: new Date().toISOString(), privateDetails: [{ question: 'x', answer: '' }],
    });
    expect(res.status).toBe(400);
  });
});

describe('agent logs', () => {
  it('is admin-only, paginated and filterable', async () => {
    await as(app, owner.uid).post('/api/v1/lost-items').send({ ...lostInput(), lastSeenDate: new Date().toISOString() });
    expect(db.dump('agent_logs').length).toBeGreaterThan(0);

    expect((await as(app, owner.uid).get('/api/v1/agents/logs')).status).toBe(403);

    const all = await as(app, admin.uid).get('/api/v1/agents/logs?limit=1');
    expect(all.status).toBe(200);
    expect(all.body.data.logs).toHaveLength(1);
    expect(all.body.data.pagination.total).toBeGreaterThan(1);

    const filtered = await as(app, admin.uid).get('/api/v1/agents/logs?agentType=MATCHING&status=COMPLETED');
    expect(filtered.body.data.logs.every((l: { agentType: string; status: string }) => l.agentType === 'MATCHING' && l.status === 'COMPLETED')).toBe(true);
    expect((await as(app, admin.uid).get('/api/v1/agents/logs?agentType=NOPE')).status).toBe(400);
  });
});

describe('report creation with optional image analysis', () => {
  const UUID = '3f2b8a52-1c9e-4d7a-9a55-0b6f3c1d2e4f';
  const body = () => ({ ...lostInput(), lastSeenDate: new Date().toISOString(), imagePath: `uploads/${owner.uid}/lost-item/${UUID}.jpg` });

  it('does not fail creation when image analysis is unavailable', async () => {
    const res = await as(app, owner.uid).post('/api/v1/lost-items').send(body());
    expect(res.status).toBe(201);
    expect(res.body.data.visionAnalysis).toBeNull();
  });

  it('returns analysis separately and preserves the original description', async () => {
    const { storageFiles } = await import('./helpers/fake.js');
    storageFiles.set(body().imagePath, { buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) });
    generateContent.mockResolvedValue({ text: JSON.stringify({
      itemName: 'Backpack', category: 'Bags', brand: null, primaryColor: 'Black', secondaryColors: [], visibleText: [],
      distinctiveFeatures: [], physicalCharacteristics: [], aiDescription: 'A bag', isClear: true, confidence: 0.8, uncertaintyNotes: [],
    }) });
    const res = await as(app, owner.uid).post('/api/v1/lost-items').send(body());
    expect(res.status).toBe(201);
    expect(res.body.data.visionAnalysis.itemName).toBe('Backpack');
    expect(res.body.data.item.description).toBe(lostInput().description);
  });

  it("rejects another user's image path", async () => {
    const res = await as(app, finder.uid).post('/api/v1/lost-items').send(body());
    expect(res.status).toBe(201);
    expect(res.body.data.visionAnalysis).toBeNull();
  });
});
