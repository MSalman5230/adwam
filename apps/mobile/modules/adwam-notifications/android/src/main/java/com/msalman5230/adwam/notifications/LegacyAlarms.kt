package com.msalman5230.adwam.notifications

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.delegates.SharedPreferencesNotificationsStore

/**
 * Alarms set by Adwam 1.1.0 and earlier, before [AdwamNotificationsService] took over from Expo's receiver.
 * expo-notifications names the receiver in each alarm, so after the change it can't cancel them. A stale alarm still
 * fires at its old time and shows whatever notification is now saved under its identifier, so a prayer push that a
 * settings change moved, such as ʿAṣr moved to the Ḥanafī time, also came at the old time. This cancels them once.
 */
internal object LegacyAlarms {
  private const val PREFERENCES = "adwam-notifications"
  private const val CLEARED_KEY = "legacyAlarmsCleared"
  private val legacyReceiver = NotificationsService::class.java

  @Synchronized
  fun clearOnce(context: Context) {
    val preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
    if (preferences.getBoolean(CLEARED_KEY, false)) return
    try {
      val alarmManager = context.getSystemService(AlarmManager::class.java)
      for (request in SharedPreferencesNotificationsStore(context).allNotificationRequests) {
        val alarm = legacyAlarm(context, request.identifier) ?: continue
        alarmManager.cancel(alarm)
        alarm.cancel()
      }
      preferences.edit().putBoolean(CLEARED_KEY, true).apply()
    } catch (e: RuntimeException) {
      // It tries again with the receiver's next piece of work.
      Log.w("adwam-notifications", "Could not cancel the old alarms", e)
    }
  }

  /**
   * The alarm's intent exactly as expo-notifications built it when its own receiver handled alarms
   * (NotificationsService.createNotificationTrigger), or null if there's no such alarm.
   */
  private fun legacyAlarm(context: Context, identifier: String): PendingIntent? {
    val uri = Uri.parse("expo-notifications://notifications/").buildUpon()
      .appendPath("scheduled")
      .appendPath(identifier)
      .appendPath("trigger")
      .build()
    val intent = Intent(NotificationsService.NOTIFICATION_EVENT_ACTION, uri)
      .setComponent(ComponentName(context, legacyReceiver))
    val mutable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
    return PendingIntent.getBroadcast(context, legacyReceiver.name.hashCode(), intent, PendingIntent.FLAG_NO_CREATE or mutable)
  }
}
