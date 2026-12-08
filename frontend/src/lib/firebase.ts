import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

/** True when all Firebase web-app settings are present in the environment. */
export const firebaseConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);

const app: FirebaseApp | null = firebaseConfigured
  ? (getApps()[0] ?? initializeApp(config as Record<string, string>))
  : null;

export const firebaseAuth: Auth | null = app ? getAuth(app) : null;
