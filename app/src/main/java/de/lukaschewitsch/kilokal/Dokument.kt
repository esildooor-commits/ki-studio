package de.lukaschewitsch.kilokal

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.StringReader
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.Charset
import java.time.LocalDate
import java.util.zip.ZipInputStream
import javax.xml.parsers.SAXParserFactory
import org.xml.sax.Attributes
import org.xml.sax.InputSource
import org.xml.sax.helpers.DefaultHandler

/** Holt den Text aus Word-, Excel-, PowerPoint-, OpenDocument- und Textdateien. Ohne Bibliothek: Das sind alles ZIP-Dateien mit XML. */
object Dokument {
    private const val TEIL_MAX = 40 * 1024 * 1024
    val OFFICE = setOf("docx", "docm", "xlsx", "xlsm", "pptx", "pptm", "odt", "ods", "odp")

    fun office(endung: String, ein: InputStream): String {
        val teile = when (endung) {
            "docx", "docm" -> zip(ein, Regex("word/document\\.xml"))
            "xlsx", "xlsm" -> zip(ein, Regex("xl/(workbook|sharedStrings|styles)\\.xml|xl/_rels/workbook\\.xml\\.rels|xl/worksheets/[^/]+\\.xml"))
            "pptx", "pptm" -> zip(ein, Regex("ppt/slides/slide\\d+\\.xml"))
            else -> zip(ein, Regex("content\\.xml"))
        }
        if (teile.isEmpty()) throw Hinweis("Die Datei ist beschädigt oder mit einem Passwort geschützt.")
        return when (endung) {
            "docx", "docm" -> fliess(teile.values.first())
            "xlsx", "xlsm" -> tabellen(teile)
            "pptx", "pptm" -> teile.entries.sortedBy { nummer(it.key) }.joinToString("\n\n") { "## Folie ${nummer(it.key)}\n" + fliess(it.value) }
            else -> fliess(teile.values.first())
        }.replace(Regex("[ \\t]+\n"), "\n").replace(Regex("\n{3,}"), "\n\n").trim()
    }

    private fun nummer(s: String) = Regex("\\d+").findAll(s).lastOrNull()?.value?.toInt() ?: 0

