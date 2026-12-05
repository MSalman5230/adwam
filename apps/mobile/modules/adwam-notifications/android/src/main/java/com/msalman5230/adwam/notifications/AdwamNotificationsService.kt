package com.msalman5230.adwam.notifications

import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Parcel
import android.util.Log
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.interfaces.PresentationDelegate

/**
 * Adwam's notification receiver. The manifest gives it a higher priority than Expo's, so expo-notifications
 * sends its work here and everything else works as in Expo. Notifications are built by
 * [StayingPresentationDelegate], and a prayer push that's swiped away comes back after a short pause.
 */
class AdwamNotificationsService : NotificationsService() {
  override fun getPresentationDelegate(context: Context): PresentationDelegate =
    StayingPresentationDelegate(context)

  override fun handleIntent(context: Context, intent: Intent) {
    LegacyAlarms.clearOnce(context)
    when (intent.action) {
      ACTION_SWIPED -> bringBack(context, intent)
      // The manifest asks for app updates only to clear old alarms. Expo's receiver sets up the schedule again.
      Intent.ACTION_MY_PACKAGE_REPLACED -> Unit
      else -> super.handleIntent(context, intent)
    }
  }

  /**
   * Android sends the swipe intent when the user swipes the notification away, and also when it times out at its
   * keepUntil. Only a swipe brings it back. Done and Later remove the notification from the app, which sends nothing.
   */
  private fun bringBack(context: Context, intent: Intent) {
    val notification = intent.getByteArrayExtra(EXTRA_NOTIFICATION)?.let(::unmarshal) ?: return
    val keepUntil = StayingPresentationDelegate.keepUntil(notification) ?: return
    if (System.currentTimeMillis() + COMEBACK_DELAY_MS + MIN_STAY_MS >= keepUntil) return
    Thread.sleep(COMEBACK_DELAY_MS)
    StayingPresentationDelegate(context).presentNow(notification)
  }

  companion object {
    private const val ACTION_SWIPED = "com.msalman5230.adwam.notifications.SWIPED"
    private const val EXTRA_NOTIFICATION = "notificationBytes"

    /** How long a swiped prayer push waits before it comes back. */
    private const val COMEBACK_DELAY_MS = 3_000L

    /** A push that would stay less than this after coming back stays away. */
    private const val MIN_STAY_MS = 60_000L

    /** The intent Android sends when this notification is swiped away or times out. */
    fun swipedIntent(context: Context, notification: Notification): PendingIntent {
      val identifier = notification.notificationRequest.identifier
      // The identifier in the URI gives each notification its own PendingIntent.
      val intent = Intent(ACTION_SWIPED, Uri.parse("adwam-notifications://swiped/").buildUpon().appendPath(identifier).build())
        .setComponent(ComponentName(context, AdwamNotificationsService::class.java))
        .putExtra(EXTRA_NOTIFICATION, marshal(notification))
      return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    // A byte array, because Parcelable extras can come back null from a PendingIntent (expo/expo#38908).
    private fun marshal(notification: Notification): ByteArray {
      val parcel = Parcel.obtain()
      try {
        notification.writeToParcel(parcel, 0)
        return parcel.marshall()
      } finally {
        parcel.recycle()
      }
    }

    private fun unmarshal(bytes: ByteArray): Notification? {
      val parcel = Parcel.obtain()
      return try {
        parcel.unmarshall(bytes, 0, bytes.size)
        parcel.setDataPosition(0)
        Notification.CREATOR.createFromParcel(parcel)
      } catch (e: RuntimeException) {
        Log.e("adwam-notifications", "Could not read a swiped notification", e)
        null
      } finally {
        parcel.recycle()
      }
    }
  }
}
