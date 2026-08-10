import { getAuth, signInWithCustomToken, signOut } from '@react-native-firebase/auth';
import { apiFetch } from '../utils';

export const fetchFirebaseCustomToken = async (): Promise<string | null> => {
  const data = await apiFetch('/api/auth/firebase-token', 'GET', {});
  return (data as { token?: string } | null)?.token ?? null;
};

export const signInToFirebase = async (userId: string): Promise<boolean> => {
  const auth = getAuth();

  if (auth.currentUser?.uid === userId) {
    return true;
  }

  const customToken = await fetchFirebaseCustomToken();
  if (!customToken) {
    return false;
  }

  await signInWithCustomToken(auth, customToken);
  return true;
};

export const signOutFromFirebase = async (): Promise<void> => {
  const auth = getAuth();
  if (!auth.currentUser) {
    return;
  }
  await signOut(auth);
};
