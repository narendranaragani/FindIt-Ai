import { beforeEach, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { VisionAgentService } from '../src/agents/vision/vision.service.js';
import { as, finder, installFakeAuth, owner } from './helpers/factories.js';
import { db, generateContent, storageFiles } from './helpers/fake.js';

const UUID = '3f2b8a52-1c9e-4d7a-9a55-0b6f3c1d2e4f';
const ownPath = `uploads/${owner.uid}/lost-item/${UUID}.jpg`;
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);

const goodAnalysis = {
  itemName: 'Black backpack',
  category: 'Bags',
  brand: null,
  primaryColor: 'Black',
  secondaryColors: [],
  visibleText: [],
  distinctiveFeatures: ['red keychain'],
  physicalCharacteristics: ['two zip compartments'],
  aiDescription: 'A black backpack with a red keychain.',
  isClear: true,
  confidence: 0.85,
  uncertaintyNotes: [],
};

beforeEach(() => {
  installFakeAuth();
  storageFiles.set(ownPath, { buffer: JPEG });
});

describe('Vision Agent', () => {
  it('analyzes an owned image and returns validated structured data', async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(goodAnalysis) });

    const res = await as(app, owner.uid)
      .post('/api/v1/agents/vision/analyze')
      .send({ imagePath: ownPath, purpose: 'lost' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ itemName: 'Black backpack', brand: null, confidence: 0.85 });
    // The model is called with the image bytes and a structured-output schema.
    const call = generateContent.mock.calls[0]![0];
    expect(call.config.responseMimeType).toBe('application/json');
    expect(call.contents[0].inlineData.mimeType).toBe('image/jpeg');
  });

  it('records started/completed activity without sensitive data', async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(goodAnalysis) });
    await as(app, owner.uid).post('/api/v1/agents/vision/analyze').send({ imagePath: ownPath });

    const logs = db.dump('agent_logs');
    expect(logs.map((l) => l.status)).toEqual(['STARTED', 'COMPLETED']);
    expect(JSON.stringify(logs)).not.toContain('test-key');
  });

  it('rejects an invalid image path', async () => {
    const res = await as(app, owner.uid)
      .post('/api/v1/agents/vision/analyze')
      .send({ imagePath: '../../etc/passwd' });
    expect(res.status).toBe(400);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('returns 404 when the image does not exist', async () => {
    const missing = `uploads/${owner.uid}/lost-item/${UUID.replace('3f2b', '0000')}.jpg`;
    const res = await as(app, owner.uid).post('/api/v1/agents/vision/analyze').send({ imagePath: missing });
    expect(res.status).toBe(404);
    expect(res.body.error?.code ?? res.body.code).toBe('IMAGE_NOT_FOUND');
  });

  it("blocks access to another user's image", async () => {
    const res = await as(app, finder.uid).post('/api/v1/agents/vision/analyze').send({ imagePath: ownPath });
    expect(res.status).toBe(403);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('rejects unsupported image content even with an image extension', async () => {
    storageFiles.set(ownPath, { buffer: Buffer.from('GIF89a-not-allowed') });
    const res = await as(app, owner.uid).post('/api/v1/agents/vision/analyze').send({ imagePath: ownPath });
    expect(res.status).toBe(400);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('rejects oversized images', async () => {
    storageFiles.set(ownPath, { buffer: JPEG, size: 6 * 1024 * 1024 });
    const res = await as(app, owner.uid).post('/api/v1/agents/vision/analyze').send({ imagePath: ownPath });
    expect(res.status).toBe(413);
  });

  it('maps Gemini failures to a safe 502 without leaking details', async () => {
    generateContent.mockRejectedValue(new Error('upstream exploded: key=test-key-not-real'));
    const res = await as(app, owner.uid).post('/api/v1/agents/vision/analyze').send({ imagePath: ownPath });
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain('test-key');
    expect(db.dump('agent_logs').at(-1)).toMatchObject({ status: 'FAILED', errorCode: 'AI_SERVICE_ERROR' });
  });

  it('maps Gemini rate limiting to 429', async () => {
    generateContent.mockRejectedValue(Object.assign(new Error('quota'), { status: 429 }));
    const res = await as(app, owner.uid).post('/api/v1/agents/vision/analyze').send({ imagePath: ownPath });
    expect(res.status).toBe(429);
  });

  it('maps timeouts to 504', async () => {
    generateContent.mockRejectedValue(Object.assign(new Error('t'), { name: 'TimeoutError' }));
    const res = await as(app, owner.uid).post('/api/v1/agents/vision/analyze').send({ imagePath: ownPath });
    expect(res.status).toBe(504);
  });

  it.each([
    ['malformed JSON', 'this is { not json'],
    ['a non-object payload', '"just a string"'],
    ['a missing required field', JSON.stringify({ ...goodAnalysis, itemName: undefined })],
    ['an out-of-range confidence', JSON.stringify({ ...goodAnalysis, confidence: 7 })],
  ])('rejects %s from Gemini', async (_label, text) => {
    generateContent.mockResolvedValue({ text });
    const res = await as(app, owner.uid).post('/api/v1/agents/vision/analyze').send({ imagePath: ownPath });
    expect(res.status).toBe(502);
  });

  it('caps confidence and adds a note when the image is unclear', async () => {
    generateContent.mockResolvedValue({
      text: JSON.stringify({ ...goodAnalysis, isClear: false, confidence: 0.95, uncertaintyNotes: [] }),
    });
    const res = await as(app, owner.uid).post('/api/v1/agents/vision/analyze').send({ imagePath: ownPath });
    expect(res.status).toBe(200);
    expect(res.body.data.confidence).toBeLessThanOrEqual(0.5);
    expect(res.body.data.uncertaintyNotes.length).toBeGreaterThan(0);
  });

  it('analyzeSafely never throws and returns null on failure', async () => {
    generateContent.mockRejectedValue(new Error('down'));
    await expect(VisionAgentService.analyzeSafely(ownPath, owner.uid)).resolves.toBeNull();
    await expect(VisionAgentService.analyzeSafely('garbage', owner.uid)).resolves.toBeNull();
  });

  it('requires authentication', async () => {
    const { default: request } = await import('supertest');
    const res = await request(app).post('/api/v1/agents/vision/analyze').send({ imagePath: ownPath });
    expect(res.status).toBe(401);
  });
});
