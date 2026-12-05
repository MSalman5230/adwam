import type { GroupedSunnah } from '@adwam/content/schema';
import { chosenLevel, occurrenceChoiceKey, prayerReminderId, type ReminderLevel } from '@adwam/core';

import { t } from '../language/messages';
import type { Settings } from './schema';

const levels: readonly ReminderLevel[] = ['push', 'inapp', 'off'];

function supportsPush(entry: GroupedSunnah): boolean {
  return entry.tier === 'push' && entry.group !== 'disputed';
}

export function reminderOptions(entry: GroupedSunnah) {
  return levels.filter((level) => level !== 'push' || supportsPush(entry))
    .map((value) => ({ value, label: t(`reminders.${value}`) }));
}

/** Sets a reminder's level. For the prayer-time reminder, that sets every prayer and clears their own choices. */
export function setReminderChoice(settings: Settings, entry: GroupedSunnah, value: ReminderLevel): Settings {
  const { id, group, tier } = entry;
  if (entry.hidden || (value === 'push' && !supportsPush(entry))) return settings;
  const { reminders } = settings;
  const choice = { ...reminders.choice };
  if (value === (entry.default ?? tier)) delete choice[id];
  else choice[id] = value;
  if (id === prayerReminderId) {
    for (const { key } of entry.occurrences) delete choice[occurrenceChoiceKey(id, key ?? '')];
  }
  const groupOn = group !== 'disputed' && reminders.groupOn[group] === false
    ? { ...reminders.groupOn, [group]: true }
    : reminders.groupOn;
  return { ...settings, reminders: { ...reminders, choice, groupOn } };
}

/** Sets one prayer's level, such as Fajr's, saved under `prayers.fajr`. A choice matching the reminder's own is dropped. */
export function setOccurrenceChoice(settings: Settings, entry: GroupedSunnah, occurrenceKey: string, value: ReminderLevel): Settings {
  if (entry.id !== prayerReminderId || (value === 'push' && !supportsPush(entry))) return settings;
  const { reminders } = settings;
  const choice = { ...reminders.choice };
  const key = occurrenceChoiceKey(entry.id, occurrenceKey);
  delete choice[key];
  if (chosenLevel(entry, { choice }, occurrenceKey) !== value) choice[key] = value;
  return { ...settings, reminders: { ...reminders, choice } };
}
