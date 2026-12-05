import { sunnahSchema } from '@adwam/content/schema';
import { expect, it } from 'vitest';

import { checkedContent } from '../../content/scripts/check.ts';
import { civil, isoAdd, localToMs, MINUTE_MS } from '../src/civil';
import { day } from '../src/day';
import { keepShowing, laterFor, planNotifications, type NotificationState } from '../src/notifications';
import { prayerReminder, reminderPrayers, type PrayerReminderCopy } from '../src/prayer-reminders';
import { applyPreset, presetOf, pushEstimate } from '../src/presets';
import { chosenLevel, level, mixedLevels, occurrenceEnabled, reminderOccurrences } from '../src/rules';
import { todayState, upcomingRows } from '../src/views';

const { sunnahs } = await checkedContent();
const names = { fajr: 'Fajr', dhuhr: 'Ẓuhr', asr: 'ʿAṣr', maghrib: 'Maghrib', isha: 'ʿIshāʾ' } as const;
const copy: PrayerReminderCopy = {
  title: 'Prayer times',
  short: 'Mark it done once you have prayed.',
  what: ['A reminder as each prayer begins.'],
  when: 'Every day, from each prayer time.',
  pushNote: 'A push as each prayer begins.',
  prayers: Object.fromEntries(reminderPrayers.map((prayer) => [prayer, {
    title: names[prayer], pushTitle: `Time for ${names[prayer]}`, pushBody: 'Mark it done once you have prayed.',
    endingTitle: `${names[prayer]} ends in 15 minutes`, endingBody: 'Mark it done once you have prayed.',
  }])) as PrayerReminderCopy['prayers'],
};
const prayers = prayerReminder(copy);
const timeZone = 'Europe/London';
const calendar = {
  place: { latitude: 51.5074, longitude: -0.1278, timeZone, countryCode: 'GB' },
  prayer: { method: 'mwl', asr: 'standard', jumuah: { mode: 'dhuhr' } },
  hijri: { method: 'umalqura' },
} as const;
const pushing: NotificationState = {
  calendar,
  catalog: [...sunnahs, prayers],
  preferences: { notifications: 'granted', quietHours: { start: 1320, end: 420 }, choice: { prayers: 'push' } },
};
const date = '2026-12-14';
const times = day(date, calendar).times;
const prayerPushes = (plan: ReturnType<typeof planNotifications>) => plan.filter(({ channel }) => channel === 'daily');
const firstPushes = (plan: ReturnType<typeof planNotifications>) => prayerPushes(plan).filter(({ id }) => id.endsWith('|main'));
const followUps = (plan: ReturnType<typeof planNotifications>) => prayerPushes(plan).filter(({ id }) => id.endsWith('|ending'));
const minutes = (count: number) => count * MINUTE_MS;

it('describes each prayer with content the schema accepts', () => {
  expect(prayers).toMatchObject({ id: 'prayers', group: 'daily', tier: 'push', default: 'off', evidence: [], duas: [] });
  const { group, ...entry } = prayers;
  expect(group).toBe('daily');
  // Built-in entries skip content review, so check the shape as a draft would be checked.
  expect(sunnahSchema.safeParse({ ...entry, status: 'draft' }).error).toBeUndefined();
  expect(prayers.occurrences.map(({ key }) => key)).toEqual(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);
});

it('keeps each prayer open until the next prayer time, sunrise for Fajr, and the middle of the night for ʿIshāʾ', () => {
  const found = reminderOccurrences(date, pushing).filter(({ entry }) => entry.id === 'prayers');
  const tomorrow = day(isoAdd(date, 1), calendar).times;
  expect(found.map(({ key, tickKey, start, end }) => [key, tickKey, start, end])).toEqual([
    ['prayers.fajr:2026-12-14', 'prayers.fajr:2026-12-14', times.fajr, times.sunrise],
    ['prayers.dhuhr:2026-12-14', 'prayers.dhuhr:2026-12-14', times.dhuhr, times.asr],
    ['prayers.asr:2026-12-14', 'prayers.asr:2026-12-14', times.asr, times.maghrib],
    ['prayers.maghrib:2026-12-14', 'prayers.maghrib:2026-12-14', times.maghrib, times.isha],
    ['prayers.isha:2026-12-14', 'prayers.isha:2026-12-14', times.isha, times.midnight],
  ]);
  // adhan's middle of the night: halfway from Maghrib to the next Fajr.
  expect(Math.abs(times.midnight - (times.maghrib + (tomorrow.fajr - times.maghrib) / 2))).toBeLessThanOrEqual(MINUTE_MS);
});

