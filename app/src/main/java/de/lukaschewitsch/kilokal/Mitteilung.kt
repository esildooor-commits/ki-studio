package de.lukaschewitsch.kilokal

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent

object Mitteilung {
    const val LAEUFT = "laeuft"
    const val FERTIG = "fertig"

    fun bauen(c: Context, art: String, text: String, prozent: Int = -1): Notification {
        c.getSystemService(NotificationManager::class.java).apply {
            createNotificationChannel(NotificationChannel(LAEUFT, "Läuft gerade", NotificationManager.IMPORTANCE_LOW))
            createNotificationChannel(NotificationChannel(FERTIG, "Fertig", NotificationManager.IMPORTANCE_DEFAULT))
        }
        val auf = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        return Notification.Builder(c, art).setSmallIcon(R.drawable.ic_note).setColor(0xFF2F7DF6.toInt()).setContentTitle("KI Lokal").setContentText(text)
            .setContentIntent(auf).setAutoCancel(true).setOngoing(art == LAEUFT).apply { if (prozent >= 0) setProgress(100, prozent, false) }.build()
    }

    fun zeigen(c: Context, id: Int, n: Notification) = c.getSystemService(NotificationManager::class.java).notify(id, n)
}
