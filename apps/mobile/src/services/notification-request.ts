import type { PlannedNotification } from '@adwam/core';
import {
  scheduleNotificationAsync, SchedulableTriggerInputTypes, type NotificationContentInput, type NotificationRequest,
} from 'expo-notifications';

import { notificationCategory } from './notification-presentation';

export const calendarNotification = 'adwam-calendar';
export const snoozeSuffix = '|later';

export function scheduledTime(trigger: NotificationRequest['trigger']): number | undefined {
  if (trigger && 'value' in trigger && typeof trigger.value === 'number') return trigger.value;
}

/**
 * A prayer push stays until Done. On Android it can't be swiped away on the lock screen, Clear all leaves it,
 * and opening the app from it keeps it. Adwam's notification receiver (modules/adwam-notifications) brings it
 * back if it's swiped away, and Android removes it at `keepUntil`.
 */
export function staysUntilDone(keepUntil: number | undefined): Partial<NotificationContentInput> {
  return keepUntil === undefined ? {} : { sticky: true, autoDismiss: false };
}

export function scheduleCalendarNotification(push: PlannedNotification): Promise<string> {
  return scheduleNotificationAsync({
    identifier: push.id,
    content: {
      title: push.title,
      body: push.body,
      categoryIdentifier: notificationCategory(push.buttons),
      ...staysUntilDone(push.keepUntil),
      data: {
        kind: calendarNotification, hash: push.hash, link: push.link,
        ...(push.doneKey && { doneKey: push.doneKey }),
        ...(push.keepUntil !== undefined && { keepUntil: push.keepUntil }),
      },
    },
    trigger: { type: SchedulableTriggerInputTypes.DATE, date: push.at, channelId: push.channel },
  });
}