it('keeps ʿIshāʾ until Fajr, with its last push 15 minutes before, when the user chooses Fajr', () => {
  const untilFajr = { ...calendar, prayer: { ...calendar.prayer, ishaEnd: 'fajr' } } as const;
  const state = { ...pushing, calendar: untilFajr };
  const tomorrow = day(isoAdd(date, 1), untilFajr).times;
  const isha = reminderOccurrences(date, state).find(({ key }) => key === `prayers.isha:${date}`);
  expect([isha?.start, isha?.end]).toEqual([times.isha, tomorrow.fajr]);
  const ending = planNotifications(times.isha - MINUTE_MS, state).find(({ id }) => id === `prayers.isha:${date}|ending`);
  expect(ending?.at).toBe(tomorrow.fajr - minutes(15));
  expect(ending?.keepUntil).toBe(tomorrow.fajr);
});

it('keeps ʿIshāʾ until Fajr on nights it begins after the middle of the night', () => {
  const north = {
    place: { latitude: 63.4305, longitude: 10.3951, timeZone: 'Europe/Oslo', countryCode: 'NO' },
    prayer: { method: 'makkah', asr: 'standard' },
    hijri: { method: 'umalqura' },
  } as const;
  const summer = '2027-06-20';
  const summerTimes = day(summer, north).times;
  expect(summerTimes.isha).toBeGreaterThan(summerTimes.midnight);
  const isha = reminderOccurrences(summer, { ...pushing, calendar: north }).find(({ key }) => key === `prayers.isha:${summer}`);
  expect([isha?.start, isha?.end]).toEqual([summerTimes.isha, day(isoAdd(summer, 1), north).times.fajr]);
});

it('shows the current prayer on Today with a Done tick, and never in Coming up or Upcoming', () => {
  const now = times.asr + 10 * MINUTE_MS;
  const inapp = { ...pushing, preferences: { ...pushing.preferences, choice: { prayers: 'inapp' } } } as const;
  const active = todayState(now, inapp).active.find(({ occurrence }) => occurrence.entry.id === 'prayers');
  expect(active?.occurrence.title).toBe('ʿAṣr');
  expect(active?.tick).toMatchObject({ type: 'done', key: 'prayers.asr:2026-12-14', done: false });
  expect(active?.meta).toEqual({ key: 'timing.active.untilPrayer', params: { prayer: { key: 'calendar.prayer.maghrib' } } });
  expect(active?.bell).toBe(false);

  const ticked = { ...inapp, tracking: { done: { 'prayers.asr:2026-12-14': true } } };
  expect(todayState(now, ticked).active.find(({ occurrence }) => occurrence.entry.id === 'prayers')?.done).toBe(true);
  expect(todayState(now, inapp).coming.some(({ occurrence }) => occurrence.entry.id === 'prayers')).toBe(false);
  expect(upcomingRows(now, inapp).rows.some((row) => row.kind === 'item' && row.occurrence.entry.id === 'prayers')).toBe(false);

  const isha = todayState(times.midnight - minutes(90), inapp).active.find(({ occurrence }) => occurrence.entry.id === 'prayers');
  expect(isha?.tick?.key).toBe('prayers.isha:2026-12-14');
  // ʿIshāʾ's end moves, so its card shows the time rather than an anchor.
  expect(isha?.meta).toEqual({ key: 'timing.active.untilTime', params: { time: times.midnight } });
  const late = todayState(times.midnight + MINUTE_MS, inapp).active;
  expect(late.some(({ occurrence }) => occurrence.entry.id === 'prayers')).toBe(false);
});

it('stays off until the user chooses a level', () => {
  const off = { ...pushing, preferences: { ...pushing.preferences, choice: {} } };
  expect(level(off, 'prayers', 1448)).toBe('off');
  expect(todayState(times.asr + MINUTE_MS, off).active.some(({ occurrence }) => occurrence.entry.id === 'prayers')).toBe(false);
  expect(prayerPushes(planNotifications(times.fajr - MINUTE_MS, off))).toEqual([]);
});

