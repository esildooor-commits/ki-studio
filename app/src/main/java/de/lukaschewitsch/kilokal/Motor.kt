package de.lukaschewitsch.kilokal

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.BackendType
import com.google.ai.edge.litertlm.BenchmarkInfo
import com.google.ai.edge.litertlm.Content
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.ExperimentalApi
import com.google.ai.edge.litertlm.ExperimentalFlags
import com.google.ai.edge.litertlm.LogSeverity
import com.google.ai.edge.litertlm.Message
import com.google.ai.edge.litertlm.MessageCallback
import com.google.ai.edge.litertlm.Modality
import com.google.ai.edge.litertlm.ModelInfo
import com.google.ai.edge.litertlm.RepetitionPenaltyConfig
import com.google.ai.edge.litertlm.SamplerConfig
import com.google.ai.edge.litertlm.SpeculativeDecodingConfig
import com.google.ai.edge.litertlm.SpeculativeDecodingMode
import com.google.ai.edge.litertlm.ThinkingConfig
import java.io.File
import java.util.concurrent.CancellationException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import kotlin.random.Random
import org.json.JSONArray
import org.json.JSONObject

/** Ein Fehler, den der Nutzer selbst beheben kann. Er wird nicht mit einem Neustart des Modells beantwortet. */
class Hinweis(text: String) : Exception(text)

/** Alles, wofür das Modell neu geladen werden muss. */
data class Aufbau(val datei: String, val gpu: Boolean, val kerne: Int, val kontext: Int, val turbo: String, val bild: String, val budget: Int, val ton: Boolean) {
    constructor(o: JSONObject) : this(o.getString("datei"), o.optString("werk", "cpu") == "gpu", o.optInt("kerne"), o.optInt("kontext", 4096), o.optString("turbo", "aus"), o.optString("bild"), if (o.optString("bild").isEmpty()) 0 else o.optInt("budget", 280), o.optBoolean("ton"))

    /** Wer Bilder und Ton kann, kann auch Text: Dafür muss nichts neu geladen werden */
    fun reichtFuer(b: Aufbau) = copy(bild = "", budget = 0, ton = false) == b.copy(bild = "", budget = 0, ton = false) && (b.bild.isEmpty() || (bild == b.bild && budget == b.budget)) && (ton || !b.ton)
}

/**
 * Rechnet mit LiteRT-LM. Läuft im eigenen Prozess (siehe MotorDienst), ein Auftrag nach dem anderen.
 * Das Modell und das Gespräch bleiben geladen: Bei der nächsten Frage wird nur der neue Text gelesen.
 */
@OptIn(ExperimentalApi::class)
class Motor(private val ctx: Context, private val senden: (JSONObject) -> Unit, private val fertig: () -> Unit) {
    private val exec = Executors.newSingleThreadExecutor { Thread(it, "motor") }
    private var engine: Engine? = null
    private var geladen: Aufbau? = null
    private var aufGpu = false
    private var platz = 0 // Kontextfenster in Tokens, wie es wirklich geladen ist
    private var merkmale: JSONObject? = null
    private var gespraech: Conversation? = null
    private var gespraechArt = ""
    private var gesehen: List<String> = emptyList()
    @Volatile private var laufend: Conversation? = null
    @Volatile private var stopp = false

    init { runCatching { Engine.setNativeMinLogSeverity(LogSeverity.WARNING) } }

    fun auftrag(o: JSONObject) {
        val op = o.getString("op")
        if (op == "stopp") { stopp = true; runCatching { laufend?.cancelProcess() }; return }
        stopp = false // die Oberfläche schickt erst einen neuen Auftrag, wenn der alte beendet ist
        exec.execute {
            val i = o.optInt("i")
            try {
                when (op) {
                    "chat" -> chat(o, i)
                    "laden" -> { laden(Aufbau(o.getJSONObject("m")), i); melden(i, "fertig", zustand()) }
                    "entladen" -> { entladen(); melden(i, "fertig", zustand()) }
                    "info" -> melden(i, "fertig", info(o.getString("datei")))
                    "tempo" -> tempo(o, i)
                }
            } catch (e: CancellationException) {
                melden(i, "abbruch")
            } catch (e: Throwable) {
                Log.w(TAG, op, e)
                melden(i, "fehler", JSONObject().put("x", klartext(e)).put("d", technik(e)))
            } finally { fertig() }
        }
    }

