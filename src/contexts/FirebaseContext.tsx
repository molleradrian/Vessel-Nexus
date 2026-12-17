import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  GoogleAuthProvider,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  createDriveGoogleProvider,
  formatFirebaseAuthError,
  testConnection,
  handleFirestoreError,
  OperationType,
  BLUEPRINT_LIMITS,
  sanitizeString,
} from '../firebase';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAuthenticated: boolean;
  authLoading: boolean;
  authError: string | null;
  driveAccessToken: string | null;
  connectionStatus: 'checking' | 'connected' | 'offline' | 'error';
  signInWithGoogle: () => Promise<User | null>;
  signInWithDriveAccess: () => Promise<{ user: User; accessToken: string } | null>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(undefined);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'checking' | 'connected' | 'offline' | 'error'>('checking');
  const signingInRef = useRef(false);

  // Verify Firestore connectivity on mount
  useEffect(() => {
    let mounted = true;
    testConnection().then((status) => {
      if (mounted) {
        setConnectionStatus(status);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Sync verified user profile to PII-isolated Firestore path
  const syncUserProfile = useCallback(async (currentUser: User) => {
    if (!currentUser.emailVerified || !currentUser.email) {
      return;
    }

    const profilePath = `users/${currentUser.uid}/private/profile`;
    const profileRef = doc(db, 'users', currentUser.uid, 'private', 'profile');

    const safeEmail = sanitizeString(currentUser.email, BLUEPRINT_LIMITS.EMAIL_MAX_LENGTH);
    const safeDisplayName = sanitizeString(
      currentUser.displayName || currentUser.email.split('@')[0],
      BLUEPRINT_LIMITS.DISPLAY_NAME_MAX_LENGTH,
      'Vessel Operator'
    );
    const safePhotoURL = currentUser.photoURL
      ? sanitizeString(currentUser.photoURL, BLUEPRINT_LIMITS.PHOTO_URL_MAX_LENGTH)
      : undefined;

    try {
      const existingSnap = await getDoc(profileRef);
      if (!existingSnap.exists()) {
        const createPayload: Record<string, unknown> = {
          uid: currentUser.uid,
          email: safeEmail,
          displayName: safeDisplayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (safePhotoURL) {
          createPayload.photoURL = safePhotoURL;
        }
        await setDoc(profileRef, createPayload);
      } else {
        const updatePayload: Record<string, unknown> = {
          email: safeEmail,
          displayName: safeDisplayName,
          updatedAt: serverTimestamp(),
        };
        if (safePhotoURL) {
          updatePayload.photoURL = safePhotoURL;
        }
        await updateDoc(profileRef, updatePayload);
      }
    } catch (error) {
      // Log contextual Firestore error info without crashing non-blocking profile sync
      try {
        handleFirestoreError(error, OperationType.WRITE, profilePath);
      } catch (formattedErr) {
        console.warn('Profile sync warning:', formattedErr);
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        void syncUserProfile(currentUser);
      } else {
        // Clear in-memory Drive OAuth token immediately on sign-out
        setDriveAccessToken(null);
      }
    });
    return () => unsubscribe();
  }, [syncUserProfile]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    if (signingInRef.current) return null;
    signingInRef.current = true;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } catch (err: unknown) {
      setAuthError(formatFirebaseAuthError(err));
      return null;
    } finally {
      signingInRef.current = false;
      setAuthLoading(false);
    }
  }, []);

  const signInWithDriveAccess = useCallback(async (): Promise<{ user: User; accessToken: string } | null> => {
    if (signingInRef.current) return null;
    signingInRef.current = true;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const driveProvider = createDriveGoogleProvider();
      const result = await signInWithPopup(auth, driveProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('Could not extract Google Drive access token from sign-in response.');
      }
      setDriveAccessToken(credential.accessToken);
      return { user: result.user, accessToken: credential.accessToken };
    } catch (err: unknown) {
      setAuthError(formatFirebaseAuthError(err));
      return null;
    } finally {
      signingInRef.current = false;
      setAuthLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setDriveAccessToken(null);
    } catch (err: unknown) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isAuthenticated: Boolean(user),
        authLoading,
        authError,
        driveAccessToken,
        connectionStatus,
        signInWithGoogle,
        signInWithDriveAccess,
        logout,
        clearAuthError,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used within a FirebaseProvider');
  }
  return ctx;
}
