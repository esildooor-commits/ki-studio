package de.lukaschewitsch.kilokal

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.util.Log
import java.io.File
import org.json.JSONObject

/** Verbindung der App zum Sprach-Prozess */
class SprachLeitung(private val app: Activity, private val senden: (JSONObject) -> Unit) {
    private var ziel: Messenger? = null
    private var gebunden = false
    private var absicht = false
    private val wartend = ArrayList<JSONObject>()
    /** Laufende Aufträge mit ihrer Art */
    val laeuft = HashMap<Int, String>()
    private val offen = HashMap<Int, JSONObject>() // geschickt, aber noch ohne Antwort
    var ruheMin = 5

    private val rueck = Messenger(Handler(Looper.getMainLooper()) { m ->
        val s = m.data?.getString("j") ?: m.data?.getString("f")?.let { f -> File(f).let { d -> runCatching { d.readText() }.getOrNull().also { d.delete() } } }
        if (s != null) { val o = JSONObject(s); val a = o.optString("a"); offen.remove(o.optInt("i")); if (a == "schlaf") absicht = true else { if (a in listOf("fertig", "fehler", "abbruch")) laeuft.remove(o.optInt("i")); senden(o) } }
        true
    })
    private val draht = object : ServiceConnection {
        override fun onServiceConnected(n: ComponentName?, b: IBinder?) { ziel = Messenger(b); absicht = false; wartend.toList().also { wartend.clear() }.forEach { schicken(it) } }
        override fun onServiceDisconnected(n: ComponentName?) = tot()
        override fun onBindingDied(n: ComponentName?) = tot()
    }

    private fun tot() {
        ziel = null; loesen()
        val gewollt = absicht; absicht = false
        // Hat sich der Prozess gerade schlafen gelegt, als ein Auftrag kam, wird der Auftrag neu geschickt
        if (gewollt) wartend.addAll(offen.values)
        val verloren = laeuft.keys.filter { i -> wartend.none { it.optInt("i") == i } }; verloren.forEach { laeuft.remove(it) }; offen.clear()
        for (i in verloren) senden(JSONObject().put("t", "sprache").put("i", i).put("a", if (gewollt) "abbruch" else "fehler").put("v", JSONObject().put("x", "Android hat die Sprachfunktion beendet, wahrscheinlich war der Arbeitsspeicher knapp. Entlade das Chat-Modell und versuche es noch einmal.")))
        if (wartend.isNotEmpty()) binden()
    }
    fun loesen() { if (gebunden) { runCatching { app.unbindService(draht) }; gebunden = false } }
    private fun binden() { if (!gebunden) gebunden = app.bindService(Intent(app, SprachDienst::class.java), draht, Context.BIND_AUTO_CREATE or Context.BIND_IMPORTANT) }

    private fun schicken(o: JSONObject) {
        val z = ziel
        if (z == null) { if (o.getString("op") in listOf("stopp", "ende", "ruhe")) return; wartend.add(o); binden(); return }
        val m = Message.obtain(); m.replyTo = rueck; m.data = Bundle().apply { putString("j", o.toString()) }
        if (o.has("neu")) { o.remove("neu"); offen[o.getInt("i")] = o }
        try { z.send(m) } catch (e: Exception) { Log.w(Motor.TAG, "Sprache", e); wartend.add(o); tot() }
    }

    fun auftrag(o: JSONObject, sichtbar: Boolean) {
        val op = o.getString("op"); o.put("ruhe", ruheMin)
        absicht = op == "ende"
        if (op in listOf("diktat", "aufnahme", "datei", "sprich")) {
            laeuft[o.getInt("i")] = op; o.put("neu", true)
            if (sichtbar) runCatching { app.startForegroundService(Intent(app, SprachDienst::class.java).putExtra("art", if (op == "diktat" || op == "aufnahme") "mikro" else "").putExtra("text", when (op) { "diktat" -> "Hört zu …"; "aufnahme" -> "Aufnahme läuft …"; "datei" -> "Aufnahme wird in Text umgewandelt …"; else -> "Liest vor …" })) }.onFailure { Log.w(Motor.TAG, "Dienst", it) }
        }
        schicken(o)
    }
}
