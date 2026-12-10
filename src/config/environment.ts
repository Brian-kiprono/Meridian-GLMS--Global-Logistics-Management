import { OperatingMode } from '../types/domain';

export interface RuntimeEnvironmentConfig {
  appMode: OperatingMode;
  mapStyleUrl: string;
  firebaseConfigured: boolean;
  firebaseConfig: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
  };
}

export function getRuntimeConfig(): RuntimeEnvironmentConfig {
  const env = import.meta.env;
  const firebaseConfig = {
    apiKey: String(env.VITE_FIREBASE_API_KEY ?? ''),
    authDomain: String(env.VITE_FIREBASE_AUTH_DOMAIN ?? ''),
    projectId: String(env.VITE_FIREBASE_PROJECT_ID ?? ''),
    storageBucket: String(env.VITE_FIREBASE_STORAGE_BUCKET ?? ''),
    messagingSenderId: String(env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? ''),
    appId: String(env.VITE_FIREBASE_APP_ID ?? ''),
  };

  const firebaseConfigured = Boolean(
    firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId
  );

  const requestedMode = env.VITE_APP_MODE === 'firebase' ? 'firebase' : 'local';
  const appMode: OperatingMode = requestedMode === 'firebase' && firebaseConfigured ? 'firebase' : 'local';

  return {
    appMode,
    mapStyleUrl: String(env.VITE_MAP_STYLE_URL ?? ''),
    firebaseConfigured,
    firebaseConfig,
  };
}
