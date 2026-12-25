package de.lukaschewitsch.kilokal

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.MimeTypeMap
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

/**
 * Bereitet Bilder, Ton und Dokumente für das Modell vor.
 * Bilder werden verkleinert, Ton wird zu WAV mit 16 kHz in Stücken von 30 Sekunden (mehr nimmt Gemma nicht), Dokumente werden zu Text.
 */
object Anhang {
    private const val SEITE_MAX = 1792 // reicht für die höchste Bildgenauigkeit
    private const val RATE = 16000
    private const val STUECK = 30
    private const val TON_MAX = 120

    fun ordner(c: Context) = File(c.filesDir, "anhang").apply { mkdirs() }
    /** Nur einfache Namen, nie ein Weg aus dem Ordner heraus */
    fun datei(c: Context, name: String): File { if (!Regex("[\\w-]{1,60}\\.(jpg|wav|pdf)").matches(name)) throw IOException("Ungültige Datei"); return File(ordner(c), name) }
    fun neu(c: Context, endung: String) = File(ordner(c), UUID.randomUUID().toString().take(13) + "." + endung)

    data class Angaben(val name: String, val gross: Long, val endung: String, val mime: String)
    fun angaben(c: Context, u: Uri): Angaben {
        var name = u.lastPathSegment?.substringAfterLast('/') ?: "Datei"; var gross = 0L
        if (u.scheme == "content") runCatching { c.contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { q -> if (q.moveToFirst()) { name = q.getString(0) ?: name; gross = q.getLong(1) } } }
        val endung = name.substringAfterLast('.', "").lowercase()
        return Angaben(name, gross, endung, (c.contentResolver.getType(u) ?: MimeTypeMap.getSingleton().getMimeTypeFromExtension(endung) ?: "").lowercase())
    }

    fun verarbeiten(c: Context, u: Uri): JSONObject {
        val (name, gross, endung, mime) = angaben(c, u)
        fun auf(): InputStream = c.contentResolver.openInputStream(u) ?: throw IOException("Datei nicht lesbar")
        val o = JSONObject().put("name", name)
        return when {
            endung == "litertlm" || endung == "gguf" -> throw Hinweis("Das ist ein Modell. Füge es unter „Modelle“ mit „Eigene Datei“ hinzu.")
            endung == "pdf" || mime == "application/pdf" -> { val f = neu(c, "pdf"); auf().use { e -> f.outputStream().use { e.copyTo(it) } }; o.put("art", "pdf").put("datei", f.name) }
            endung in Dokument.OFFICE -> text(o, auf().use { Dokument.office(endung, it) })
            endung in setOf("doc", "xls", "ppt") -> throw Hinweis("„$name“ hat ein altes Office-Format. Bitte als .${endung}x speichern und noch einmal wählen.")
            mime.startsWith("image/") && endung != "svg" -> bild(c, ImageDecoder.createSource(c.contentResolver, u), o)
            Tonquelle.istTon(mime, endung) -> ton(c, u, o)
            Tonquelle.istVideo(mime, endung) -> throw Hinweis("Aus Videos liest die App den gesprochenen Text. Lade dafür unter „Modelle“ die Spracherkennung herunter.")
            else -> {
                if (gross > 20_000_000) throw Hinweis("„$name“ ist zu groß.")
                val t = Dokument.text(auf().use { it.readBytes() }) ?: throw Hinweis("Das Format von „$name“ kann die App nicht lesen.")
                text(o, if (endung == "html" || endung == "htm" || mime == "text/html") Dokument.html(t) else t)
            }
        }
    }

    private fun text(o: JSONObject, t: String): JSONObject {
        if (t.isBlank()) throw Hinweis("In „${o.getString("name")}“ steht kein Text.")
        return o.put("art", "text").put("text", t.take(2_000_000))
    }

    // ---------- Bild ----------
    private fun bild(c: Context, q: ImageDecoder.Source, o: JSONObject): JSONObject {
        val b = try { ImageDecoder.decodeBitmap(q) { d, i, _ ->
            d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            val m = maxOf(i.size.width, i.size.height)
            if (m > SEITE_MAX) d.setTargetSize((i.size.width.toLong() * SEITE_MAX / m).toInt().coerceAtLeast(1), (i.size.height.toLong() * SEITE_MAX / m).toInt().coerceAtLeast(1))
        } } catch (e: Exception) { android.util.Log.w(Motor.TAG, "Bild", e); throw Hinweis("Das Bild „${o.optString("name")}“ lässt sich nicht lesen.") }
        return ablegen(c, b, o)
    }
    fun kamera(c: Context, f: File): JSONObject = try { bild(c, ImageDecoder.createSource(f), JSONObject().put("name", "Foto")) } finally { f.delete() }

