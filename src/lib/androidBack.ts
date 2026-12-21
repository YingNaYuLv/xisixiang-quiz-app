import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

export function registerAndroidBackHandler(
  onBack: () => boolean,
  onShowExitToast: () => void,
): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let lastBackPress = 0;
  let removed = false;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  App.addListener('backButton', () => {
    const handled = onBack();
    if (handled) {
      lastBackPress = 0;
      return;
    }

    const now = Date.now();
    if (now - lastBackPress < 2000) {
      App.exitApp();
    } else {
      lastBackPress = now;
      onShowExitToast();
    }
  })
    .then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        listenerHandle = handle;
      }
    })
    .catch(() => {
      // Ignore registration failure
    });

  return () => {
    removed = true;
    if (listenerHandle) {
      void listenerHandle.remove();
    }
  };
}