    private fun melden(i: Int, a: String, v: JSONObject? = null) { senden(JSONObject().put("t", "motor").put("i", i).put("a", a).put("v", v ?: JSONObject())) }
    private fun zustand() = JSONObject().put("datei", geladen?.datei ?: "").put("gpu", aufGpu).put("kontext", platz).put("bild", geladen?.bild ?: "").put("ton", geladen?.ton == true).put("merkmale", merkmale ?: JSONObject())

    private fun klartext(e: Throwable): String {
        if (e is Hinweis) return e.message!!
        if (e is OutOfMemoryError) return "Zu wenig Arbeitsspeicher."
        val t = technik(e)
        return when {
            Regex("RESOURCE_EXHAUSTED|out of memory|CL_OUT_OF|CL_MEM", RegexOption.IGNORE_CASE).containsMatchIn(t) -> "Der Speicher reicht nicht. Ein kleineres Kontextfenster, Turbo aus oder ein kleineres Modell hilft."
            Regex("decode image|image header", RegexOption.IGNORE_CASE).containsMatchIn(t) -> "Das Bild konnte nicht gelesen werden."
            "Failed to create engine" in t -> "Das Modell konnte nicht geladen werden."
            else -> "Beim Rechnen ist ein Fehler aufgetreten."
        }
    }

    /** Die genaue Meldung für „Einzelheiten“ */
    private fun technik(e: Throwable) = if (e is Hinweis) "" else (e.message ?: e.javaClass.simpleName).replace(Regex("\\s+"), " ").take(700)

    // ---------- Modell ----------
    fun info(datei: String): JSONObject = ModelInfo.from(datei).use { m ->
        val o = JSONObject().put("maxKontext", m.maxContextTokens()).put("dynamisch", m.isDynamicContext()).put("mindestens", m.minRuntimeVersion() ?: "")
        o.put("werke", JSONArray(m.supportedBackends(Modality.TEXT).map { it.name }))
        val npu = m.supportedBackends(Modality.TEXT).let { it.isNotEmpty() && it.all { b -> b == BackendType.NPU } }
        o.put("nurNpu", npu)
        if (m is ModelInfo.Llm) {
            val s = m.defaultSamplerParams()
            o.put("chat", true).put("turbo", m.hasSpeculativeDecodingSupport()).put("denken", m.supportsThinking() || Regex("LFM3|Qwen3|granite-4\\.2", RegexOption.IGNORE_CASE).containsMatchIn(File(datei).name)).put("werkzeuge", m.supportsFunctionCalling())
            if (s.topK > 0) o.put("vorgabe", JSONObject().put("temperatur", zahl(s.temperature)).put("topK", s.topK).put("topP", zahl(s.topP)))
            m.inputModalities().let { o.put("bilder", it.vision).put("ton", it.audio).put("video", it.video) }
            if (o.optBoolean("bilder")) runCatching { o.put("bildMax", m.maxVisionTokenBudget()).put("bildStufen", JSONArray(m.visionSignatureSelection()?.toList() ?: emptyList<Int>())) }
        }
        o
    }

    private fun zahl(f: Float): Double = Math.round(f * 100.0) / 100.0