    private fun zip(ein: InputStream, nur: Regex): Map<String, ByteArray> {
        val m = LinkedHashMap<String, ByteArray>()
        ZipInputStream(ein.buffered()).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                if (e.isDirectory || !nur.matches(e.name)) continue
                val aus = ByteArrayOutputStream(); val b = ByteArray(65536)
                while (true) { val n = z.read(b); if (n < 0) break; aus.write(b, 0, n); if (aus.size() > TEIL_MAX) throw Hinweis("Die Datei ist zu groß.") }
                m[e.name] = aus.toByteArray()
            }
        }
        return m
    }

    private fun sax(b: ByteArray, h: DefaultHandler) {
        val r = SAXParserFactory.newInstance().apply { isNamespaceAware = true }.newSAXParser().xmlReader
        r.contentHandler = h
        r.setEntityResolver { _, _ -> InputSource(StringReader("")) } // nie etwas nachladen
        r.parse(InputSource(ByteArrayInputStream(b)))
    }
    private fun Attributes.von(name: String): String? { for (i in 0 until length) if (getLocalName(i) == name) return getValue(i); return null }

    /** Fließtext mit Absätzen. Tabellenzeilen werden zu „a | b | c“. */
    private fun fliess(b: ByteArray): String {
        val s = StringBuilder()
        sax(b, object : DefaultHandler() {
            var zelle = 0; var zeile = ArrayList<String>(); val inhalt = StringBuilder(); var lesen = 0
            fun an(t: String) { if (zelle > 0) inhalt.append(t) else s.append(t) }
            override fun startElement(u: String?, n: String, q: String?, a: Attributes) {
                when (n) {
                    "t" -> lesen++ // Word und PowerPoint
                    "tab" -> an("\t"); "br", "cr", "line-break" -> an("\n"); "s" -> an(" ".repeat((a.von("c")?.toIntOrNull() ?: 1).coerceIn(1, 40)))
                    "p", "h" -> if (u?.contains("opendocument") == true) lesen++
                    "tr", "table-row" -> if (zelle == 0) zeile = ArrayList()
                    "tc", "table-cell" -> { if (zelle++ == 0) inhalt.setLength(0) }
                    "table" -> a.von("name")?.let { if (u?.contains("opendocument") == true && zelle == 0) s.append("\n## Tabelle: ").append(it).append('\n') }
                }
            }
            override fun endElement(u: String?, n: String, q: String?) {
                when (n) {
                    "t" -> lesen--
                    "p", "h" -> { if (u?.contains("opendocument") == true) lesen--; an(if (zelle > 0) " " else "\n") }
                    "tc", "table-cell" -> if (--zelle == 0) zeile.add(inhalt.toString().replace(Regex("\\s+"), " ").trim())
                    "tr", "table-row" -> if (zelle == 0 && zeile.any { it.isNotEmpty() }) s.append(zeile.dropLastWhile { it.isEmpty() }.joinToString(" | ")).append('\n')
                }
            }
            override fun characters(c: CharArray, von: Int, l: Int) { if (lesen > 0) an(String(c, von, l)) }
        })
        return s.toString()
    }

    // ---------- Excel ----------
    private fun tabellen(t: Map<String, ByteArray>): String {
        val texte = ArrayList<String>()
        t["xl/sharedStrings.xml"]?.let { sax(it, object : DefaultHandler() {
            val s = StringBuilder(); var an = false; var laut = false // rPh ist Lautschrift und gehört nicht zum Text
            override fun startElement(u: String?, n: String, q: String?, a: Attributes) { when (n) { "si" -> s.setLength(0); "t" -> an = !laut; "rPh" -> laut = true } }
            override fun endElement(u: String?, n: String, q: String?) { when (n) { "si" -> texte.add(s.toString()); "t" -> an = false; "rPh" -> laut = false } }
            override fun characters(c: CharArray, von: Int, l: Int) { if (an) s.append(c, von, l) }
        }) }
        val datum = HashSet<Int>() // Zellformate, die ein Datum zeigen
        t["xl/styles.xml"]?.let { sax(it, object : DefaultHandler() {
            val eigene = HashSet<Int>(); var drin = false; var nr = 0
            override fun startElement(u: String?, n: String, q: String?, a: Attributes) {
                when (n) {
                    "numFmt" -> { val f = (a.von("formatCode") ?: "").replace(Regex("\"[^\"]*\"|\\[[^\\]]*\\]|\\\\."), ""); if (Regex("[dyjt]", RegexOption.IGNORE_CASE).containsMatchIn(f)) a.von("numFmtId")?.toIntOrNull()?.let { eigene.add(it) } }
                    "cellXfs" -> { drin = true; nr = 0 }
                    "xf" -> if (drin) { val f = a.von("numFmtId")?.toIntOrNull() ?: 0; if (f in 14..17 || f == 22 || f in eigene) datum.add(nr); nr++ }
                }
            }
            override fun endElement(u: String?, n: String, q: String?) { if (n == "cellXfs") drin = false }
        }) }
        val ziele = HashMap<String, String>()
        t["xl/_rels/workbook.xml.rels"]?.let { sax(it, object : DefaultHandler() {
            override fun startElement(u: String?, n: String, q: String?, a: Attributes) { if (n == "Relationship") ziele[a.von("Id") ?: ""] = "xl/" + (a.von("Target") ?: "").removePrefix("/xl/").removePrefix("./") }
        }) }
        val blaetter = ArrayList<Pair<String, String>>()
        t["xl/workbook.xml"]?.let { sax(it, object : DefaultHandler() {
            override fun startElement(u: String?, n: String, q: String?, a: Attributes) { if (n == "sheet") { for (i in 0 until a.length) if (a.getLocalName(i) == "id" && !a.getURI(i).isNullOrEmpty()) ziele[a.getValue(i)]?.let { z -> blaetter.add((a.von("name") ?: "Tabelle") to z) } } }
        }) }
        if (blaetter.isEmpty()) t.keys.filter { it.startsWith("xl/worksheets/") }.sortedBy { nummer(it) }.forEach { blaetter.add("Tabelle ${nummer(it)}" to it) }
        return blaetter.mapNotNull { (name, z) -> t[z]?.let { "## Tabelle: $name\n" + blatt(it, texte, datum) } }.joinToString("\n\n")
    }

    private fun blatt(b: ByteArray, texte: List<String>, datum: Set<Int>): String {
        val s = StringBuilder()
        sax(b, object : DefaultHandler() {
            val zeile = ArrayList<String>(); val w = StringBuilder(); var an = false; var art = ""; var stil = 0; var spalte = 0
            override fun startElement(u: String?, n: String, q: String?, a: Attributes) {
                when (n) {
                    "row" -> zeile.clear()
                    "c" -> { w.setLength(0); art = a.von("t") ?: ""; stil = a.von("s")?.toIntOrNull() ?: 0; spalte = a.von("r")?.let { r -> r.takeWhile { it.isLetter() }.fold(0) { x, c -> x * 26 + (c.uppercaseChar() - 'A' + 1) } - 1 } ?: zeile.size }
                    "v", "t" -> an = true
                }
            }
            override fun endElement(u: String?, n: String, q: String?) {
                when (n) {
                    "v", "t" -> an = false
                    "c" -> {
                        val r = w.toString()
                        val t = when { r.isEmpty() -> ""; art == "s" -> texte.getOrNull(r.trim().toIntOrNull() ?: -1) ?: ""; art == "b" -> if (r == "1") "ja" else "nein"; art == "inlineStr" || art == "str" || art == "e" || art == "d" -> r; else -> zahl(r, stil in datum) }
                        while (zeile.size < spalte.coerceIn(0, 500)) zeile.add("")
                        zeile.add(t.replace(Regex("\\s+"), " ").trim())
                    }
                    "row" -> if (zeile.any { it.isNotEmpty() }) s.append(zeile.dropLastWhile { it.isEmpty() }.joinToString(" | ")).append('\n')
                }
            }
            override fun characters(c: CharArray, von: Int, l: Int) { if (an) w.append(c, von, l) }
        })
        return s.toString()
    }

    private fun zahl(r: String, datum: Boolean): String {
        val d = r.trim().toDoubleOrNull() ?: return r
        if (datum && d >= 1 && d < 2958466) {
            val tag = LocalDate.of(1899, 12, 30).plusDays(d.toLong())
            val min = Math.round((d - Math.floor(d)) * 1440).toInt()
            return "%02d.%02d.%d".format(tag.dayOfMonth, tag.monthValue, tag.year) + if (min in 1..1439) " %02d:%02d".format(min / 60, min % 60) else ""
        }
        if (d == Math.rint(d) && Math.abs(d) < 1e15) return d.toLong().toString()
        return java.math.BigDecimal(d).round(java.math.MathContext(12)).stripTrailingZeros().toPlainString().replace('.', ',')
    }

    // ---------- Text ----------
    /** null, wenn es kein Text ist */
    fun text(b: ByteArray): String? {
        if (b.size >= 2 && b[0] == 0xFF.toByte() && b[1] == 0xFE.toByte()) return String(b, 2, b.size - 2, Charsets.UTF_16LE)
        if (b.size >= 2 && b[0] == 0xFE.toByte() && b[1] == 0xFF.toByte()) return String(b, 2, b.size - 2, Charsets.UTF_16BE)
        if ((0 until minOf(b.size, 8192)).any { b[it] == 0.toByte() }) return null
        val ab = if (b.size >= 3 && b[0] == 0xEF.toByte() && b[1] == 0xBB.toByte() && b[2] == 0xBF.toByte()) 3 else 0
        val t = try { Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(b, ab, b.size - ab)).toString() } catch (e: CharacterCodingException) { String(b, Charset.forName("windows-1252")) }
        val steuer = t.take(4000).count { it < ' ' && it != '\n' && it != '\r' && it != '\t' }
        return if (steuer > t.length.coerceAtMost(4000) / 50) null else t.replace("\r\n", "\n").replace('\r', '\n')
    }

    fun html(t: String): String = t.replace(Regex("(?is)<(script|style|head)\\b.*?</\\1>"), " ").replace(Regex("(?i)<(br|/p|/div|/li|/tr|/h\\d)[^>]*>"), "\n").replace(Regex("(?i)</t[dh]>"), " | ").replace(Regex("(?s)<[^>]+>"), "")
        .replace("&nbsp;", " ").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace(Regex("&#(\\d+);")) { it.groupValues[1].toInt().let { n -> if (n in 1..0x10FFFF) String(Character.toChars(n)) else "" } }
        .replace("&auml;", "ä").replace("&ouml;", "ö").replace("&uuml;", "ü").replace("&Auml;", "Ä").replace("&Ouml;", "Ö").replace("&Uuml;", "Ü").replace("&szlig;", "ß").replace("&amp;", "&")
        .replace(Regex("[ \\t]+"), " ").replace(Regex(" *\n *"), "\n").replace(Regex("\n{3,}"), "\n\n").trim()
}