it('pushes as each prayer begins, with Done and Later, on its own channel', () => {
  const now = localToMs(date, 0, timeZone);
  const first = firstPushes(planNotifications(now, pushing)).slice(0, 5);
  expect(first.map(({ id, at, title }) => [id, at, title])).toEqual([
    ['prayers.fajr:2026-12-14|main', times.fajr, 'Time for Fajr'],
    ['prayers.dhuhr:2026-12-14|main', times.dhuhr, 'Time for Ẓuhr'],
    ['prayers.asr:2026-12-14|main', times.asr, 'Time for ʿAṣr'],
    ['prayers.maghrib:2026-12-14|main', times.maghrib, 'Time for Maghrib'],
    ['prayers.isha:2026-12-14|main', times.isha, 'Time for ʿIshāʾ'],
  ]);
  expect(first[0]).toMatchObject({
    buttons: ['done', 'later'], doneKey: 'prayers.fajr:2026-12-14',
    link: '/item/prayers?date=2026-12-14&occurrenceKey=prayers.fajr%3A2026-12-14',
  });

  const ticked = { ...pushing, tracking: { done: { 'prayers.fajr:2026-12-14': true } } };
  expect(prayerPushes(planNotifications(now, ticked))[0]?.id).toBe('prayers.dhuhr:2026-12-14|main');
  const silenced = { ...pushing, preferences: { ...pushing.preferences, channels: { daily: false } } };
  expect(prayerPushes(planNotifications(now, silenced))).toEqual([]);
});

it('reminds 15 minutes before each prayer ends, unless it is done', () => {
  const now = localToMs(date, 0, timeZone);
  const plan = planNotifications(now, pushing);
  const ends = [times.sunrise, times.asr, times.maghrib, times.isha, times.midnight];
  expect(followUps(plan).slice(0, 5).map(({ id, at, title, keepUntil }) => [id, at, title, keepUntil])).toEqual(
    reminderPrayers.map((prayer, index) => [
      `prayers.${prayer}:2026-12-14|ending`, ends[index]! - minutes(15), `${names[prayer]} ends in 15 minutes`, ends[index],
    ]),
  );
  expect(followUps(plan)[0]).toMatchObject({
    channel: 'daily', buttons: ['done'], doneKey: 'prayers.fajr:2026-12-14', body: 'Mark it done once you have prayed.',
    link: '/item/prayers?date=2026-12-14&occurrenceKey=prayers.fajr%3A2026-12-14',
  });
  // Each first push leaves the shade when its follow-up arrives.
  expect(firstPushes(plan).slice(0, 5).map(({ keepUntil }) => keepUntil)).toEqual(ends.map((end) => end - minutes(15)));

  // Ticking the prayer drops its follow-up, even after the first push has gone.
  const ticked = { ...pushing, tracking: { done: { 'prayers.asr:2026-12-14': true } } };
  const later = planNotifications(times.asr + minutes(10), ticked);
  expect(later.some(({ id }) => id.startsWith('prayers.asr:2026-12-14|'))).toBe(false);
  expect(planNotifications(times.asr + minutes(10), pushing)[0]?.id).toBe('prayers.asr:2026-12-14|ending');
});

it('skips the follow-up when a prayer time is too short for it', () => {
  const singapore = { ...calendar, prayer: { ...calendar.prayer, method: 'singapore' } } as const;
  const summer = '2027-06-20';
  const summerTimes = day(summer, singapore).times;
  expect(summerTimes.midnight - summerTimes.isha).toBeLessThan(minutes(30));
  const plan = planNotifications(localToMs(summer, 720, timeZone), { ...pushing, calendar: singapore });
  expect(plan.some(({ id }) => id === `prayers.isha:${summer}|ending`)).toBe(false);
  expect(plan.find(({ id }) => id === `prayers.isha:${summer}|main`)?.keepUntil).toBe(summerTimes.midnight);
});

it('plans two weeks of prayers on Android without crowding out other reminders', () => {
  const now = localToMs(date, 0, timeZone);
  const plan = planNotifications(now, pushing);
  const others = planNotifications(now, { ...pushing, catalog: sunnahs });
  expect(firstPushes(plan)).toHaveLength(70);
  expect(followUps(plan)).toHaveLength(70);
  expect(Math.max(...prayerPushes(plan).map(({ at }) => at))).toBeLessThan(localToMs(isoAdd(date, 14), 0, timeZone));
  expect(plan.filter(({ channel }) => channel !== 'daily')).toEqual(others);
  expect(others.every(({ keepUntil }) => keepUntil === undefined)).toBe(true);

  const ios = planNotifications(now, { ...pushing, platform: 'ios' });
  expect(prayerPushes(ios)).toHaveLength(30);
  expect(ios.length).toBeLessThanOrEqual(60);
});