    private fun laden(a: Aufbau, i: Int, putzen: Boolean = true) {
        if (engine != null && geladen?.reichtFuer(a) == true) return
        entladen()
        if (!File(a.datei).isFile) throw Hinweis("Die Modelldatei gibt es nicht mehr. Bitte unter „Modelle“ neu herunterladen.")
        melden(i, "stand", JSONObject().put("v", "laedt"))
        val m = info(a.datei)
        if (!m.optBoolean("chat")) throw Hinweis("Das ist kein Chat-Modell.")
        if (m.optBoolean("nurNpu")) throw Hinweis("Diese Datei ist nur für einen bestimmten KI-Chip gebaut und läuft hier nicht.")
        val hoechstens = m.optInt("maxKontext")
        // Bei festen Modellen bestimmt die Datei die Größe. Bei den anderen nennt sie nur eine Voreinstellung, mehr ist erlaubt.
        val tokens = if (m.optBoolean("dynamisch") || hoechstens <= 0) a.kontext else null
        val turbo = if (!m.optBoolean("turbo")) SpeculativeDecodingMode.OFF else when (a.turbo) { "an" -> SpeculativeDecodingMode.ON; "aus" -> SpeculativeDecodingMode.OFF; else -> SpeculativeDecodingMode.ADAPTIVE }
        ExperimentalFlags.enableBenchmark = true // nur Zeitmarken, damit Tok/s genau stimmen
        // Die Teile für Bilder und Ton lädt LiteRT-LM erst beim ersten Bild. Ohne Bild im Chat bleiben sie ganz weg.
        val bilder = a.bild.isNotEmpty() && m.optBoolean("bilder"); val ton = a.ton && m.optBoolean("ton")
        // Jede Modelldatei bietet nur bestimmte Stufen an. Eine höhere würde den Start abbrechen.
        val stufen = m.optJSONArray("bildStufen")?.let { s -> List(s.length()) { s.getInt(it) } }.orEmpty()
        ExperimentalFlags.visualTokenBudget = if (bilder && stufen.isNotEmpty()) stufen.filter { it <= a.budget }.maxOrNull() ?: stufen.min() else null
        fun starten(b: Backend, t: SpeculativeDecodingMode) = Engine(EngineConfig(modelPath = a.datei, backend = b,
            visionBackend = if (!bilder) null else if (a.bild == "gpu") Backend.GPU() else Backend.CPU(), audioBackend = if (ton) Backend.CPU() else null,
            maxNumTokens = tokens, cacheDir = Ablage.cacheTeil(ctx, a.datei, b is Backend.GPU, tokens).apply { mkdirs() }.path, speculativeDecodingConfig = SpeculativeDecodingConfig(t))).also { it.initialize() }
        val t0 = SystemClock.elapsedRealtime()
        val cpu = Backend.CPU(if (a.kerne > 0) a.kerne else null)
        if (a.gpu) try {
            engine = starten(Backend.GPU(), turbo); aufGpu = true
        } catch (e: Throwable) {
            Log.w(TAG, "GPU", e)
            melden(i, "notiz", JSONObject().put("v", "Der Grafikchip konnte dieses Modell nicht laden. Es läuft jetzt auf dem Prozessor.").put("d", technik(e)))
            engine = starten(cpu, turbo); aufGpu = false
        } else { engine = starten(cpu, turbo); aufGpu = false }
        platz = tokens ?: hoechstens
        merkmale = m
        geladen = a
        // Zwischenspeicher anderer Einstellungen braucht niemand mehr. Der Tempo-Test wechselt hin und her und räumt deshalb nicht auf.
        if (putzen) { val behalten = Ablage.cacheTeil(ctx, a.datei, aufGpu, tokens).name; Ablage.cache(ctx, a.datei).listFiles()?.filter { it.name != behalten }?.forEach { Ablage.weg(it) } }
        melden(i, "geladen", zustand().put("ms", SystemClock.elapsedRealtime() - t0))
        if (stopp) throw CancellationException()
    }

    private fun gespraechZu() { runCatching { gespraech?.close() }; gespraech = null; gespraechArt = ""; gesehen = emptyList() }

    fun entladen() {
        gespraechZu()
        engine?.let { e -> runCatching { e.close() }.onFailure { Log.w(TAG, "Entladen", it) } }
        engine = null; geladen = null; aufGpu = false; platz = 0; merkmale = null
    }

