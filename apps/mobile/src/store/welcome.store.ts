import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type WelcomeScreenState = {
  completedWelcomeScreen: boolean;
  hasHydrated: boolean;
};

type WelcomeScreenActions = {
  setWelcomeScreenCompleted: (completed: boolean) => void;
  setHasHydrated: (hydrated: boolean) => void;
  reset: () => void;
};

export type WelcomeScreenStore = WelcomeScreenState & WelcomeScreenActions;

const initialState: WelcomeScreenState = {
  completedWelcomeScreen: false,
  hasHydrated: false,
};

export const useWelcomeScreenStore = create<WelcomeScreenStore>()(
  persist(
    set => ({
      ...initialState,

      setWelcomeScreenCompleted: (completed: boolean) => {
        set({ completedWelcomeScreen: completed });
      },

      setHasHydrated: (hydrated: boolean) => {
        set({ hasHydrated: hydrated });
      },

      reset: () => set({ ...initialState }),
    }),
    {
      name: 'welcome-screen-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: state => ({
        completedWelcomeScreen: state.completedWelcomeScreen,
      }),
      onRehydrateStorage: () => state => {
        if (state) {
          state.setHasHydrated(true);
        }
      },
    }
  )
);
