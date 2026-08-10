import { useEffect } from 'react';
import { signInToFirebase, signOutFromFirebase } from '../services/firebase-auth.service';
import { useAuthStore, useFirebaseAuthStore } from '../store';

const RETRY_DELAYS_MS = [2000, 5000, 15000];

export const useFirebaseAuth = () => {
  const { isAuthenticated, token, user, hasHydrated } = useAuthStore();
  const setSignedIn = useFirebaseAuthStore(state => state.setSignedIn);

  useEffect(() => {
    // Firebase persists its own session natively, so acting before the auth store
    // rehydrates would sign a restored user out and straight back in.
    if (!hasHydrated) {
      return;
    }

    const userId = user?.id;

    if (!isAuthenticated || !token || !userId) {
      setSignedIn(false);
      signOutFromFirebase().catch(() => {});
      return;
    }

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    // A failed sign-in leaves every RTDB listener permission-denied, so retry on
    // a bounded backoff rather than leaving chat dead until the next login.
    const scheduleRetry = (attempt: number) => {
      const delay = RETRY_DELAYS_MS[attempt];
      if (delay === undefined) {
        return;
      }
      retryTimer = setTimeout(() => attemptSignIn(attempt + 1), delay);
    };

    const attemptSignIn = (attempt: number) => {
      signInToFirebase(userId)
        .then(signedIn => {
          if (cancelled) {
            return;
          }
          setSignedIn(signedIn);
          if (!signedIn) {
            scheduleRetry(attempt);
          }
        })
        .catch(() => {
          if (cancelled) {
            return;
          }
          setSignedIn(false);
          scheduleRetry(attempt);
        });
    };

    attemptSignIn(0);

    return () => {
      cancelled = true;
      if (retryTimer) {
        clearTimeout(retryTimer);
      }
    };
  }, [hasHydrated, isAuthenticated, token, user?.id, setSignedIn]);
};
