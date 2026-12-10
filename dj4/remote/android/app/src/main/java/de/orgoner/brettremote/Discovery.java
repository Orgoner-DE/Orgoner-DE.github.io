package de.orgoner.brettremote;

import android.app.Activity;
import android.content.Context;
import android.net.wifi.WifiManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

/** Findet laufende „1312er Brett“-PCs im WLAN über deren UDP-Beacon (Port 13121). */
public final class Discovery {
    private static final int PORT = 13121;
    private final Activity activity;
    private final WebView web;
    private volatile boolean running;
    private Thread thread;
    private WifiManager.MulticastLock lock;

    public Discovery(Activity a, WebView w) { activity = a; web = w; }

    @JavascriptInterface public void discover() {
        if (running) return;
        running = true;
        thread = new Thread(this::loop, "brett-discovery");
        thread.setDaemon(true);
        thread.start();
    }

    private void loop() {
        try {
            WifiManager wm = (WifiManager) activity.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) { lock = wm.createMulticastLock("1312er-remote"); lock.setReferenceCounted(false); lock.acquire(); }
        } catch (Exception ignored) {}
        try (DatagramSocket s = new DatagramSocket(null)) {
            s.setReuseAddress(true);
            s.setBroadcast(true);
            s.bind(new InetSocketAddress(PORT));
            s.setSoTimeout(1000);
            byte[] buf = new byte[2048];
            while (running) {
                DatagramPacket p = new DatagramPacket(buf, buf.length);
                try { s.receive(p); } catch (SocketTimeoutException e) { continue; }
                try {
                    JSONObject in = new JSONObject(new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8));
                    if (!"1312er-brett".equals(in.optString("app"))) continue;
                    // Nur erwartete Felder weitergeben
                    JSONObject out = new JSONObject();
                    out.put("app", "1312er-brett");
                    String name = in.optString("name", "PC");
                    out.put("name", name.length() > 40 ? name.substring(0, 40) : name);
                    int port = in.optInt("port", 13120);
                    out.put("port", port > 0 && port < 65536 ? port : 13120);
                    out.put("from", p.getAddress().getHostAddress());
                    JSONArray ips = new JSONArray(); JSONArray src = in.optJSONArray("ips");
                    if (src != null) for (int i = 0; i < Math.min(8, src.length()); i++) { String ip = src.optString(i); if (ip.matches("[0-9.]{7,15}")) ips.put(ip); }
                    out.put("ips", ips);
                    final String js = "window.R_found&&window.R_found(" + out + ")";
                    web.post(() -> web.evaluateJavascript(js, null));
                } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {
        } finally {
            if (lock != null) { try { lock.release(); } catch (Exception ignored) {} }
        }
    }

    void stop() { running = false; }
}
