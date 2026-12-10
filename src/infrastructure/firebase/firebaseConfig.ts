import { getRuntimeConfig } from '../../config/environment';

/**
 * Firebase Integration Configuration Module
 *
 * Local Demo Mode works without Firebase installed.
 * To enable Production Mode:
 * 1. `npm install firebase`
 * 2. Populate VITE_FIREBASE_* variables in `.env`
 * 3. Set VITE_APP_MODE="firebase"
 * 4. Deploy `firestore.rules`, `storage.rules`, and `firestore.indexes.json`
 */
export function getFirebaseRuntimeStatus() {
  const cfg = getRuntimeConfig();
  return {
    configured: cfg.firebaseConfigured,
    active: cfg.appMode === 'firebase',
    projectId: cfg.firebaseConfig.projectId || null,
    authDomain: cfg.firebaseConfig.authDomain || null,
    storageBucket: cfg.firebaseConfig.storageBucket || null,
  };
}

export interface FirebaseAdapterInstructions {
  sdkPackage: string;
  requiredEnvVars: string[];
  rulesFiles: string[];
}

export const FIREBASE_SETUP_MANIFEST: FirebaseAdapterInstructions = {
  sdkPackage: 'firebase',
  requiredEnvVars: [
    'VITE_APP_MODE=firebase',
    'VITE_FIREBASE_API_KEY',
    'VITE_FIREBASE_AUTH_DOMAIN',
    'VITE_FIREBASE_PROJECT_ID',
    'VITE_FIREBASE_STORAGE_BUCKET',
    'VITE_FIREBASE_MESSAGING_SENDER_ID',
    'VITE_FIREBASE_APP_ID',
  ],
  rulesFiles: ['firestore.rules', 'storage.rules', 'firestore.indexes.json'],
};