it('moves every prayer push when the calculation method or ʿAṣr rule changes', () => {
  const now = localToMs(date, 0, timeZone);
  const before = prayerPushes(planNotifications(now, pushing));
  for (const prayer of [{ ...calendar.prayer, method: 'isna' }, { ...calendar.prayer, asr: 'hanafi' }] as const) {
    const changed = { ...pushing, calendar: { ...calendar, prayer } };
    const after = prayerPushes(planNotifications(now, changed));
    const afterFirst = after.filter(({ id }) => id.endsWith('|main'));
    const moved = after.filter((push, index) => push.id === before[index]?.id && push.at !== before[index]?.at);
    expect(after.map(({ id }) => id)).toEqual(before.map(({ id }) => id));
    expect(moved.length).toBeGreaterThan(0);
    const newTimes = day(date, changed.calendar).times;
    expect(afterFirst.slice(0, 5).map(({ at }) => at)).toEqual(reminderPrayers.map((name) => newTimes[name]));
  }
});

it('notifies at Fajr during quiet hours unless the user holds prayer pushes too', () => {
  const summer = '2027-06-20';
  const summerTimes = day(summer, calendar).times;
  expect(civil(summerTimes.fajr, timeZone).min).toBeLessThan(420);
  const now = localToMs(isoAdd(summer, -1), 720, timeZone);
  const fajr = (state: NotificationState) => planNotifications(now, state).find(({ id }) => id === `prayers.fajr:${summer}|main`);
  expect(fajr(pushing)?.at).toBe(summerTimes.fajr);

  const held = { ...pushing, preferences: { ...pushing.preferences, prayerQuiet: false } };
  expect(civil(summerTimes.sunrise, timeZone).min).toBeLessThan(420);
  expect(fajr(held)).toBeUndefined();
  const shortQuiet = { ...held, preferences: { ...held.preferences, quietHours: { start: 0, end: 240 } } };
  expect(fajr(shortQuiet)?.at).toBe(localToMs(summer, 240, timeZone));

  // A held Fajr push keeps its follow-up only if the follow-up still comes 15 minutes or more after it.
  const ending = (state: NotificationState) => planNotifications(now, state).find(({ id }) => id === `prayers.fajr:${summer}|ending`);
  const beforeSunrise = summerTimes.sunrise - minutes(15);
  expect(ending(shortQuiet)?.at).toBe(beforeSunrise);
  expect(fajr(shortQuiet)?.keepUntil).toBe(beforeSunrise);
  const quietEnd = civil(beforeSunrise, timeZone).min - 10;
  const closeQuiet = { ...held, preferences: { ...held.preferences, quietHours: { start: 0, end: quietEnd } } };
  expect(ending(closeQuiet)).toBeUndefined();
  expect(fajr(closeQuiet)?.keepUntil).toBe(summerTimes.sunrise);
});

it('offers Later for a prayer only while its time lasts, and not after its follow-up', () => {
  const id = `prayers.maghrib:${date}|main`;
  const followUp = times.isha - minutes(15);
  expect(followUp - times.maghrib).toBeGreaterThan(minutes(61));
  expect(laterFor(id, times.maghrib + MINUTE_MS, pushing)).toMatchObject({
    id: `${id}|later`, at: times.maghrib + minutes(61), keepUntil: followUp, buttons: ['done'],
  });
  expect(laterFor(id, followUp - minutes(60), pushing)).toBeUndefined();
  expect(laterFor(id, times.isha - minutes(30), pushing)).toBeUndefined();
  expect(laterFor(`prayers.maghrib:${date}|ending`, followUp + MINUTE_MS, pushing)).toBeUndefined();
});

it('keeps a delivered prayer push showing until Done, its follow-up, or the end of its time', () => {
  const main = `prayers.asr:${date}|main`;
  const ending = `prayers.asr:${date}|ending`;
  const followUp = times.maghrib - minutes(15);
  expect(keepShowing(main, times.asr + MINUTE_MS, pushing)).toBe(true);
  expect(keepShowing(`${main}|later`, followUp - MINUTE_MS, pushing)).toBe(true);
  expect(keepShowing(main, followUp, pushing)).toBe(false);
  expect(keepShowing(ending, followUp, pushing)).toBe(true);
  expect(keepShowing(ending, times.maghrib, pushing)).toBe(false);

  const ticked = { ...pushing, tracking: { done: { [`prayers.asr:${date}`]: true } } };
  expect(keepShowing(main, times.asr + MINUTE_MS, ticked)).toBe(false);
  const inapp = { ...pushing, preferences: { ...pushing.preferences, choice: { prayers: 'inapp' } } } as const;
  expect(keepShowing(main, times.asr + MINUTE_MS, inapp)).toBe(false);
  const denied = { ...pushing, preferences: { ...pushing.preferences, notifications: 'denied' } } as const;
  expect(keepShowing(main, times.asr + MINUTE_MS, denied)).toBe(false);
  expect(keepShowing(`prayers.isha:${date}|ending`, times.midnight - MINUTE_MS, pushing)).toBe(true);
});

