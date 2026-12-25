package de.lukaschewitsch.kilokal

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.net.Uri
import android.util.Log
import com.k2fsa.sherpa.onnx.GenerationConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsSupertonicModelConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import java.io.File
import java.io.RandomAccessFile
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.math.log10
import kotlin.math.sqrt
import org.json.JSONObject

/**
 * Zuhören und Vorlesen mit sherpa-onnx, getrennt vom Chat-Modell. Beide Modelle laden erst beim ersten Gebrauch.
 * sagt(i, a, v) meldet an die Oberfläche: i ist die Nummer des Auftrags, a das Ereignis.
 */
class Sprache(private val c: Context, private val sagt: (Int, String, JSONObject) -> Unit, private val fertig: () -> Unit) {
    private val hoerer = Executors.newSingleThreadExecutor { Thread(it, "hoerer") }
    private val abgebrochen: MutableSet<Int> = ConcurrentHashMap.newKeySet()
    @Volatile private var mikro: Mikro? = null
    @Volatile private var vorleser: Vorleser? = null

    fun auftrag(o: JSONObject) {
        val i = o.getInt("i")
        when (o.getString("op")) {
            "diktat", "aufnahme" -> { vorleser?.halt(); if (mikro != null) { sagt(i, "fehler", JSONObject().put("x", "Es läuft schon eine Aufnahme.")); fertig() } else Mikro(i, o.getString("op") == "aufnahme", o.optString("probe")).also { mikro = it }.start() }
            "datei" -> hoerer.execute { ausfuehren(i) { datei(i, Uri.parse(o.getString("uri")), o.getString("name")) } }
            "sprich" -> { vorleser?.halt(); val s = o.getJSONArray("saetze"); vorleser = Vorleser(i, (0 until s.length()).map { s.getString(it) }, o.optInt("sid", 1), o.optDouble("tempo", 1.0).toFloat()).also { it.start() } }
            else -> fertig()
        }
    }
    /** Mikrofon aus: Der Rest wird noch erkannt. verwerfen wirft alles weg. */
    fun stopp(i: Int, verwerfen: Boolean) {
        if (verwerfen) abgebrochen.add(i)
        mikro?.let { if (it.i == i) it.halt = true }
        vorleser?.let { if (it.i == i) it.halt() }
    }

    private class Weg : Exception()
    private fun ausfuehren(i: Int, arbeit: () -> Unit) {
        try { if (i in abgebrochen) throw Weg(); arbeit() }
        catch (e: Weg) { sagt(i, "abbruch", JSONObject()) }
        catch (e: Throwable) { Log.w(Motor.TAG, "Sprache", e); sagt(i, "fehler", JSONObject().put("x", if (e is Hinweis) e.message else if (e is OutOfMemoryError) "Der Arbeitsspeicher reicht nicht. Entlade das Chat-Modell und versuche es noch einmal." else "Die Spracherkennung ist ausgefallen: ${e.message ?: e.javaClass.simpleName}")) }
        abgebrochen.remove(i); fertig()
    }

    // ---------- Zuhören ----------
    private var erkenner: OfflineRecognizer? = null
    private fun erkenner(i: Int): OfflineRecognizer = erkenner ?: run {
        val p = Pakete.HOEREN; if (!Pakete.da(c, p)) throw Hinweis("Die Spracherkennung ist noch nicht heruntergeladen.")
        sagt(i, "laedt", JSONObject()); fun d(n: String) = Pakete.datei(c, p, n).path
        OfflineRecognizer(config = OfflineRecognizerConfig(modelConfig = OfflineModelConfig(transducer = OfflineTransducerModelConfig(d("encoder.int8.onnx"), d("decoder.int8.onnx"), d("joiner.int8.onnx")), tokens = d("tokens.txt"), numThreads = minOf(4, Runtime.getRuntime().availableProcessors()), modelType = "nemo_transducer"))).also { erkenner = it; sagt(i, "bereit", JSONObject()) }
    }
    private val pausen by lazy { Vad(c.assets, VadModelConfig(SileroVadModelConfig(model = "silero_vad.onnx"))) }
    private fun zuhoerer(i: Int, pause: Double, satz: (String, Double, Double) -> Unit): Zuhoerer {
        val r = erkenner(i); pausen.reset()
        return Zuhoerer(pause, { pausen.compute(it) }, { f -> if (i in abgebrochen) throw Weg(); val s = r.createStream(); try { s.acceptWaveform(f, Zuhoerer.RATE); r.decode(s); r.getResult(s).text } finally { s.release() } }, satz)
    }

