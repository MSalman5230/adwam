import { prayerReminder, reminderPrayers, type PrayerReminderCopy } from '@adwam/core';
import { expect, it } from 'vitest';

import { setOccurrenceChoice, setReminderChoice } from './reminder-choices';
import { defaultSettings } from './schema';

const wording = { title: 'P', pushTitle: 'P', pushBody: 'P', endingTitle: 'P', endingBody: 'P' };
const prayers = prayerReminder({
  title: 'Prayer times', short: 'S', what: ['W'], when: 'W', pushNote: 'N',
  prayers: Object.fromEntries(reminderPrayers.map((prayer) => [prayer, wording])) as PrayerReminderCopy['prayers'],
});

it('saves one prayer’s own choice, and drops it when it matches the prayer reminder’s', () => {
  let settings = setOccurrenceChoice(defaultSettings(), prayers, 'fajr', 'push');
  expect(settings.reminders.choice).toEqual({ 'prayers.fajr': 'push' });
  settings = setOccurrenceChoice(settings, prayers, 'isha', 'inapp');
  settings = setOccurrenceChoice(settings, prayers, 'fajr', 'off');
  expect(settings.reminders.choice).toEqual({ 'prayers.isha': 'inapp' });
});

it('sets all five prayers from the prayer reminder’s own choice', () => {
  const mixed = setOccurrenceChoice(setOccurrenceChoice(defaultSettings(), prayers, 'fajr', 'push'), prayers, 'asr', 'inapp');
  expect(setReminderChoice(mixed, prayers, 'inapp').reminders.choice).toEqual({ prayers: 'inapp' });
  expect(setReminderChoice(mixed, prayers, 'off').reminders.choice).toEqual({});
});
