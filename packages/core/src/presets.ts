import type { GroupedSunnah, OccurrenceDefinition } from '@adwam/content/schema';

import type { ReminderLevel } from './occurrences';
import { prayerReminderId } from './prayer-reminders';
import { chosenLevel, level, occurrenceChoiceKey, type ReminderPreferences, type ReminderState } from './rules';

const groups = ['weekly', 'monthly', 'yearly', 'weather'] as const;

export type Preset = 'recommended' | 'inapp' | 'custom';
export type PushEstimate = Readonly<{
  /** Prayer-time pushes a day. */
  daily: number;
  /** Whether a night reminder with the prayer times, such as Qiyām al-Layl, pushes each night. */
  night: boolean;
  weekly: number;
  monthly: number;
  yearly: number;
  weather: boolean;
  none: boolean;
}>;

/** The prayer-time reminder has its own question in setup, so the presets leave it as it is. */
function followsPresets(entry: GroupedSunnah): boolean {
  return entry.group !== 'disputed' && entry.group !== 'daily';
}

function annualPushes(definition: OccurrenceDefinition): number {
  const { on, push } = definition;
  if (!push || 'weather' in on || 'eclipse' in on) return 0;
  const selected = push.on?.hijri?.day ?? on.hijri?.day;
  if (typeof selected !== 'string' || !/^\d+-\d+$/.test(selected)) return 1;
  const [first, last] = selected.split('-');
  return Number(last) - Number(first) + 1;
}

export function pushEstimate(state: ReminderState, year: number): PushEstimate {
  const pushes = (id: string) => level(state, id, year) === 'push';
  const weekly = (pushes('monthu') ? 2 : 0) +
    (pushes('sajdah') ? 1 : 0) +
    (pushes('kahf') || pushes('friday-prep') ? 1 : 0) +
    (pushes('last-hour') ? 1 : 0);
  const monthly = pushes('white-days') ? 1 : 0;
  const yearly = state.catalog.reduce((sum, item) => {
    if (item.group !== 'yearly' || !pushes(item.id)) return sum;
    return sum + item.occurrences.reduce((count, definition) => count + annualPushes(definition), 0);
  }, 0);
  const weather = state.catalog.some((item) => item.group === 'weather' && pushes(item.id));
  const daily = state.catalog.reduce((sum, item) => item.id !== prayerReminderId ? sum
    : sum + item.occurrences.filter(({ key, push }) => push && chosenLevel(item, state.preferences, key ?? '') === 'push').length, 0);
  const night = state.catalog.some((item) => item.group === 'daily' && item.id !== prayerReminderId && pushes(item.id));
  return { daily, night, weekly, monthly, yearly, weather, none: !daily && !night && !weekly && !monthly && !yearly && !weather };
}

export function presetOf(state: ReminderState): Preset {
  const { preferences, catalog } = state;
  if (groups.some((group) => preferences.groupOn?.[group] === false)) return 'custom';
  if (catalog.some((item) => item.group === 'disputed' && chosenLevel(item, preferences) !== 'off')) return 'custom';

  const entries = catalog.filter((item) => !item.hidden && followsPresets(item));
  if (entries.every((entry) => chosenLevel(entry, preferences) === (entry.default ?? entry.tier))) return 'recommended';
  if (entries.every((entry) => {
    const usual = entry.default ?? entry.tier;
    return chosenLevel(entry, preferences) === (usual === 'push' ? 'inapp' : usual);
  })) return 'inapp';
  return 'custom';
}

export function applyPreset(state: ReminderState, preset: Preset): ReminderPreferences {
  const choice: Record<string, ReminderLevel> = {};
  for (const entry of state.catalog) {
    const kept = state.preferences.choice?.[entry.id];
    if (entry.group === 'daily') {
      if (kept) choice[entry.id] = kept;
      if (entry.id === prayerReminderId) for (const { key } of entry.occurrences) {
        const own = state.preferences.choice?.[occurrenceChoiceKey(entry.id, key ?? '')];
        if (own) choice[occurrenceChoiceKey(entry.id, key ?? '')] = own;
      }
    }
    else if (preset === 'inapp' && followsPresets(entry) && (entry.default ?? entry.tier) === 'push') choice[entry.id] = 'inapp';
  }
  return {
    ...state.preferences,
    choice,
    groupOn: { weekly: true, monthly: true, yearly: true, weather: true },
  };
}
