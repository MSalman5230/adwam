import { civil, isoAdd, localToMs, MINUTE_MS, type CivilDate } from './civil';
import { withEclipses } from './events';
import type { Occurrence, OccurrencePush } from './occurrences';
import { quietInterval } from './quiet-hours';
import { isDone, pushAllowed, reminderOccurrences, type ReminderState } from './rules';

export const serverNotificationKind = 'adwam-server-v1';

export type NotificationState = ReminderState & { platform?: 'android' | 'ios' };
type Channel = 'weekly' | 'monthly' | 'yearly' | 'weather' | 'daily';
type Button = 'done' | 'later';

export type PlannedNotification = Readonly<{
  id: string;
  /** Milliseconds since the Unix epoch. */
  at: number;
  channel: Channel;
  title: string;
  body: string;
  buttons: readonly Button[];
  link: string;
  doneKey?: string;
  /**
   * Set for prayer-time pushes: the notification stays until the user taps Done or this instant
   * passes. On Android it can't be swiped away on the lock screen or cleared with Clear all, and
   * it comes back if it's swiped away.
   */
  keepUntil?: number;
  hash: string;
}>;

const months = [
  'Muḥarram', 'Ṣafar', 'Rabīʿ al-Awwal', 'Rabīʿ al-Ākhir', 'Jumādā al-Ūlā',
  'Jumādā al-Ākhirah', 'Rajab', 'Shaʿbān', 'Ramadan', 'Shawwāl', 'Dhul-Qaʿdah',
  'Dhul-Ḥijjah',
] as const;

type Candidate = { occurrence: Occurrence; push: OccurrencePush; combined?: boolean };

const laterSuffix = '|later';
/** A follow-up comes only if it's at least this long after the occurrence's own push. */
const followUpGap = 15 * MINUTE_MS;

/** Other reminders are planned 60 days ahead, and at most this many wait on Android at once. */
const androidLimit = 150;
/** iOS keeps at most 64 waiting notifications for an app. This leaves room for Later. */
const iosLimit = 60;
/**
 * Prayer-time pushes come five a day, so they are planned for fewer days and, on Android,
 * don't count toward the other reminders' limit. The background task tops them up.
 */
const prayerDays = { android: 14, ios: 3 } as const;

function collect(date: CivilDate, fromOffset: number, toOffset: number, state: ReminderState): Candidate[] {
  const found: Candidate[] = [];
  for (let offset = fromOffset; offset <= toOffset; offset++) {
    for (const occurrence of reminderOccurrences(isoAdd(date, offset), state)) {
      if (occurrence.event && 'weather' in occurrence.event) continue;
      if (!occurrence.push || !pushAllowed(occurrence, state) || isDone(occurrence, state.tracking)) continue;
      found.push({ occurrence, push: occurrence.push });
    }
  }
  return found;
}

function combineFridays(candidates: Candidate[]): Candidate[] {
  const preparation = new Map<number, Candidate>();
  for (const candidate of candidates) {
    if (candidate.push.combined) preparation.set(candidate.push.at, candidate);
  }
  return candidates.filter((candidate) => {
    if (!candidate.occurrence.rules.includes('combine-into-friday-push')) return true;
    const partner = preparation.get(candidate.push.at);
    if (!partner) return true;
    partner.combined = true;
    return false;
  });
}

function baseId(push: OccurrencePush): string {
  return `${push.tickKey}|${push.key ?? 'main'}`;
}

function notifiesInQuietHours({ occurrence, push }: Candidate, preferences: ReminderState['preferences']): boolean {
  if (occurrence.event && 'eclipse' in occurrence.event) return preferences.eclipseQuiet === true;
  return push.group === 'daily' && preferences.prayerQuiet !== false;
}

function scheduledAt(candidate: Candidate, state: ReminderState): number | undefined {
  const { occurrence, push } = candidate;
  const { preferences, calendar } = state;
  const quiet = quietInterval(push.at, calendar.place.timeZone, preferences.quietHours);
  if (!quiet || notifiesInQuietHours(candidate, preferences)) return push.at;
  if (occurrence.event && 'eclipse' in occurrence.event) return;
  if (push.quiet === 'drop') return;
  if (push.quiet === 'advance') return quiet.start - MINUTE_MS;
  return quiet.end < occurrence.end ? quiet.end : undefined;
}

/** The follow-up push of a candidate, as a candidate of its own with only a Done button. */
function followUpOf({ occurrence, push }: Candidate): Candidate | undefined {
  if (!push.followUp) return;
  const { key, at, title, body } = push.followUp;
  return { occurrence, push: { ...push, key, at, title, body, buttons: ['done'], combined: undefined, followUp: undefined } };
}

/**
 * When the follow-up comes, after quiet hours. It's dropped if it would come less than
 * `followUpGap` after the candidate's own push, or after the occurrence ends.
 */
function followUpAt(candidate: Candidate, state: ReminderState): number | undefined {
  const followUp = followUpOf(candidate);
  const at = followUp && scheduledAt(followUp, state);
  if (at === undefined || at >= candidate.occurrence.end) return;
  return at - (scheduledAt(candidate, state) ?? candidate.push.at) >= followUpGap ? at : undefined;
}

