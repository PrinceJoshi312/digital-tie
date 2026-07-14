package com.digitaltie.remote;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.appcompat.app.AppCompatActivity;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;

public class MainActivity extends AppCompatActivity {

    private WebView webView;
    private ValueCallback<Uri[]> mFilePathCallback;
    private final static int FILECHOOSER_RESULTCODE = 1;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Create WebView dynamically so we don't even need a layout file, or load it from a simple view
        webView = new WebView(this);
        setContentView(webView);

        // WebView Settings
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(true);
        webView.getSettings().setAllowContentAccess(true);
        webView.getSettings().setDatabaseEnabled(true);
        webView.getSettings().setUseWideViewPort(true);
        webView.getSettings().setLoadWithOverviewMode(true);

        // Register JavaScript interface for Wake-on-LAN
        webView.addJavascriptInterface(new AndroidBridge(), "AndroidInterface");

        // Set WebViewClient to handle page navigation
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                view.loadUrl(url);
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                view.loadUrl(request.getUrl().toString());
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                // If main page loading fails (e.g. server goes offline), load local portal assets
                if (request.isForMainFrame()) {
                    view.loadUrl("file:///android_asset/index.html");
                    Toast.makeText(MainActivity.this, "Connection lost or failed. Returning to Portal...", Toast.LENGTH_LONG).show();
                }
            }
        });

        // Set WebChromeClient to handle console logs and file picker (for gallery wallpapers)
        webView.setWebChromeClient(new WebChromeClient() {
            // For Android 5.0+ file selection
            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (mFilePathCallback != null) {
                    mFilePathCallback.onReceiveValue(null);
                }
                mFilePathCallback = filePathCallback;

                Intent intent = fileChooserParams.createIntent();
                try {
                    startActivityForResult(intent, FILECHOOSER_RESULTCODE);
                } catch (ActivityNotFoundException e) {
                    mFilePathCallback = null;
                    Toast.makeText(MainActivity.this, "Cannot open gallery picker", Toast.LENGTH_LONG).show();
                    return false;
                }
                return true;
            }
        });

        // Load local Portal Landing Page
        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILECHOOSER_RESULTCODE) {
            if (mFilePathCallback == null) return;
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                String dataString = data.getDataString();
                if (dataString != null) {
                    results = new Uri[]{Uri.parse(dataString)};
                }
            }
            mFilePathCallback.onReceiveValue(results);
            mFilePathCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            String currentUrl = webView.getUrl();
            if (currentUrl != null && !currentUrl.equals("file:///android_asset/index.html")) {
                webView.loadUrl("file:///android_asset/index.html");
            } else {
                super.onBackPressed();
            }
        }
    }

    // --- JavaScript Interface Bridge ---
    private class AndroidBridge {
        @JavascriptInterface
        public void wakeLaptop(String macAddress, String ipAddress) {
            sendWakeOnLan(macAddress, ipAddress);
        }
    }

    // --- Send Wake-on-LAN UDP Broadcast Packet ---
    private void sendWakeOnLan(final String macStr, final String ipStr) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    byte[] macBytes = parseMac(macStr);
                    byte[] packetBytes = new byte[6 + 16 * macBytes.length];
                    
                    // Fill first 6 bytes with 0xFF
                    for (int i = 0; i < 6; i++) {
                        packetBytes[i] = (byte) 0xff;
                    }
                    
                    // Repeat MAC address 16 times
                    for (int i = 6; i < packetBytes.length; i += macBytes.length) {
                        System.arraycopy(macBytes, 0, packetBytes, i, macBytes.length);
                    }
                    
                    // Send to standard broadcast address
                    InetAddress broadcastAddr = InetAddress.getByName("255.255.255.255");
                    DatagramPacket packet = new DatagramPacket(packetBytes, packetBytes.length, broadcastAddr, 9);
                    DatagramSocket socket = new DatagramSocket();
                    socket.setBroadcast(true);
                    socket.send(packet);
                    socket.close();

                    // Send to subnet specific broadcast if IP address is valid
                    try {
                        String[] parts = ipStr.split("\\.");
                        if (parts.length == 4) {
                            String subnetBroadcast = parts[0] + "." + parts[1] + "." + parts[2] + ".255";
                            InetAddress subnetAddr = InetAddress.getByName(subnetBroadcast);
                            DatagramPacket packetSubnet = new DatagramPacket(packetBytes, packetBytes.length, subnetAddr, 9);
                            DatagramSocket socketSubnet = new DatagramSocket();
                            socketSubnet.send(packetSubnet);
                            socketSubnet.close();
                        }
                    } catch (Exception e) {
                        e.printStackTrace();
                    }

                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            Toast.makeText(MainActivity.this, "Wake-on-LAN broadcast sent successfully!", Toast.LENGTH_SHORT).show();
                        }
                    });

                } catch (final Exception e) {
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            Toast.makeText(MainActivity.this, "WoL Failed: " + e.getMessage(), Toast.LENGTH_LONG).show();
                        }
                    });
                }
            }
        }).start();
    }

    private byte[] parseMac(String macStr) throws IllegalArgumentException {
        byte[] bytes = new byte[6];
        String[] hex = macStr.split("(\\:|\\-)");
        
        if (hex.length != 6) {
            if (macStr.length() == 12) {
                for (int i = 0; i < 6; i++) {
                    bytes[i] = (byte) Integer.parseInt(macStr.substring(i * 2, i * 2 + 2), 16);
                }
                return bytes;
            }
            throw new IllegalArgumentException("MAC Address must be 12 hex characters or separated by colons.");
        }
        
        try {
            for (int i = 0; i < 6; i++) {
                bytes[i] = (byte) Integer.parseInt(hex[i], 16);
            }
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Invalid hex in MAC Address.");
        }
        return bytes;
    }
}
