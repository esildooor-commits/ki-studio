package de.lukaschewitsch.kistudio;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.webkit.MimeTypeMap;
import androidx.core.content.FileProvider;
import java.io.*;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Arbeitsordner für Chats und Projekte. root = "app:NAME" (im geschützten Speicher der App)
 * oder "tree:URI" (ein Ordner, den der Nutzer selbst ausgewählt hat). Mehr als das sieht die App nicht.
 */
final class Files {
    static final String ALT = "Alt"; // vorherige Fassungen überschriebener Dateien
    private static final int MAX_FILES = 500, MAX_READ = 40_000_000;
    private final Context ctx;
    private final ContentResolver cr;

    Files(Context c) { ctx = c; cr = c.getContentResolver(); }

    private static final class Item { String path; long size, ts; }

    // ---------- Pfade ----------
    static List<String> parts(String path) throws IOException {
        List<String> out = new ArrayList<>();
        for (String p : path.replace('\\', '/').split("/")) {
            p = p.trim();
            if (p.isEmpty() || p.equals(".")) continue;
            if (p.equals("..")) throw new IOException("Ungültiger Dateiname");
            out.add(p.replaceAll("[\\x00-\\x1f:*?\"<>|]", "_"));
        }
        if (out.isEmpty() || out.size() > 6) throw new IOException("Ungültiger Dateiname");
        return out;
    }

    File appDir(String root) throws IOException {
        String n = root.substring(4);
        if (!n.matches("[\\w-]{1,60}")) throw new IOException("Ungültiger Ordner");
        return new File(new File(ctx.getFilesDir(), "arbeit"), n);
    }

    private static boolean app(String root) { return root.startsWith("app:"); }
    private static Uri tree(String root) throws IOException {
        if (!root.startsWith("tree:content://")) throw new IOException("Ungültiger Ordner");
        return Uri.parse(root.substring(5));
    }

