import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { NamedCity } from '../src/location/cities';
import { currentCityIfAllowed } from '../src/location/current-city';
import { useLocationLifecycle } from '../src/services/location-lifecycle';
import { settingsStore } from '../src/state/native';
import { defaultSettings } from '../src/state/schema';

jest.mock('../src/location/current-city', () => ({
  ...jest.requireActual<Record<string, unknown>>('../src/location/current-city'), currentCityIfAllowed: jest.fn(),
}));

const minute = 60_000;
const montreal = {
  source: 'current', name: 'Montréal', latitude: 45.50884, longitude: -73.58781, countryCode: 'CA', timeZone: 'America/Toronto',
} as const;
const toronto: NamedCity = {
  id: 6167865, name: 'Toronto', asciiName: 'Toronto', population: 2_600_000, country: 'Canada',
  latitude: 43.70011, longitude: -79.4163, countryCode: 'CA', timeZone: 'America/Toronto',
};
// Each test starts well past the previous test's 15-minute wait.
let clock = Date.UTC(2026, 11, 19, 9);

beforeEach(() => {
  clock += 24 * 60 * minute;
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
  settingsStore.getState().update((settings) => ({ ...settings, setupDone: true, location: montreal }));
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.mocked(currentCityIfAllowed).mockReset();
  settingsStore.getState().update(defaultSettings);
});

it('moves a current location at launch and on return, at most every 15 minutes', async () => {
  jest.mocked(currentCityIfAllowed).mockResolvedValue(toronto);
  const subscribe = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  const { unmount } = await renderHook(useLocationLifecycle);
  await act(async () => {});
  expect(settingsStore.getState().value.location).toEqual({ ...montreal, name: 'Toronto', latitude: 43.70011, longitude: -79.4163 });
  expect(currentCityIfAllowed).toHaveBeenCalledTimes(1);

  const foreground = subscribe.mock.calls[0]?.[1];
  clock += 10 * minute;
  await act(async () => { foreground?.('active'); });
  expect(currentCityIfAllowed).toHaveBeenCalledTimes(1);
  clock += 6 * minute;
  await act(async () => { foreground?.('active'); });
  expect(currentCityIfAllowed).toHaveBeenCalledTimes(2);
  await unmount();
});

it('keeps a city the user picked while the location was being read', async () => {
  let found: (city: NamedCity) => void = () => {};
  jest.mocked(currentCityIfAllowed).mockReturnValue(new Promise((resolve) => { found = resolve; }));
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  const { unmount } = await renderHook(useLocationLifecycle);
  const picked = { ...montreal, source: 'city' } as const;
  settingsStore.getState().update((settings) => ({ ...settings, location: picked }));
  await act(async () => { found(toronto); });
  expect(currentCityIfAllowed).toHaveBeenCalledTimes(1);
  expect(settingsStore.getState().value.location).toEqual(picked);
  await unmount();
});

it('leaves a chosen city alone and waits for setup to finish', async () => {
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  settingsStore.getState().update((settings) => ({ ...settings, location: { ...montreal, source: 'city' } }));
  const first = await renderHook(useLocationLifecycle);
  await first.unmount();
  settingsStore.getState().update((settings) => ({ ...settings, setupDone: false, location: montreal }));
  const second = await renderHook(useLocationLifecycle);
  await second.unmount();
  expect(currentCityIfAllowed).not.toHaveBeenCalled();
});
