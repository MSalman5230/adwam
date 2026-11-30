package com.msalman5230.adwam.notifications

import android.content.Context
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationBehaviorRecord
import expo.modules.notifications.service.delegates.ExpoPresentationDelegate
import kotlinx.coroutines.runBlocking

/**
 * Expo's presentation, plus what a prayer push needs to stay until Done. The app marks such a push sticky,
 * which Expo turns into an ongoing notification, and puts the instant it should leave in its data as `keepUntil`.
 * This delegate has Android remove it at that instant, and asks to hear when it's swiped away.
 */
class StayingPresentationDelegate(context: Context) : ExpoPresentationDelegate(context) {
  /**
   * Approximate alarms can fire up to an hour late. A prayer push that arrives after its time has passed
   * isn't shown, so it doesn't sound and vanish at once.
   */
  override fun presentNotification(notification: Notification, behavior: NotificationBehaviorRecord?) {
    val keepUntil = keepUntil(notification)
    if (keepUntil != null && keepUntil <= System.currentTimeMillis()) return
    super.presentNotification(notification, behavior)
  }

  override suspend fun createNotification(
    notification: Notification,
    notificationBehavior: NotificationBehaviorRecord?
  ): android.app.Notification {
    val built = super.createNotification(notification, notificationBehavior)
    val keepUntil = keepUntil(notification) ?: return built
    val staying = android.app.Notification.Builder.recoverBuilder(context, built)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      staying.setTimeoutAfter((keepUntil - System.currentTimeMillis()).coerceAtLeast(1L))
    }
    return staying.build().apply { deleteIntent = AdwamNotificationsService.swipedIntent(context, notification) }
  }

  /** Shows the notification again now, without Expo's foreground handler, which only applies to new arrivals. */
  fun presentNow(notification: Notification) {
    val request = notification.notificationRequest
    try {
      val built = runBlocking { createNotification(notification, null) }
      NotificationManagerCompat.from(context).notify(request.identifier, getNotifyId(request), built)
    } catch (e: SecurityException) {
      // Notifications were turned off after this one arrived.
      Log.w("adwam-notifications", "Could not show ${request.identifier} again", e)
    }
  }

  companion object {
    /** When a sticky notification should leave, or null for one that doesn't stay. */
    fun keepUntil(notification: Notification): Long? {
      val content = notification.notificationRequest.content
      if (!content.isSticky) return null
      val keepUntil = content.body?.optDouble("keepUntil", Double.NaN) ?: return null
      return if (keepUntil.isNaN()) null else keepUntil.toLong()
    }
  }
}