    // ---------- Chat ----------
    private fun chat(o: JSONObject, i: Int) {
        var a = Aufbau(o.getJSONObject("m"))
        for (versuch in 1..2) try {
            laden(a, i)
            antworten(o, i)
            return
        } catch (e: Throwable) {
            if (e is CancellationException || e is Hinweis) throw e
            gespraechZu()
            val bildGpu = geladen?.bild == "gpu"
            if (versuch == 2 || !(aufGpu || bildGpu)) throw e
            if (bildGpu && !aufGpu) {
                Log.w(TAG, "Bild auf GPU", e)
                entladen(); a = a.copy(bild = "cpu")
                melden(i, "neu", JSONObject().put("v", "Der Grafikchip konnte das Bild nicht verarbeiten. Das übernimmt jetzt der Prozessor.").put("d", technik(e)).put("bild", "cpu"))
                continue
            }
            // Manche Grafiktreiber verlieren nach einigen Fragen die Verbindung: Modell neu laden und die Frage noch einmal stellen
            Log.w(TAG, "GPU-Fehler, lade neu", e)
            entladen()
            melden(i, "neu", JSONObject().put("v", "Der Grafikchip hat einen Fehler gemeldet. Das Modell wurde neu geladen.").put("d", technik(e)))
        }
    }

    private fun schaetzen(t: String) = t.length / 3 + 8

    /** Eine Nachricht mit ihren Bildern und Tonstücken */
    private inner class Beitrag(o: JSONObject, val rolle: String, val text: String) {
        val teile: List<JSONObject> = o.optJSONArray("a")?.let { a -> List(a.length()) { a.getJSONObject(it) } } ?: emptyList()
        val schluessel = rolle + text + teile.joinToString("") { "\u0000" + it.getString("datei") }
        val kosten = schaetzen(text) + teile.sumOf { if (it.getString("art") == "bild") ((geladen?.budget ?: 0).coerceAtLeast(256) + 4) * (if (it.optBoolean("genau")) 5 else 1) else it.optInt("sek", 30) * 25 + 4 }
        /** Erst die Bilder, dann die Frage, dann der Ton: So steht es in Googles Anleitung für Gemma 4 */
        fun inhalt(tonVor: Boolean = false): Contents {
            val bilder = ArrayList<Content>(); val ton = ArrayList<Content>(); var fehlt = 0
            for (t in teile) {
                val f = Anhang.datei(ctx, t.getString("datei"))
                if (!f.isFile) { fehlt++; continue }
                if (t.getString("art") != "bild") { ton.add(Content.AudioFile(f.path)); continue }
                bilder.add(Content.ImageFile(f.path))
                if (t.optBoolean("genau")) Anhang.kacheln(f).takeIf { it.isNotEmpty() }?.let { k -> bilder.add(Content.Text("Vergrößerte Ausschnitte desselben Bildes:")); k.forEach { bilder.add(Content.ImageFile(it.path)) } }
            }
            val frage = Content.Text(if (fehlt > 0) "[$fehlt Anhang nicht mehr vorhanden]\n$text" else text)
            return Contents.of(bilder + if (tonVor) ton + frage else listOf(frage) + ton)
        }
    }

