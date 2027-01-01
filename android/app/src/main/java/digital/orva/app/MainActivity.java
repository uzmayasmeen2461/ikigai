package digital.orva.app;

import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {

    private static final int MIN_RECOMMENDED_WEBVIEW_MAJOR = 90;
    private long lastBackPressMs = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applySafeSystemBarInsets();
        configureCompatibleWebView();
        registerSafeBackNavigation();
        checkWebViewHealthForOlderDevices();
    }

    @Override
    public void onPause() {
        super.onPause();
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {
            // Best-effort cookie flush before Oppo/Vivo/MIUI background freeze
        }
    }

    /**
     * Prevents Android 15/16 edge-to-edge status bars and Oppo/Vivo/Redmi 3-button
     * or gesture navigation bars from overlapping ORVA's top header or bottom dock.
     */
    private void applySafeSystemBarInsets() {
        View contentView = findViewById(android.R.id.content);
        if (contentView == null) return;
        contentView.setBackgroundColor(Color.parseColor("#0c1626"));

        ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
            Insets sysBars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            int bottomInset = Math.max(sysBars.bottom, ime.bottom);
            view.setPadding(sysBars.left, sysBars.top, sysBars.right, bottomInset);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(contentView);
    }

    /**
     * Normalizes WebView behavior across OnePlus (OxygenOS), Oppo (ColorOS),
     * Vivo (FuntouchOS), Xiaomi/Redmi (MIUI/HyperOS), Realme, Samsung, and Android 7-16.
     */
    private void configureCompatibleWebView() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        WebView webView = getBridge().getWebView();
        WebSettings settings = webView.getSettings();

        // Use standard mobile Chrome User-Agent (strip "; wv)" marker) so Meta / Facebook / Instagram
        // OAuth renders the exact same clean web login flow as desktop & mobile Chrome without blocking WebView.
        String defaultUa = settings.getUserAgentString();
        if (defaultUa != null && !defaultUa.isEmpty()) {
            String cleanUa = defaultUa
                .replace("; wv)", ")")
                .replace("Version/4.0 ", "");
            settings.setUserAgentString(cleanUa);
        }

        // Keep identical crisp UI even when phone system font size is set to Large/XL on Oppo/Vivo
        settings.setTextZoom(100);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);

        // Keep Supabase auth & Meta OAuth cookies persistent across redirects on older OEM WebViews
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        // Handle OAuth & app URLs strictly inside ORVA WebView, and external app links cleanly
        webView.setWebViewClient(new BridgeWebViewClient(getBridge()) {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request != null ? request.getUrl() : null;
                if (uri != null) {
                    if (isInAppAllowedUri(uri)) {
                        return false; // Always keep ORVA, Instagram, Facebook & Meta OAuth inside ORVA!
                    }
                    if (handleExternalUri(view, uri)) {
                        return true;
                    }
                }
                return super.shouldOverrideUrlLoading(view, request);
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null) {
                    Uri uri = Uri.parse(url);
                    if (isInAppAllowedUri(uri)) {
                        return false;
                    }
                    if (handleExternalUri(view, uri)) {
                        return true;
                    }
                }
                return super.shouldOverrideUrlLoading(view, url);
            }
        });

        // Support direct file downloads (invoices, PDFs, pamphlets, exported media) on all OEM phones
        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (url == null || url.isEmpty()) return;
            if (url.startsWith("data:")) {
                saveDataUriToDownloads(url, mimeType);
                return;
            }
            if (url.startsWith("http://") || url.startsWith("https://")) {
                try {
                    DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                    req.setMimeType(mimeType);
                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null) req.addRequestHeader("cookie", cookies);
                    req.addRequestHeader("User-Agent", userAgent);
                    String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
                    req.setTitle(fileName);
                    req.setDescription("Downloading from ORVA");
                    req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(req);
                        Toast.makeText(MainActivity.this, "Downloading " + fileName + "…", Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    openSafelyInExternalApp(Uri.parse(url));
                }
            }
        });
    }

    private void saveDataUriToDownloads(String dataUri, String fallbackMime) {
        try {
            int commaIdx = dataUri.indexOf(',');
            if (commaIdx < 0) return;
            String header = dataUri.substring(5, commaIdx);
            String base64Body = dataUri.substring(commaIdx + 1);
            String mime = fallbackMime != null && !fallbackMime.isEmpty() ? fallbackMime : "image/png";
            int semiIdx = header.indexOf(';');
            if (semiIdx > 0) {
                mime = header.substring(0, semiIdx);
            }
            String ext = mime.contains("jpeg") || mime.contains("jpg") ? "jpg"
                    : mime.contains("webp") ? "webp"
                    : mime.contains("mp4") ? "mp4"
                    : mime.contains("webm") ? "webm"
                    : mime.contains("pdf") ? "pdf"
                    : "png";
            String fileName = "ORVA-" + System.currentTimeMillis() + "." + ext;
            byte[] bytes = Base64.decode(base64Body, Base64.DEFAULT);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                values.put(MediaStore.Downloads.MIME_TYPE, mime);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri savedUri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (savedUri != null) {
                    try (OutputStream out = getContentResolver().openOutputStream(savedUri)) {
                        if (out != null) out.write(bytes);
                    }
                }
            } else {
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if (dir != null && !dir.exists()) dir.mkdirs();
                File outFile = new File(dir, fileName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                }
            }
            Toast.makeText(this, "Saved " + fileName + " to Downloads!", Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Toast.makeText(this, "Could not save file on this device.", Toast.LENGTH_SHORT).show();
        }
    }

    private boolean isInAppAllowedUri(Uri uri) {
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
        String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
        if (!"https".equals(scheme) && !"http".equals(scheme)) return false;

        return host.equals("orva.digital") || host.endsWith(".orva.digital")
                || host.equals("instagram.com") || host.endsWith(".instagram.com")
                || host.equals("facebook.com") || host.endsWith(".facebook.com")
                || host.equals("meta.com") || host.endsWith(".meta.com")
                || host.equals("fbcdn.net") || host.endsWith(".fbcdn.net")
                || host.equals("cdninstagram.com") || host.endsWith(".cdninstagram.com")
                || host.equals("fbsbx.com") || host.endsWith(".fbsbx.com")
                || host.endsWith(".supabase.co")
                || host.equals("accounts.google.com")
                || host.equals("razorpay.com") || host.endsWith(".razorpay.com");
    }

    private boolean handleExternalUri(WebView view, Uri uri) {
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
        String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";

        // Block Instagram/Facebook native-app scheme hijacks during OAuth so the user stays
        // inside the unified web OAuth flow and returns seamlessly to /dashboard/connections.
        if ("fb".equals(scheme) || "fbapi".equals(scheme) || "fbauth".equals(scheme)
                || "fb-messenger".equals(scheme) || "instagram".equals(scheme) || "ig".equals(scheme)) {
            return true;
        }

        // Handle tel:, mailto:, whatsapp:, tg:, market:, sms:
        if ("tel".equals(scheme) || "mailto".equals(scheme)
                || "whatsapp".equals(scheme) || "tg".equals(scheme)
                || "market".equals(scheme) || "sms".equals(scheme)) {
            return openSafelyInExternalApp(uri);
        }

        if ("intent".equals(scheme)) {
            String raw = uri.toString().toLowerCase();
            // Do not let Meta OAuth redirect out into native IG/FB apps (breaks OAuth callback!)
            if (raw.contains("com.instagram.android") || raw.contains("com.facebook.katana")
                    || raw.contains("com.facebook.lite") || raw.contains("instagram.com")
                    || raw.contains("facebook.com")) {
                try {
                    Intent parsed = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                    String fallback = parsed != null ? parsed.getStringExtra("browser_fallback_url") : null;
                    if (fallback != null && (fallback.startsWith("https://") || fallback.startsWith("http://")) && view != null) {
                        view.loadUrl(fallback);
                    }
                } catch (Exception ignored) {
                    // Stay on current OAuth page
                }
                return true;
            }
            try {
                Intent parsed = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                if (parsed != null) {
                    startActivity(parsed);
                    return true;
                }
            } catch (Exception ignored) {
                return true;
            }
        }

        // Open WhatsApp Share, Telegram Share, Google Maps & Play Store directly in native apps
        if ("wa.me".equals(host) || "api.whatsapp.com".equals(host)
                || "t.me".equals(host) || "telegram.me".equals(host)
                || "play.google.com".equals(host)
                || "maps.app.goo.gl".equals(host)) {
            return openSafelyInExternalApp(uri);
        }

        return false;
    }

    private boolean openSafelyInExternalApp(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (Exception e) {
            Toast.makeText(this, "No app found to open this link.", Toast.LENGTH_SHORT).show();
            return true;
        }
    }

    /**
     * Ensures hardware/3-button Back on Oppo, Vivo, Redmi, and Samsung navigates back
     * inside ORVA instead of closing the app immediately.
     */
    private void registerSafeBackNavigation() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                long now = System.currentTimeMillis();
                if (now - lastBackPressMs < 2000) {
                    finish();
                } else {
                    lastBackPressMs = now;
                    Toast.makeText(MainActivity.this, "Press back again to exit ORVA", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    /**
     * On older Android 7-9 Oppo/Vivo phones whose Android System WebView has not been
     * updated in years, prompts a quick 1-tap Play Store update instead of showing a blank page.
     */
    private void checkWebViewHealthForOlderDevices() {
        try {
            PackageInfo webViewPkg = WebViewCompat.getCurrentWebViewPackage(this);
            if (webViewPkg == null || webViewPkg.versionName == null) return;
            String majorStr = webViewPkg.versionName.split("\\.")[0];
            int major = Integer.parseInt(majorStr);
            if (major > 0 && major < MIN_RECOMMENDED_WEBVIEW_MAJOR) {
                new AlertDialog.Builder(this)
                    .setTitle("Quick Update Recommended")
                    .setMessage("Your phone's built-in Android System WebView is outdated (v" + major + "). Updating it takes 20 seconds on Google Play and makes ORVA fast and smooth on this device.")
                    .setPositiveButton("Update on Play Store", (dialog, which) -> {
                        openSafelyInExternalApp(Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.webview"));
                    })
                    .setNegativeButton("Continue Anyway", null)
                    .show();
            }
        } catch (Exception ignored) {
            // Safe no-op if OEM hides package version string
        }
    }
}
