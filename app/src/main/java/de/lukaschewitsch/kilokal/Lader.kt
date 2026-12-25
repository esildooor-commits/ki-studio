package de.lukaschewitsch.kilokal

import android.content.Context
import android.net.Uri
import android.os.StatFs
import android.util.Log
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONObject

/**
 * Lädt Modelle von Hugging Face. Bricht die Verbindung ab, geht es an derselben Stelle weiter.
 * Am Ende wird jede Datei gegen die Prüfsumme verglichen, die Hugging Face für sie angibt.
 */
object Lader {
    const val HF = "https://huggingface.co"
    private val exec = Executors.newSingleThreadExecutor { Thread(it, "lader") }
    @Volatile var melden: (JSONObject) -> Unit = {}
    @Volatile var aktiv: JSONObject? = null; private set
    @Volatile private var stopp = false
    @Volatile private var leitung: HttpURLConnection? = null

    class Abbruch : Exception()

    // ---------- Liste ----------
    fun liste(c: Context): JSONArray {
        val a = JSONArray()
        Ablage.modelle(c).listFiles()?.filter { it.name.endsWith(".litertlm") }?.sortedBy { it.name.lowercase() }?.forEach { f ->
            val i = beschreibung(f).let { if (it.isFile) runCatching { JSONObject(it.readText()) }.getOrNull() else null } ?: JSONObject()
            a.put(i.put("datei", f.path).put("name", i.optString("name", f.nameWithoutExtension)).put("groesse", f.length()).put("zwischen", Ablage.groesse(Ablage.cache(c, f.path))))
        }
        return a
    }

    fun teile(c: Context): JSONArray {
        val a = JSONArray()
        Ablage.modelle(c).listFiles()?.filter { it.name.endsWith(".teil") }?.forEach { a.put(JSONObject().put("name", it.name.removeSuffix(".teil")).put("groesse", it.length())) }
        return a
    }

    private fun beschreibung(f: File) = File(f.path + ".json")

    fun loeschen(c: Context, datei: String) {
        val f = eigene(c, datei)
        f.delete(); beschreibung(f).delete(); Ablage.weg(Ablage.cache(c, f.path))
    }
    fun teilLoeschen(c: Context, name: String) { eigene(c, File(Ablage.modelle(c), "$name.teil").path).delete() }
    /** Reste einer abgebrochenen Übernahme */
    fun aufraeumen(c: Context) { if (aktiv == null) Ablage.modelle(c).listFiles()?.filter { it.name.endsWith(".kopie") }?.forEach { it.delete() } }
    fun zwischenLoeschen(c: Context) = Ablage.weg(File(c.filesDir, "zwischen"))

    /** Nur Dateien im Modellordner, nie andere */
    private fun eigene(c: Context, pfad: String): File {
        val f = File(pfad)
        if (f.parentFile?.canonicalPath != Ablage.modelle(c).canonicalPath) throw IOException("Ungültige Datei")
        return f
    }

    // ---------- Hugging Face ----------
    private fun holen(url: String): String {
        val u = URL(url).openConnection() as HttpURLConnection
        u.connectTimeout = 15000; u.readTimeout = 30000
        u.setRequestProperty("User-Agent", "KI-Lokal")
        try {
            when (val s = u.responseCode) {
                200 -> return u.inputStream.bufferedReader().readText()
                401, 403 -> throw Hinweis("Dieses Modell muss man auf Hugging Face erst freischalten. Bitte ein anderes nehmen.")
                404 -> throw Hinweis("Dieses Modell gibt es auf Hugging Face nicht mehr.")
                429 -> throw Hinweis("Hugging Face ist gerade überlastet. Bitte später noch einmal versuchen.")
                else -> throw IOException("Hugging Face antwortet mit Fehler $s")
            }
        } finally { u.disconnect() }
    }

    private fun pfad(t: String) = t.split("/").joinToString("/") { URLEncoder.encode(it, "UTF-8").replace("+", "%20") }

