import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getApp, getApps, initializeApp } from '@firebase/app';
import {
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  inMemoryPersistence,
  initializeAuth,
  getAuth,
  OAuthProvider,
  signInWithPopup,
  signOut,
} from '@firebase/auth';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { get, post, getErrorMessage } from '@/lib/api';

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.18 7.18 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28a12 12 0 0 0 0 10.78l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.88 8.88 4.77 12 4.77z"
      />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0 fill-current">
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

// Firebase owns the popup. The store receives only the Firebase ID token.
function getSocialAuth(config) {
  const name = 'glome-social';
  if (getApps().some((app) => app.name === name)) return getAuth(getApp(name));
  const app = initializeApp(config, name);
  return initializeAuth(app, {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
}

export default function SocialAuthButtons({
  onSuccess,
  onError,
  rememberMe = false,
  disabled = false,
  linking = false,
  connectedProviders = [],
}) {
  const [pending, setPending] = useState('');
  const settings = useQuery({
    queryKey: ['authProviders'],
    queryFn: async () => (await get('/auth/providers')).data,
    staleTime: 60000,
    retry: 1,
  });

  const start = async (kind) => {
    if (!settings.data?.[kind] || !settings.data.config || pending || disabled) return;
    if (linking && connectedProviders.includes(kind)) return;
    onError('');
    setPending(kind);
    let auth;
    try {
      auth = getSocialAuth(settings.data.config);
      const provider = kind === 'google' ? new GoogleAuthProvider() : new OAuthProvider('apple.com');
      if (kind === 'google') {
        provider.setCustomParameters({ prompt: 'select_account' });
      } else {
        provider.addScope('email');
        provider.addScope('name');
      }
      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken();
      const response = await post(linking ? '/auth/firebase/link' : '/auth/firebase', { idToken, rememberMe });
      onSuccess(response.data);
    } catch (error) {
      const messages = {
        'auth/popup-closed-by-user': 'The sign-in window was closed. Try again when you are ready.',
        'auth/cancelled-popup-request': 'The sign-in request was cancelled.',
        'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow popups and try again.',
        'auth/account-exists-with-different-credential': 'This email is already used with another sign-in method.',
        'auth/unauthorized-domain': 'Sign-in is not configured for this website yet.',
        'auth/operation-not-allowed': 'This sign-in provider is not enabled yet.',
        'auth/network-request-failed': 'Network error while contacting the sign-in provider. Please try again.',
      };
      onError(messages[error.code] || getErrorMessage(error) || 'Unable to sign in. Please try again.');
    } finally {
      if (auth) await signOut(auth).catch(() => {});
      setPending('');
    }
  };

  return (
    <div className="space-y-3">
      {/* Both choices remain visible while setup is incomplete, with an explanation. */}
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ['google', 'Google'],
          ['apple', 'Apple'],
        ].map(([kind, label]) => {
          const isConnected = linking && connectedProviders.includes(kind);
          const available = Boolean(settings.data?.[kind]);
          const isDisabled = disabled || Boolean(pending) || !available || isConnected;
          return (
            <button
              key={kind}
              type="button"
              disabled={isDisabled}
              onClick={() => start(kind)}
              className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#d7dfd9] bg-white px-3 text-sm font-semibold text-[#142b20] transition-colors hover:bg-[#f2f7f3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b3b2c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {kind === 'google' ? <GoogleMark /> : <AppleMark />}
              {isConnected ? (
                <>
                  <span>{label} connected</span>
                  <Check aria-hidden="true" className="h-4 w-4 text-emerald-700" />
                </>
              ) : pending === kind ? (
                'Opening…'
              ) : (
                `${linking ? 'Connect' : 'Continue with'} ${label}`
              )}
            </button>
          );
        })}
      </div>
      {settings.isLoading && <p role="status" className="text-xs text-gray-500">Checking sign-in options…</p>}
      {settings.isError && (
        <p role="status" className="text-xs text-rose-700">
          Sign-in options could not be loaded.{' '}
          <button type="button" className="underline" onClick={() => settings.refetch()}>
            Try again
          </button>
        </p>
      )}
      {settings.data && (!settings.data.google || !settings.data.apple) && (
        <p className="text-xs text-gray-500">
          {!settings.data.google && !settings.data.apple
            ? 'Google and Apple sign-in are being configured.'
            : !settings.data.apple
              ? 'Apple sign-in is being configured.'
              : 'Google sign-in is being configured.'}
        </p>
      )}
      {!linking && (
        <p className="text-xs leading-relaxed text-gray-500">
          By continuing, you agree to our{' '}
          <Link className="underline" to="/terms">
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link className="underline" to="/privacy">
            Privacy Policy
          </Link>
          .
        </p>
      )}
      {!linking && (
        <div className="flex items-center gap-3 pt-1 text-xs text-gray-500">
          <span className="h-px flex-1 bg-gray-200" />
          or continue with email
          <span className="h-px flex-1 bg-gray-200" />
        </div>
      )}
    </div>
  );
}
