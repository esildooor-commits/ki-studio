package de.lukaschewitsch.kilokal

import android.content.Context
import java.io.File
import java.io.IOException
import org.json.JSONObject

/** Die beiden Sprachmodelle. Fassung und Prüfsummen sind fest, damit genau die getesteten Dateien ankommen. */
object Pakete {
    class Datei(val pfad: String, val groesse: Long, val summe: String)
    class Paket(val id: String, val name: String, val repo: String, val stand: String, val dateien: List<Datei>) { val groesse get() = dateien.sumOf { it.groesse } }

    val HOEREN = Paket("hoeren", "Spracherkennung", "csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-ultra-int8", "4b0343cafa24552cee726dedd0c36d7aaf97d87d", listOf(
        Datei("tokens.txt", 93939, "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d"),
        Datei("joiner.int8.onnx", 6355277, "8a71aaccfdba3d451775507a889afd2257d2e754463fd81095a8c8f290f924c2"),
        Datei("decoder.int8.onnx", 11845274, "1fab98fe6c12aded87d2da66272cc9e148d0a0044ce3850a12fe56302ec4a922"),
        Datei("encoder.int8.onnx", 653312951, "11c856ea0e80397aeff33bdb14ff80e7adf67d331da1797626a9c57b16aa1250")))
    val SPRECHEN = Paket("sprechen", "Vorlesestimme", "csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11", "cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4", listOf(
        Datei("tts.json", 8253, "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09"),
        Datei("unicode_indexer.bin", 262144, "8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30"),
        Datei("voice.bin", 517168, "67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8"),
        Datei("duration_predictor.int8.onnx", 3700147, "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db"),
        Datei("vocoder.int8.onnx", 25991073, "e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152"),
        Datei("text_encoder.int8.onnx", 36416150, "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff"),
        Datei("vector_estimator.int8.onnx", 78400833, "20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd")))
    val ALLE = listOf(HOEREN, SPRECHEN)

    fun finden(id: String) = ALLE.firstOrNull { it.id == id } ?: throw IOException("Unbekanntes Paket")
    fun ordner(c: Context, p: Paket) = File(File(c.filesDir, "sprache"), p.id)
    fun datei(c: Context, p: Paket, pfad: String) = File(ordner(c, p), pfad)
    fun da(c: Context, p: Paket) = p.dateien.all { datei(c, p, it.pfad).length() == it.groesse }
    /** Schon geladene Bytes, auch halb fertige Dateien */
    fun geladen(c: Context, p: Paket) = p.dateien.sumOf { datei(c, p, it.pfad).length() + datei(c, p, it.pfad + ".teil").length() }
    fun stand(c: Context) = JSONObject().also { o -> ALLE.forEach { p -> o.put(p.id, JSONObject().put("da", da(c, p)).put("groesse", p.groesse).put("geladen", geladen(c, p))) } }
    fun loeschen(c: Context, id: String) = Ablage.weg(ordner(c, finden(id)))
}
