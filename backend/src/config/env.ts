import dotenv from 'dotenv';

dotenv.config();

type NodeEnv = 'development' | 'production' | 'test';

function parseNodeEnv(value: string | undefined): NodeEnv {
  if (value === 'production' || value === 'test' || value === 'development') {
    return value;
  }
  return 'development';
}

function parsePort(value: string | undefined): number {
  if (!value) {
    return 5000;
  }
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value: "${value}". Must be an integer between 1 and 65535.`);
  }
  return port;
}

function parseCorsOrigins(value: string | undefined, nodeEnv: NodeEnv): string[] {
  if (!value || !value.trim()) {
    return nodeEnv === 'production' ? [] : ['http://localhost:5173'];
  }
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*');
}

function parseStorageBucket(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  const normalized = value.trim().replace(/^gs:\/\//i, '').replace(/\/+$/, '');
  return normalized.length > 0 ? normalized : undefined;
}

function parsePositiveTimeoutMs(value: string | undefined, defaultValue: number): number {
  if (!value || !value.trim()) {
    return defaultValue;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1000 || parsed > 120000) {
    throw new Error(
      `Invalid GEMINI_REQUEST_TIMEOUT_MS value: "${value}". Must be an integer between 1000 and 120000.`
    );
  }
  return parsed;
}

function parseNumberInRange(
  name: string,
  value: string | undefined,
  defaultValue: number,
  min: number,
  max: number
): number {
  if (!value || !value.trim()) {
    return defaultValue;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(`Invalid ${name} value: "${value}". Must be a number between ${min} and ${max}.`);
  }
  return parsed;
}

const nodeEnv = parseNodeEnv(process.env.NODE_ENV);

const matchStrongMin = parseNumberInRange('MATCH_STRONG_THRESHOLD', process.env.MATCH_STRONG_THRESHOLD, 80, 1, 100);
const matchPossibleMin = parseNumberInRange('MATCH_POSSIBLE_THRESHOLD', process.env.MATCH_POSSIBLE_THRESHOLD, 60, 0, 100);
if (matchPossibleMin >= matchStrongMin) {
  throw new Error('MATCH_POSSIBLE_THRESHOLD must be lower than MATCH_STRONG_THRESHOLD.');
}

/**
 * Validated runtime configuration loaded from environment variables.
 */
export const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: parsePort(process.env.PORT),
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN, nodeEnv),
  firebaseStorageBucket: parseStorageBucket(process.env.FIREBASE_STORAGE_BUCKET),
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
  geminiVisionModel:
    process.env.GEMINI_MODEL?.trim() ||
    process.env.GEMINI_VISION_MODEL?.trim() ||
    'gemini-2.5-flash',
  geminiRequestTimeoutMs: parsePositiveTimeoutMs(process.env.GEMINI_REQUEST_TIMEOUT_MS, 30000),
  matching: {
    strongMin: matchStrongMin,
    possibleMin: matchPossibleMin,
    minStoreScore: parseNumberInRange('MATCH_MIN_STORE_SCORE', process.env.MATCH_MIN_STORE_SCORE, 45, 0, 100),
    weights: {
      category: parseNumberInRange('MATCH_WEIGHT_CATEGORY', process.env.MATCH_WEIGHT_CATEGORY, 15, 0, 100),
      brand: parseNumberInRange('MATCH_WEIGHT_BRAND', process.env.MATCH_WEIGHT_BRAND, 15, 0, 100),
      color: parseNumberInRange('MATCH_WEIGHT_COLOR', process.env.MATCH_WEIGHT_COLOR, 15, 0, 100),
      distinctiveFeatures: parseNumberInRange('MATCH_WEIGHT_FEATURES', process.env.MATCH_WEIGHT_FEATURES, 20, 0, 100),
      descriptionSimilarity: parseNumberInRange('MATCH_WEIGHT_DESCRIPTION', process.env.MATCH_WEIGHT_DESCRIPTION, 15, 0, 100),
      location: parseNumberInRange('MATCH_WEIGHT_LOCATION', process.env.MATCH_WEIGHT_LOCATION, 10, 0, 100),
      dateTime: parseNumberInRange('MATCH_WEIGHT_DATETIME', process.env.MATCH_WEIGHT_DATETIME, 10, 0, 100),
    },
  },
  verification: {
    maxAttempts: parseNumberInRange('VERIFICATION_MAX_ATTEMPTS', process.env.VERIFICATION_MAX_ATTEMPTS, 3, 1, 10),
    cooldownMinutes: parseNumberInRange('VERIFICATION_COOLDOWN_MINUTES', process.env.VERIFICATION_COOLDOWN_MINUTES, 15, 1, 1440),
    sessionTtlHours: parseNumberInRange('VERIFICATION_SESSION_TTL_HOURS', process.env.VERIFICATION_SESSION_TTL_HOURS, 24, 1, 168),
  },
} as const;