    private fun datei(i: Int, u: Uri, name: String) {
        val t = Abschrift(); val z = zuhoerer(i, 0.8) { s, von, bis -> t.dazu(s, von, bis) }
        var marke = 0L; var bis = 0.0
        Tonquelle.lesen(c, u, name, Zuhoerer.BLOCK) { b, sek, gesamt ->
            if (i in abgebrochen) throw Weg()
            if (b.size == Zuhoerer.BLOCK) z.block(b); bis = sek
            val n = System.nanoTime(); if (n - marke > 400_000_000L) { marke = n; sagt(i, "fortschritt", JSONObject().put("sek", sek).put("gesamt", gesamt)) }
            true
        }
        z.ende()
        sagt(i, "fertig", JSONObject().put("text", t.toString()).put("sek", Math.round(bis)))
    }

    /** Nimmt auf und erkennt nebenher. Beim Diktat kommt der Text laufend, bei der Aufnahme bleibt zusätzlich der Ton als Datei. */
    private inner class Mikro(val i: Int, val aufnahme: Boolean, val probe: String) : Thread("mikro") {
        @Volatile var halt = false
        private val bloecke = LinkedBlockingQueue<FloatArray>()
        private val SCHLUSS = FloatArray(0)
        private var wav: File? = null

        @SuppressLint("MissingPermission") // MainActivity fragt vorher
        override fun run() {
            priority = MAX_PRIORITY
            val ton = c.getSystemService(AudioManager::class.java); val fokus = fokus(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE); ton.requestAudioFocus(fokus)
            var r: AudioRecord? = null; var ziel: RandomAccessFile? = null; var bytes = 0L
            hoerer.execute { ausfuehren(i) { erkennen() } }
            try {
                val rate = Zuhoerer.RATE; val m = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
                val lies: (ShortArray) -> Unit = if (BuildConfig.PRUEFUNG && probe.isNotEmpty()) probelesen(File(c.filesDir, "probe/$probe")) else { x -> var n = 0; while (n < x.size) { val k = r!!.read(x, n, x.size - n); if (k <= 0) throw Hinweis("Das Mikrofon wurde unterbrochen."); n += k } }
                r = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(m, rate * 2))
                if (r.state != AudioRecord.STATE_INITIALIZED) throw Hinweis("Das Mikrofon lässt sich nicht öffnen.")
                if (aufnahme) { val f = Anhang.neu(c, "wav"); wav = f; ziel = RandomAccessFile(f, "rw").apply { write(Tonquelle.wavKopf(0)) } }
                r.startRecording(); sagt(i, "hoert", JSONObject())
                val s = ShortArray(Zuhoerer.BLOCK); val b = ByteArray(s.size * 2); var marke = 0L; var laut = 0.0; val t0 = System.nanoTime(); val hoechstens = if (aufnahme) 10_800 else 1_800
                while (!halt) {
                    lies(s)
                    var q = 0.0; for (v in s) q += v.toDouble() * v; laut = maxOf(laut, sqrt(q / s.size) / 32768)
                    bloecke.add(FloatArray(s.size) { s[it] / 32768f })
                    ziel?.let { z -> for (k in s.indices) { b[k * 2] = s[k].toByte(); b[k * 2 + 1] = (s[k].toInt() shr 8).toByte() }; z.write(b); bytes += b.size }
                    val jetzt = System.nanoTime()
                    if (jetzt - marke > 120_000_000L) { marke = jetzt; sagt(i, "pegel", JSONObject().put("v", ((20 * log10(maxOf(laut, 1e-5)) + 55) / 45).coerceIn(0.0, 1.0)).put("sek", (jetzt - t0) / 1_000_000_000L)); laut = 0.0 }
                    if (jetzt - t0 > hoechstens * 1_000_000_000L) halt = true
                }
            } catch (e: Throwable) { Log.w(Motor.TAG, "Mikrofon", e); fehler = if (e is Hinweis) e.message else "Das Mikrofon ist ausgefallen." }
            finally {
                runCatching { r?.stop() }; r?.release(); runCatching { ziel?.apply { seek(0); write(Tonquelle.wavKopf(bytes)); close() } }
                ton.abandonAudioFocusRequest(fokus); mikro = null; bloecke.add(SCHLUSS); sagt(i, "aus", JSONObject())
            }
        }
        @Volatile private var fehler: String? = null
        /** Nur im Prüfbau: Ton aus einer WAV-Datei in Echtzeit statt vom Mikrofon, danach Stille */
        private fun probelesen(f: File): (ShortArray) -> Unit {
            val b = java.nio.ByteBuffer.wrap(f.readBytes()).order(java.nio.ByteOrder.LITTLE_ENDIAN).apply { position(44) }.asShortBuffer(); val t0 = System.nanoTime(); var n = 0L
            return { x -> for (k in x.indices) x[k] = if (b.hasRemaining()) b.get() else 0; n += x.size; val w = n * 1000 / Zuhoerer.RATE - (System.nanoTime() - t0) / 1_000_000; if (w > 0) sleep(w) }
        }

