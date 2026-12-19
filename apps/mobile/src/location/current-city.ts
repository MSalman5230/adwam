import { suggestedPrayerMethod, type Coordinates } from '@adwam/core';
import {
  Accuracy, getForegroundPermissionsAsync, getLastKnownPositionAsync, requestForegroundPermissionsAsync, watchPositionAsync,
  type LocationSubscription,
} from 'expo-location';

import type { Settings } from '../state/schema';
import { nearestCity, type NamedCity } from './cities';

type LocationResult = { status: 'located'; city: NamedCity } | { status: 'denied' | 'unavailable' };

function waitForApproximatePosition(): Promise<Coordinates | null> {
  return new Promise((resolve) => {
    let settled = false;
    let subscription: LocationSubscription | undefined;
    const timeout = setTimeout(() => finish(null), 12_000);

    function finish(coordinates: Coordinates | null) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      subscription?.remove();
      resolve(coordinates);
    }

    // Android grants this app coarse location. Balanced lets the provider choose a source for the fix.
    void watchPositionAsync({ accuracy: Accuracy.Balanced, mayShowUserSettingsDialog: false },
      ({ coords }) => finish(coords), () => finish(null)).then((watch) => {
      if (settled) watch.remove();
      else subscription = watch;
    }, () => finish(null));
  });
}

async function nearestCityNow(): Promise<NamedCity | undefined> {
  const previous = await getLastKnownPositionAsync({ maxAge: 120_000, requiredAccuracy: 10_000 });
  const coordinates = previous?.coords ?? await waitForApproximatePosition();
  return coordinates ? await nearestCity(coordinates) : undefined;
}

export async function locateCurrentCity(): Promise<LocationResult> {
  try {
    const permission = await requestForegroundPermissionsAsync();
    if (!permission.granted) return { status: 'denied' };
    const city = await nearestCityNow();
    return city ? { status: 'located', city } : { status: 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  }
}

/** The city the phone is in now, read only if location is already allowed. It never asks for permission. */
export async function currentCityIfAllowed(): Promise<NamedCity | undefined> {
  try {
    const permission = await getForegroundPermissionsAsync();
    return permission.granted ? await nearestCityNow() : undefined;
  } catch {
    return undefined;
  }
}

type Place = NonNullable<Settings['location']>;

export function samePlace(a: Place, b: Place): boolean {
  return a.source === b.source && a.name === b.name && a.latitude === b.latitude && a.longitude === b.longitude
    && a.countryCode === b.countryCode && a.timeZone === b.timeZone;
}

/**
 * Settings with the current location moved to `city`. They come back unchanged for a chosen city or the same place.
 * In a new country the prayer method follows that country's suggestion, unless the user picked another method.
 */
export function withCurrentCity(settings: Settings, city: NamedCity): Settings {
  const saved = settings.location;
  if (saved?.source !== 'current') return settings;
  const { name, latitude, longitude, countryCode, timeZone } = city;
  const location: Place = { source: 'current', name, latitude, longitude, countryCode, timeZone };
  if (samePlace(saved, location)) return settings;
  const { prayer } = settings;
  const followsCountry = countryCode !== saved.countryCode && prayer.method === suggestedPrayerMethod(saved.countryCode);
  return { ...settings, location, prayer: followsCountry ? { ...prayer, method: suggestedPrayerMethod(countryCode) } : prayer };
}
