import { GoogleGenAI } from '@google/genai';
import { AppError } from '../types/errors.js';
import { env } from './env.js';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

/**
 * Returns a configured Google Gen AI SDK client using `GEMINI_API_KEY`.
 * Throws a 503 AppError if the API key is not configured.
 */
export function getGeminiClient(): GoogleGenAI {
  const apiKey = env.geminiApiKey;
  if (!apiKey) {
    throw new AppError(
      503,
      'Gemini AI is not configured. Set GEMINI_API_KEY in backend environment variables.',
      'GEMINI_NOT_CONFIGURED'
    );
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }

  return cachedClient;
}
