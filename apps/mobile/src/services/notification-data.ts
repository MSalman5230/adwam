import type { NotificationContent } from 'expo-notifications';

/** A notification's data. The Android action task receives the original bundle, so its data is still a string. */
export function notificationData(content: NotificationContent): Record<string, unknown> | undefined {
  if (content.data) return content.data;
  if (!('dataString' in content) || typeof content.dataString !== 'string') return;
  try {
    const data: unknown = JSON.parse(content.dataString);
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>;
  } catch {
    return;
  }
}
