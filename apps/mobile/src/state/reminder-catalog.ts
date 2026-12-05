import catalog from '@adwam/content/catalog';
import type { GroupedSunnah } from '@adwam/content/schema';
import {
  prayerFollowUpMinutes, prayerReminder, prayerReminderId, reminderPrayers, type PrayerReminderCopy, type ReminderPrayer,
} from '@adwam/core';

import { t } from '../language/messages';

function prayerCopy(prayer: ReminderPrayer) {
  const name = t(`calendar.prayer.${prayer}`);
  const pushBody = t('reminder.prayers.pushBody');
  return {
    title: name,
    pushTitle: t('reminder.prayers.pushTitle', { prayer: name }),
    pushBody,
    endingTitle: t('reminder.prayers.endingTitle', { prayer: name, minutes: prayerFollowUpMinutes }),
    endingBody: pushBody,
  };
}

const copy: PrayerReminderCopy = {
  title: t('reminder.prayers.title'),
  short: t('reminder.prayers.short'),
  what: [t('reminder.prayers.what')],
  when: t('reminder.prayers.when'),
  pushNote: t('reminder.prayers.pushNote'),
  prayers: Object.fromEntries(reminderPrayers.map((prayer) => [prayer, prayerCopy(prayer)])) as PrayerReminderCopy['prayers'],
};

/**
 * The prayer-time reminder, built from the user's prayer times rather than read from the content files.
 * Its notes and evidence, on when ʿIshāʾ ends, come from the content's built-in.yaml when it ships.
 */
export const prayerEntry: GroupedSunnah = prayerReminder(copy, catalog.builtIn?.find(({ id }) => id === prayerReminderId));

/** Every reminder the app offers: the content catalogue plus the built-in prayer-time reminder. */
export const reminderCatalog: readonly GroupedSunnah[] = [...catalog.sunnahs, prayerEntry];

export { prayerReminderId };
