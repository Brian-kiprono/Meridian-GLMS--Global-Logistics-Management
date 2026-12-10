import { RoleId } from '../../types/domain';

export interface AuthSession {
  userId: string;
  name: string;
  email: string;
  role: RoleId;
  customerId?: string;
  emailVerified: boolean;
  authMode: 'local_demo' | 'firebase_auth';
}

export interface AuthenticationService {
  getMode(): 'local_demo' | 'firebase_auth';
  signInWithEmail(email: string, password: string): Promise<AuthSession>;
  sendPasswordReset(email: string): Promise<void>;
  signOut(): Promise<void>;
}

/**
 * Production Firebase Auth Adapter Blueprint.
 * Uses Firebase Auth SDK (signInWithEmailAndPassword, sendPasswordResetEmail,
 * sendEmailVerification, signOut) and custom claims / Firestore user role lookup
 * when `firebase` is installed and configured.
 */
export class FirebaseAuthAdapter implements AuthenticationService {
  getMode(): 'firebase_auth' {
    return 'firebase_auth';
  }

  async signInWithEmail(_email: string, _password: string): Promise<AuthSession> {
    throw new Error(
      'Firebase Authentication is not active in Local Demo Mode. Configure VITE_FIREBASE_* environment variables and install the `firebase` SDK to enable production sign-in.'
    );
  }

  async sendPasswordReset(_email: string): Promise<void> {
    throw new Error('Password reset requires active Firebase Authentication.');
  }

  async signOut(): Promise<void> {
    // Handled by Firebase signOut(auth) when active
  }
}
