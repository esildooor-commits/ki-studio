package de.lukaschewitsch.kistudio;

import android.app.Activity;
import android.app.NotificationManager;
import android.app.UiModeManager;
import android.content.*;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final String TAG = "KIStudio", ORIGIN = "https://" + WebViewAssetLoader.DEFAULT_DOMAIN;
    private static final int PICK = 1, SAVE = 2, LISTEN = 3, FOLDER = 4;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final Map<Integer, Net.Call> calls = new ConcurrentHashMap<>();
    private Net net;
    private Files files;
    private Packages packages;
    private int folderFor = -1;
    private Vault vault;
    private FrameLayout root;
    private WebView web;
    private JavaScriptReplyProxy page;
    private boolean ready, visible;
    private ValueCallback<Uri[]> picking;
    private Uri photo;
    private JSONObject saving;
    private Intent shared;
    private TextToSpeech tts;
    private boolean ttsReady;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        BusyService.channels(this);
        vault = new Vault(getSharedPreferences("tresor", MODE_PRIVATE));
        files = new Files(this);
        packages = new Packages(this);
        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, in) -> {
                android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
        }
        // Das Farbschema muss vor dem ersten Bild feststehen, sonst blitzt der Start im Dunkelmodus weiß
        String schema = getPreferences(MODE_PRIVATE).getString("farbschema", "auto");
        boolean night = night(getResources().getConfiguration()), dark = "dark".equals(schema) || (!"light".equals(schema) && night);
        theme(dark ? "#1b1c1e" : "#ffffff", dark);

        WebSettings s = web.getSettings();
        net = new Net(s.getUserAgentString());
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false); // läuft im Hintergrund weiter
        if (BuildConfig.PRUEFUNG) WebView.setWebContentsDebuggingEnabled(true);
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            Toast.makeText(this, "Bitte „Android System WebView“ im Play Store aktualisieren", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        // Nur die eigene Seite bekommt die Verbindung, nicht die Sandbox-Rahmen mit KI-Code
        WebViewCompat.addWebMessageListener(web, "KIPort", Set.of(ORIGIN), (v, m, from, main, reply) -> {
            if (!main || !ORIGIN.equals(from.toString())) return;
            page = reply;
            try { handle(new JSONObject(m.getData())); } catch (Exception e) { Log.w(TAG, "Nachricht", e); }
        });
        WebViewAssetLoader assets = new WebViewAssetLoader.Builder().addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (WebViewAssetLoader.DEFAULT_DOMAIN.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/py/")) return packages.serve(u.getPath().substring(4));
                return assets.shouldInterceptRequest(u);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!r.isForMainFrame()) return false;
                if (u.toString().startsWith(ORIGIN + "/index.html")) return false;
                if (r.hasGesture() && ("https".equals(u.getScheme()) || "http".equals(u.getScheme()) || "mailto".equals(u.getScheme()))) launch(new Intent(Intent.ACTION_VIEW, u));
                return true;
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                Log.w(TAG, "Anzeigeprozess beendet");
                stopAll();
                root.removeView(v);
                v.destroy();
                web = null;
                page = null;
                ready = false;
                if (!isFinishing()) recreate();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) { return pick(cb, p); }
        });
        shared = state == null ? getIntent() : null;
        web.loadUrl(ORIGIN + "/index.html?dark=" + (dark ? 1 : 0) + "&night=" + (night ? 1 : 0));
    }

    private static boolean night(Configuration c) { return (c.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES; }

    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        JSONObject o = new JSONObject();
        put(o, "t", "night"); put(o, "v", night(c));
        send(o);
    }

    /** Merkt sich das Farbschema für den nächsten Start. Ab Android 12 bekommt es auch das System, damit schon das Startbild passt. */
    private void keepTheme(String t) {
        SharedPreferences p = getPreferences(MODE_PRIVATE);
        if (t.equals(p.getString("farbschema", null))) return;
        p.edit().putString("farbschema", t).apply();
        if (Build.VERSION.SDK_INT >= 31) try {
            getSystemService(UiModeManager.class).setApplicationNightMode("dark".equals(t) ? UiModeManager.MODE_NIGHT_YES : "light".equals(t) ? UiModeManager.MODE_NIGHT_NO : UiModeManager.MODE_NIGHT_AUTO);
        } catch (RuntimeException e) { Log.w(TAG, "Farbschema", e); }
    }

    // ---------- Nachrichten von der Oberfläche ----------
    private void handle(JSONObject m) throws JSONException {
        switch (m.getString("t")) {
            case "req": request(m); break;
            case "abort": { Net.Call c = calls.remove(m.getInt("i")); if (c != null) c.cancel(); break; }
            case "load": // Neustart der Seite: alte Anfragen verwerfen, Schlüssel liefern
                stopAll();
                io.execute(() -> {
                    JSONObject o = new JSONObject();
                    try { o.put("t", "loaded").put("version", BuildConfig.VERSION_NAME); o.put("v", vault.get()); }
                    catch (Exception e) { Log.w(TAG, "Tresor", e); put(o, "bad", true); }
                    send(o);
                });
                break;
            case "keys": {
                int i = m.getInt("i"); String v = m.getString("v");
                io.execute(() -> {
                    JSONObject o = new JSONObject();
                    put(o, "t", "saved"); put(o, "i", i);
                    try { vault.put(v); } catch (Exception e) { Log.w(TAG, "Tresor", e); put(o, "x", "Schlüssel konnten nicht sicher gespeichert werden"); }
                    send(o);
                });
                break;
            }
            case "ready": ready = true; deliver(); break;
            case "theme": theme(m.getString("bg"), m.getBoolean("dark")); keepTheme(m.optString("theme", "auto")); break;
            case "copy": getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("KI-Studio", m.getString("v"))); break;
            case "save": save(m); break;
            case "busy": busy(m.getInt("n")); break;
            case "done": if (!visible) getSystemService(NotificationManager.class).notify(2, BusyService.note(this, BusyService.DONE, m.getString("v"))); break;
            case "call": call(m); break;
            case "listen": listen(); break;
            case "speak": speak(m.getString("v")); break;
            case "hush": if (tts != null) tts.stop(); break;
            default: break;
        }
    }

    // ---------- Arbeitsordner ----------
    private void call(JSONObject m) throws JSONException {
        int i = m.getInt("i");
        String op = m.getString("op");
        if (op.equals("folder")) { folder(i); return; }
        io.execute(() -> {
            JSONObject o = new JSONObject();
            put(o, "t", "ret"); put(o, "i", i);
            try { put(o, "v", work(op, m)); }
            catch (Exception | OutOfMemoryError e) { Log.w(TAG, op, e); put(o, "x", Net.text(e)); }
            send(o);
        });
    }

    private Object work(String op, JSONObject m) throws Exception {
        String r = m.optString("root"), p = m.optString("path");
        switch (op) {
            case "list": return files.list(r);
            case "read": return Base64.encodeToString(files.read(r, p), Base64.NO_WRAP);
            case "write": files.write(r, p, Base64.decode(m.getString("d"), Base64.NO_WRAP), true); return true;
            case "add": return files.add(r, p, Base64.decode(m.getString("d"), Base64.NO_WRAP));
            case "delete": files.delete(r, p); return true;
            case "copyAll": return files.copyAll(r, m.getString("to"));
            case "wipe": files.wipe(r); return true;
            case "open": case "share": {
                Uri u = files.uri(r, p);
                boolean open = op.equals("open");
                Intent x = open ? new Intent(Intent.ACTION_VIEW).setDataAndType(u, Files.mime(p)) : new Intent(Intent.ACTION_SEND).setType(Files.mime(p)).putExtra(Intent.EXTRA_STREAM, u);
                x.setClipData(ClipData.newRawUri("", u));
                x.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | (open ? Intent.FLAG_GRANT_WRITE_URI_PERMISSION : 0));
                ui.post(() -> { try { startActivity(open ? x : Intent.createChooser(x, null)); } catch (ActivityNotFoundException e) { toast("Keine App für diesen Dateityp gefunden"); } });
                return true;
            }
            case "saveAs": {
                String n = p.substring(p.lastIndexOf('/') + 1);
                JSONObject s = new JSONObject().put("root", r).put("path", p).put("name", n).put("mime", Files.mime(n));
                ui.post(() -> { try { save(s); } catch (JSONException e) { Log.w(TAG, "saveAs", e); } });
                return true;
            }
            case "packages": packages.allowed = m.getBoolean("on"); return true;
            case "clearPackages": Files.rm(packages.dir); return true;
            case "usage": return new JSONObject().put("files", Files.size(new File(getFilesDir(), "arbeit"))).put("packages", Files.size(packages.dir));
            default: throw new IOException("Unbekannt: " + op);
        }
    }

    private void folder(int i) {
        reply(folderFor, null);
        folderFor = i;
        try {
            startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                    .putExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri.parse("content://com.android.externalstorage.documents/document/primary%3ADocuments")), FOLDER);
        } catch (ActivityNotFoundException e) { toast("Keine Ordnerauswahl gefunden"); reply(i, null); folderFor = -1; }
    }

    private void reply(int i, JSONObject v) {
        if (i < 0) return;
        JSONObject o = new JSONObject();
        put(o, "t", "ret"); put(o, "i", i); put(o, "v", v == null ? JSONObject.NULL : v);
        send(o);
    }

    private static void put(JSONObject o, String k, Object v) { try { o.put(k, v); } catch (JSONException ignored) { } }

    private void send(JSONObject o) { String s = o.toString(); ui.post(() -> { if (page != null && web != null) page.postMessage(s); }); }

    private void request(JSONObject m) throws JSONException {
        int i = m.getInt("i");
        Net.Request r = new Net.Request();
        r.url = m.getString("url");
        r.method = m.optString("method", "GET").toUpperCase(Locale.ROOT);
        r.web = m.optBoolean("web");
        JSONObject h = m.optJSONObject("h");
        if (h != null) for (Iterator<String> it = h.keys(); it.hasNext(); ) { String k = it.next(); r.headers.put(k, h.getString(k)); }
        if (m.has("body")) r.body = m.getString("body").getBytes(StandardCharsets.UTF_8);
        calls.put(i, net.start(r, new Net.Sink() {
            private boolean live() { return calls.containsKey(i); }
            @Override public void head(int status, Map<String, String> headers) {
                JSONObject o = new JSONObject();
                put(o, "t", "head"); put(o, "i", i); put(o, "s", status); put(o, "h", new JSONObject(headers));
                send(o);
            }
            @Override public void data(byte[] b, int n) { JSONObject o = new JSONObject(); put(o, "t", "data"); put(o, "i", i); put(o, "d", Base64.encodeToString(b, 0, n, Base64.NO_WRAP)); send(o); }
            @Override public void end() { calls.remove(i); JSONObject o = new JSONObject(); put(o, "t", "end"); put(o, "i", i); send(o); }
            @Override public void error(String x) { calls.remove(i); JSONObject o = new JSONObject(); put(o, "t", "fail"); put(o, "i", i); put(o, "x", x); send(o); }
        }));
    }

    private void stopAll() { for (Net.Call c : calls.values()) c.cancel(); calls.clear(); busy(0); }

    private void busy(int n) {
        try {
            if (n > 0) {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != 0 && !getPreferences(MODE_PRIVATE).getBoolean("gefragt", false)) {
                    getPreferences(MODE_PRIVATE).edit().putBoolean("gefragt", true).apply();
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 9);
                }
                if (visible) startForegroundService(new Intent(this, BusyService.class));
            } else stopService(new Intent(this, BusyService.class));
        } catch (RuntimeException e) { Log.w(TAG, "Hintergrunddienst", e); }
    }

    private void theme(String color, boolean dark) {
        int c = Color.parseColor(color);
        getWindow().setBackgroundDrawable(new ColorDrawable(c));
        root.setBackgroundColor(c);
        if (web != null) web.setBackgroundColor(c);
        if (Build.VERSION.SDK_INT >= 30) {
            int f = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController w = getWindow().getDecorView().getWindowInsetsController();
            if (w != null) w.setSystemBarsAppearance(dark ? 0 : f, f);
        } else {
            getWindow().setStatusBarColor(c);
            getWindow().setNavigationBarColor(c);
            root.setSystemUiVisibility(dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
    }

    // ---------- Dateien ----------
    private boolean pick(ValueCallback<Uri[]> cb, WebChromeClient.FileChooserParams p) {
        if (picking != null) picking.onReceiveValue(null);
        picking = cb;
        photo = null;
        boolean img = false;
        String[] acc = p.getAcceptTypes();
        for (String a : acc) if (a.startsWith("image/")) img = true;
        // Genau ein Dateityp gewünscht: gleich die passende Auswahl zeigen, zum Beispiel die Galerie
        boolean one = acc.length == 1 && acc[0].matches("(image|audio|video)/\\*|application/pdf");
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(one ? acc[0] : "*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
        Intent all = Intent.createChooser(i, img ? "Datei wählen oder fotografieren" : "Datei wählen");
        if (img) try {
            File d = new File(getCacheDir(), "fotos");
            d.mkdirs();
            File[] old = d.listFiles();
            if (old != null) for (File f : old) f.delete();
            photo = FileProvider.getUriForFile(this, getPackageName() + ".fotos", new File(d, "Foto-" + System.currentTimeMillis() + ".jpg"));
            Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, photo)
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            cam.setClipData(ClipData.newRawUri("", photo));
            all.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
        } catch (RuntimeException e) { photo = null; }
        try { startActivityForResult(all, PICK); return true; }
        catch (ActivityNotFoundException e) { picking = null; return false; }
    }

    private void save(JSONObject m) throws JSONException {
        saving = m;
        try {
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(m.getString("mime")).putExtra(Intent.EXTRA_TITLE, m.getString("name")), SAVE);
        } catch (ActivityNotFoundException e) { saving = null; toast("Keine App zum Speichern gefunden"); }
    }

    @Override protected void onActivityResult(int what, int result, Intent d) {
        super.onActivityResult(what, result, d);
        if (what == PICK && picking != null) {
            Uri[] out = null;
            if (result == RESULT_OK) {
                if (d != null && d.getClipData() != null && d.getClipData().getItemCount() > 0) {
                    out = new Uri[d.getClipData().getItemCount()];
                    for (int i = 0; i < out.length; i++) out[i] = d.getClipData().getItemAt(i).getUri();
                } else if (d != null && d.getData() != null) out = new Uri[]{d.getData()};
                else if (photo != null) out = new Uri[]{photo};
            }
            picking.onReceiveValue(out);
            picking = null;
        } else if (what == SAVE && saving != null) {
            JSONObject m = saving;
            saving = null;
            if (result != RESULT_OK || d == null || d.getData() == null) return;
            Uri to = d.getData();
            io.execute(() -> {
                try (OutputStream o = getContentResolver().openOutputStream(to, "wt")) { o.write(m.has("root") ? files.read(m.getString("root"), m.getString("path")) : m.getString("v").getBytes(StandardCharsets.UTF_8)); toast("Gespeichert"); }
                catch (Exception e) { Log.w(TAG, "Speichern", e); toast("Speichern fehlgeschlagen"); }
            });
        } else if (what == FOLDER) {
            JSONObject v = null;
            if (result == RESULT_OK && d != null && d.getData() != null) {
                Uri t = d.getData();
                getContentResolver().takePersistableUriPermission(t, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                String n = files.name(DocumentsContract.buildDocumentUriUsingTree(t, DocumentsContract.getTreeDocumentId(t)));
                v = new JSONObject();
                put(v, "root", "tree:" + t); put(v, "name", n == null ? "Ordner" : n);
            }
            reply(folderFor, v);
            folderFor = -1;
        } else if (what == LISTEN) {
            ArrayList<String> r = d == null ? null : d.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (result == RESULT_OK && r != null && !r.isEmpty()) { JSONObject o = new JSONObject(); put(o, "t", "heard"); put(o, "v", r.get(0)); send(o); }
        }
    }

    // ---------- Teilen aus anderen Apps ----------
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); shared = i; deliver(); }

    private void deliver() {
        Intent i = shared;
        if (!ready || i == null) return;
        shared = null;
        String act = i.getAction();
        if (!Intent.ACTION_SEND.equals(act) && !Intent.ACTION_SEND_MULTIPLE.equals(act)) return;
        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(act)) { Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM); if (u != null) uris.add(u); }
        else { ArrayList<Uri> l = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (l != null) uris.addAll(l); }
        CharSequence text = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
        io.execute(() -> {
            JSONObject o = new JSONObject();
            JSONArray got = new JSONArray();
            for (Uri u : uris.subList(0, Math.min(6, uris.size()))) {
                // Nur Inhalte anderer Apps annehmen, nie Pfade auf eigene Dateien
                if (!"content".equals(u.getScheme()) || (getPackageName() + ".fotos").equals(u.getAuthority())) continue;
                try (InputStream in = getContentResolver().openInputStream(u)) {
                    ByteArrayOutputStream b = new ByteArrayOutputStream();
                    byte[] buf = new byte[65536];
                    for (int n; (n = in.read(buf)) > 0; ) { b.write(buf, 0, n); if (b.size() > 20_000_000) throw new IOException("zu groß"); }
                    String name = "Datei";
                    try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0); }
                    got.put(new JSONObject().put("name", name).put("mime", String.valueOf(getContentResolver().getType(u))).put("d", Base64.encodeToString(b.toByteArray(), Base64.NO_WRAP)));
                } catch (Exception | OutOfMemoryError e) { Log.w(TAG, "Teilen", e); toast("Eine Datei konnte nicht übernommen werden (höchstens 20 MB)"); }
            }
            put(o, "t", "share"); put(o, "text", text == null ? "" : text.toString()); put(o, "files", got);
            send(o);
        });
    }

    // ---------- Sprache ----------
    private void listen() {
        try {
            startActivityForResult(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE"), LISTEN);
        } catch (ActivityNotFoundException e) { toast("Keine Spracheingabe gefunden. Installiere die Google-App oder nutze das Mikrofon der Tastatur."); }
    }

    private void speak(String text) {
        if (tts == null) {
            tts = new TextToSpeech(this, st -> {
                ttsReady = st == TextToSpeech.SUCCESS;
                if (ttsReady) {
                    tts.setLanguage(Locale.GERMAN);
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override public void onStart(String id) { }
                        @Override public void onError(String id) { silent(); }
                        @Override public void onDone(String id) { if ("ende".equals(id)) silent(); }
                        @Override public void onStop(String id, boolean x) { silent(); }
                        private void silent() { JSONObject o = new JSONObject(); put(o, "t", "silent"); send(o); }
                    });
                    say(text);
                } else { tts = null; toast("Vorlesen ist auf diesem Gerät nicht verfügbar"); JSONObject o = new JSONObject(); put(o, "t", "silent"); send(o); }
            });
        } else if (ttsReady) say(text);
    }

    private void say(String t) {
        tts.stop();
        for (int a = 0; a < t.length(); ) {
            int e = Math.min(t.length(), a + 3000);
            if (e < t.length()) { int p = Math.max(t.lastIndexOf(". ", e), t.lastIndexOf('\n', e)); if (p > a) e = p + 1; }
            tts.speak(t.substring(a, e), TextToSpeech.QUEUE_ADD, null, e >= t.length() ? "ende" : "teil");
            a = e;
        }
    }

    // ---------- Sonstiges ----------
    private void launch(Intent i) { try { startActivity(i); } catch (ActivityNotFoundException e) { toast("Keine passende App gefunden"); } }
    private void toast(String t) { ui.post(() -> Toast.makeText(this, t, Toast.LENGTH_LONG).show()); }

    @Override protected void onStart() { super.onStart(); visible = true; getSystemService(NotificationManager.class).cancel(2); }
    @Override protected void onStop() { visible = false; super.onStop(); }

    @Override public void onBackPressed() {
        if (!ready || web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("window.KIBack?KIBack():false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    @Override protected void onDestroy() {
        stopAll();
        if (net != null) net.close();
        io.shutdown();
        if (tts != null) tts.shutdown();
        if (web != null) { WebView w = web; web = null; page = null; root.removeView(w); w.destroy(); }
        super.onDestroy();
    }
}