    /** Alle Chat-Modelle der LiteRT-Sammlung, ohne Dateien für fremde Chips */
    fun suchen(): JSONArray {
        val chip = Regex("(tensor|qualcomm|qcs|intel|mediatek|mt6\\d|sm8\\d|_sm\\d|npu|exynos|samsung|[-_.]web|coreai|[-_]ane|uncompiled)", RegexOption.IGNORE_CASE)
        val alle = JSONArray(holen("$HF/api/models?author=litert-community&limit=500&full=true&sort=downloads&direction=-1"))
        val a = JSONArray()
        for (n in 0 until alle.length()) {
            val m = alle.getJSONObject(n); val id = m.getString("id")
            if (Regex("embed|whisper|tts|asr|sam|clip|gecko|parakeet|kokoro|phonon|moonshine|diffusion|function|mobile-actions", RegexOption.IGNORE_CASE).containsMatchIn(id.substringAfter('/')) || m.opt("gated").toString() !in listOf("false", "null")) continue
            // Sprachausgabe, Spracherkennung und Ähnliches weglassen: Hier wird nur geschrieben
            if (!Regex("|text-generation|image-text-to-text|any-to-any|video-text-to-text|audio-text-to-text").matches(m.optString("pipeline_tag").replace("null", ""))) continue
            val s = m.optJSONArray("siblings") ?: continue
            val d = (0 until s.length()).map { s.getJSONObject(it).getString("rfilename") }.filter { it.endsWith(".litertlm") && !chip.containsMatchIn(it) }
            if (d.isNotEmpty()) a.put(JSONObject().put("repo", id).put("name", id.substringAfter('/')).put("stand", m.optString("lastModified").take(10)).put("ladungen", m.optLong("downloads")).put("art", m.optString("pipeline_tag")).put("dateien", JSONArray(d)))
        }
        return a
    }

    /** Größe und Prüfsumme der Dateien eines Modells */
    fun dateien(repo: String): JSONArray {
        if (!Regex("[\\w.-]{1,80}/[\\w.-]{1,120}").matches(repo)) throw Hinweis("Ungültiger Modellname")
        val t = JSONArray(holen("$HF/api/models/$repo/tree/main?recursive=true"))
        val a = JSONArray()
        for (n in 0 until t.length()) {
            val f = t.getJSONObject(n)
            if (f.optString("type") == "file" && f.getString("path").endsWith(".litertlm"))
                a.put(JSONObject().put("pfad", f.getString("path")).put("groesse", f.optLong("size")).put("sha256", f.optJSONObject("lfs")?.optString("oid") ?: ""))
        }
        return a
    }

    // ---------- Laden ----------
    fun laden(c: Context, repo: String, datei: String, name: String) = auftrag(c, JSONObject().put("name", name).put("repo", repo).put("pfad", datei)) { st ->
        val liste = dateien(repo)
        val f = (0 until liste.length()).map { liste.getJSONObject(it) }.firstOrNull { it.getString("pfad") == datei } ?: throw Hinweis("Die Datei $datei gibt es dort nicht mehr. Bitte unter „Mehr Modelle“ nachsehen.")
        val gross = f.getLong("groesse")
        val ziel = File(Ablage.modelle(c), datei.substringAfterLast('/').replace(Regex("[^\\w.-]"), "_"))
        val teil = File(ziel.path + ".teil")
        if (teil.length() > gross) teil.delete()
        platz(c, gross - teil.length())
        st.put("gesamt", gross)
        beharrlich("$HF/$repo/resolve/main/${pfad(datei)}?download=true", teil, gross, st)
        abschliessen(c, teil, ziel, f.getString("sha256"), JSONObject().put("name", name).put("repo", repo), st)
    }

