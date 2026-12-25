package de.lukaschewitsch.kilokal

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Liest Ton aus jeder Datei, die Android abspielen kann (MP3, M4A, WAV, FLAC, OGG, Opus, AMR, auch aus Videos), als 16 kHz Mono */
object Tonquelle {
    const val RATE = 16000
    private val ENDUNGEN = setOf("m4a", "mp3", "wav", "ogg", "oga", "opus", "flac", "aac", "amr", "3ga", "awb", "mka", "weba")
    fun istTon(mime: String, endung: String) = mime.startsWith("audio/") || mime == "application/ogg" || endung in ENDUNGEN
    fun istVideo(mime: String, endung: String) = mime.startsWith("video/") || endung in setOf("mp4", "mkv", "webm", "3gp", "mov")

    /** Gibt den Ton in Blöcken weiter, bis das Ende kommt oder weiter() falsch liefert. Rückgabe: ob alles gelesen wurde. */
    fun lesen(c: Context, u: Uri, name: String, blockgroesse: Int, weiter: (block: FloatArray, sek: Double, gesamt: Double) -> Boolean): Boolean {
        val x = MediaExtractor()
        try {
            x.setDataSource(c, u, null)
            val spur = (0 until x.trackCount).firstOrNull { x.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true } ?: throw Hinweis("In „$name“ ist kein Ton.")
            x.selectTrack(spur)
            val f = x.getTrackFormat(spur); val gesamt = if (f.containsKey(MediaFormat.KEY_DURATION)) f.getLong(MediaFormat.KEY_DURATION) / 1e6 else 0.0
            val k = MediaCodec.createDecoderByType(f.getString(MediaFormat.KEY_MIME)!!)
            try {
                k.configure(f, null, null, 0); k.start()
                var rate = f.getInteger(MediaFormat.KEY_SAMPLE_RATE); var kan = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT); var art = AudioFormat.ENCODING_PCM_16BIT
                val info = MediaCodec.BufferInfo(); var zuEnde = false
                var summe = 0.0; var zahl = 0; var stelle = 0.0; var letzt = 0.0 // Mittelwert je Ausgabepunkt, das glättet beim Herunterrechnen
                var block = FloatArray(blockgroesse); var voll = 0; var werte = 0L
                while (true) {
                    if (!zuEnde) { val e = k.dequeueInputBuffer(10_000); if (e >= 0) { val n = x.readSampleData(k.getInputBuffer(e)!!, 0); if (n < 0) { k.queueInputBuffer(e, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); zuEnde = true } else { k.queueInputBuffer(e, 0, n, x.sampleTime, 0); x.advance() } } }
                    val a = k.dequeueOutputBuffer(info, 10_000)
                    if (a == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { val g = k.outputFormat; rate = g.getInteger(MediaFormat.KEY_SAMPLE_RATE); kan = g.getInteger(MediaFormat.KEY_CHANNEL_COUNT); art = if (g.containsKey(MediaFormat.KEY_PCM_ENCODING)) g.getInteger(MediaFormat.KEY_PCM_ENCODING) else AudioFormat.ENCODING_PCM_16BIT }
                    if (a < 0) continue
                    val b: ByteBuffer = k.getOutputBuffer(a)!!.order(ByteOrder.nativeOrder()); b.position(info.offset); b.limit(info.offset + info.size)
                    val breite = kan * when (art) { AudioFormat.ENCODING_PCM_FLOAT, AudioFormat.ENCODING_PCM_32BIT -> 4; AudioFormat.ENCODING_PCM_24BIT_PACKED -> 3; AudioFormat.ENCODING_PCM_8BIT -> 1; else -> 2 }
                    val schritt = RATE.toDouble() / rate
                    while (b.remaining() >= breite) {
                        var s = 0.0
                        for (n in 0 until kan) s += when (art) {
                            AudioFormat.ENCODING_PCM_FLOAT -> b.getFloat().toDouble()
                            AudioFormat.ENCODING_PCM_32BIT -> b.getInt() / 2147483648.0
                            AudioFormat.ENCODING_PCM_24BIT_PACKED -> { val l = b.get().toInt() and 255; val m = b.get().toInt() and 255; ((b.get().toInt() shl 16) or (m shl 8) or l) / 8388608.0 }
                            AudioFormat.ENCODING_PCM_8BIT -> ((b.get().toInt() and 255) - 128) / 128.0
                            else -> b.getShort() / 32768.0
                        }
                        summe += s / kan; zahl++; stelle += schritt
                        while (stelle >= 1.0) {
                            stelle -= 1.0; val v = if (zahl > 0) summe / zahl else letzt; letzt = v; summe = 0.0; zahl = 0
                            block[voll++] = v.coerceIn(-1.0, 1.0).toFloat(); werte++
                            if (voll == blockgroesse) { val fertig = block; block = FloatArray(blockgroesse); voll = 0; if (!weiter(fertig, werte / RATE.toDouble(), gesamt)) return false }
                        }
                    }
                    k.releaseOutputBuffer(a, false)
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
                }
                if (voll > 0) weiter(block.copyOf(voll), werte / RATE.toDouble(), gesamt)
                return true
            } finally { runCatching { k.stop() }; k.release() }
        } catch (e: Hinweis) { throw e } catch (e: Exception) { android.util.Log.w(Motor.TAG, "Ton", e); throw Hinweis("Die Tondatei „$name“ lässt sich nicht lesen. Dieses Format kennt Android nicht.") } finally { x.release() }
    }

    fun wavKopf(bytes: Long): ByteArray { val n = bytes.coerceAtMost(Int.MAX_VALUE - 36L).toInt(); return ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN).put("RIFF".toByteArray()).putInt(36 + n).put("WAVEfmt ".toByteArray()).putInt(16).putShort(1).putShort(1).putInt(RATE).putInt(RATE * 2).putShort(2).putShort(16).put("data".toByteArray()).putInt(n).array() }
}
