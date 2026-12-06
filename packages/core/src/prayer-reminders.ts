import type { GroupedSunnah, OccurrenceDefinition, TimePoint } from '@adwam/content/schema';

/** The reminder's ID, saved in users' choices, tick keys and notification IDs. It can't change. */
export const prayerReminderId = 'prayers';
/** The five prayers, in the order they fall. Each is an occurrence key, so none can change. */
export const reminderPrayers = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type ReminderPrayer = (typeof reminderPrayers)[number];
/** The push key of the reminder before each prayer's time ends. It's in notification IDs, so it can't change. */
export const prayerFollowUpKey = 'ending';
/** The reminder comes this long before the prayer's time ends, if the prayer isn't done. */
export const prayerFollowUpMinutes = 15;

export type PrayerReminderCopy = Readonly<{
  title: string;
  short: string;
  what: readonly string[];
  when: string;
  pushNote: string;
  prayers: Readonly<Record<ReminderPrayer, Readonly<{
    title: string;
    pushTitle: string;
    pushBody: string;
    endingTitle: string;
    endingBody: string;
  }>>>;
}>;

/**
 * Each prayer's card stays on Today until the next prayer time, until sunrise for Fajr, and
 * for ʿIshāʾ until the end the user chose: the middle of the night by default, or Fajr. Far
 * north in summer, ʿIshāʾ can begin after the middle of the night; its card then lasts until
 * Fajr. ʿIshāʾ's card shows its end as a time, since that end moves.
 */
const ends = {
  fajr: { at: { prayer: 'sunrise' }, anchor: 'sunrise' },
  dhuhr: { at: { prayer: 'asr' }, anchor: 'asr' },
  asr: { at: { prayer: 'maghrib' }, anchor: 'maghrib' },
  maghrib: { at: { prayer: 'isha' }, anchor: 'isha' },
  isha: { at: { prayer: 'ishaEnd' }, fallbackTo: { prayer: 'fajr', day: 1 } },
} as const satisfies Record<ReminderPrayer, { at: TimePoint; fallbackTo?: TimePoint; anchor?: OccurrenceDefinition['endAnchor'] }>;

/**
 * The prayer-time reminder: a card on Today from each prayer time, with a Done tick, a push
 * as it begins, and another 15 minutes before its time ends if it isn't done. Its times follow
 * the place and prayer settings, so changing the calculation method moves every card and push
 * with it. It is off until the user chooses a level, in setup or in Reminders. Its notes and
 * evidence, on when ʿIshāʾ ends, come from the content's `built-in.yaml`.
 */
export function prayerReminder(
  copy: PrayerReminderCopy,
  sources: Readonly<{ notes?: readonly string[]; evidence?: readonly string[] }> = {},
): GroupedSunnah {
  return {
    id: prayerReminderId,
    group: 'daily',
    status: 'published',
    tier: 'push',
    default: 'off',
    title: copy.title,
    short: copy.short,
    what: [...copy.what],
    when: copy.when,
    pushNote: copy.pushNote,
    ...(sources.notes?.length && { notes: [...sources.notes] }),
    evidence: [...(sources.evidence ?? [])],
    duas: [],
    occurrences: reminderPrayers.map((prayer): OccurrenceDefinition => {
      const end: { at: TimePoint; fallbackTo?: TimePoint; anchor?: OccurrenceDefinition['endAnchor'] } = ends[prayer];
      const wording = copy.prayers[prayer];
      return {
        key: prayer,
        title: wording.title,
        on: { weekday: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] },
        window: { from: { prayer }, to: end.at, ...(end.fallbackTo && { fallbackTo: end.fallbackTo }) },
        check: 'done',
        startAnchor: 'time',
        ...(end.anchor && { endAnchor: end.anchor }),
        coming: false,
        upcoming: false,
        push: {
          at: { prayer },
          title: wording.pushTitle,
          body: wording.pushBody,
          followUp: {
            key: prayerFollowUpKey,
            before: `${prayerFollowUpMinutes}m`,
            title: wording.endingTitle,
            body: wording.endingBody,
          },
        },
      };
    }),
  };
}

export function isPrayerReminder(entry: Pick<GroupedSunnah, 'group'>): boolean {
  return entry.group === 'daily';
}
