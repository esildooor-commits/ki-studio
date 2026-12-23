package de.lukaschewitsch.kistudio;

import android.content.Context;
import android.util.Log;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.json.JSONObject;

/**
 * Liefert den Python-Teil an die Sandbox. Zusatzpakete (z. B. pandas) werden bei Bedarf einmal geladen,
 * aber nur Dateien aus der mitgelieferten Liste und nur mit passender Prüfsumme.
 */
final class Packages {
    private static final Map<String, String> OPEN = Map.of("Access-Control-Allow-Origin", "*", "Cache-Control", "no-store");
    private final Context ctx;
    final File dir;
    volatile boolean allowed = true;
    private Map<String, String> sums;

    Packages(Context c) { ctx = c; dir = new File(c.getFilesDir(), "pakete"); }

    WebResourceResponse serve(String name) {
        InputStream in = null;
        if (name.matches("[\\w.+-]{1,120}")) {
            try { in = ctx.getAssets().open("py/" + name); } catch (IOException ignored) { }
            if (in == null) try { in = extra(name); } catch (Exception e) { Log.w("KIStudio", "Paket " + name, e); }
        }
        if (in == null) return new WebResourceResponse("text/plain", "utf-8", 404, "Nicht gefunden", OPEN, new ByteArrayInputStream(new byte[0]));
        String m = name.endsWith(".mjs") ? "text/javascript" : name.endsWith(".wasm") ? "application/wasm" : name.endsWith(".json") ? "application/json" : name.endsWith(".py") ? "text/plain" : "application/octet-stream";
        return new WebResourceResponse(m, m.startsWith("text") ? "utf-8" : null, 200, "OK", OPEN, in);
    }

    private synchronized InputStream extra(String name) throws Exception {
        File f = new File(dir, name);
        if (f.isFile()) return new FileInputStream(f);
        if (!allowed) return null;
        if (sums == null) {
            Map<String, String> m = new HashMap<>();
            JSONObject p = new JSONObject(text("py/pyodide-lock.json")).getJSONObject("packages");
            for (Iterator<String> i = p.keys(); i.hasNext(); ) { JSONObject o = p.getJSONObject(i.next()); m.put(o.getString("file_name"), o.getString("sha256")); }
            sums = m;
        }
        String sum = sums.get(name);
        if (sum == null) return null;
        HttpURLConnection c = (HttpURLConnection) new URL(text("py/quelle.txt").trim() + name.replace("+", "%2B")).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(60000);
        File tmp = new File(ctx.getCacheDir(), "paket.neu");
        try {
            if (c.getResponseCode() != 200) throw new IOException("Fehler " + c.getResponseCode());
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            try (InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(tmp)) {
                byte[] b = new byte[65536];
                long s = 0;
                for (int n; (n = in.read(b)) > 0; ) { s += n; if (s > 80_000_000) throw new IOException("zu groß"); d.update(b, 0, n); o.write(b, 0, n); }
            }
            StringBuilder h = new StringBuilder();
            for (byte x : d.digest()) h.append(String.format("%02x", x));
            if (!h.toString().equals(sum)) throw new IOException("Prüfsumme falsch");
            dir.mkdirs();
            if (!tmp.renameTo(f)) throw new IOException("Speichern fehlgeschlagen");
            return new FileInputStream(f);
        } finally { c.disconnect(); tmp.delete(); }
    }

    private String text(String asset) throws IOException {
        try (InputStream in = ctx.getAssets().open(asset)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            return o.toString(StandardCharsets.UTF_8.name());
        }
    }
}
