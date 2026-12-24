package de.lukaschewitsch.kilokal

import android.content.Context
import java.io.File

/** Wo Modelle und die Zwischenspeicher der Rechenwerke liegen: nur im geschützten Speicher der App. */
object Ablage {
    fun modelle(c: Context) = File(c.filesDir, "modelle").apply { mkdirs() }
    fun cache(c: Context, datei: String) = File(File(c.filesDir, "zwischen"), File(datei).nameWithoutExtension)
    /** Jedes Rechenwerk braucht eigene Dateien, der Grafikchip sogar je Kontextfenster */
    fun cacheTeil(c: Context, datei: String, gpu: Boolean, kontext: Int?) = File(cache(c, datei), if (gpu) "gpu-${kontext ?: 0}" else "cpu")
    fun groesse(f: File): Long = f.listFiles()?.sumOf { groesse(it) } ?: f.length()
    fun weg(f: File) { f.listFiles()?.forEach { weg(it) }; f.delete() }
}
