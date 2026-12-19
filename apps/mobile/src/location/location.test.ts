import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { defaultSettings, type Settings } from '../state/schema';
import { nearestCity, searchCities, type NamedCity } from './cities';
import { currentCityIfAllowed, locateCurrentCity, withCurrentCity } from './current-city';

const location = vi.hoisted(() => ({
  requestForegroundPermissionsAsync: vi.fn(), getForegroundPermissionsAsync: vi.fn(), getLastKnownPositionAsync: vi.fn(),
  watchPositionAsync: vi.fn(),
}));
vi.mock('expo-location', () => ({ ...location, Accuracy: { Balanced: 3 } }));

beforeEach(() => { vi.resetAllMocks(); });
afterEach(() => { vi.useRealTimers(); });

it('finds London by prefix and ranks partial matches by population', async () => {
  const cities = await searchCities('lon');
  expect(cities[0]).toMatchObject({ name: 'London', countryCode: 'GB', timeZone: 'Europe/London' });
  const populations = cities.map((city) => city.population);
  expect(populations).toEqual(populations.toSorted((a, b) => b - a));
});

it('finds Montréal from accented or ASCII spelling and ignores case', async () => {
  const result = await searchCities('MONTREAL Canada');
  expect(result[0]).toMatchObject({ name: 'Montréal', asciiName: 'Montreal', countryCode: 'CA' });
  expect(await searchCities('Montréal Canada')).toEqual(result);
  expect(await searchCities('no such city123')).toEqual([]);
});

it('finds the closest city from coordinates alone', async () => {
  expect(await nearestCity({ latitude: 45.5088, longitude: -73.5878 })).toMatchObject({
    name: 'Montréal', countryCode: 'CA', timeZone: 'America/Toronto',
  });
  expect(await nearestCity({ latitude: 90.1, longitude: 0 })).toBeUndefined();
});

it('honors denied location permission and allows a city to be chosen instead', async () => {
  location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false });
  expect(await locateCurrentCity()).toEqual({ status: 'denied' });
  expect(location.getLastKnownPositionAsync).not.toHaveBeenCalled();
  expect(location.watchPositionAsync).not.toHaveBeenCalled();
});

it('resolves one coarse foreground fix and removes the subscription', async () => {
  location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  location.getLastKnownPositionAsync.mockResolvedValue(null);
  const remove = vi.fn();
  location.watchPositionAsync.mockImplementation(async (_options, receive) => {
    receive({ coords: { latitude: 45.5088, longitude: -73.5878 } });
    return { remove };
  });
  expect(await locateCurrentCity()).toMatchObject({ status: 'located', city: { name: 'Montréal', timeZone: 'America/Toronto' } });
  expect(location.watchPositionAsync.mock.calls[0]?.[0]).toEqual({ accuracy: 3, mayShowUserSettingsDialog: false });
  expect(remove).toHaveBeenCalledOnce();
});

it('falls back to manual selection on timeout and removes the location subscription', async () => {
  vi.useFakeTimers();
  location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  location.getLastKnownPositionAsync.mockResolvedValue(null);
  const remove = vi.fn();
  location.watchPositionAsync.mockResolvedValue({ remove });
  const result = locateCurrentCity();
  await vi.advanceTimersByTimeAsync(12_000);
  expect(await result).toEqual({ status: 'unavailable' });
  expect(remove).toHaveBeenCalledOnce();
});

it('reads the current city again only when location is already allowed', async () => {
  location.getForegroundPermissionsAsync.mockResolvedValue({ granted: false });
  expect(await currentCityIfAllowed()).toBeUndefined();
  expect(location.getLastKnownPositionAsync).not.toHaveBeenCalled();

  location.getForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  location.getLastKnownPositionAsync.mockResolvedValue({ coords: { latitude: 45.5088, longitude: -73.5878 } });
  expect(await currentCityIfAllowed()).toMatchObject({ name: 'Montréal' });
  expect(location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();

  location.getForegroundPermissionsAsync.mockRejectedValue(new Error('no location service'));
  expect(await currentCityIfAllowed()).toBeUndefined();
});

async function city(latitude: number, longitude: number): Promise<NamedCity> {
  const found = await nearestCity({ latitude, longitude });
  if (!found) throw new Error('No city near the test coordinates');
  return found;
}

function settingsIn(place: NamedCity, source: 'current' | 'city', method: Settings['prayer']['method']): Settings {
  const { name, latitude, longitude, countryCode, timeZone } = place;
  const settings = defaultSettings();
  return { ...settings, location: { source, name, latitude, longitude, countryCode, timeZone }, prayer: { ...settings.prayer, method } };
}

it('moves a current location to the new city and leaves a chosen city alone', async () => {
  const [montreal, toronto] = await Promise.all([city(45.5088, -73.5878), city(43.6532, -79.3832)]);
  const current = settingsIn(montreal, 'current', 'isna');
  expect(withCurrentCity(current, montreal)).toBe(current);
  expect(withCurrentCity(current, toronto)).toMatchObject({
    location: { source: 'current', name: 'Toronto', countryCode: 'CA', timeZone: 'America/Toronto' }, prayer: { method: 'isna' },
  });
  const chosen = settingsIn(montreal, 'city', 'isna');
  expect(withCurrentCity(chosen, toronto)).toBe(chosen);
});

it('moves the prayer method to a new country unless the user picked another one', async () => {
  const [montreal, karachi] = await Promise.all([city(45.5088, -73.5878), city(24.8607, 67.0011)]);
  expect(karachi.countryCode).toBe('PK');
  expect(withCurrentCity(settingsIn(montreal, 'current', 'isna'), karachi).prayer.method).toBe('karachi');
  expect(withCurrentCity(settingsIn(montreal, 'current', 'mwl'), karachi).prayer.method).toBe('mwl');
});
