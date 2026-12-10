package de.orgoner.djdeckpro4;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.usb.UsbConstants;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbEndpoint;
import android.hardware.usb.UsbInterface;
import android.hardware.usb.UsbManager;
import android.os.Build;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.util.ArrayList;

/** Traktor Kontrol S3 über USB-Host (OTG): liest HID-Eingangsreports und schreibt LED-Reports. */
public final class S3Bridge {
    private static final int VID = 0x17cc, PID = 0x1900;
    private static final String ACTION = "de.orgoner.djdeckpro4.S3_USB_PERMISSION";
    private final Activity activity;
    private final WebView web;
    private final UsbManager manager;
    private UsbDeviceConnection conn;
    private UsbInterface iface;
    private UsbEndpoint epIn, epOut;
    private Thread reader;
    private volatile boolean running;
    private boolean receiverRegistered;
    private final ArrayList<byte[]> queue = new ArrayList<>();

    private final BroadcastReceiver receiver = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            if (ACTION.equals(i.getAction())) {
                UsbDevice d = i.getParcelableExtra(UsbManager.EXTRA_DEVICE);
                if (i.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false) && d != null) open(d);
                else status("denied");
            } else if (UsbManager.ACTION_USB_DEVICE_DETACHED.equals(i.getAction())) {
                UsbDevice d = i.getParcelableExtra(UsbManager.EXTRA_DEVICE);
                if (d != null && d.getVendorId() == VID && d.getProductId() == PID) close(true);
            }
        }
    };

    public S3Bridge(Activity a, WebView w) {
        activity = a; web = w; manager = (UsbManager) a.getSystemService(Context.USB_SERVICE);
    }

    private UsbDevice find() {
        if (manager == null) return null;
        for (UsbDevice d : manager.getDeviceList().values()) if (d.getVendorId() == VID && d.getProductId() == PID) return d;
        return null;
    }

    private void registerReceiver() {
        if (receiverRegistered) return;
        IntentFilter f = new IntentFilter(ACTION); f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        if (Build.VERSION.SDK_INT >= 33) activity.registerReceiver(receiver, f, Context.RECEIVER_NOT_EXPORTED);
        else activity.registerReceiver(receiver, f);
        receiverRegistered = true;
    }

    @JavascriptInterface public boolean present() { return find() != null; }

    @JavascriptInterface public void connect() { activity.runOnUiThread(this::connectInternal); }

    void connectInternal() {
        if (conn != null) { status("connected"); return; }
        UsbDevice d = find();
        if (d == null) { status("none"); return; }
        registerReceiver();
        if (manager.hasPermission(d)) { open(d); return; }
        Intent intent = new Intent(ACTION); intent.setPackage(activity.getPackageName());
        int flags = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
        manager.requestPermission(d, PendingIntent.getBroadcast(activity, 0, intent, flags));
    }

    private synchronized void open(UsbDevice d) {
        if (conn != null) return;
        UsbInterface best = null;
        for (int i = 0; i < d.getInterfaceCount(); i++) {
            UsbInterface f = d.getInterface(i);
            if (f.getInterfaceClass() != UsbConstants.USB_CLASS_HID) continue;
            boolean hasIn = false;
            for (int e = 0; e < f.getEndpointCount(); e++) { UsbEndpoint ep = f.getEndpoint(e); if (ep.getDirection() == UsbConstants.USB_DIR_IN && ep.getType() == UsbConstants.USB_ENDPOINT_XFER_INT) hasIn = true; }
            if (!hasIn) continue;
            if (best == null || f.getId() == 3) best = f;
        }
        if (best == null) { status("none"); return; }
        UsbDeviceConnection c = manager.openDevice(d);
        if (c == null) { status("denied"); return; }
        if (!c.claimInterface(best, true)) { c.close(); status("denied"); return; }
        conn = c; iface = best; epIn = null; epOut = null;
        for (int e = 0; e < best.getEndpointCount(); e++) {
            UsbEndpoint ep = best.getEndpoint(e);
            if (ep.getType() != UsbConstants.USB_ENDPOINT_XFER_INT) continue;
            if (ep.getDirection() == UsbConstants.USB_DIR_IN) epIn = ep; else epOut = ep;
        }
        running = true;
        reader = new Thread(this::readLoop, "s3-hid");
        reader.start();
        status("connected");
    }

    private void readLoop() {
        byte[] buf = new byte[Math.max(64, epIn.getMaxPacketSize())];
        long lastFlush = 0;
        while (running) {
            int n = conn.bulkTransfer(epIn, buf, buf.length, 20);
            if (n > 0) { byte[] copy = new byte[n]; System.arraycopy(buf, 0, copy, 0, n); synchronized (queue) { queue.add(copy); } }
            else if (n < 0 && find() == null) { activity.runOnUiThread(() -> close(true)); return; }
            long now = System.currentTimeMillis();
            if (now - lastFlush >= 6) { lastFlush = now; flush(); }
        }
    }

    private void flush() {
        StringBuilder sb;
        synchronized (queue) {
            if (queue.isEmpty()) return;
            sb = new StringBuilder("[");
            for (int q = 0; q < queue.size(); q++) {
                if (q > 0) sb.append(',');
                byte[] r = queue.get(q); sb.append('[');
                for (int i = 0; i < r.length; i++) { if (i > 0) sb.append(','); sb.append(r[i] & 255); }
                sb.append(']');
            }
            sb.append(']'); queue.clear();
        }
        final String js = "window.DJP4_S3_in&&window.DJP4_S3_in(" + sb + ")";
        web.post(() -> web.evaluateJavascript(js, null));
    }

    @JavascriptInterface public boolean send(int reportId, String b64) {
        UsbDeviceConnection c = conn; if (c == null || b64 == null || b64.length() > 4096) return false;
        byte[] data;
        try { data = Base64.decode(b64, Base64.DEFAULT); } catch (Exception e) { return false; }
        byte[] out = new byte[data.length + 1]; out[0] = (byte) reportId; System.arraycopy(data, 0, out, 1, data.length);
        int r;
        if (epOut != null) r = c.bulkTransfer(epOut, out, out.length, 50);
        else r = c.controlTransfer(0x21, 0x09, (0x02 << 8) | (reportId & 255), iface.getId(), out, out.length, 50);
        return r >= 0;
    }

    private void status(String s) {
        final String js = "window.DJP4_S3_status&&window.DJP4_S3_status('" + s + "')";
        web.post(() -> web.evaluateJavascript(js, null));
    }

    synchronized void close(boolean notify) {
        running = false;
        if (reader != null) { try { reader.join(200); } catch (InterruptedException ignored) {} reader = null; }
        if (conn != null) { try { if (iface != null) conn.releaseInterface(iface); } catch (Exception ignored) {} conn.close(); conn = null; }
        if (notify) status("disconnected");
    }

    void destroy() {
        close(false);
        if (receiverRegistered) { try { activity.unregisterReceiver(receiver); } catch (Exception ignored) {} receiverRegistered = false; }
    }
}
