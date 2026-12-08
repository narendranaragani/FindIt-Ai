import { afterEach, beforeEach, vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = 'test-key-not-real';
process.env.GEMINI_MODEL = 'test-model';

vi.mock('../src/config/firebase.js', async () => {
  const fake = await import('./helpers/fake.js');
  return { db: fake.db, storage: fake.storage, auth: {}, admin: {} };
});

vi.mock('../src/config/gemini.js', async () => {
  const fake = await import('./helpers/fake.js');
  return { getGeminiClient: () => fake.geminiClient };
});


beforeEach(async () => {
  const fake = await import('./helpers/fake.js');
  fake.db.reset();
  fake.storageFiles.clear();
  fake.generateContent.mockReset();
  // Silence expected error logging from failure-path tests.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});
