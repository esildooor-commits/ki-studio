package de.lukaschewitsch.kilokal

import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import org.json.JSONObject

/** Hält die App am Leben, solange ein Modell geladen wird, und zeigt den Fortschritt in der Leiste. */
class LadeDienst : Service() {
    private val h = Handler(Looper.getMainLooper())
    private val takt = object : Runnable {
        override fun run() {
            val s = Lader.aktiv
            if (s == null) { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); return }
            Mitteilung.zeigen(this@LadeDienst, 4, mitteilung(s))
            h.postDelayed(this, 1500)
        }
    }

    private fun mitteilung(s: JSONObject?): android.app.Notification {
        val g = s?.optLong("gesamt") ?: 0; val p = if (g > 0) (s!!.optLong("da") * 100 / g).toInt() else 0
        return Mitteilung.bauen(this, Mitteilung.LAEUFT, if (s?.optString("v") == "prueft") "Modell wird geprüft …" else "Modell wird heruntergeladen: $p %", p)
    }

    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        try { if (Build.VERSION.SDK_INT >= 29) startForeground(4, mitteilung(Lader.aktiv), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) else startForeground(4, mitteilung(Lader.aktiv)) }
        catch (e: RuntimeException) { Log.w(Motor.TAG, "Vordergrund", e) }
        h.removeCallbacks(takt); h.postDelayed(takt, 1000)
        return START_NOT_STICKY
    }
    override fun onTimeout(id: Int, typ: Int) { stopSelf() }
    override fun onDestroy() { h.removeCallbacks(takt); super.onDestroy() }
    override fun onBind(i: Intent?): IBinder? = null
}
