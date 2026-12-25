package de.lukaschewitsch.kilokal

import android.Manifest
import android.app.Activity
import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.app.NotificationManager
import android.app.UiModeManager
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Log
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.File
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : Activity() {
    private val ui = Handler(Looper.getMainLooper())
    private val io = Executors.newFixedThreadPool(2)
    private lateinit var wurzel: FrameLayout
    private var web: WebView? = null
    private var seite: JavaScriptReplyProxy? = null
    private var sichtbar = false
    private var bereit = false
    private var geteilt: Intent? = null
    private var speichern: String? = null
    private var kamera: File? = null
    private val nachher = ArrayList<JSONObject>() // Anhänge, die kamen, bevor die Oberfläche fertig war
    private var ruheMin = 10
    private val sprache by lazy { SprachLeitung(this, ::spracheSagt) }
    private var mikro: JSONObject? = null // wartet auf die Mikrofon-Erlaubnis
    private var tonAlsText = true
    private var tonNr = 0
    /** App ist länger im Hintergrund: Speicher des Modells zurückgeben */
    private val schlafen = Runnable { if (!sichtbar && auftrag == 0 && motor != null) starten(JSONObject().put("op", "ende").put("i", 0)) }

    // ---------- Verbindung zum Motor ----------
    private var motor: Messenger? = null
    private var gebunden = false
    private var absicht = false // der Motor wurde absichtlich beendet
    private val wartend = ArrayList<JSONObject>()
    private var auftrag = 0 // laufender Auftrag oder 0
    private val rueck = Messenger(Handler(Looper.getMainLooper()) { m ->
        m.data?.getString("j")?.let { s ->
            val o = JSONObject(s)
            val a = o.optString("a")
            if (o.optInt("i") == auftrag && (a == "fertig" || a == "fehler" || a == "abbruch")) { auftrag = 0; ruhe(); if (a == "fertig" && !sichtbar) hinweis("Die Antwort ist fertig") }
            senden(o)
        }
        true
    })
    private val draht = object : ServiceConnection {
        override fun onServiceConnected(n: ComponentName?, b: IBinder?) {
            motor = Messenger(b); absicht = false
            wartend.toList().also { wartend.clear() }.forEach { anMotor(it) }
        }
        override fun onServiceDisconnected(n: ComponentName?) = tot()
        override fun onBindingDied(n: ComponentName?) = tot()
    }

    private fun tot() {
        motor = null
        if (gebunden) { runCatching { unbindService(draht) }; gebunden = false }
        val war = auftrag; val gewollt = absicht
        auftrag = 0; absicht = false; ruhe()
        // Android braucht einen Moment, bis der Grund bekannt ist
        ui.postDelayed({ senden(JSONObject().put("t", "motor").put("i", war).put("a", "tot").put("v", JSONObject().put("gewollt", gewollt).put("grund", grund()))) }, if (gewollt) 0 else 800)
    }

    /** Warum der Motor-Prozess beendet wurde */
    private fun grund(): String {
        if (Build.VERSION.SDK_INT < 30) return ""
        val e = getSystemService(ActivityManager::class.java).getHistoricalProcessExitReasons(packageName, 0, 6).firstOrNull { it.processName.endsWith(":motor") } ?: return ""
        return when (e.reason) {
            ApplicationExitInfo.REASON_LOW_MEMORY -> "speicher"
            ApplicationExitInfo.REASON_CRASH_NATIVE, ApplicationExitInfo.REASON_CRASH -> "absturz"
            ApplicationExitInfo.REASON_SIGNALED -> if (e.status == 9) "speicher" else "absturz"
            else -> "anderes " + e.reason
        }
    }

    private fun anMotor(o: JSONObject) {
        val m = motor
        if (m == null) {
            if (o.getString("op") == "stopp" || o.getString("op") == "ende") return
            wartend.add(o)
            if (!gebunden) gebunden = bindService(Intent(this, MotorDienst::class.java), draht, Context.BIND_AUTO_CREATE or Context.BIND_IMPORTANT)
            return
        }
        val n = Message.obtain(); n.replyTo = rueck; n.data = Bundle().apply {
            // Android begrenzt solche Nachrichten auf 1 MB. Lange Verläufe gehen deshalb als Datei hinüber.
            val s = o.toString()
            if (s.length < 100_000) putString("j", s) else putString("f", File(cacheDir, "auftrag-${o.optInt("i")}.json").apply { writeText(s) }.path)
        }
        try { m.send(n) } catch (e: Exception) { Log.w(Motor.TAG, "Motor", e); wartend.add(o); tot() }
    }

    private fun starten(o: JSONObject) {
        val op = o.getString("op")
        if (op in listOf("chat", "tempo", "laden")) {
            auftrag = o.getInt("i")
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            fragen()
            if (sichtbar) runCatching { startForegroundService(Intent(this, MotorDienst::class.java)) }.onFailure { Log.w(Motor.TAG, "Dienst", it) }
        }
        if (op == "ende") absicht = true
        anMotor(o)
    }

    private fun ruhe() { if (auftrag == 0 && "diktat" !in sprache.laeuft.values) window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
    private fun hinweis(t: String) = Mitteilung.zeigen(this, 5, Mitteilung.bauen(this, Mitteilung.FERTIG, t))

    private fun fragen() {
        val p = getPreferences(MODE_PRIVATE)
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != 0 && !p.getBoolean("gefragt", false)) {
            p.edit().putBoolean("gefragt", true).apply()
            requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"), 9)
        }
    }

    // ---------- Sprache ----------
    private fun spracheSagt(o: JSONObject) {
        val a = o.optString("a"); if (a == "aus" || a == "fertig" || a == "fehler" || a == "abbruch") ruhe()
        if (a == "fertig" && !sichtbar && o.optJSONObject("v")?.has("text") == true) hinweis("Die Abschrift ist fertig")
        if (o.optInt("i") < 0) anhangSenden(o) else senden(o)
    }

    private fun spracheStarten(m: JSONObject) {
        val op = m.getString("op")
        if (op == "diktat" || op == "aufnahme") {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { mikro = m; return requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MIKRO) }
            if (op == "diktat") window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        sprache.auftrag(m, sichtbar)
    }

    override fun onRequestPermissionsResult(was: Int, n: Array<out String>, r: IntArray) {
        super.onRequestPermissionsResult(was, n, r)
        val m = mikro; if (was != MIKRO || m == null) return
        mikro = null
        if (r.firstOrNull() == PackageManager.PERMISSION_GRANTED) spracheStarten(m)
        else senden(JSONObject().put("t", "sprache").put("i", m.getInt("i")).put("a", "fehler").put("v", JSONObject().put("x", "Zum Sprechen braucht KI Lokal die Mikrofon-Erlaubnis.").put("erlaubnis", !shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO))))
    }

    /** Tondatei in Text umwandeln. Solche Aufträge haben eine Nummer unter null, weil sie nicht von der Oberfläche kommen. */
    private fun abhoeren(u: Uri, name: String) {
        val i = --tonNr
        anhangSenden(JSONObject().put("t", "sprache").put("i", i).put("a", "beginn").put("v", JSONObject().put("name", name)))
        sprache.auftrag(JSONObject().put("op", "datei").put("i", i).put("uri", u.toString()).put("name", name), sichtbar)
    }

    // ---------- Fenster ----------
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        wurzel = FrameLayout(this)
        val w = WebView(this).also { web = it }
        wurzel.addView(w, FrameLayout.LayoutParams(-1, -1))
        setContentView(wurzel)
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            wurzel.setOnApplyWindowInsetsListener { v, e ->
                val i = e.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                v.setPadding(i.left, i.top, i.right, i.bottom)
                WindowInsets.CONSUMED
            }
            window.statusBarColor = Color.TRANSPARENT
            window.navigationBarColor = Color.TRANSPARENT
        }
        // Das Thema muss vor dem ersten Bild feststehen, sonst blitzt der Start im Dunkelmodus weiß
        val dunkel = when (getPreferences(MODE_PRIVATE).getString("thema", "auto")) { "dunkel" -> true; "hell" -> false; else -> nacht(resources.configuration) }
        farbe(if (dunkel) "#15171b" else "#ffffff", dunkel)
        w.settings.apply {
            javaScriptEnabled = true; domStorageEnabled = true
            allowFileAccess = false; allowContentAccess = false; setSupportMultipleWindows(false)
        }
        volumeControlStream = AudioManager.STREAM_MUSIC
        w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        if (BuildConfig.PRUEFUNG) WebView.setWebContentsDebuggingEnabled(true)
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            Toast.makeText(this, "Bitte „Android System WebView“ im Play Store aktualisieren", Toast.LENGTH_LONG).show(); finish(); return
        }
        WebViewCompat.addWebMessageListener(w, "KIPort", setOf(QUELLE)) { _, m, von, haupt, antwort ->
            if (haupt && von.toString() == QUELLE) {
                seite = antwort
                try { annehmen(JSONObject(m.data ?: "{}")) } catch (e: Exception) { Log.w(Motor.TAG, "Nachricht", e) }
            }
        }
        val assets = WebViewAssetLoader.Builder().addPathHandler("/anhang/", WebViewAssetLoader.InternalStoragePathHandler(this, Anhang.ordner(this))).addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        w.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = assets.shouldInterceptRequest(r.url)
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (r.url.toString().startsWith("$QUELLE/index.html")) return false
                if (r.hasGesture() && r.url.scheme in listOf("https", "http", "mailto")) try { startActivity(Intent(Intent.ACTION_VIEW, r.url)) } catch (e: ActivityNotFoundException) { toast("Keine App dafür gefunden") }
                return true
            }
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean {
                wurzel.removeView(v); v.destroy(); web = null; seite = null; bereit = false
                if (!isFinishing) recreate()
                return true
            }
        }
        Lader.melden = { o -> senden(o); if (o.optString("v") == "fertig" && !sichtbar) ui.post { hinweis("Das Modell ist heruntergeladen") } }
        geteilt = if (state == null) intent else null
        kamera = state?.getString("kamera")?.let { File(it) }
        w.loadUrl("$QUELLE/index.html?dunkel=${if (dunkel) 1 else 0}&nacht=${if (nacht(resources.configuration)) 1 else 0}")
    }

    private fun nacht(c: Configuration) = c.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    override fun onConfigurationChanged(c: Configuration) { super.onConfigurationChanged(c); senden(JSONObject().put("t", "nacht").put("v", nacht(c))) }

    /** Merkt sich das Thema für den nächsten Start. Android bekommt es auch, damit schon das Startbild die richtige Farbe hat. */
    private fun themaMerken(t: String) {
        val p = getPreferences(MODE_PRIVATE); if (p.getString("thema", null) == t) return
        p.edit().putString("thema", t).apply()
        runCatching { getSystemService(UiModeManager::class.java).setApplicationNightMode(when (t) { "dunkel" -> UiModeManager.MODE_NIGHT_YES; "hell" -> UiModeManager.MODE_NIGHT_NO; else -> UiModeManager.MODE_NIGHT_AUTO }) }.onFailure { Log.w(Motor.TAG, "Thema", it) }
    }

    override fun onSaveInstanceState(o: Bundle) { super.onSaveInstanceState(o); kamera?.let { o.putString("kamera", it.path) } }
    override fun onStart() { super.onStart(); sichtbar = true; ui.removeCallbacks(schlafen); getSystemService(NotificationManager::class.java).cancel(5); senden(JSONObject().put("t", "sichtbar").put("v", true)) }
    override fun onStop() { sichtbar = false; sprache.laeuft.entries.firstOrNull { it.value == "diktat" }?.let { sprache.auftrag(JSONObject().put("op", "stopp").put("i", it.key), false) }; if (ruheMin > 0) ui.postDelayed(schlafen, ruheMin * 60_000L); senden(JSONObject().put("t", "sichtbar").put("v", false)); super.onStop() }
    override fun onDestroy() {
        ui.removeCallbacks(schlafen); sprache.loesen()
        if (gebunden) { runCatching { unbindService(draht) }; gebunden = false }
        web?.let { wurzel.removeView(it); it.destroy() }; web = null; seite = null
        super.onDestroy()
    }

    @Deprecated("Zurück-Taste")
    override fun onBackPressed() {
        val w = web ?: return super.onBackPressed()
        w.evaluateJavascript("window.KIBack ? KIBack() : false") { if (it != "true") moveTaskToBack(true) }
    }

    override fun onNewIntent(i: Intent) { super.onNewIntent(i); geteilt = i; uebergeben() }
    private fun uebergeben() {
        if (!bereit) return
        synchronized(nachher) { nachher.toList().also { nachher.clear() } }.forEach { senden(it) }
        val i = geteilt ?: return
        geteilt = null
        if (i.action != Intent.ACTION_SEND && i.action != Intent.ACTION_SEND_MULTIPLE) return
        i.getCharSequenceExtra(Intent.EXTRA_TEXT)?.let { senden(JSONObject().put("t", "geteilt").put("v", it.toString().take(200_000))) }
        @Suppress("DEPRECATION") val u = if (i.action == Intent.ACTION_SEND) listOfNotNull(i.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri) else i.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
        // Nur fremde Inhalte annehmen, nie Pfade in den eigenen Speicher
        anhaengen(u.filter { it.scheme == "content" && it.authority != "$packageName.dateien" })
    }

    // ---------- Anhänge ----------
    private fun waehlen(was: String) {
        val mehrere = Intent.EXTRA_ALLOW_MULTIPLE
        when (was) {
            "bild" -> datei(if (Build.VERSION.SDK_INT >= 33) Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*").putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, ANHANG_MAX) else Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*").putExtra(mehrere, true), ANHANG)
            "datei" -> datei(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(mehrere, true), ANHANG)
            "kamera" -> {
                val f = Anhang.neu(this, "jpg"); kamera = f
                val u = FileProvider.getUriForFile(this, "$packageName.dateien", f)
                datei(Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, u).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION).apply { clipData = ClipData.newRawUri("", u) }, KAMERA)
            }
        }
    }

    private fun anhaengen(l: List<Uri>) {
        if (l.isEmpty()) return
        val u = l.take(ANHANG_MAX); if (l.size > u.size) toast("Höchstens $ANHANG_MAX Dateien auf einmal")
        val hoert = tonAlsText && Pakete.da(this, Pakete.HOEREN)
        u.forEach { d ->
            val a = if (hoert) runCatching { Anhang.angaben(this, d) }.getOrNull() else null
            if (a != null && (Tonquelle.istTon(a.mime, a.endung) || Tonquelle.istVideo(a.mime, a.endung))) abhoeren(d, a.name) else ausfuehren { Anhang.verarbeiten(applicationContext, d) }
        }
    }

    private fun ausfuehren(arbeit: () -> JSONObject) {
        anhangSenden(JSONObject().put("t", "anhang").put("start", 1))
        io.execute {
            val o = JSONObject().put("t", "anhang")
            try { o.put("v", arbeit()) } catch (e: Throwable) { Log.w(Motor.TAG, "Anhang", e); o.put("x", if (e is Hinweis) e.message else if (e is OutOfMemoryError) "Die Datei ist zu groß." else "Die Datei lässt sich nicht lesen.") }
            anhangSenden(o)
        }
    }
    private fun anhangSenden(o: JSONObject) { if (bereit) senden(o) else synchronized(nachher) { nachher.add(o) } }

    private fun toast(t: String) = ui.post { Toast.makeText(this, t, Toast.LENGTH_LONG).show() }
    private fun senden(o: JSONObject) { val s = o.toString(); ui.post { if (web != null) seite?.postMessage(s) } }

    // ---------- Nachrichten von der Oberfläche ----------
    private fun annehmen(m: JSONObject) {
        when (m.getString("t")) {
            "motor" -> starten(m)
            "bereit" -> { bereit = true; uebergeben() }
            "ruhe" -> ruheMin = m.getInt("v")
            "sprache" -> spracheStarten(m)
            "ton" -> { tonAlsText = m.optString("v") != "modell"; sprache.ruheMin = m.optInt("ruhe", 5); if (sprache.laeuft.isEmpty()) sprache.auftrag(JSONObject().put("op", "ruhe"), sichtbar) }
            "erlaubnis" -> startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
            "farbe" -> { farbe(m.getString("bg"), m.getBoolean("dunkel")); themaMerken(m.optString("thema", "auto")) }
            "kopieren" -> getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("KI Lokal", m.getString("v")))
            "teilen" -> startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, m.getString("v")), null))
            "sichern" -> { speichern = m.getString("v"); datei(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, m.getString("name")), SICHERN) }
            "anhang" -> waehlen(m.getString("was"))
            "waehlen" -> datei(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), WAEHLEN)
            "ruf" -> {
                val i = m.getInt("i")
                io.execute {
                    val o = JSONObject().put("t", "ret").put("i", i)
                    try { o.put("v", arbeit(m.getString("op"), m)) } catch (e: Throwable) { Log.w(Motor.TAG, m.getString("op"), e); o.put("x", if (e is Hinweis) e.message else if (e is java.io.IOException) "Keine Verbindung: " + (e.message ?: "") else e.message ?: "Fehler") }
                    senden(o)
                }
            }
        }
    }

    private fun arbeit(op: String, m: JSONObject): Any = when (op) {
        "start" -> JSONObject().also { Lader.aufraeumen(this); if (Lader.fortsetzen(applicationContext)) ladeDienst() }.put("version", BuildConfig.VERSION_NAME).put("lader", Lader.aktiv ?: JSONObject.NULL).put("lage", lage())
        "lage" -> lage()
        "liste" -> JSONObject().put("modelle", Lader.liste(this)).put("teile", Lader.teile(this)).put("frei", Lader.frei(this)).put("zwischen", Ablage.groesse(File(filesDir, "zwischen"))).put("pakete", Pakete.stand(this))
        "suchen" -> Lader.suchen()
        "dateien" -> Lader.dateien(m.getString("repo"))
        "holen" -> { val ok = Lader.laden(applicationContext, m.getString("repo"), m.getString("datei"), m.getString("name")); if (ok) ladeDienst(); ok }
        "paket" -> { val ok = Lader.paket(applicationContext, m.getString("id")); if (ok) ladeDienst(); ok }
        "paketWeg" -> { Pakete.loeschen(this, m.getString("id")); true }
        "halten" -> { Lader.stoppen(); true }
        "loeschen" -> { Lader.loeschen(this, m.getString("datei")); true }
        "teilWeg" -> { Lader.teilLoeschen(this, m.getString("name")); true }
        "zwischenWeg" -> { Lader.zwischenLoeschen(this); true }
        "pdfBilder" -> Anhang.pdfBilder(this, m.getString("datei"), m.optInt("max", 4))
        "anhangPutzen" -> { val b = m.getJSONArray("behalten"); Anhang.putzen(this, (0 until b.length()).map { b.getString(it) }.toSet()); true }
        "probe" -> if (BuildConfig.PRUEFUNG) Anhang.verarbeiten(this, Uri.fromFile(File(filesDir, "probe/" + m.getString("name")))) else throw IllegalArgumentException(op)
        "probeTon" -> if (BuildConfig.PRUEFUNG) { val n = m.getString("name"); ui.post { abhoeren(Uri.fromFile(File(filesDir, "probe/$n")), n) }; true } else throw IllegalArgumentException(op)
        "mobil" -> getSystemService(ConnectivityManager::class.java).isActiveNetworkMetered
        else -> throw IllegalArgumentException(op)
    }

    private fun lage(): JSONObject {
        val mi = ActivityManager.MemoryInfo(); getSystemService(ActivityManager::class.java).getMemoryInfo(mi)
        val b = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        return JSONObject().put("ram", mi.totalMem).put("ramFrei", mi.availMem).put("frei", Lader.frei(this)).put("kerne", Runtime.getRuntime().availableProcessors())
            .put("geraet", Build.MANUFACTURER + " " + Build.MODEL).put("chip", if (Build.VERSION.SDK_INT >= 31) Build.SOC_MANUFACTURER + " " + Build.SOC_MODEL else Build.HARDWARE)
            .put("android", Build.VERSION.RELEASE).put("grad", (b?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10.0)
            .put("drossel", if (Build.VERSION.SDK_INT >= 29) getSystemService(PowerManager::class.java).currentThermalStatus else 0)
    }

    private fun ladeDienst() { ui.post { fragen(); runCatching { startForegroundService(Intent(this, LadeDienst::class.java)) } } }

    private fun datei(i: Intent, was: Int) = try { startActivityForResult(i, was) } catch (e: ActivityNotFoundException) { toast("Keine Dateiauswahl gefunden") }

    override fun onActivityResult(was: Int, ergebnis: Int, d: Intent?) {
        super.onActivityResult(was, ergebnis, d)
        if (was == KAMERA) { val f = kamera; kamera = null; if (f != null) { if (ergebnis == RESULT_OK && f.length() > 0) ausfuehren { Anhang.kamera(applicationContext, f) } else f.delete() }; return }
        if (ergebnis != RESULT_OK) return
        if (was == ANHANG) { val c = d?.clipData; return anhaengen(if (c != null) (0 until c.itemCount).mapNotNull { c.getItemAt(it).uri } else listOfNotNull(d?.data)) }
        val u: Uri = d?.data ?: return
        if (was == SICHERN) { val s = speichern ?: return; speichern = null; io.execute { try { contentResolver.openOutputStream(u, "wt")!!.use { it.write(s.toByteArray()) }; toast("Gespeichert") } catch (e: Exception) { toast("Speichern fehlgeschlagen") } } }
        if (was == WAEHLEN) io.execute {
            var name = "Modell"; var gross = 0L
            contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c -> if (c.moveToFirst()) { name = c.getString(0) ?: name; gross = c.getLong(1) } }
            if (name.endsWith(".json")) {
                try { senden(JSONObject().put("t", "sicherung").put("v", contentResolver.openInputStream(u)!!.use { it.readBytes() }.toString(Charsets.UTF_8))) } catch (e: Exception) { toast("Datei nicht lesbar") }
            } else if (!Lader.uebernehmen(applicationContext, u, name, gross)) toast("Es wird gerade schon ein Modell heruntergeladen")
            else ladeDienst()
        }
    }

    private fun farbe(f: String, dunkel: Boolean) {
        val c = Color.parseColor(f)
        window.setBackgroundDrawable(ColorDrawable(c)); wurzel.setBackgroundColor(c); web?.setBackgroundColor(c)
        if (Build.VERSION.SDK_INT >= 30) {
            val h = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.decorView.windowInsetsController?.setSystemBarsAppearance(if (dunkel) 0 else h, h)
        } else { window.statusBarColor = c; window.navigationBarColor = c; @Suppress("DEPRECATION") run { wurzel.systemUiVisibility = if (dunkel) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR } }
    }

    companion object { private const val QUELLE = "https://" + WebViewAssetLoader.DEFAULT_DOMAIN; private const val SICHERN = 1; private const val WAEHLEN = 2; private const val ANHANG = 3; private const val KAMERA = 4; private const val MIKRO = 8; private const val ANHANG_MAX = 5 }
}