    private fun antworten(o: JSONObject, i: Int) {
        val k = o.getJSONObject("k")
        val frage = Beitrag(o, "u", o.getString("text"))
        val rolle = k.optString("rolle").trim()
        val v = o.getJSONArray("verlauf")
        val verlauf = List(v.length()) { n -> v.getJSONObject(n).let { Beitrag(it, it.getString("r"), it.getString("t")) } }
        val soll = verlauf.map { it.schluessel }
        val denken = merkmale?.optBoolean("denken") == true
        val neu = frage.kosten
        val laenge = k.optInt("laenge", 1024).coerceIn(16, 32768)
        val reserve = minOf(laenge, platz / 4).coerceAtLeast(64)
        if (neu + schaetzen(rolle) + 64 > platz) throw Hinweis("Die Nachricht ist zu lang: etwa $neu Tokens, das Kontextfenster hat $platz. Kürze sie oder stelle das Kontextfenster größer.")
        val art = listOf("rolle", "temperatur", "topK", "topP", "seed", "denken", "budget").joinToString("|") { k.opt(it).toString() }

        var weiter = gespraech != null && art == gespraechArt && soll == gesehen
        if (weiter && gespraech!!.getTokenCount() + neu + reserve > platz) weiter = false
        var weg = 0
        if (!weiter) {
            gespraechZu()
            // Älteste Nachrichten weglassen, wenn nicht alles passt. Dann gleich mit Luft, damit es nicht bei jeder Frage neu passiert.
            val frei = platz - schaetzen(rolle) - neu - reserve
            fun passt(grenze: Int): Int { var s = 0; var n = verlauf.size; while (n > 0) { s += verlauf[n - 1].kosten; if (s > grenze) break; n-- }; return n }
            weg = passt(frei)
            if (weg > 0) weg = passt(frei * 6 / 10)
            while (weg < verlauf.size && verlauf[weg].rolle != "u") weg++
            val seed = k.optInt("seed").let { if (it > 0) it else Random.nextInt(1, Int.MAX_VALUE) }
            val temperatur = k.optDouble("temperatur", 0.7)
            gespraech = engine!!.createConversation(ConversationConfig(
                systemInstruction = if (rolle.isEmpty()) null else Contents.of(rolle),
                initialMessages = verlauf.drop(weg).map { if (it.rolle == "u") Message.user(it.inhalt()) else Message.model(it.text) },
                samplerConfig = SamplerConfig(if (temperatur <= 0.0) 1 else k.optInt("topK", 40).coerceAtLeast(1), k.optDouble("topP", 0.95), temperatur, seed),
                thinkingConfig = if (denken) ThinkingConfig(k.optBoolean("denken"), if (k.optInt("budget") > 0) k.optInt("budget") else -1) else null,
            ))
            gespraechArt = art
        }
        val g = gespraech!!
        melden(i, "stand", JSONObject().put("v", if (frage.teile.isEmpty()) "liest" else "sieht"))
        val strafe = k.optDouble("strafe", 1.0).toFloat()
        val e = lauf(g, frage.inhalt(k.optBoolean("tonVor")), laenge, if (strafe > 1.001f) RepetitionPenaltyConfig(repetitionPenalty = strafe, windowSize = 256) else null, i)
        // Manche Modelle lassen das Ende ihres Denkprozesses im Text stehen
        val sauber = if ("</think>" in e.text) e.text.substringAfterLast("</think>").trimStart() else e.text
        gesehen = soll + frage.schluessel + ("m$sauber")
        melden(i, "fertig", werte(g, e).put("weg", weg).put("weiter", weiter).apply { if (sauber != e.text) put("t", sauber) })
    }

    private class Ergebnis(val text: String, val erstes: Long, val ms: Long, val ende: String?)

    /** Schickt eine Nachricht und reicht die Antwort in kleinen Portionen weiter. Selten zeichnen heißt: mehr Grafikleistung fürs Modell. */
    private fun lauf(g: Conversation, text: Contents, laenge: Int?, strafe: RepetitionPenaltyConfig?, i: Int): Ergebnis {
        val warte = CountDownLatch(1)
        var fehler: Throwable? = null
        var ende: String? = null
        val alles = StringBuilder(); val stueck = StringBuilder(); val denk = StringBuilder()
        val t0 = SystemClock.elapsedRealtime()
        var erstes = -1L; var zuletzt = 0L
        fun ausgeben() {
            if (stueck.isEmpty() && denk.isEmpty()) return
            melden(i, "text", JSONObject().put("v", stueck.toString()).put("d", denk.toString()))
            stueck.setLength(0); denk.setLength(0); zuletzt = SystemClock.elapsedRealtime()
        }
        if (stopp) throw CancellationException()
        laufend = g
        g.sendMessageStream(text, object : MessageCallback {
            override fun onMessage(message: Message) {
                val t = message.contents.contents.filterIsInstance<Content.Text>().joinToString("") { it.text }
                val d = message.channels.values.joinToString("")
                if (message.finishReason != null) ende = message.finishReason
                if (t.isEmpty() && d.isEmpty()) return
                val jetzt = SystemClock.elapsedRealtime()
                if (erstes < 0) erstes = jetzt - t0
                alles.append(t); stueck.append(t); denk.append(d)
                if (jetzt - zuletzt >= 180) ausgeben()
            }
            override fun onDone() { warte.countDown() }
            override fun onError(throwable: Throwable) { fehler = throwable; warte.countDown() }
        }, repetitionPenaltyConfig = strafe, maxOutputToken = laenge)
        if (stopp) runCatching { g.cancelProcess() }
        warte.await()
        laufend = null
        ausgeben()
        val ms = SystemClock.elapsedRealtime() - t0
        fehler?.let { f ->
            gespraechZu() // Nach Abbruch oder Fehler ist der Stand im Modell unklar: beim nächsten Mal aus dem Verlauf neu aufbauen
            throw f
        }
        return Ergebnis(alles.toString(), erstes, ms, ende)
    }