    /** Lädt eine Datei vollständig und macht nach Abbrüchen an derselben Stelle weiter */
    private fun beharrlich(url: String, teil: File, gross: Long, st: JSONObject) {
        var fehler = 0
        while (teil.length() < gross) try {
            val vorher = teil.length()
            strom(url, teil, st)
            if (teil.length() > vorher) fehler = 0
            if (teil.length() < gross) throw IOException("Verbindung unterbrochen")
        } catch (e: IOException) {
            if (stopp) throw Abbruch()
            if (++fehler > 6) throw Hinweis("Die Verbindung bricht immer wieder ab. Tippe später auf „Weiter herunterladen“, es geht an derselben Stelle weiter.")
            Log.w(Motor.TAG, "Download, Versuch $fehler", e)
            zeigen(st.put("v", "wartet")); for (n in 1..(fehler * 20)) { if (stopp) throw Abbruch(); Thread.sleep(100) }
        }
    }

    /** Lädt ein Sprachpaket mit mehreren Dateien. Fertige Dateien bleiben liegen, wenn der Download abbricht. */
    fun paket(c: Context, id: String) = Pakete.finden(id).let { p -> auftrag(c, JSONObject().put("name", p.name).put("paket", id).put("gesamt", p.groesse)) { st ->
        Pakete.ordner(c, p).mkdirs(); platz(c, p.groesse - Pakete.geladen(c, p))
        for (d in p.dateien) {
            val ziel = Pakete.datei(c, p, d.pfad); if (ziel.length() == d.groesse) continue
            val teil = File(ziel.path + ".teil"); if (teil.length() > d.groesse) teil.delete()
            st.put("schon", Pakete.geladen(c, p) - teil.length())
            beharrlich("$HF/${p.repo}/resolve/${p.stand}/${pfad(d.pfad)}", teil, d.groesse, st)
            pruefen(teil, d.summe, st); ziel.delete()
            if (!teil.renameTo(ziel)) throw IOException("Speichern fehlgeschlagen")
        }
    } }

    private fun pruefen(teil: File, summe: String, st: JSONObject) {
        zeigen(st.put("v", "prueft").put("da", st.optLong("schon") + teil.length()))
        val d = MessageDigest.getInstance("SHA-256"); val b = ByteArray(1 shl 20)
        FileInputStream(teil).use { i -> while (true) { val n = i.read(b); if (n < 0) break; d.update(b, 0, n); if (stopp) throw Abbruch() } }
        if (d.digest().joinToString("") { "%02x".format(it) } != summe) { teil.delete(); throw Hinweis("Die Datei kam beschädigt an und wurde gelöscht. Bitte noch einmal herunterladen.") }
    }

    private fun strom(url: String, teil: File, st: JSONObject) {
        val u = URL(url).openConnection() as HttpURLConnection
        leitung = u
        try {
            u.connectTimeout = 20000; u.readTimeout = 40000
            u.setRequestProperty("User-Agent", "KI-Lokal")
            u.setRequestProperty("Accept-Encoding", "identity")
            val ab = teil.length()
            if (ab > 0) u.setRequestProperty("Range", "bytes=$ab-")
            val s = u.responseCode
            if (s == 401 || s == 403) throw Hinweis("Dieses Modell muss man auf Hugging Face erst freischalten.")
            if (s != 200 && s != 206) throw IOException("Fehler $s")
            u.inputStream.use { schreiben(it, teil, s == 206, st) }
        } finally { leitung = null; u.disconnect() }
    }

    private fun schreiben(ein: InputStream, teil: File, anhaengen: Boolean, st: JSONObject) {
        FileOutputStream(teil, anhaengen).use { aus ->
            val b = ByteArray(1 shl 18)
            var da = teil.length(); var marke = System.nanoTime(); var markeDa = da
            while (true) {
                val n = ein.read(b); if (n < 0) break
                aus.write(b, 0, n); da += n
                if (stopp) throw Abbruch()
                val t = System.nanoTime()
                if (t - marke > 700_000_000L) { zeigen(st.put("v", "laedt").put("da", st.optLong("schon") + da).put("tempo", (da - markeDa) * 1_000_000_000L / (t - marke))); marke = t; markeDa = da }
            }
        }
    }