        private fun erkennen() {
            val t = Abschrift(); var satz = ""; var sek = 0.0
            try {
                val z = zuhoerer(i, if (aufnahme) 0.8 else 1.1) { s, von, bis -> if (aufnahme) t.dazu(s, von, bis) else sagt(i, "satz", JSONObject().put("v", s)) }
                while (true) {
                    val b = bloecke.take(); if (b === SCHLUSS) break
                    if (i in abgebrochen) continue
                    z.block(b); sek += b.size / Zuhoerer.RATE.toDouble()
                    if (!aufnahme && bloecke.isEmpty()) z.vorlaeufig()?.let { satz = it; sagt(i, "vorlaeufig", JSONObject().put("v", satz)) }
                }
                if (i in abgebrochen) throw Weg()
                z.ende(); fehler?.let { if (sek < 0.5) throw Hinweis(it) }
                sagt(i, "fertig", JSONObject().put("text", t.toString()).put("sek", Math.round(sek)).apply { wav?.let { put("datei", it.name) } })
            } catch (e: Throwable) { halt = true; wav?.delete(); throw e }
        }
    }

    // ---------- Vorlesen ----------
    @Volatile private var stimme: OfflineTts? = null
    private fun stimme(i: Int): OfflineTts = synchronized(this) { stimme ?: run {
        val p = Pakete.SPRECHEN; if (!Pakete.da(c, p)) throw Hinweis("Die Vorlesestimme ist noch nicht heruntergeladen.")
        sagt(i, "laedt", JSONObject()); fun d(n: String) = Pakete.datei(c, p, n).path
        OfflineTts(config = OfflineTtsConfig(model = OfflineTtsModelConfig(supertonic = OfflineTtsSupertonicModelConfig(d("duration_predictor.int8.onnx"), d("text_encoder.int8.onnx"), d("vector_estimator.int8.onnx"), d("vocoder.int8.onnx"), d("tts.json"), d("unicode_indexer.bin"), d("voice.bin")), numThreads = 2))).also { stimme = it }
    } }

    private fun fokus(art: Int) = AudioFocusRequest.Builder(art).setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()).build()

    /** Ein Thread rechnet voraus, ein zweiter spielt ab: So bleibt zwischen den Sätzen keine Lücke. */
    private inner class Vorleser(val i: Int, val saetze: List<String>, val sid: Int, val tempo: Float) : Thread("vorleser") {
        @Volatile private var aus = false
        private val vorrat = ArrayBlockingQueue<FloatArray>(2); private val SCHLUSS = FloatArray(0)
        fun halt() { aus = true }

        override fun run() = ausfuehren(i) {
            val t = stimme(i); val rate = t.sampleRate()
            val rechner = Thread({
                try { for (s in saetze) { if (aus) break; val x = t.generateWithConfig(s, GenerationConfig(speed = tempo, sid = sid, numSteps = 8, extra = mapOf("lang" to "de"))).samples; while (!aus && !vorrat.offer(x, 100, TimeUnit.MILLISECONDS)) { /* wartet auf Platz */ } } }
                catch (e: Throwable) { Log.w(Motor.TAG, "Stimme", e); fehler = e }
                while (!aus && !vorrat.offer(SCHLUSS, 100, TimeUnit.MILLISECONDS)) { /* wartet auf Platz */ }
            }, "stimme").apply { start() }
            val am = c.getSystemService(AudioManager::class.java); val fokus = fokus(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK); am.requestAudioFocus(fokus)
            val puffer = maxOf(AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT), rate) // eine Viertelsekunde
            val a = AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setAudioFormat(AudioFormat.Builder().setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_FLOAT).build()).setBufferSizeInBytes(puffer).setTransferMode(AudioTrack.MODE_STREAM).build()
            try {
                a.play(); var n = 0; var werte = 0L; val stille = FloatArray(rate / 4)
                while (!aus) {
                    val x = vorrat.poll(100, TimeUnit.MILLISECONDS) ?: continue; if (x === SCHLUSS) break
                    sagt(i, "spricht", JSONObject().put("n", n++))
                    for (teil in listOf(x, stille)) { var k = 0; while (k < teil.size && !aus) { val g = a.write(teil, k, minOf(rate / 10, teil.size - k), AudioTrack.WRITE_BLOCKING); if (g <= 0) throw Hinweis("Der Ton lässt sich nicht abspielen."); k += g; werte += g } }
                }
                val ende = System.nanoTime() + 3_000_000_000L
                while (!aus && a.playbackHeadPosition < werte && System.nanoTime() < ende) sleep(40)
                fehler?.let { throw it }
            } finally { runCatching { if (aus) { a.pause(); a.flush() }; a.stop() }; a.release(); am.abandonAudioFocusRequest(fokus); aus = true; rechner.join(); if (vorleser === this) vorleser = null }
            sagt(i, "fertig", JSONObject())
        }
        @Volatile private var fehler: Throwable? = null
    }
}
