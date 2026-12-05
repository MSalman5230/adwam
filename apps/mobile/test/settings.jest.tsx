import { afterEach, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SettingsScreen from '../src/app/(tabs)/settings';
import { t } from '../src/language/messages';
import { settingsStore } from '../src/state/native';
import { defaultSettings } from '../src/state/schema';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { setFixedClock } from './fixed-clock';

const mockSetParams = jest.fn();
const mockPush = jest.fn();
let mockSheet: string | undefined;
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ sheet: mockSheet }),
  useRouter: () => ({ push: mockPush, setParams: mockSetParams }),
}));
jest.mock('@adwam/content/catalog', () => ({
  sunnahs: [],
  builtIn: [{ id: 'prayers', status: 'review', notes: ['Scholars differ.'], evidence: ['muslim-612a'] }],
}), { virtual: true });

const zeroInsets = {
  frame: { x: 0, y: 0, width: 412, height: 915 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};

afterEach(async () => {
  mockSheet = undefined;
  await setFixedClock(null);
  settingsStore.getState().update(defaultSettings);
});

it('saves the Hijri method and shift from the calendar sheet', async () => {
  mockSheet = 'hijri';
  settingsStore.getState().update((settings) => ({ ...settings, location: {
    source: 'city', name: 'London', countryCode: 'GB', latitude: 51.5, longitude: -0.12, timeZone: 'Europe/London',
  } }));
  await setFixedClock(Date.UTC(2026, 11, 18, 11, 30));
  await render(<SafeAreaProvider initialMetrics={zeroInsets}><ThemeProvider><SettingsScreen /></ThemeProvider></SafeAreaProvider>);

  await fireEvent.press(screen.getByText(t('sheet.hijri.civil')));
  await fireEvent.press(screen.getByRole('radio', { name: t('settings.shiftPlus') }));
  expect(settingsStore.getState().value.hijri).toMatchObject({ method: 'civil', shift: 1 });
});

it('pauses fasting reminders across the selected dates and resumes them', async () => {
  mockSheet = 'pause';
  settingsStore.getState().update((settings) => ({ ...settings, location: {
    source: 'city', name: 'London', countryCode: 'GB', latitude: 51.5, longitude: -0.12, timeZone: 'Europe/London',
  } }));
  await setFixedClock(Date.UTC(2026, 11, 18, 11, 30));
  await render(<SafeAreaProvider initialMetrics={zeroInsets}><ThemeProvider><SettingsScreen /></ThemeProvider></SafeAreaProvider>);

  await fireEvent.press(screen.getByRole('button', { name: t('reminders.pauseDays', { count: 7 }) }));
  expect(settingsStore.getState().value.reminders.pause).toEqual({ until: '2026-12-24', days: 7 });
  await fireEvent.press(screen.getByRole('button', { name: t('sheet.pause.resume') }));
  expect(settingsStore.getState().value.reminders.pause).toBeNull();
});

it('opens one prayer-time section at a time, and saves where ʿIshāʾ ends and the adjustments', async () => {
  mockSheet = 'prayer';
  settingsStore.getState().update((settings) => ({ ...settings, location: {
    source: 'city', name: 'London', countryCode: 'GB', latitude: 51.5, longitude: -0.12, timeZone: 'Europe/London',
  } }));
  await setFixedClock(Date.UTC(2026, 11, 14, 11, 30));
  await render(<SafeAreaProvider initialMetrics={zeroInsets}><ThemeProvider><SettingsScreen /></ThemeProvider></SafeAreaProvider>);

  expect(screen.queryByText(t('sheet.prayer.methods.isna'))).toBeNull();
  await fireEvent.press(screen.getByText(t('sheet.prayer.method')));
  await fireEvent.press(screen.getByText(t('sheet.prayer.methods.isna')));
  expect(settingsStore.getState().value.prayer.method).toBe('isna');

  await fireEvent.press(screen.getByText(t('sheet.prayer.ishaEnd')));
  expect(screen.queryByText(t('sheet.prayer.methods.mwl'))).toBeNull();
  await fireEvent.press(screen.getByText(t('sheet.prayer.ishaFajr')));
  expect(settingsStore.getState().value.prayer.ishaEnd).toBe('fajr');
  await fireEvent.press(screen.getByRole('button', { name: t('sheet.prayer.evidence') }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/item/[id]', params: { id: 'prayers' } });

  await fireEvent.press(screen.getByText(t('sheet.prayer.adjust')));
  const asr = t('sheet.prayer.times.asr');
  await fireEvent.press(screen.getByRole('button', { name: t('sheet.prayer.later', { name: asr }) }));
  await fireEvent.press(screen.getByRole('button', { name: t('sheet.prayer.later', { name: asr }) }));
  await fireEvent.press(screen.getByRole('button', { name: t('sheet.prayer.earlier', { name: t('sheet.prayer.times.fajr') }) }));
  expect(settingsStore.getState().value.prayer.adjust).toEqual({ asr: 2, fajr: -1 });
  expect(screen.getByText(t('sheet.prayer.minutesLater', { count: 2 }))).toBeOnTheScreen();
  expect(screen.getByText(new RegExp(`${t('settings.prayerIshaFajr')} · ${t('settings.prayerAdjusted')}$`))).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: t('common.reset') }));
  expect(settingsStore.getState().value.prayer.adjust).toEqual({});
});

it('lets the user toggle crash reports by tapping the row label', async () => {
  mockSheet = 'privacy';
  settingsStore.getState().update((settings) => ({ ...settings, location: {
    source: 'city', name: 'London', countryCode: 'GB', latitude: 51.5, longitude: -0.12, timeZone: 'Europe/London',
  } }));
  await setFixedClock(Date.UTC(2026, 11, 18, 11, 30));
  await render(<SafeAreaProvider initialMetrics={zeroInsets}><ThemeProvider><SettingsScreen /></ThemeProvider></SafeAreaProvider>);

  await fireEvent.press(screen.getByText(t('sheet.privacy.crash')));
  expect(settingsStore.getState().value.crashReports).toBe(false);
  expect(screen.getByRole('switch', { name: t('sheet.privacy.crash') })).not.toBeChecked();
});

it('shows saved settings in the four groups and opens their destinations', async () => {
  settingsStore.getState().update((settings) => ({ ...settings, location: {
    source: 'city', name: 'London', countryCode: 'GB', latitude: 51.5, longitude: -0.12, timeZone: 'Europe/London',
  } }));
  await setFixedClock(Date.UTC(2026, 11, 18, 11, 30));
  await render(<SafeAreaProvider initialMetrics={zeroInsets}><ThemeProvider><SettingsScreen /></ThemeProvider></SafeAreaProvider>);

  for (const group of ['reminders', 'place', 'thisYear', 'app'] as const) {
    expect(screen.getByRole('header', { name: t(`settings.section.${group}`) })).toBeOnTheScreen();
  }
  expect(screen.getByText(t('settings.chosenCity', { city: 'London' }))).toBeOnTheScreen();
  expect(screen.getByText(t('settings.privacySummary'))).toBeOnTheScreen();
  await fireEvent.press(screen.getByText(t('settings.quietHours')));
  expect(mockSetParams).toHaveBeenCalledWith({ sheet: 'quiet' });
  await fireEvent.press(screen.getByText(t('settings.about')));
  expect(mockPush).toHaveBeenCalledWith('/about');
});
