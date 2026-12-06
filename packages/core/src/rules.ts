import type { ContentGroup, GroupedSunnah } from '@adwam/content/schema';

import type { CivilDate } from './civil';
import type { DaySettings } from './day';
import { prayerReminderId } from './prayer-reminders';
import type { QuietHours } from './quiet-hours';
import {
  occurrencesForDay,
  type Occurrence,
  type OccurrenceEvent,
  type ReminderLevel,
} from './occurrences';

export type FastingPause = Readonly<{ until?: CivilDate | null }>;
export type ReminderPreferences = Readonly<{
  choice?: Readonly<Record<string, ReminderLevel>>;
  groupOn?: Readonly<Partial<Record<ContentGroup, boolean>>>;
  udhiyah?: Readonly<Record<number, 'yes' | 'no' | null>>;
  pause?: FastingPause | null;
  notifications?: 'unset' | 'denied' | 'granted';
  channels?: Readonly<Partial<Record<ContentGroup, boolean>>>;
  quietHours?: QuietHours;
  eclipseQuiet?: boolean;
  /** Whether prayer-time pushes still arrive during quiet hours. On unless the user turns it off. */
  prayerQuiet?: boolean;
}>;
export type ReminderTracking = Readonly<{
  done?: Readonly<Record<string, boolean>>;
  fastLog?: Readonly<Record<CivilDate, boolean>>;
  makeup?: number;
}>;
export type ReminderState = Readonly<{
  calendar: DaySettings;
  catalog: readonly GroupedSunnah[];
  preferences: ReminderPreferences;
  tracking?: ReminderTracking;
  events?: readonly OccurrenceEvent[];
}>;

/**
 * The choice key for one occurrence of a reminder with a choice per occurrence, such as `prayers.fajr`.
 * Only the prayer-time reminders have one; their choices are saved under these keys, so they can't change.
 */
export function occurrenceChoiceKey(entryId: string, occurrenceKey: string): string {
  return `${entryId}.${occurrenceKey}`;
}

const levelRank: Record<ReminderLevel, number> = { off: 0, inapp: 1, push: 2 };

/**
 * The user's choice for a reminder, or its default. A prayer-time reminder can also have a choice for each
 * occurrence, such as Fajr, which falls back to the reminder's own choice. Without `occurrenceKey`, such a
 * reminder's level is the highest of its occurrences', so it pushes if any prayer does.
 */
export function chosenLevel(entry: GroupedSunnah, preferences: ReminderPreferences, occurrenceKey?: string): ReminderLevel {
  const base = preferences.choice?.[entry.id] ?? entry.default ?? entry.tier;
  let choice = base;
  if (entry.id === prayerReminderId) {
    const own = (key: string) => preferences.choice?.[occurrenceChoiceKey(entry.id, key)] ?? base;
    choice = occurrenceKey !== undefined ? own(occurrenceKey)
      : entry.occurrences.reduce<ReminderLevel>((best, { key }) => {
        const next = own(key ?? '');
        return levelRank[next] > levelRank[best] ? next : best;
      }, 'off');
  }
  return choice === 'push' && entry.tier !== 'push' ? 'inapp' : choice;
}

/** Whether a prayer-time reminder's occurrences have different levels. */
export function mixedLevels(entry: GroupedSunnah, preferences: ReminderPreferences): boolean {
  if (entry.id !== prayerReminderId) return false;
  return new Set(entry.occurrences.map(({ key }) => chosenLevel(entry, preferences, key ?? ''))).size > 1;
}

function yearlyLevel(entry: GroupedSunnah | undefined, preferences: ReminderPreferences, year: number): ReminderLevel {
  if (!entry) return 'off';
  if (entry.group !== 'disputed' && preferences.groupOn?.[entry.group] === false) return 'off';
  if (entry.rules?.includes('requires-udhiyah') && preferences.udhiyah?.[year] !== 'yes') return 'off';
  return chosenLevel(entry, preferences);
}

export function level(state: ReminderState, id: string, hijriYear: number): ReminderLevel {
  const { catalog, preferences } = state;
  const entry = catalog.find((item) => item.id === id);
  if (entry?.rules?.includes('follow-makeup-season')) {
    const followsSeason = catalog.some((item) =>
      (item.id === 'shaban' || item.id === 'shawwal6') && yearlyLevel(item, preferences, hijriYear) !== 'off');
    return followsSeason ? 'inapp' : 'off';
  }
  return yearlyLevel(entry, preferences, hijriYear);
}

export function paused(pause: FastingPause | null | undefined, date: CivilDate): boolean {
  return Boolean(pause && (!pause.until || date <= pause.until));
}

function fastingOccurrence(occurrence: Occurrence): boolean {
  return occurrence.definition.check === 'fast' || occurrence.definition.fast !== undefined;
}

function requiresUdhiyah(occurrence: Occurrence, preferences: ReminderPreferences): boolean {
  return occurrence.rules.includes('requires-udhiyah') && preferences.udhiyah?.[occurrence.hijri.year] !== 'yes';
}

/** The level of one occurrence: a prayer can have its own, and everything else follows its reminder. */
export function occurrenceLevel(occurrence: Occurrence, state: ReminderState): ReminderLevel {
  const { entry, definition } = occurrence;
  if (entry.id !== prayerReminderId) return level(state, entry.id, occurrence.hijri.year);
  return chosenLevel(entry, state.preferences, definition.key ?? '');
}

/** The level that decides whether an occurrence pushes: its own, unless it borrows another reminder's push. */
export function pushLevel(occurrence: Occurrence, state: ReminderState): ReminderLevel {
  const item = occurrence.push?.item ?? occurrence.entry.id;
  return item === occurrence.entry.id ? occurrenceLevel(occurrence, state) : level(state, item, occurrence.hijri.year);
}

export function pushAllowed(occurrence: Occurrence, state: ReminderState, date = occurrence.date): boolean {
  const { push } = occurrence;
  const { preferences } = state;
  return Boolean(push && preferences.notifications === 'granted' &&
    preferences.channels?.[push.group] !== false &&
    pushLevel(occurrence, state) === 'push' &&
    !requiresUdhiyah(occurrence, preferences) &&
    !(fastingOccurrence(occurrence) && paused(preferences.pause, date)));
}

export function visible(occurrence: Occurrence, state: ReminderState, date = occurrence.date): boolean {
  return occurrence.definition.card !== false && occurrenceEnabled(occurrence, state) &&
    !(fastingOccurrence(occurrence) && paused(state.preferences.pause, date));
}

export function occurrenceEnabled(occurrence: Occurrence, state: ReminderState): boolean {
  return occurrenceLevel(occurrence, state) !== 'off' &&
    !requiresUdhiyah(occurrence, state.preferences);
}

export function isDone(occurrence: Occurrence, tracking?: ReminderTracking): boolean {
  if (occurrence.definition.check === 'fast') return tracking?.fastLog?.[occurrence.date] === true;
  return occurrence.definition.check === 'done' && tracking?.done?.[occurrence.tickKey] === true;
}

export function reminderOccurrences(date: CivilDate, state: ReminderState): Occurrence[] {
  return occurrencesForDay(date, state.calendar, state.catalog, {
    level: (entry, year) => level(state, entry.id, year),
    events: state.events,
    fastLog: state.tracking?.fastLog,
    makeup: state.tracking?.makeup,
  });
}
