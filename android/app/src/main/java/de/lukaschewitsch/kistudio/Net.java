package de.lukaschewitsch.kistudio;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.SSLException;

/** Netzwerk ohne Browser-Sperren (CORS), mit laufender Übertragung. Ohne Android-Abhängigkeit, damit testbar. */
final class Net {
    interface Sink {
        void head(int status, Map<String, String> headers);
        void data(byte[] b, int len);
        void end();
        void error(String text);
    }

    static final class Request {
        String method = "GET", url;
        Map<String, String> headers = new LinkedHashMap<>();
        byte[] body;
        boolean web; // true: beliebige Webseite für ein Werkzeug, darf nicht ins eigene Netz greifen
    }

    static final class Call {
        volatile boolean cancelled;
        volatile HttpURLConnection con;
        void cancel() {
            cancelled = true;
            HttpURLConnection c = con;
            if (c != null) new Thread(c::disconnect).start(); // nicht im Hauptthread
        }
    }

    private static final int MAX_API = 80_000_000, MAX_WEB = 12_000_000;
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private final String agent;

    Net(String agent) { this.agent = agent; }

    Call start(Request r, Sink s) {
        Call c = new Call();
        pool.execute(() -> run(r, s, c));
        return c;
    }

    void close() { pool.shutdownNow(); }

    private void run(Request r, Sink s, Call call) {
        try {
            String url = r.url;
            URL first = new URL(url);
            for (int hop = 0; hop < 8; hop++) {
                URL u = new URL(url);
                check(u, r.web);
                HttpURLConnection c = (HttpURLConnection) u.openConnection();
                call.con = c;
                if (call.cancelled) return;
                boolean same = u.getProtocol().equals(first.getProtocol()) && u.getAuthority().equalsIgnoreCase(first.getAuthority());
                c.setInstanceFollowRedirects(false);
                c.setUseCaches(false);
                c.setConnectTimeout(20000);
                c.setReadTimeout(r.web ? 30000 : 600000); // Denkmodelle schweigen teils minutenlang
                c.setRequestMethod(r.method);
                c.setRequestProperty("User-Agent", agent);
                c.setRequestProperty("Connection", "close"); // keine alten Verbindungen, sonst scheitern Anfragen zufällig
                if (!r.web) c.setRequestProperty("Accept-Encoding", "identity"); // sonst wird die Antwort gesammelt statt laufend geliefert
                for (Map.Entry<String, String> h : r.headers.entrySet())
                    if (same || !secret(h.getKey())) c.setRequestProperty(h.getKey(), h.getValue());
                if (r.body != null) {
                    c.setDoOutput(true);
                    c.setFixedLengthStreamingMode(r.body.length);
                    try (OutputStream o = c.getOutputStream()) { o.write(r.body); }
                }
                int code = c.getResponseCode();
                String loc = c.getHeaderField("Location");
                if (code >= 300 && code < 400 && code != 304 && loc != null) {
                    URL to = new URL(u, loc);
                    // Anfragen mit Inhalt nie an einen anderen Server weiterreichen
                    boolean stay = to.getProtocol().equals(u.getProtocol()) && to.getAuthority().equalsIgnoreCase(u.getAuthority());
                    if (r.body != null && !stay) throw new IOException("Die Adresse leitet auf einen anderen Server um: " + to.getHost());
                    c.disconnect();
                    url = to.toString();
                    continue;
                }
                Map<String, String> h = new LinkedHashMap<>();
                for (Map.Entry<String, List<String>> e : c.getHeaderFields().entrySet())
                    if (e.getKey() != null && !e.getKey().equalsIgnoreCase("Set-Cookie")) h.put(e.getKey().toLowerCase(Locale.ROOT), String.join(", ", e.getValue()));
                s.head(code, h);
                InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                if (in != null) {
                    byte[] b = new byte[16384];
                    long sum = 0;
                    for (int n; !call.cancelled && (n = in.read(b)) >= 0; ) {
                        if (n == 0) continue;
                        sum += n;
                        if (sum > (r.web ? MAX_WEB : MAX_API)) throw new IOException("Antwort zu groß");
                        s.data(b, n);
                    }
                    in.close();
                }
                if (!call.cancelled) s.end();
                return;
            }
            throw new IOException("Zu viele Weiterleitungen");
        } catch (Throwable e) {
            if (!call.cancelled) s.error(text(e));
        } finally {
            HttpURLConnection c = call.con;
            if (c != null) c.disconnect();
        }
    }

    private static boolean secret(String h) {
        h = h.toLowerCase(Locale.ROOT);
        return h.equals("authorization") || h.equals("cookie") || h.contains("api-key") || h.contains("token");
    }

    /** Regeln: Webseiten-Werkzeug nie ins eigene Netz; API-Anfragen unverschlüsselt nur im eigenen Netz. */
    static void check(URL u, boolean web) throws IOException {
        String p = u.getProtocol();
        if (!p.equals("https") && !p.equals("http")) throw new IOException("Nur http und https sind erlaubt");
        boolean all = true, any = false;
        for (InetAddress a : InetAddress.getAllByName(u.getHost())) { boolean o = own(a); all &= o; any |= o; }
        if (web && any) throw new IOException("Adressen im eigenen Netz sind für dieses Werkzeug gesperrt");
        if (!web && p.equals("http") && !all) throw new IOException("Unverschlüsseltes http ist nur im eigenen Netz erlaubt, bitte https verwenden");
    }

    static boolean own(InetAddress a) {
        if (a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress() || a.isAnyLocalAddress() || a.isMulticastAddress()) return true;
        byte[] b = a.getAddress();
        if (b.length == 16) return (b[0] & 0xfe) == 0xfc;
        return (b[0] & 0xff) == 100 && (b[1] & 0xc0) == 64; // z. B. Tailscale
    }

    static String text(Throwable e) {
        if (e instanceof UnknownHostException) return "Adresse nicht gefunden oder kein Internet";
        if (e instanceof SocketTimeoutException) return "Zeitüberschreitung, der Server antwortet nicht";
        if (e instanceof ConnectException || e instanceof NoRouteToHostException) return "Server nicht erreichbar";
        if (e instanceof SSLException) return "Sichere Verbindung fehlgeschlagen";
        if (e instanceof MalformedURLException) return "Ungültige Adresse";
        if (e instanceof OutOfMemoryError) return "Zu wenig Speicher";
        String m = e.getMessage();
        return m == null || m.isEmpty() ? e.getClass().getSimpleName() : m;
    }
}