    private fun abschliessen(c: Context, teil: File, ziel: File, summe: String, info: JSONObject, st: JSONObject) {
        FileInputStream(teil).use { i -> val k = ByteArray(8); i.read(k); if (String(k, Charsets.US_ASCII) != "LITERTLM") { teil.delete(); throw Hinweis("Das ist keine gültige LiteRT-LM-Datei (.litertlm).") } }
        if (summe.isNotEmpty()) pruefen(teil, summe, st)
        Ablage.weg(Ablage.cache(c, ziel.path)) // alte Zwischenspeicher passen nicht zu einer neuen Datei
        ziel.delete()
        if (!teil.renameTo(ziel)) throw IOException("Speichern fehlgeschlagen")
        beschreibung(ziel).writeText(info.put("geladen", System.currentTimeMillis()).toString())
        st.put("datei", ziel.path)
    }

    /** Eigene Modelldatei vom Handy übernehmen */
    fun uebernehmen(c: Context, u: Uri, name: String, groesse: Long) = auftrag(c, JSONObject().put("name", name).put("gesamt", groesse)) { st ->
        if (!name.endsWith(".litertlm")) throw Hinweis("Bitte eine Datei mit der Endung .litertlm wählen. GGUF-Dateien kann die App noch nicht laden.")
        platz(c, groesse)
        val ziel = File(Ablage.modelle(c), name.replace(Regex("[^\\w.-]"), "_"))
        val teil = File(ziel.path + ".kopie")
        try {
            (c.contentResolver.openInputStream(u) ?: throw IOException("Datei nicht lesbar")).use { schreiben(it, teil, false, st) }
            abschliessen(c, teil, ziel, "", JSONObject().put("name", name.removeSuffix(".litertlm")).put("eigen", true), st)
        } finally { teil.delete() }
    }

    fun frei(c: Context): Long = StatFs(c.filesDir.path).availableBytes
    private fun platz(c: Context, n: Long) {
        // Beim ersten Start legt das Rechenwerk noch einen Zwischenspeicher an, deshalb Reserve
        val frei = frei(c); val soll = n + n / 5 + 300_000_000L
        if (frei < soll) throw Hinweis("Zu wenig Speicherplatz: nötig sind etwa %.1f GB, frei sind %.1f GB.".format(java.util.Locale.GERMANY, soll / 1e9, frei / 1e9))
    }

    private fun zeigen(st: JSONObject) { aktiv = JSONObject(st.toString()); melden(JSONObject(st.toString()).put("t", "lader")) }

    private fun auftrag(c: Context, st: JSONObject, arbeit: (JSONObject) -> Unit): Boolean {
        synchronized(this) { if (aktiv != null) return false; aktiv = JSONObject(st.toString()) }
        stopp = false
        if (st.has("repo") || st.has("paket")) offen(c).edit().putString("offen", st.toString()).apply()
        exec.execute {
            zeigen(st.put("v", "start"))
            try { arbeit(st); st.put("v", "fertig") }
            catch (e: Throwable) {
                if (stopp || e is Abbruch) st.put("v", "gestoppt")
                else { Log.w(Motor.TAG, "Lader", e); st.put("v", "fehler").put("x", if (e is Hinweis) e.message else "Herunterladen fehlgeschlagen: " + (e.message ?: e.javaClass.simpleName)) }
            }
            aktiv = null
            offen(c).edit().remove("offen").apply()
            melden(JSONObject(st.toString()).put("t", "lader"))
        }
        return true
    }

    // Offener Download übersteht das Beenden der App
    private fun offen(c: Context) = c.getSharedPreferences("lader", Context.MODE_PRIVATE)

    /** Macht einen Download weiter, den Android mit der App beendet hat. Über Mobilfunk nur, wenn der Nutzer selbst tippt. */
    fun fortsetzen(c: Context): Boolean {
        val o = offen(c).getString("offen", null)?.let { runCatching { JSONObject(it) }.getOrNull() } ?: return false
        if (aktiv != null || c.getSystemService(android.net.ConnectivityManager::class.java).isActiveNetworkMetered) return false
        return if (o.has("paket")) paket(c, o.getString("paket")) else laden(c, o.getString("repo"), o.getString("pfad"), o.getString("name"))
    }

    fun stoppen() { stopp = true; val u = leitung; Thread { runCatching { u?.disconnect() } }.start() }
}