it('leaves the prayer reminder out of the presets and the weekly estimate', () => {
  const year = 1448;
  expect(presetOf(pushing)).toBe('recommended');
  expect(pushEstimate(pushing, year)).toMatchObject({ daily: 5, weekly: 4, none: false });
  const inapp = applyPreset(pushing, 'inapp');
  expect(inapp.choice?.prayers).toBe('push');
  expect(presetOf({ ...pushing, preferences: inapp })).toBe('inapp');
  expect(applyPreset({ ...pushing, preferences: { choice: {} } }, 'recommended').choice).toEqual({});
  const onlyPrayers = { ...pushing, preferences: { ...inapp, choice: { ...inapp.choice } } };
  expect(pushEstimate(onlyPrayers, year)).toMatchObject({ daily: 5, weekly: 0, none: false });
});

it('gives each prayer its own choice, falling back to the prayer reminder’s choice', () => {
  const year = 1448;
  const choice = { prayers: 'push', 'prayers.fajr': 'off', 'prayers.isha': 'inapp' } as const;
  const state = { ...pushing, preferences: { ...pushing.preferences, choice } };
  const shown = reminderOccurrences(date, state).filter(({ entry }) => entry.id === 'prayers');
  const enabled = shown.filter((occurrence) => occurrenceEnabled(occurrence, state)).map(({ definition }) => definition.key);
  expect(enabled).toEqual(['dhuhr', 'asr', 'maghrib', 'isha']);
  const plan = planNotifications(times.fajr - MINUTE_MS, state);
  expect(firstPushes(plan).filter(({ id }) => id.endsWith(`${date}|main`)).map(({ id }) => id.split('.')[1]?.split(':')[0]))
    .toEqual(['dhuhr', 'asr', 'maghrib']);
  expect(level(state, 'prayers', year)).toBe('push');
  expect(mixedLevels(prayers, state.preferences)).toBe(true);
  expect(pushEstimate(state, year)).toMatchObject({ daily: 3 });
  expect(applyPreset(state, 'inapp').choice).toMatchObject(choice);
  expect(presetOf(state)).toBe('recommended');

  const onlyMaghrib = { ...pushing, preferences: { ...pushing.preferences, choice: { 'prayers.maghrib': 'push' } } } as const;
  expect(chosenLevel(prayers, onlyMaghrib.preferences)).toBe('push');
  expect(chosenLevel(prayers, onlyMaghrib.preferences, 'fajr')).toBe('off');
  expect(firstPushes(planNotifications(times.fajr - MINUTE_MS, onlyMaghrib)).map(({ id }) => id))
    .toEqual(expect.arrayContaining([`prayers.maghrib:${date}|main`]));
  expect(firstPushes(planNotifications(times.fajr - MINUTE_MS, onlyMaghrib)).every(({ id }) => id.startsWith('prayers.maghrib:'))).toBe(true);
  expect(mixedLevels(prayers, pushing.preferences)).toBe(false);
});

it('shows Qiyām al-Layl from the last third of the night until Fajr, and pushes only when chosen', () => {
  const tomorrow = day(isoAdd(date, 1), calendar).times;
  expect(Math.abs(times.lastThird - (times.maghrib + (tomorrow.fajr - times.maghrib) * 2 / 3))).toBeLessThanOrEqual(MINUTE_MS);
  const qiyam = (state: NotificationState) => reminderOccurrences(date, state).find(({ entry }) => entry.id === 'qiyam');
  expect(qiyam(pushing)).toMatchObject({ key: `qiyam:${date}`, start: times.lastThird, end: tomorrow.fajr });
  expect(level(pushing, 'qiyam', 1448)).toBe('inapp');
  expect(planNotifications(times.isha, pushing).some(({ id }) => id.startsWith('qiyam:'))).toBe(false);

  const chosen = { ...pushing, preferences: { ...pushing.preferences, choice: { ...pushing.preferences.choice, qiyam: 'push' } } } as const;
  const push = planNotifications(times.isha, chosen).find(({ id }) => id === `qiyam:${date}|main`);
  // It comes at the start of the last third, in quiet hours, and stays until Done or Fajr, like a prayer push.
  expect(push).toMatchObject({ at: times.lastThird, channel: 'daily', keepUntil: tomorrow.fajr, buttons: ['done', 'later'] });
  expect(planNotifications(times.isha, chosen).some(({ id }) => id === `qiyam:${date}|ending`)).toBe(false);
  expect(pushEstimate(chosen, 1448)).toMatchObject({ daily: 5, night: true, none: false });
  expect(pushEstimate(pushing, 1448)).toMatchObject({ night: false });
});
