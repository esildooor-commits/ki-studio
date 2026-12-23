package de.lukaschewitsch.kistudio;

import com.sun.net.httpserver.HttpServer;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;

public class NetTest {
    static int bad = 0;
    static void ok(String n, boolean c, Object v) { System.out.println((c ? "ok   " : "FEHLER ") + n + "  " + v); if (!c) bad++; }
    static class Got implements Net.Sink {
        int status; Map<String, String> h; ByteArrayOutputStream b = new ByteArrayOutputStream(); List<Long> t = new ArrayList<>(); String err; CountDownLatch done = new CountDownLatch(1);
        public void head(int s, Map<String, String> x) { status = s; h = x; }
        public synchronized void data(byte[] d, int n) { b.write(d, 0, n); t.add(System.nanoTime() / 1000000); }
        public void end() { done.countDown(); }
        public void error(String x) { err = x; done.countDown(); }
        Got w() throws Exception { if (!done.await(15, TimeUnit.SECONDS)) err = "HAENGT"; return this; }
    }
    static Net.Request rq(String u, boolean web, String body, String... h) { Net.Request r = new Net.Request(); r.url = u; r.web = web; if (body != null) { r.method = "POST"; r.body = body.getBytes(); } for (int i = 0; i < h.length; i += 2) r.headers.put(h[i], h[i + 1]); return r; }

    public static void main(String[] a) throws Exception {
        Map<String, String> seen = new ConcurrentHashMap<>();
        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0), s2 = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        s.setExecutor(Executors.newCachedThreadPool()); s2.setExecutor(Executors.newCachedThreadPool());
        CountDownLatch cut = new CountDownLatch(1);
        String u = "http://127.0.0.1:" + s.getAddress().getPort(), u2 = "http://127.0.0.1:" + s2.getAddress().getPort();
        s.createContext("/sse", x -> { seen.put("auth", String.valueOf(x.getRequestHeaders().getFirst("Authorization"))); seen.put("body", new String(x.getRequestBody().readAllBytes())); x.getResponseHeaders().set("Content-Type", "text/event-stream"); x.sendResponseHeaders(200, 0); try (OutputStream o = x.getResponseBody()) { for (int i = 0; i < 5; i++) { o.write(("data: " + i + "\n\n").getBytes()); o.flush(); Thread.sleep(200); } } catch (InterruptedException e) { } });
        s.createContext("/lang", x -> { x.sendResponseHeaders(200, 0); try (OutputStream o = x.getResponseBody()) { for (int i = 0; i < 100; i++) { o.write(new byte[2000]); o.flush(); Thread.sleep(100); } } catch (Exception e) { cut.countDown(); } });
        s.createContext("/401", x -> { byte[] b = "{\"error\":{\"message\":\"falsch\"}}".getBytes(); x.sendResponseHeaders(401, b.length); x.getResponseBody().write(b); x.close(); });
        s.createContext("/weg", x -> { x.getResponseHeaders().set("Location", u2 + "/ziel"); x.sendResponseHeaders(302, -1); x.close(); });
        s2.createContext("/ziel", x -> { seen.put("fremd", String.valueOf(x.getRequestHeaders().getFirst("Authorization"))); x.sendResponseHeaders(200, 2); x.getResponseBody().write("ok".getBytes()); x.close(); });
        s.start(); s2.start();
        Net n = new Net("Test");
        Got g = new Got(); n.start(rq(u + "/sse", false, "{\"ä\":1}", "Authorization", "Bearer x"), g); g.w();
        ok("Antwort kommt laufend", g.err == null && g.t.size() >= 4 && g.t.get(g.t.size() - 1) - g.t.get(0) > 500, g.t.size() + " Teile, " + g.b.toString().length());
        ok("Kopf und Inhalt", g.status == 200 && g.h.get("content-type").contains("event-stream") && seen.get("auth").equals("Bearer x") && seen.get("body").contains("1"), g.h.keySet());
        g = new Got(); n.start(rq(u + "/401", false, null), g); g.w(); ok("Fehlertext bleibt lesbar", g.status == 401 && g.b.toString().contains("falsch"), g.b);
        g = new Got(); n.start(rq(u + "/weg", false, null, "Authorization", "Bearer x", "x-api-key", "y"), g); g.w(); ok("Schluessel geht nicht an fremde Server", g.b.toString().equals("ok") && seen.get("fremd").equals("null"), seen.get("fremd"));
        g = new Got(); n.start(rq(u + "/weg", false, "{}"), g); g.w(); ok("POST wird nicht umgeleitet", g.err != null, g.err);
        g = new Got(); Net.Call c = n.start(rq(u + "/lang", false, null), g); Thread.sleep(600); c.cancel(); ok("Abbruch trennt die Verbindung", cut.await(5, TimeUnit.SECONDS), "");
        g = new Got(); n.start(rq(u + "/sse", true, null), g); g.w(); ok("Webwerkzeug nicht ins eigene Netz", g.err != null && g.err.contains("eigenen Netz"), g.err);
        g = new Got(); n.start(rq("http://1.1.1.1/", false, null), g); g.w(); ok("http nur im eigenen Netz", g.err != null && g.err.contains("https"), g.err);
        g = new Got(); n.start(rq("file:///etc/passwd", false, null), g); g.w(); ok("file gesperrt", g.err != null, g.err);
        for (String p : new String[]{"192.168.1.5", "10.0.2.2", "172.16.0.1", "169.254.1.1", "100.100.1.1", "fd00::1", "::1"}) ok("eigenes Netz " + p, Net.own(InetAddress.getByName(p)), "");
        for (String p : new String[]{"8.8.8.8", "100.128.0.1", "2001:4860::1"}) ok("oeffentlich " + p, !Net.own(InetAddress.getByName(p)), "");
        System.out.println(bad == 0 ? "ALLES OK" : bad + " FEHLER"); System.exit(bad);
    }
}
