import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Initialize Firebase App safely
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// CRITICAL: Pass firestoreDatabaseId from firebase-applet-config.json
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function createDriveGoogleProvider(): GoogleAuthProvider {
  const driveProvider = new GoogleAuthProvider();
  driveProvider.addScope('https://www.googleapis.com/auth/drive');
  driveProvider.addScope('https://www.googleapis.com/auth/drive.file');
  driveProvider.addScope('https://www.googleapis.com/auth/drive.readonly');
  driveProvider.addScope('https://www.googleapis.com/auth/drive.metadata.readonly');
  driveProvider.setCustomParameters({ prompt: 'select_account' });
  return driveProvider;
}

export function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');

  switch (code) {
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing authentication.';
    case 'auth/cancelled-popup-request':
      return 'A sign-in window is already open. Complete or close it before trying again.';
    case 'auth/unauthorized-domain':
      return `This domain (${typeof window !== 'undefined' ? window.location.hostname : 'current host'}) is not yet listed under Firebase Authorized Domains.`;
    case 'auth/network-request-failed':
      return 'Network error while contacting Google Sign-In. Check your connection and retry.';
    case 'auth/internal-error':
      return 'Google Sign-In encountered a browser popup/cookie restriction. Enable third-party cookies or open the app in a dedicated tab and retry.';
    default:
      return rawMessage || 'Google Sign-In failed. Please try again.';
  }
}

// Validation Synchronicity Constants (Mirrored verbatim from firebase-blueprint.json)
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX_LENGTH: 128,
  EMAIL_MAX_LENGTH: 254,
  DISPLAY_NAME_MAX_LENGTH: 120,
  PHOTO_URL_MAX_LENGTH: 1024,
  DIRECTIVE_TITLE_MAX_LENGTH: 200,
  DIRECTIVE_CATEGORY_MAX_LENGTH: 80,
  SUMMARY_MAX_LENGTH: 2000,
  CANON_TOKEN_MAX_LENGTH: 64,
  HARMONIC_RESONANCE_MAX_LENGTH: 64,
  MODE_MAX_LENGTH: 64,
  SNAPSHOT_LABEL_MAX_LENGTH: 120,
  COMPLETED_TASKS_MAX_ITEMS: 50,
  TASK_ID_MAX_LENGTH: 32,
  ACTION_TITLE_MAX_LENGTH: 160,
  ACTION_DESC_MAX_LENGTH: 600,
} as const;

export function sanitizeString(val: unknown, maxLength: number, fallback = ''): string {
  const str = typeof val === 'string' ? val.trim() : fallback;
  if (!str) return fallback.slice(0, maxLength);
  return str.slice(0, maxLength);
}

export function sanitizeId(val: unknown, fallbackPrefix = 'id'): string {
  const raw = typeof val === 'string' ? val.trim() : '';
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, BLUEPRINT_LIMITS.ID_MAX_LENGTH);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

export function isSafeHttpUrl(val: unknown): val is string {
  if (typeof val !== 'string' || !val.trim()) return false;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<'connected' | 'offline' | 'error'> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return 'connected';
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return 'offline';
    }
    // Permission denied or missing document still confirms live server reachability
    return 'connected';
  }
}

testConnection();
