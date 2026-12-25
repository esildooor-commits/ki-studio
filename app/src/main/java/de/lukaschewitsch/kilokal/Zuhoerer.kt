package de.lukaschewitsch.kilokal

/**
 * Zerlegt einen Tonstrom (16 kHz, Mono) an Sprechpausen in Stücke von höchstens etwa 20 Sekunden und lässt sie erkennen.
 * Längere Stücke am Block machen die Spracherkennung schlechter, zu kurze zerreißen Sätze.
 * Ohne Android-Teile, damit sich das auch auf dem Rechner prüfen lässt.
 */
class Zuhoerer(
    private val pause: Double,
    private val sprachanteil: (FloatArray) -> Float,
    private val erkennen: (FloatArray) -> String,
    private val satz: (text: String, von: Double, bis: Double) -> Unit,
) {
    private var laut = false
    private var aktiv = false
    private var pos = 0L // gelesene Werte
    private var zuletzt = 0L // hier wurde zuletzt gesprochen
    private var beginn = 0L // Anfang des Stücks
    private var puffer = FloatArray(RATE * 12); private var voll = 0
    private val vorlauf = ArrayDeque<FloatArray>()
    private var schnitt = 0 // letzte kleine Pause im Stück, hier darf getrennt werden
    private var leise = 0; private var leiseWert = 1f // sonst an der Stelle mit dem geringsten Sprachanteil
    private var spitze = 0f
    private var gezeigt = 0; private var letzterText = ""
    /** So lange hat die letzte Erkennung gedauert, in Sekunden */
    var dauer = 0.0; private set

    fun block(x: FloatArray) {
        pos += x.size
        // Leise Aufnahmen anheben, sonst überhört die Pausenerkennung ganze Sätze
        var m = 0f; for (v in x) { val a = if (v < 0) -v else v; if (a > m) m = a }
        spitze = maxOf(m, spitze * 0.9985f)
        val k = if (spitze in 0.002f..0.3f) minOf(30f, 0.5f / spitze) else 1f
        val p = sprachanteil(if (k == 1f) x else FloatArray(x.size) { (x[it] * k).coerceIn(-1f, 1f) })
        laut = if (laut) p > 0.35f else p > 0.5f
        if (!aktiv) {
            if (laut) { aktiv = true; voll = 0; schnitt = 0; leiseWert = 1f; gezeigt = 0; letzterText = ""; beginn = pos - x.size - vorlauf.sumOf { it.size }; vorlauf.forEach { dazu(it) }; vorlauf.clear() }
            else { vorlauf.addLast(x); if (vorlauf.size > 12) vorlauf.removeFirst(); return }
        }
        dazu(x)
        if (laut) zuletzt = pos
        val still = (pos - zuletzt).toInt()
        if (still >= RATE / 4 && voll > RATE * 4) schnitt = voll - still / 2
        if (voll > RATE * 14 && p <= leiseWert) { leiseWert = p; leise = voll - x.size / 2 }
        if (still >= pause * RATE) { fertig(voll - still + minOf(still, RATE * 3 / 10)); aktiv = false }
        else if (voll >= RATE * 20 && schnitt > 0) trennen(schnitt)
        else if (voll >= RATE * 26) trennen(if (leise > 0) leise else voll)
    }

    private fun dazu(x: FloatArray) { if (voll + x.size > puffer.size) puffer = puffer.copyOf(puffer.size * 2); x.copyInto(puffer, voll); voll += x.size }

    private fun trennen(n: Int) {
        fertig(n)
        puffer.copyInto(puffer, 0, n, voll); voll -= n; beginn += n; schnitt = 0; leise = 0; leiseWert = 1f; gezeigt = 0; letzterText = ""
    }

    private fun fertig(n: Int) {
        val l = n.coerceIn(0, voll); if (l < RATE / 5) return
        val t = hoeren(l); if (t.isNotBlank()) satz(t, beginn / RATE.toDouble(), (beginn + l) / RATE.toDouble())
    }

    private fun hoeren(n: Int): String {
        var m = 0f; for (i in 0 until n) { val a = if (puffer[i] < 0) -puffer[i] else puffer[i]; if (a > m) m = a }
        val k = if (m in 0.0005f..0.2f) 0.5f / m else 1f
        val t0 = System.nanoTime()
        return erkennen(FloatArray(n) { puffer[it] * k }).trim().also { dauer = (System.nanoTime() - t0) / 1e9 }
    }

    /** Was bis jetzt gesprochen wurde, obwohl der Satz noch läuft. Null, wenn es sich noch nicht lohnt. */
    fun vorlaeufig(): String? {
        if (!aktiv || voll - gezeigt < RATE * maxOf(0.6, dauer * 1.5)) return null
        gezeigt = voll
        return hoeren(voll).takeIf { it != letzterText }?.also { letzterText = it }
    }

    fun ende() { if (aktiv) fertig(voll); aktiv = false; voll = 0 }

    companion object { const val RATE = 16000; const val BLOCK = 512 }
}

/** Sammelt erkannte Stücke zu lesbaren Absätzen mit Zeitangabe */
class Abschrift {
    private val b = StringBuilder(); private var absatz = -1.0; private var letztes = 0.0
    fun dazu(t: String, von: Double, bis: Double) {
        val neu = absatz < 0 || von - letztes > 2.5 || bis - absatz > 60 || (von - absatz > 30 && b.last() in ".?!")
        if (neu) { if (b.isNotEmpty()) b.append("\n\n"); b.append('[').append(zeit(von)).append("] "); absatz = von } else b.append(' ')
        b.append(t); letztes = bis
    }
    override fun toString() = b.toString()
    companion object { fun zeit(s: Double): String { val n = s.toInt(); return if (n >= 3600) "%d:%02d:%02d".format(n / 3600, n / 60 % 60, n % 60) else "%d:%02d".format(n / 60, n % 60) } }
}
