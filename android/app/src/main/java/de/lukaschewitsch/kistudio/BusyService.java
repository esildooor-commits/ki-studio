package de.lukaschewitsch.kistudio;

import android.app.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/** Hält die App wach, solange eine Antwort läuft, auch wenn du die App wechselst. */
public class BusyService extends Service {
    static final String RUN = "laeuft", DONE = "fertig";

    static void channels(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(RUN, "Antwort läuft", NotificationManager.IMPORTANCE_LOW));
        m.createNotificationChannel(new NotificationChannel(DONE, "Antwort fertig", NotificationManager.IMPORTANCE_DEFAULT));
    }

    static Notification note(Context c, String channel, String text) {
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(c, channel).setSmallIcon(R.drawable.ic_note).setColor(0xFF00B96B)
                .setContentTitle("KI-Studio").setContentText(text).setContentIntent(open).setAutoCancel(true).setOngoing(channel.equals(RUN)).build();
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        Notification n = note(this, RUN, "Antwort wird geschrieben …");
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC); else startForeground(1, n);
        return START_NOT_STICKY;
    }

    @Override public void onTimeout(int id, int type) { stopSelf(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
