import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ShieldCheck,
  Cloud,
  HardDrive,
  LogOut,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  KeyRound,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { isSafeHttpUrl } from '../firebase';

interface SignInModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthEvent?: (type: 'system' | 'action' | 'alert', message: string, code?: string) => void;
}

const GoogleGIcon: React.FC = () => (
  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }} aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    <path fill="none" d="M0 0h48v48H0z" />
  </svg>
);

export const SignInModal: React.FC<SignInModalProps> = ({ isOpen, onClose, onAuthEvent }) => {
  const {
    user,
    authLoading,
    authError,
    driveAccessToken,
    connectionStatus,
    signInWithGoogle,
    signInWithDriveAccess,
    logout,
    clearAuthError,
  } = useFirebase();

  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleStandardSignIn = async () => {
    const signedInUser = await signInWithGoogle();
    if (signedInUser) {
      onAuthEvent?.(
        'action',
        `Operator authenticated via Google (${signedInUser.email || signedInUser.displayName || 'Verified'})`,
        'AUTH_SIGNIN'
      );
      onClose();
    }
  };

  const handleDriveSignIn = async () => {
    const result = await signInWithDriveAccess();
    if (result) {
      onAuthEvent?.(
        'action',
        `Operator authenticated with Google Drive sync (${result.user.email || result.user.displayName || 'Verified'})`,
        'AUTH_DRIVE_SIGNIN'
      );
      onClose();
    }
  };

  const handleSignOut = async () => {
    const label = user?.email || user?.displayName || 'Operator';
    await logout();
    onAuthEvent?.('system', `Operator session closed (${label})`, 'AUTH_SIGNOUT');
    onClose();
  };

  const operatorName = user?.displayName || user?.email?.split('@')[0] || 'Vessel Operator';
  const initials = operatorName
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const firestoreBadge = (() => {
    switch (connectionStatus) {
      case 'connected':
        return { text: 'CONNECTED', cls: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' };
      case 'checking':
        return { text: 'CHECKING...', cls: 'text-amber-300 border-amber-500/30 bg-amber-500/10' };
      case 'offline':
        return { text: 'OFFLINE', cls: 'text-amber-400 border-amber-500/30 bg-amber-500/10' };
      default:
        return { text: 'UNAVAILABLE', cls: 'text-red-400 border-red-500/30 bg-red-500/10' };
    }
  })();

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="signin-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#1e293b] bg-[#0b1016] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e293b] bg-[#090d12]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
              <KeyRound className="w-4 h-4 text-[#10b981]" aria-hidden="true" />
            </div>
            <div>
              <h2 id="signin-modal-title" className="text-sm font-bold font-mono text-slate-100 uppercase tracking-wider">
                {user ? 'Operator Session' : 'Vessel Nexus Sign-In'}
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                {user ? 'Cloud Sync & Workspace Identity' : 'Optional Google Authentication'}
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {authError && (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3.5 text-xs font-mono text-amber-200 flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex-1 space-y-1">
                <p className="font-semibold text-amber-300">Authentication Notice</p>
                <p className="text-slate-300 font-sans leading-relaxed">{authError}</p>
              </div>
              <button
                type="button"
                onClick={clearAuthError}
                aria-label="Dismiss authentication error"
                className="p-1 text-amber-300/70 hover:text-amber-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {!user ? (
            <>
              <p className="text-xs text-slate-300 leading-relaxed">
                Public telemetry, Canon registries, and local simulations remain accessible without an account. Sign in with Google to synchronize your personal archives across sessions:
              </p>

              <ul className="space-y-2 text-xs font-mono text-slate-300 bg-[#090d12] border border-[#1e293b] rounded-xl p-4">
                <li className="flex items-center gap-2.5">
                  <Cloud className="w-4 h-4 text-[#10b981] shrink-0" aria-hidden="true" />
                  <span>Firestore sync for Directives, Trajectories &amp; ObservX</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <HardDrive className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                  <span>Optional Google Drive workspace archive access</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>Isolated per-user storage via Firebase Auth</span>
                </li>
              </ul>

              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={handleStandardSignIn}
                  disabled={authLoading}
                  className="gsi-material-button w-full justify-center shadow-lg"
                >
                  <div className="gsi-material-button-state" />
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      {authLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin text-slate-700" aria-hidden="true" />
                      ) : (
                        <GoogleGIcon />
                      )}
                    </div>
                    <span className="gsi-material-button-contents">
                      {authLoading ? 'Connecting...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleDriveSignIn}
                  disabled={authLoading}
                  className="w-full py-2.5 px-4 rounded-lg border border-[#1e293b] bg-[#0d131a] hover:border-[#10b981]/60 hover:text-[#34d399] text-slate-300 font-mono text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  <HardDrive className="w-3.5 h-3.5 text-[#10b981]" aria-hidden="true" />
                  <span>Sign in &amp; Connect Google Drive</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Active Operator Profile Card */}
              <div className="flex items-center gap-3.5 p-4 rounded-xl border border-[#1e293b] bg-[#090d12]">
                {isSafeHttpUrl(user.photoURL) && !avatarLoadError ? (
                  <img
                    src={user.photoURL}
                    alt={`${operatorName} avatar`}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarLoadError(true)}
                    className="w-11 h-11 rounded-full border border-emerald-500/40 object-cover shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full border border-emerald-500/40 bg-emerald-500/15 text-[#34d399] flex items-center justify-center font-mono font-bold text-sm shrink-0">
                    {initials}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-slate-100 truncate">{operatorName}</p>
                    {user.emailVerified && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-label="Verified account" />
                    )}
                  </div>
                  <p className="text-xs font-mono text-slate-400 truncate">{user.email}</p>
                </div>
              </div>

              {/* Sync Channels Status */}
              <div className="space-y-2.5 text-xs font-mono">
                <div className="flex items-center justify-between p-3 rounded-xl border border-[#1e293b] bg-[#090d12]">
                  <div className="flex items-center gap-2 text-slate-300">
                    <Cloud className="w-4 h-4 text-[#10b981]" aria-hidden="true" />
                    <span>Cloud Firestore Sync</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${firestoreBadge.cls}`}>
                    {firestoreBadge.text}
                  </span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl border border-[#1e293b] bg-[#090d12]">
                  <div className="flex items-center gap-2 text-slate-300">
                    <HardDrive className="w-4 h-4 text-cyan-400" aria-hidden="true" />
                    <span>Google Drive OAuth</span>
                  </div>
                  {driveAccessToken ? (
                    <span className="px-2 py-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-bold">
                      ACTIVE
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleDriveSignIn}
                      disabled={authLoading}
                      className="px-2.5 py-1 rounded border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 text-[10px] font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      {authLoading ? 'CONNECTING...' : 'GRANT ACCESS'}
                    </button>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#1e293b]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-[#1e293b] bg-[#0d131a] hover:bg-slate-800/70 text-slate-300 text-xs font-mono font-semibold transition cursor-pointer"
                >
                  Continue Session
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={authLoading}
                  className="px-4 py-2 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-mono font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{authLoading ? 'Signing out...' : 'Sign Out'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default SignInModal;