    private fun werte(g: Conversation, e: Ergebnis): JSONObject {
        val o = JSONObject().put("ms", e.ms).put("erstes", e.erstes).put("ende", e.ende ?: "").put("kontext", platz).put("gpu", aufGpu).put("kerne", geladen?.kerne ?: 0).put("turbo", if (merkmale?.optBoolean("turbo") == true) geladen?.turbo ?: "" else "")
        runCatching { o.put("belegt", g.getTokenCount()) }
        runCatching { g.getBenchmarkInfo() }.onSuccess { b: BenchmarkInfo ->
            o.put("gelesen", b.lastPrefillTokenCount).put("geschrieben", b.lastDecodeTokenCount).put("leseTempo", rund(b.lastPrefillTokensPerSecond)).put("schreibTempo", rund(b.lastDecodeTokensPerSecond))
        }.onFailure { Log.w(TAG, "Messung", it) }
        return o
    }

    private fun rund(d: Double) = if (d.isNaN() || d.isInfinite()) 0.0 else Math.round(d * 10) / 10.0

    // ---------- Tempo-Test ----------
    private fun tempo(o: JSONObject, i: Int) {
        val laeufe = o.getJSONArray("laeufe")
        for (n in 0 until laeufe.length()) {
            val a = Aufbau(laeufe.getJSONObject(n))
            melden(i, "lauf", JSONObject().put("n", n).put("v", "laedt"))
            val r = JSONObject().put("n", n).put("grad", grad())
            try {
                val t0 = SystemClock.elapsedRealtime()
                laden(a, i, putzen = false)
                r.put("ladeMs", SystemClock.elapsedRealtime() - t0)
                if (a.gpu && !aufGpu) throw Hinweis("Der Grafikchip kann dieses Modell nicht laden.")
                gespraechZu()
                gespraech = engine!!.createConversation(ConversationConfig(samplerConfig = SamplerConfig(1, 1.0, 0.0, 1), thinkingConfig = if (merkmale?.optBoolean("denken") == true) ThinkingConfig(false) else null))
                melden(i, "lauf", JSONObject().put("n", n).put("v", "rechnet"))
                val e = lauf(gespraech!!, Contents.of(o.getString("text")), o.optInt("laenge", 128), null, -1)
                val w = werte(gespraech!!, e)
                for (s in w.keys()) r.put(s, w.get(s))
                r.put("probe", e.text.take(80))
            } catch (e: CancellationException) { throw e } catch (e: Throwable) { Log.w(TAG, "Tempo", e); r.put("x", klartext(e)) }
            r.put("gradNach", grad()).put("drossel", drossel())
            gespraechZu()
            melden(i, "messung", r)
            if (stopp) throw CancellationException()
        }
        melden(i, "fertig")
    }

    private fun grad(): Double = (ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10.0
    private fun drossel(): Int = if (Build.VERSION.SDK_INT >= 29) (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).currentThermalStatus else 0

    companion object { const val TAG = "KILokal" }
}
