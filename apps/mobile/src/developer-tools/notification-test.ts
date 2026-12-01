import type { PlannedNotification } from '@adwam/core';
import {
  cancelScheduledNotificationAsync, getPermissionsAsync, scheduleNotificationAsync,
  SchedulableTriggerInputTypes,
} from 'expo-notifications';

import { notificationCategory, registerNotificationPresentation } from '../services/notification-presentation';
import { staysUntilDone } from '../services/notification-request';

const delay = 10_000;
/** A test prayer push stays this long, so a tester can swipe it away and watch it come back. */
const testStay = 2 * 60_000;

export async function scheduleDebugPush(push: PlannedNotification): Promise<'scheduled' | 'disabled'> {
  const permission = await getPermissionsAsync();
  if (!permission.granted) return 'disabled';

  const identifier = 'debug-next-push';
  await registerNotificationPresentation();
  await cancelScheduledNotificationAsync(identifier);
  const at = Date.now() + delay;
  const keepUntil = push.keepUntil === undefined ? undefined : at + testStay;
  await scheduleNotificationAsync({
    identifier,
    content: {
      title: push.title, body: push.body, categoryIdentifier: notificationCategory(push.buttons),
      ...staysUntilDone(keepUntil),
      data: { link: push.link, debug: true, ...(keepUntil !== undefined && { keepUntil }) },
    },
    trigger: { type: SchedulableTriggerInputTypes.DATE, channelId: push.channel, date: at },
  });
  return 'scheduled';
}