    private fun ablegen(c: Context, b: Bitmap, o: JSONObject): JSONObject {
        val voll = weiss(b, b.width, b.height)
        val f = neu(c, "jpg")
        f.outputStream().use { voll.compress(Bitmap.CompressFormat.JPEG, 92, it) }
        val m = maxOf(b.width, b.height); val k = minOf(1f, 360f / m)
        val klein = weiss(voll, (b.width * k).toInt().coerceAtLeast(1), (b.height * k).toInt().coerceAtLeast(1))
        val s = ByteArrayOutputStream(); klein.compress(Bitmap.CompressFormat.JPEG, 78, s)
        o.put("art", "bild").put("datei", f.name).put("breit", b.width).put("hoch", b.height).put("vorschau", "data:image/jpeg;base64," + Base64.encodeToString(s.toByteArray(), Base64.NO_WRAP))
        klein.recycle(); voll.recycle(); if (!b.isRecycled) b.recycle()
        return o
    }
    /** JPEG kennt kein Durchsichtig: weißer Grund */
    private fun weiss(b: Bitmap, w: Int, h: Int): Bitmap {
        val z = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        Canvas(z).apply { drawColor(Color.WHITE); drawBitmap(b, null, android.graphics.Rect(0, 0, w, h), android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG)) }
        return z
    }

    /** Vier vergrößerte Ausschnitte mit etwas Überlappung, damit an den Schnittkanten keine Schrift verloren geht */
    fun kacheln(f: File): List<File> {
        val ziele = (0..3).map { File(f.path.removeSuffix(".jpg") + "-$it.jpg") }
        if (ziele.all { it.isFile }) return ziele
        val b = BitmapFactory.decodeFile(f.path) ?: return emptyList()
        val w = b.width * 11 / 20; val h = b.height * 11 / 20
        ziele.forEachIndexed { n, z ->
            val t = Bitmap.createBitmap(b, if (n % 2 == 0) 0 else b.width - w, if (n < 2) 0 else b.height - h, w, h)
            z.outputStream().use { t.compress(Bitmap.CompressFormat.JPEG, 92, it) }; if (t !== b) t.recycle()
        }
        b.recycle()
        return ziele
    }

    /** Eingescannte PDFs haben keinen Text: Seiten als Bilder */
    fun pdfBilder(c: Context, name: String, hoechstens: Int): JSONArray {
        val a = JSONArray()
        ParcelFileDescriptor.open(datei(c, name), ParcelFileDescriptor.MODE_READ_ONLY).use { p -> PdfRenderer(p).use { r ->
            for (n in 0 until minOf(r.pageCount, hoechstens)) r.openPage(n).use { s ->
                val k = 1600f / maxOf(s.width, s.height)
                val b = Bitmap.createBitmap((s.width * k).toInt().coerceAtLeast(1), (s.height * k).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888).apply { eraseColor(Color.WHITE) }
                s.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                a.put(ablegen(c, b, JSONObject().put("name", "Seite ${n + 1}")))
            }
        } }
        return a
    }

    // ---------- Ton ----------
    /** Ton für Modelle, die selbst hören können. Längere Aufnahmen gehen über die Spracherkennung (Sprache.kt). */
    private fun ton(c: Context, u: Uri, o: JSONObject): JSONObject {
        val pcm = ByteArrayOutputStream(); val name = o.optString("name")
        val alles = Tonquelle.lesen(c, u, name, 1600) { b, sek, _ -> for (v in b) { val p = (v * 32767).toInt(); pcm.write(p and 255); pcm.write((p shr 8) and 255) }; sek < TON_MAX }
        val d = pcm.toByteArray()
        if (d.size < RATE / 5) throw Hinweis("Die Tondatei „$name“ ist leer.")
        val teile = JSONArray(); var ab = 0
        while (ab < d.size) {
            val n = minOf(RATE * 2 * STUECK, d.size - ab)
            if (n < RATE && ab > 0) break // Rest unter einer halben Sekunde
            val f = neu(c, "wav"); f.outputStream().use { it.write(Tonquelle.wavKopf(n.toLong())); it.write(d, ab, n) }
            teile.put(JSONObject().put("datei", f.name).put("sek", Math.ceil(n / (RATE * 2.0)).toInt())); ab += n
        }
        return o.put("art", "ton").put("teile", teile).put("sek", d.size / (RATE * 2)).put("gekuerzt", !alles)
    }

    /** Löscht alles, was in keinem Chat mehr vorkommt. Ganz neue Dateien bleiben, die sind vielleicht gerade erst dazugekommen. */
    fun putzen(c: Context, behalten: Set<String>) { val alt = System.currentTimeMillis() - 120_000; ordner(c).listFiles()?.forEach { if (it.name.replace(Regex("-[0-3]\\.jpg$"), ".jpg") !in behalten && it.lastModified() < alt) it.delete() } }
}
