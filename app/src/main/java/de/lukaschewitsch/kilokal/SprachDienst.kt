package de.lukaschewitsch.kilokal

import android.app.ActivityManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.os.Process
import android.util.Log
import java.io.File
import java.util.concurrent.atomic.AtomicInteger
import org.json.JSONObject

/**
 * Eigener Prozess „:sprache“ für Zuhören und Vorlesen. Nach dem Gebrauch beendet er sich,
 * damit gibt Android den Arbeitsspeicher der Sprachmodelle vollständig zurück und der Chat bleibt schnell.
 */
class SprachDienst : Service() {
    private val haupt = Handler(Looper.getMainLooper())
    private val offen = AtomicInteger()
    private var an: Messenger? = null
    private var ruheMin = 5
    private lateinit var sprache: Sprache
    private val schlafen = Runnable { if (offen.get() <= 0) { senden(0, "schlaf", JSONObject()); haupt.postDelayed({ if (offen.get() <= 0) beenden() }, 200) } }

    private val eingang = Messenger(Handler(Looper.getMainLooper()) { m ->
        m.replyTo?.let { an = it }
        m.data?.getString("j")?.let { s ->
            val o = JSONObject(s); ruheMin = o.optInt("ruhe", ruheMin)
            when (o.getString("op")) {
                "ende" -> beenden()
                "stopp" -> sprache.stopp(o.getInt("i"), o.optBoolean("weg"))
                "ruhe" -> { haupt.removeCallbacks(schlafen); if (offen.get() <= 0) einschlafen() }
                else -> { haupt.removeCallbacks(schlafen); offen.incrementAndGet(); sprache.auftrag(o) }
            }
        }
        true
    })

    override fun onCreate() { super.onCreate(); sprache = Sprache(this, ::senden) { if (offen.decrementAndGet() <= 0) haupt.post { if (offen.get() <= 0) { ruhe(); einschlafen() } } } }

    /** Wird der Arbeitsspeicher knapp, sofort Platz machen, sonst erst nach der eingestellten Zeit */
    private fun einschlafen() {
        val mi = ActivityManager.MemoryInfo(); getSystemService(ActivityManager::class.java).getMemoryInfo(mi)
        haupt.removeCallbacks(schlafen); haupt.postDelayed(schlafen, if (mi.lowMemory || mi.availMem < 1_500_000_000L) 3000L else maxOf(3000L, ruheMin * 60_000L))
    }

    override fun onBind(i: Intent?): IBinder = eingang.binder

    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        val mikro = i?.getStringExtra("art") == "mikro"
        val n = Mitteilung.bauen(this, Mitteilung.LAEUFT, i?.getStringExtra("text") ?: "Sprache wird verarbeitet …")
        try { if (Build.VERSION.SDK_INT >= 34) startForeground(6, n, if (mikro) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else if (Build.VERSION.SDK_INT >= 30 && mikro) startForeground(6, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(6, n) }
        catch (e: RuntimeException) { Log.w(Motor.TAG, "Vordergrund", e) }
        if (offen.get() <= 0) haupt.postDelayed({ ruhe() }, 3000)
        return START_NOT_STICKY
    }

    private fun ruhe() { if (offen.get() <= 0) { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf() } }

    private fun senden(i: Int, a: String, v: JSONObject) {
        val s = JSONObject().put("t", "sprache").put("i", i).put("a", a).put("v", v).toString()
        val m = Message.obtain()
        // Android begrenzt solche Nachrichten auf 1 MB. Abschriften langer Aufnahmen gehen als Datei hinüber.
        m.data = Bundle().apply { if (s.length < 100_000) putString("j", s) else putString("f", File(cacheDir, "abschrift-${System.nanoTime()}.json").apply { writeText(s) }.path) }
        try { an?.send(m) } catch (e: Exception) { Log.w(Motor.TAG, "Senden", e) }
    }

    private fun beenden() { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); Process.killProcess(Process.myPid()) }
}
