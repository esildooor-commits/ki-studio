package de.lukaschewitsch.kilokal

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
 * Eigener Prozess „:motor“ für das Modell. Stürzt ein Grafiktreiber ab oder wird der Speicher knapp,
 * bleibt die App selbst offen und kann das Modell neu laden.
 */
class MotorDienst : Service() {
    private val haupt = Handler(Looper.getMainLooper())
    private val offen = AtomicInteger()
    private var an: Messenger? = null
    private lateinit var motor: Motor

    private val eingang = Messenger(Handler(Looper.getMainLooper()) { m ->
        m.replyTo?.let { an = it }
        (m.data?.getString("j") ?: m.data?.getString("f")?.let { f -> File(f).let { d -> runCatching { d.readText() }.getOrNull().also { d.delete() } } })?.let { s ->
            val o = JSONObject(s)
            when (o.getString("op")) {
                "ende" -> beenden()
                "stopp" -> motor.auftrag(o)
                else -> { offen.incrementAndGet(); motor.auftrag(o) }
            }
        }
        true
    })

    override fun onCreate() {
        super.onCreate()
        motor = Motor(this, { o -> senden(o) }, { if (offen.decrementAndGet() <= 0) haupt.post { ruhe() } })
    }

    override fun onBind(i: Intent?): IBinder = eingang.binder

    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        val n = Mitteilung.bauen(this, Mitteilung.LAEUFT, "Das Modell rechnet …")
        try { if (Build.VERSION.SDK_INT >= 34) startForeground(3, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(3, n) }
        catch (e: RuntimeException) { Log.w(Motor.TAG, "Vordergrund", e) }
        if (offen.get() <= 0) haupt.postDelayed({ ruhe() }, 3000)
        return START_NOT_STICKY
    }

    private fun ruhe() { if (offen.get() <= 0) { if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); stopSelf() } }

    private fun senden(o: JSONObject) {
        val m = Message.obtain()
        m.data = Bundle().apply { putString("j", o.toString()) }
        try { an?.send(m) } catch (e: Exception) { Log.w(Motor.TAG, "Senden", e) }
    }

    /** Gibt den Speicher sofort und vollständig frei */
    private fun beenden() { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); Process.killProcess(Process.myPid()) }
}
