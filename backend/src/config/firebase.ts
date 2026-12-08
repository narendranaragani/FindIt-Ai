import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as admin from 'firebase-admin/app';
import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage, type Storage } from 'firebase-admin/storage';
import { env } from './env.js';

interface RawServiceAccount {
  project_id?: unknown;
  client_email?: unknown;
  private_key?: unknown;
  projectId?: unknown;
  clientEmail?: unknown;
  privateKey?: unknown;
}

// Resolved lazily: only needed locally, and unavailable on Cloudflare Workers.
function serviceAccountPath(): string {
  const dirname = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(dirname, '../../serviceAccountKey.json');
}

function readNonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function loadServiceAccountFromEnv(): ServiceAccount | undefined {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  let raw: RawServiceAccount = {};
  if (json) {
    try {
      raw = JSON.parse(json.startsWith('{') ? json : Buffer.from(json, 'base64').toString('utf-8'));
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT must be valid JSON (or base64-encoded JSON).');
    }
  } else if (process.env.FIREBASE_PROJECT_ID) {
    raw = {
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY,
    };
  } else {
    return undefined;
  }
  const projectId = readNonEmptyString(raw.project_id ?? raw.projectId);
  const clientEmail = readNonEmptyString(raw.client_email ?? raw.clientEmail);
  const privateKey = readNonEmptyString(raw.private_key ?? raw.privateKey)?.replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      'Incomplete Firebase credentials in environment. Required: project_id, client_email, private_key.'
    );
  }
  return { projectId, clientEmail, privateKey };
}

function loadServiceAccount(filePath: string): ServiceAccount {
  if (!existsSync(filePath)) {
    throw new Error(
      `Firebase credentials file not found at "${filePath}". ` +
        'Place your Firebase service account JSON at "backend/serviceAccountKey.json".'
    );
  }

  let rawContent: string;
  try {
    rawContent = readFileSync(filePath, 'utf-8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to read Firebase credentials file at "${filePath}": ${reason}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    throw new Error(
      `Invalid JSON in Firebase credentials file at "${filePath}". ` +
        'Ensure "backend/serviceAccountKey.json" contains valid JSON.'
    );
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error(
      `Invalid Firebase credentials format in "${filePath}": expected a JSON object.`
    );
  }

  const raw = parsed as RawServiceAccount;
  const projectId = readNonEmptyString(raw.project_id ?? raw.projectId);
  const clientEmail = readNonEmptyString(raw.client_email ?? raw.clientEmail);
  const privateKey = readNonEmptyString(raw.private_key ?? raw.privateKey);

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      `Incomplete Firebase service account credentials in "${filePath}". ` +
        'Required fields: project_id, client_email, and private_key.'
    );
  }

  return { projectId, clientEmail, privateKey };
}

function getOrInitializeFirebaseApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const serviceAccount = loadServiceAccountFromEnv() ?? loadServiceAccount(serviceAccountPath());
  const storageBucket = env.firebaseStorageBucket ?? `${serviceAccount.projectId}.firebasestorage.app`;

  return initializeApp({
    credential: cert(serviceAccount),
    storageBucket,
  });
}

const firebaseApp: App = getOrInitializeFirebaseApp();
const db: Firestore = getFirestore(firebaseApp);
const auth: Auth = getAuth(firebaseApp);
const storage: Storage = getStorage(firebaseApp);

export { admin, db, auth, storage };
