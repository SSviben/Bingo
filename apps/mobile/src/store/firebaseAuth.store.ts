import { create } from 'zustand';

type FirebaseAuthState = {
  isSignedIn: boolean;
};

type FirebaseAuthActions = {
  setSignedIn: (signedIn: boolean) => void;
};

export type FirebaseAuthStore = FirebaseAuthState & FirebaseAuthActions;

export const useFirebaseAuthStore = create<FirebaseAuthStore>()(set => ({
  isSignedIn: false,
  setSignedIn: (signedIn: boolean) => set({ isSignedIn: signedIn }),
}));
