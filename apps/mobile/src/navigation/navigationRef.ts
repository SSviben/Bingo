import { createNavigationContainerRef } from '@react-navigation/native';
import { RootStackParamList } from '../types/navigation.type';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

// See docs/modules/mobile.md § "Navigation".
export const resetToRoot = (name: string, params?: object) => {
  if (!navigationRef.isReady()) {
    return;
  }

  navigationRef.reset({
    index: 0,
    routes: [{ name, params } as never],
  });
};
