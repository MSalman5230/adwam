import { MINUTE_MS } from '@adwam/core';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { currentCityIfAllowed, samePlace, withCurrentCity } from '../location/current-city';
import { settingsStore } from '../state/native';

const minimumGap = 15 * MINUTE_MS;
let locatedAt = -Infinity;
let checking: Promise<void> | undefined;

/**
 * With current location on, moves the saved place to where the phone is now. After a place is found it waits
 * 15 minutes before reading again. A place found after the user changed the location by hand is dropped.
 */
export function refreshCurrentLocation(): Promise<void> {
  if (checking) return checking;
  const { value } = settingsStore.getState();
  const started = value.location;
  if (!value.setupDone || started?.source !== 'current' || Date.now() - locatedAt < minimumGap) return Promise.resolve();
  checking = currentCityIfAllowed().then((city) => {
    if (!city) return;
    locatedAt = Date.now();
    const store = settingsStore.getState();
    if (!store.value.location || !samePlace(store.value.location, started)) return;
    const next = withCurrentCity(store.value, city);
    if (next !== store.value) store.update(() => next);
  }).finally(() => { checking = undefined; });
  return checking;
}

/** Reads the current location again at launch and each time the app comes back to the front. */
export function useLocationLifecycle() {
  useEffect(() => {
    void refreshCurrentLocation();
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshCurrentLocation();
    });
    return () => foreground.remove();
  }, []);
}
