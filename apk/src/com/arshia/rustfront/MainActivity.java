package com.arshia.rustfront;

import android.app.Activity;
import android.content.Context;
import android.os.Build;
import android.content.Intent;
import android.os.Bundle;
import android.net.Uri;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.JavascriptInterface;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;
import java.util.Enumeration;

public class MainActivity extends Activity {
    private static final String TAG = "RustFront";
    private WebView webView;
    private RelayServer relay;
    private int relayPort = RelayServer.DEFAULT_PORT;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }

        webView = new WebView(this);
        webView.setBackgroundColor(0xFF090C10);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setLoadsImagesAutomatically(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        try {
            s.setAllowFileAccessFromFileURLs(true);
            s.setAllowUniversalAccessFromFileURLs(true);
        } catch (Throwable ignored) {}
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            s.setSafeBrowsingEnabled(false);
        }

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.d(TAG, "JS: " + m.message() + " @" + m.lineNumber());
                return true;
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url == null) return true;
                if (url.startsWith("file://") || url.startsWith("about:") || url.startsWith("javascript:")) return false;
                // External links (Telegram contact, etc.) open in the system browser / Telegram app.
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Throwable t) {
                    Log.e(TAG, "open external url failed", t);
                }
                return true;
            }
        });
        webView.addJavascriptInterface(new Bridge(), "Android");
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
        applyImmersive();
    }

    private void applyImmersive() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            w.getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        applyImmersive();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (relay != null) {
            try { relay.stop(); } catch (Throwable ignored) {}
            relay = null;
        }
        if (webView != null) {
            try {
                webView.removeJavascriptInterface("Android");
                webView.removeJavascriptInterface("AndroidBridge");
                webView.destroy();
            } catch (Throwable ignored) {}
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (webView != null && webView.canGoBack()) {
                webView.goBack();
                return true;
            }
            if (webView != null) {
                webView.evaluateJavascript(
                        "(function(){try{if(typeof window.onAndroidBack==='function'){window.onAndroidBack();return true;}window.dispatchEvent(new Event('androidback'));}catch(e){}return false;})()",
                        null);
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    private class Bridge {
        @JavascriptInterface
        public String getLocalIp() {
            return MainActivity.this.getLocalIp();
        }

        @JavascriptInterface
        public String getLanIp() {
            return MainActivity.this.getLocalIp();
        }

        @JavascriptInterface
        public boolean startRelay(int port) {
            return MainActivity.this.startRelay(port);
        }

        @JavascriptInterface
        public boolean startRelay() {
            return MainActivity.this.startRelay(RelayServer.DEFAULT_PORT);
        }

        @JavascriptInterface
        public boolean stopRelay() {
            return MainActivity.this.stopRelay();
        }

        @JavascriptInterface
        public boolean isRelayRunning() {
            RelayServer r = relay;
            return r != null && r.isRunning();
        }

        @JavascriptInterface
        public int getRelayPort() {
            return relayPort;
        }

        @JavascriptInterface
        public String getRelayUrl() {
            RelayServer r = relay;
            if (r == null || !r.isRunning()) return "";
            String ip = MainActivity.this.getLocalIp();
            if (ip == null || ip.length() == 0) return "";
            return "ws://" + ip + ":" + relayPort;
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            MainActivity.this.doVibrate(ms);
        }

        @JavascriptInterface
        public boolean openUrl(String url) {
            return MainActivity.this.openExternal(url);
        }

        @JavascriptInterface
        public boolean openExternalUrl(String url) {
            return MainActivity.this.openExternal(url);
        }

        @JavascriptInterface
        public boolean openTelegram(String url) {
            return MainActivity.this.openExternal(url);
        }
    }

    private boolean openExternal(String url) {
        if (url == null || url.length() == 0) return false;
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
            return true;
        } catch (Throwable t) {
            Log.e(TAG, "openExternal failed", t);
            return false;
        }
    }

    private synchronized boolean startRelay(int port) {
        if (port <= 0 || port > 65535) port = RelayServer.DEFAULT_PORT;
        if (relay != null && relay.isRunning()) {
            if (relayPort == port) return true;
            relay.stop();
            relay = null;
        }
        try {
            RelayServer r = new RelayServer(port, new RelayServer.Listener() {
                @Override public void onLog(String message) {
                    Log.d(TAG, "Relay: " + message);
                }
            });
            r.start();
            relay = r;
            relayPort = port;
            return true;
        } catch (Throwable t) {
            Log.e(TAG, "startRelay failed", t);
            relay = null;
            return false;
        }
    }

    private synchronized boolean stopRelay() {
        if (relay == null) return true;
        try { relay.stop(); } catch (Throwable ignored) {}
        relay = null;
        return true;
    }

    private void doVibrate(int ms) {
        try {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            if (ms <= 0) ms = 30;
            if (ms > 1000) ms = 1000;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                v.vibrate(ms);
            }
        } catch (Throwable ignored) {}
    }

    private String getLocalIp() {
        try {
            String fallback = "";
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            for (NetworkInterface nif : Collections.list(ifaces)) {
                if (!nif.isUp() || nif.isLoopback()) continue;
                String name = nif.getName() == null ? "" : nif.getName().toLowerCase();
                boolean preferred = name.startsWith("wlan") || name.startsWith("wifi") || name.startsWith("eth") || name.startsWith("en");
                for (InetAddress addr : Collections.list(nif.getInetAddresses())) {
                    if (!(addr instanceof Inet4Address) || addr.isLoopbackAddress()) continue;
                    String ip = addr.getHostAddress();
                    if (ip == null || ip.startsWith("169.254.")) continue;
                    if (preferred && addr.isSiteLocalAddress()) return ip;
                    if (fallback.length() == 0 && addr.isSiteLocalAddress()) fallback = ip;
                    if (fallback.length() == 0) fallback = ip;
                }
            }
            return fallback;
        } catch (Throwable t) {
            Log.e(TAG, "getLocalIp failed", t);
            return "";
        }
    }
}