    static String mime(String name) {
        int i = name.lastIndexOf('.');
        String m = i < 0 ? null : MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(i + 1).toLowerCase(Locale.ROOT));
        return m == null ? "application/octet-stream" : m;
    }

    // ---------- Vom Nutzer gewählter Ordner ----------
    /** Kinder eines Ordners: Name → {Dokument-ID, Typ, Größe, Zeit} */
    private Map<String, String[]> kids(Uri tree, String doc) throws IOException {
        Map<String, String[]> m = new LinkedHashMap<>();
        try (Cursor c = cr.query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, doc),
                new String[]{Document.COLUMN_DISPLAY_NAME, Document.COLUMN_DOCUMENT_ID, Document.COLUMN_MIME_TYPE, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED}, null, null, null)) {
            if (c == null) throw new IOException("Kein Zugriff auf den Projektordner");
            while (c.moveToNext()) if (c.getString(0) != null) m.put(c.getString(0), new String[]{c.getString(1), c.getString(2), String.valueOf(c.getLong(3)), String.valueOf(c.getLong(4))});
        } catch (SecurityException | IllegalArgumentException e) {
            throw new IOException("Kein Zugriff auf den Projektordner. Bitte im Projekt neu auswählen.");
        }
        return m;
    }

    private Uri find(String root, String path, boolean create) throws IOException {
        Uri t = tree(root);
        String doc = DocumentsContract.getTreeDocumentId(t);
        List<String> ps = parts(path);
        for (int i = 0; i < ps.size(); i++) {
            String n = ps.get(i);
            boolean last = i == ps.size() - 1;
            String[] k = kids(t, doc).get(n);
            if (k == null) {
                if (!create) return null;
                Uri parent = DocumentsContract.buildDocumentUriUsingTree(t, doc);
                Uri u = DocumentsContract.createDocument(cr, parent, last ? mime(n) : Document.MIME_TYPE_DIR, n);
                if (u == null) throw new IOException("Datei konnte nicht angelegt werden");
                String got = name(u);
                if (last && got != null && !got.equals(n)) { Uri r = DocumentsContract.renameDocument(cr, u, n); if (r != null) u = r; }
                doc = DocumentsContract.getDocumentId(u);
            } else {
                if (last == Document.MIME_TYPE_DIR.equals(k[1])) throw new IOException("„" + n + "“ gibt es schon als " + (last ? "Ordner" : "Datei"));
                doc = k[0];
            }
        }
        return DocumentsContract.buildDocumentUriUsingTree(t, doc);
    }

    String name(Uri u) {
        try (Cursor c = cr.query(u, new String[]{Document.COLUMN_DISPLAY_NAME}, null, null, null)) { return c != null && c.moveToFirst() ? c.getString(0) : null; }
        catch (RuntimeException e) { return null; }
    }

    // ---------- Gemeinsam ----------
    private void walk(File d, String pre, List<Item> out) {
        File[] l = d.listFiles();
        if (l == null) return;
        for (File f : l) {
            if (out.size() >= MAX_FILES) return;
            if (f.isDirectory()) { if (pre.length() > 0 || !f.getName().equals(ALT)) walk(f, pre + f.getName() + "/", out); }
            else { Item i = new Item(); i.path = pre + f.getName(); i.size = f.length(); i.ts = f.lastModified(); out.add(i); }
        }
    }

    private void walk(Uri t, String doc, String pre, int depth, List<Item> out) throws IOException {
        for (Map.Entry<String, String[]> e : kids(t, doc).entrySet()) {
            if (out.size() >= MAX_FILES) return;
            String n = e.getKey(), v[] = e.getValue();
            if (n.startsWith(".")) continue;
            if (Document.MIME_TYPE_DIR.equals(v[1])) { if (depth < 3 && (depth > 0 || !n.equals(ALT))) walk(t, v[0], pre + n + "/", depth + 1, out); }
            else { Item i = new Item(); i.path = pre + n; i.size = Long.parseLong(v[2]); i.ts = Long.parseLong(v[3]); out.add(i); }
        }
    }

    private List<Item> items(String root) throws IOException {
        List<Item> l = new ArrayList<>();
        if (app(root)) walk(appDir(root), "", l);
        else { Uri t = tree(root); walk(t, DocumentsContract.getTreeDocumentId(t), "", 0, l); }
        l.sort((a, b) -> a.path.compareToIgnoreCase(b.path));
        return l;
    }

    JSONArray list(String root) throws IOException, JSONException {
        JSONArray a = new JSONArray();
        for (Item i : items(root)) a.put(new JSONObject().put("path", i.path).put("size", i.size).put("ts", i.ts));
        return a;
    }

    private File file(String root, String path) throws IOException {
        File d = appDir(root), f = new File(d, String.join("/", parts(path)));
        if (!f.getCanonicalPath().startsWith(d.getCanonicalPath() + File.separator)) throw new IOException("Ungültiger Dateiname");
        return f;
    }

    boolean exists(String root, String path) throws IOException { return app(root) ? file(root, path).isFile() : find(root, path, false) != null; }

    /** Adresse zum Öffnen und Teilen in anderen Apps */
    Uri uri(String root, String path) throws IOException {
        if (!exists(root, path)) throw new FileNotFoundException("Datei nicht gefunden: " + path);
        return app(root) ? FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fotos", file(root, path)) : find(root, path, false);
    }

    InputStream in(String root, String path) throws IOException {
        if (!exists(root, path)) throw new FileNotFoundException("Datei nicht gefunden: " + path);
        return app(root) ? new FileInputStream(file(root, path)) : cr.openInputStream(find(root, path, false));
    }

    byte[] read(String root, String path) throws IOException {
        try (InputStream i = in(root, path)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[65536];
            for (int n; (n = i.read(b)) > 0; ) { o.write(b, 0, n); if (o.size() > MAX_READ) throw new IOException("Datei ist größer als 40 MB"); }
            return o.toByteArray();
        }
    }

    /** Schreibt eine Datei. Eine vorhandene Fassung wird vorher in den Unterordner „Alt“ kopiert. */
    void write(String root, String path, byte[] data, boolean keep) throws IOException {
        path = String.join("/", parts(path));
        if (keep && exists(root, path)) {
            byte[] old = read(root, path);
            if (Arrays.equals(old, data)) return;
            int s = path.lastIndexOf('/'), d = path.lastIndexOf('.');
            String t = new SimpleDateFormat(" (yyyy-MM-dd HH-mm-ss)", Locale.ROOT).format(new Date()), n = path.substring(s + 1);
            int k = d > s ? d - s - 1 : n.length();
            put(root, ALT + "/" + n.substring(0, k) + t + n.substring(k), old);
        }
        put(root, path, data);
    }

    private void put(String root, String path, byte[] data) throws IOException {
        if (app(root)) {
            File f = file(root, path), tmp = new File(f.getPath() + ".neu");
            f.getParentFile().mkdirs();
            try (OutputStream o = new FileOutputStream(tmp)) { o.write(data); }
            if (!tmp.renameTo(f)) throw new IOException("Speichern fehlgeschlagen");
        } else try (OutputStream o = cr.openOutputStream(find(root, path, true), "wt")) { o.write(data); }
    }

    /** Fügt eine Datei hinzu, ohne etwas zu überschreiben. Liefert den tatsächlichen Namen. */
    String add(String root, String path, byte[] data) throws IOException {
        path = String.join("/", parts(path));
        int d = path.lastIndexOf('.');
        String a = d > path.lastIndexOf('/') ? path.substring(0, d) : path, b = path.substring(a.length());
        for (int i = 1; i < 200; i++) {
            String p = i == 1 ? path : a + " (" + i + ")" + b;
            if (!exists(root, p)) { put(root, p, data); return p; }
            if (Arrays.equals(read(root, p), data)) return p;
        }
        throw new IOException("Zu viele gleichnamige Dateien");
    }

    void delete(String root, String path) throws IOException {
        if (app(root)) { if (!file(root, path).delete()) throw new IOException("Löschen fehlgeschlagen"); }
        else { Uri u = find(root, path, false); if (u == null || !DocumentsContract.deleteDocument(cr, u)) throw new IOException("Löschen fehlgeschlagen"); }
    }

    int copyAll(String from, String to) throws IOException {
        int n = 0;
        for (Item i : items(from)) { add(to, i.path, read(from, i.path)); n++; }
        return n;
    }

    /** Löscht nur Ordner im App-Speicher, nie den vom Nutzer gewählten Ordner */
    void wipe(String root) throws IOException {
        if (root.equals("app:*")) { rm(new File(ctx.getFilesDir(), "arbeit")); return; }
        if (!app(root)) throw new IOException("Nur App-Speicher");
        rm(appDir(root));
    }

    static void rm(File f) {
        File[] l = f.listFiles();
        if (l != null) for (File x : l) rm(x);
        f.delete();
    }

    static long size(File f) {
        File[] l = f.listFiles();
        if (l == null) return f.length();
        long s = 0;
        for (File x : l) s += size(x);
        return s;
    }
}