/** Prayer-time pushes stay until Done. The first one leaves when its follow-up comes. */
function keepUntil(candidate: Candidate, state: ReminderState, followUp = false): number | undefined {
  if (candidate.push.group !== 'daily') return;
  return (followUp ? undefined : followUpAt(candidate, state)) ?? candidate.occurrence.end;
}

function contentHash(content: Omit<PlannedNotification, 'hash' | 'at'>): string {
  const serialized = JSON.stringify(content);
  let hash = 0x811c9dc5;
  for (let i = 0; i < serialized.length; i++) hash = Math.imul(hash ^ serialized.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function notification(candidate: Candidate, at: number, later = false, keep?: number): PlannedNotification {
  const { occurrence, push, combined } = candidate;
  const copy = combined && push.combined ? push.combined : push;
  const done = !combined && occurrence.definition.check === 'done' && (!push.buttons || push.buttons.includes('done'));
  const buttons: Button[] = [];
  if (done) buttons.push('done');
  if (!later && (!push.buttons || push.buttons.includes('later'))) buttons.push('later');
  const month = months[occurrence.hijri.month - 1] ?? String(occurrence.hijri.month);
  const content = {
    id: `${baseId(push)}${later ? laterSuffix : ''}`,
    channel: push.group === 'disputed' ? 'yearly' as const : push.group,
    title: copy.title.replaceAll('{{month}}', month),
    body: copy.body.replaceAll('{{month}}', month),
    buttons,
    link: combined ? '/today' : `/item/${push.item}?date=${occurrence.date}&occurrenceKey=${encodeURIComponent(occurrence.key)}`,
    doneKey: done ? occurrence.tickKey : undefined,
    keepUntil: keep,
  };
  return { ...content, at, hash: contentHash(content) };
}

export function planNotifications(now: number, state: NotificationState): PlannedNotification[] {
  if (state.preferences.notifications !== 'granted') return [];
  const { timeZone } = state.calendar.place;
  const { iso: date, min } = civil(now, timeZone);
  const ios = state.platform === 'ios';
  const through = localToMs(isoAdd(date, 60), min, timeZone);
  const prayersThrough = localToMs(isoAdd(date, ios ? prayerDays.ios : prayerDays.android), min, timeZone);
  const local = withEclipses(state, date, 61);
  const plan = combineFridays(collect(date, -1, 61, local)).flatMap((candidate) => {
    const until = candidate.push.group === 'daily' ? prayersThrough : through;
    const due = (at: number | undefined): at is number => at !== undefined && at > now && at < until;
    const pushes: PlannedNotification[] = [];
    const at = scheduledAt(candidate, state);
    if (due(at) && at < candidate.occurrence.end) pushes.push(notification(candidate, at, false, keepUntil(candidate, state)));
    const followUp = followUpOf(candidate);
    const followUpTime = followUpAt(candidate, state);
    if (followUp && due(followUpTime)) {
      pushes.push(notification(followUp, followUpTime, false, keepUntil(candidate, state, true)));
    }
    return pushes;
  }).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id, 'en'));

  const seen = new Set<string>();
  const result: PlannedNotification[] = [];
  let reminders = 0;
  for (const push of plan) {
    if (seen.has(push.id)) continue;
    seen.add(push.id);
    if (ios) {
      if (result.length === iosLimit) break;
    } else if (push.channel !== 'daily') {
      if (reminders === androidLimit) continue;
      reminders += 1;
    }
    result.push(push);
  }
  return result;
}

export function laterFor(id: string, now: number, state: NotificationState): PlannedNotification | undefined {
  if (state.preferences.notifications !== 'granted' || id.endsWith(laterSuffix)) return;
  const { timeZone } = state.calendar.place;
  const { iso: date } = civil(now, timeZone);
  const local = withEclipses(state, date, 2);
  const found = combineFridays(collect(date, -1, 2, local)).find(({ push }) => baseId(push) === id);
  if (!found || (found.push.buttons && !found.push.buttons.includes('later'))) return;
  const originallyScheduled = scheduledAt(found, state);
  if (originallyScheduled === undefined || originallyScheduled > now) return;
  const at = now + 60 * MINUTE_MS;
  if (at < found.occurrence.start || at >= found.occurrence.end) return;
  // The follow-up reminds them before the time ends, so Later doesn't come after it.
  const followUp = followUpAt(found, state);
  if (followUp !== undefined && at >= followUp) return;
  if (quietInterval(at, timeZone, state.preferences.quietHours) && !notifiesInQuietHours(found, state.preferences)) return;
  return notification(found, at, true, keepUntil(found, state));
}

/**
 * Whether a delivered notification that stays until Done should still show at `now`. It goes
 * once it's done, its time has passed, or its reminder no longer pushes.
 */
export function keepShowing(id: string, now: number, state: NotificationState): boolean {
  if (state.preferences.notifications !== 'granted') return false;
  const { iso: date } = civil(now, state.calendar.place.timeZone);
  const base = id.endsWith(laterSuffix) ? id.slice(0, -laterSuffix.length) : id;
  for (const candidate of combineFridays(collect(date, -1, 1, withEclipses(state, date, 2)))) {
    const followUp = followUpOf(candidate);
    const until = baseId(candidate.push) === base ? keepUntil(candidate, state)
      : followUp && baseId(followUp.push) === base ? keepUntil(candidate, state, true) : undefined;
    if (until !== undefined) return now < until;
  }
  return false;
}
