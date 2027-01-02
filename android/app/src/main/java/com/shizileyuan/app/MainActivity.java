package com.shizileyuan.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.File;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final int REQ_STORAGE = 1001;

    private WebView webView;
    private MiniHttpServer server;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private boolean loaded = false;
    private boolean permissionRequested = false;
    private File rootDir;
    private String pendingTtsId;
    private String pendingTtsText;
    private float pendingTtsRate = 0.8f;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        webView.setBackgroundColor(Color.WHITE);
        webView.setWebViewClient(new WebViewClient());
        webView.addJavascriptInterface(new TtsBridge(), "AndroidTTS");

        setContentView(webView, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        initTts();

        if (hasStoragePermission()) {
            loadApp();
        } else {
            showPermissionPage();
            requestStoragePermission();
        }
    }

    private boolean hasStoragePermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            return Environment.isExternalStorageManager();
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            return checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    private void requestStoragePermission() {
        if (permissionRequested) return;
        permissionRequested = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            try {
                Intent intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                        Uri.parse("package:" + getPackageName()));
                startActivity(intent);
            } catch (Exception err) {
                try {
                    startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
                } catch (Exception ignored) {
                }
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE}, REQ_STORAGE);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_STORAGE && hasStoragePermission()) {
            loadApp();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (!loaded && hasStoragePermission()) {
            loadApp();
        }
    }

    private void loadApp() {
        if (loaded) return;
        if (rootDir == null) rootDir = findContentRoot();
        File indexFile = rootDir == null ? null : new File(rootDir, "index.html");
        if (indexFile == null || !indexFile.isFile()) {
            showMissingFolderPage();
            return;
        }
        try {
            if (server == null) {
                server = new MiniHttpServer(rootDir, getAssets(), "tts-polyfill.js");
                server.start();
            }
        } catch (Exception err) {
            showTextPage("启动失败", "无法启动本地内容服务：" + err.getMessage());
            return;
        }
        loaded = true;
        webView.loadUrl("http://127.0.0.1:" + server.getPort() + "/index.html");
    }

    private void showPermissionPage() {
        showTextPage("需要文件访问权限",
                "首次使用需要允许本应用读取“内部存储”中的识字乐园文件夹。<br/>"
                        + "若没有弹出授权页，可在系统“设置 → 应用 → 识字乐园 → 权限”中允许访问所有文件。"
                        + "<br/>授权后返回本应用即可。");
    }

    private void showMissingFolderPage() {
        File external = Environment.getExternalStorageDirectory();
        showTextPage("未找到识字乐园文件夹",
                "请在平板文件管理器中，把 <code>识字乐园</code> 文件夹（里面应有 <code>index.html</code>）放到<strong>内部存储</strong>根目录，"
                        + "或放到内部存储下的文件夹中（最多三层），例如：<br/>"
                        + "<code>" + external.getAbsolutePath() + "/识字乐园/index.html</code><br/>"
                        + "或<br/><code>" + external.getAbsolutePath() + "/识字乐园-平板版/识字乐园/index.html</code><br/>"
                        + "然后重新打开本应用。");
    }

    private File findContentRoot() {
        File external = Environment.getExternalStorageDirectory();
        File[] candidates = new File[]{
                new File(external, "识字乐园"),
                new File(external, "识字乐园-平板版/识字乐园"),
                new File(external, "Download/识字乐园"),
                new File(external, "Download/识字乐园-平板版/识字乐园")
        };
        for (File candidate : candidates) {
            if (isContentDir(candidate)) return candidate;
        }
        return searchContentRoot(external, 0, new int[]{0});
    }

    private File searchContentRoot(File dir, int depth, int[] visited) {
        if (depth > 3 || visited[0] > 600) return null;
        File[] children;
        try {
            children = dir.listFiles();
        } catch (Exception ignored) {
            return null;
        }
        if (children == null) return null;
        for (File child : children) {
            if (child.isDirectory() && isContentDir(child)) return child;
        }
        for (File child : children) {
            if (!child.isDirectory() || !child.canRead()) continue;
            String name = child.getName();
            if (name.equals("Android") || name.startsWith(".")) continue;
            visited[0]++;
            File found = searchContentRoot(child, depth + 1, visited);
            if (found != null) return found;
        }
        return null;
    }

    private boolean isContentDir(File dir) {
        return dir != null && dir.isDirectory()
                && new File(dir, "index.html").isFile()
                && new File(dir, "data/course.json").isFile();
    }

    private void showTextPage(String title, String body) {
        String html = "<!DOCTYPE html><html><head><meta charset='utf-8'/>"
                + "<meta name='viewport' content='width=device-width, initial-scale=1'/>"
                + "<style>body{margin:0;font-family:sans-serif;color:#1b2a41;background:#f4f8ff;padding:40px;font-size:22px;line-height:1.7}"
                + "h1{font-size:30px;color:#1f5fd0}"
                + "code{background:#e4eeff;padding:2px 6px;border-radius:6px;word-break:break-all}</style></head>"
                + "<body><h1>" + title + "</h1><p>" + body + "</p></body></html>";
        webView.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }

    private void initTts() {
        try {
            tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
                @Override
                public void onInit(int status) {
                    if (status == TextToSpeech.SUCCESS) {
                        int result = tts.setLanguage(Locale.CHINA);
                        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                            tts.setLanguage(Locale.CHINESE);
                        }
                        tts.setSpeechRate(0.8f);
                        tts.setPitch(1.0f);
                        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                            @Override
                            public void onStart(String utteranceId) {
                                emitTtsEvent("start", utteranceId, 0);
                            }

                            @Override
                            public void onDone(String utteranceId) {
                                emitTtsEvent("end", utteranceId, 0);
                            }

                            @Override
                            public void onError(String utteranceId) {
                                emitTtsEvent("error", utteranceId, 0);
                            }

                            @Override
                            public void onRangeStart(String utteranceId, int start, int end, int frame) {
                                emitTtsEvent("boundary", utteranceId, start);
                            }
                        });
                        ttsReady = true;
                        if (pendingTtsText != null) {
                            String id = pendingTtsId;
                            String text = pendingTtsText;
                            float rate = pendingTtsRate;
                            pendingTtsId = null;
                            pendingTtsText = null;
                            tts.setSpeechRate(Math.max(0.3f, Math.min(2.0f, rate)));
                            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
                        }
                    }
                }
            });
        } catch (Exception err) {
            ttsReady = false;
        }
    }

    private void emitTtsEvent(final String kind, final String id, final int index) {
        if (webView == null) return;
        final String js = "window.speechSynthesis && window.speechSynthesis._event && window.speechSynthesis._event('"
                + kind + "', '" + id + "', " + index + ");";
        webView.post(new Runnable() {
            @Override
            public void run() {
                try {
                    webView.evaluateJavascript(js, null);
                } catch (Exception ignored) {
                }
            }
        });
    }

    public class TtsBridge {
        @JavascriptInterface
        public void speak(final String id, final String text, final float rate) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (text == null || text.isEmpty()) {
                        emitTtsEvent("error", id, 0);
                        return;
                    }
                    if (!ttsReady || tts == null) {
                        pendingTtsId = id;
                        pendingTtsText = text;
                        pendingTtsRate = rate;
                        return;
                    }
                    tts.setSpeechRate(Math.max(0.3f, Math.min(2.0f, rate)));
                    tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
                }
            });
        }

        @JavascriptInterface
        public void cancel() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    pendingTtsId = null;
                    pendingTtsText = null;
                    if (tts != null) {
                        try {
                            tts.stop();
                        } catch (Exception ignored) {
                        }
                    }
                }
            });
        }
    }

    @Override
    protected void onDestroy() {
        loaded = false;
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Exception ignored) {
            }
            tts = null;
        }
        if (server != null) {
            try {
                server.stop();
            } catch (Exception ignored) {
            }
            server = null;
        }
        if (webView != null) {
            try {
                webView.removeJavascriptInterface("AndroidTTS");
                webView.destroy();
            } catch (Exception ignored) {
            }
            webView = null;
        }
        super.onDestroy();
    }
}
