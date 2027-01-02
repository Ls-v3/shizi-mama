package com.shizileyuan.app;

import android.content.res.AssetManager;
import android.util.Log;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MiniHttpServer {
    private static final String TAG = "MiniHttpServer";
    private static final int BUFFER_SIZE = 64 * 1024;

    private final File rootDir;
    private final AssetManager assets;
    private final String polyfillAsset;

    private ServerSocket serverSocket;
    private ExecutorService executor;
    private volatile boolean running;
    private int port;

    public MiniHttpServer(File rootDir, AssetManager assets, String polyfillAsset) {
        this.rootDir = rootDir;
        this.assets = assets;
        this.polyfillAsset = polyfillAsset;
    }

    public void start() throws IOException {
        serverSocket = new ServerSocket(0, 32, InetAddress.getByName("127.0.0.1"));
        port = serverSocket.getLocalPort();
        running = true;
        executor = Executors.newCachedThreadPool();
        Thread acceptThread = new Thread(new Runnable() {
            @Override
            public void run() {
                acceptLoop();
            }
        }, "mini-http-accept");
        acceptThread.setDaemon(true);
        acceptThread.start();
    }

    public int getPort() {
        return port;
    }

    public void stop() {
        running = false;
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (IOException ignored) {
        }
        if (executor != null) executor.shutdownNow();
    }

    private void acceptLoop() {
        while (running) {
            try {
                final Socket socket = serverSocket.accept();
                executor.execute(new Runnable() {
                    @Override
                    public void run() {
                        handle(socket);
                    }
                });
            } catch (IOException err) {
                if (running) Log.w(TAG, "accept failed: " + err.getMessage());
            }
        }
    }

    private void handle(Socket socket) {
        try {
            socket.setSoTimeout(15000);
            InputStream rawIn = socket.getInputStream();
            BufferedReader reader = new BufferedReader(new InputStreamReader(rawIn, StandardCharsets.ISO_8859_1));
            String requestLine = reader.readLine();
            if (requestLine == null || requestLine.isEmpty()) return;
            String[] parts = requestLine.split(" ");
            if (parts.length < 2) return;
            String method = parts[0].toUpperCase(Locale.ROOT);
            String target = parts[1];

            long rangeStart = -1;
            long rangeEnd = -1;
            String line;
            while ((line = reader.readLine()) != null && !line.isEmpty()) {
                String lower = line.toLowerCase(Locale.ROOT);
                if (lower.startsWith("range:")) {
                    String spec = line.substring(6).trim();
                    if (spec.toLowerCase(Locale.ROOT).startsWith("bytes=")) {
                        String[] ranges = spec.substring(6).split("-", -1);
                        try {
                            if (ranges.length > 0 && !ranges[0].trim().isEmpty()) {
                                rangeStart = Long.parseLong(ranges[0].trim());
                            }
                            if (ranges.length > 1 && !ranges[1].trim().isEmpty()) {
                                rangeEnd = Long.parseLong(ranges[1].trim());
                            }
                        } catch (NumberFormatException ignored) {
                        }
                    }
                }
            }

            OutputStream out = socket.getOutputStream();
            if (!method.equals("GET") && !method.equals("HEAD")) {
                writeSimple(out, 405, "Method Not Allowed", "Method Not Allowed");
                return;
            }
            boolean headOnly = method.equals("HEAD");

            String path = target;
            int query = path.indexOf('?');
            if (query >= 0) path = path.substring(0, query);
            int hash = path.indexOf('#');
            if (hash >= 0) path = path.substring(0, hash);
            try {
                path = URLDecoder.decode(path, "UTF-8");
            } catch (Exception ignored) {
            }
            if (!path.startsWith("/")) path = "/" + path;
            if (path.equals("/") || path.endsWith("/")) path = path + "index.html";

            if (path.equals("/index.html")) {
                File indexFile = new File(rootDir, "index.html");
                if (!isInsideRoot(indexFile)) {
                    writeSimple(out, 403, "Forbidden", "Forbidden");
                    return;
                }
                if (!indexFile.isFile() || !indexFile.canRead()) {
                    writeSimple(out, 404, "Not Found", "index.html not found");
                    return;
                }
                String html = readTextFile(indexFile);
                String polyfill = readAsset(polyfillAsset);
                if (polyfill != null && !polyfill.isEmpty()) {
                    String tag = "<script>\n" + polyfill + "\n</script>\n";
                    int headEnd = html.toLowerCase(Locale.ROOT).indexOf("</head>");
                    if (headEnd >= 0) {
                        html = html.substring(0, headEnd) + tag + html.substring(headEnd);
                    } else {
                        html = tag + html;
                    }
                }
                byte[] body = html.getBytes(StandardCharsets.UTF_8);
                writeInjectedHtml(out, body, headOnly);
                return;
            }

            File file = new File(rootDir, path.substring(1));
            if (!isInsideRoot(file)) {
                writeSimple(out, 403, "Forbidden", "Forbidden");
                return;
            }
            if (file.isDirectory()) {
                file = new File(file, "index.html");
                if (!isInsideRoot(file)) {
                    writeSimple(out, 403, "Forbidden", "Forbidden");
                    return;
                }
            }
            if (!file.isFile() || !file.canRead()) {
                writeSimple(out, 404, "Not Found", "Not Found");
                return;
            }

            String mime = mimeType(file.getName());
            long total = file.length();
            if (total == 0) {
                String head = "HTTP/1.1 200 OK\r\nContent-Type: " + mime + "\r\nContent-Length: 0\r\nAccept-Ranges: bytes\r\nConnection: close\r\n\r\n";
                out.write(head.getBytes(StandardCharsets.ISO_8859_1));
                out.flush();
                return;
            }

            long start = 0;
            long end = total - 1;
            boolean partial = false;
            if (rangeStart >= 0) {
                start = rangeStart;
                if (rangeEnd >= 0 && rangeEnd < end) end = rangeEnd;
                if (start >= total || start > end) {
                    String head = "HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */" + total + "\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                    out.write(head.getBytes(StandardCharsets.ISO_8859_1));
                    out.flush();
                    return;
                }
                partial = true;
            } else if (rangeEnd > 0) {
                start = Math.max(0, total - rangeEnd);
                end = total - 1;
                partial = true;
            }
            writeFile(out, file, start, end, total, partial, headOnly, mime);
        } catch (IOException ignored) {
        } finally {
            try {
                socket.close();
            } catch (IOException ignored) {
            }
        }
    }

    private boolean isInsideRoot(File file) throws IOException {
        String rootPath = rootDir.getCanonicalPath();
        String filePath = file.getCanonicalPath();
        return filePath.equals(rootPath) || filePath.startsWith(rootPath + File.separator);
    }

    private void writeInjectedHtml(OutputStream out, byte[] body, boolean headOnly) throws IOException {
        String head = "HTTP/1.1 200 OK\r\n"
                + "Content-Type: text/html; charset=utf-8\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Cache-Control: no-store\r\n"
                + "Connection: close\r\n\r\n";
        out.write(head.getBytes(StandardCharsets.ISO_8859_1));
        if (!headOnly) out.write(body);
        out.flush();
    }

    private void writeFile(OutputStream out, File file, long start, long end, long total, boolean partial, boolean headOnly, String contentType) throws IOException {
        long length = end - start + 1;
        int status = partial ? 206 : 200;
        StringBuilder head = new StringBuilder();
        head.append("HTTP/1.1 ").append(status).append(partial ? " Partial Content" : " OK").append("\r\n");
        head.append("Content-Type: ").append(contentType).append("\r\n");
        head.append("Content-Length: ").append(length).append("\r\n");
        head.append("Accept-Ranges: bytes\r\n");
        if (partial) {
            head.append("Content-Range: bytes ").append(start).append("-").append(end).append("/").append(total).append("\r\n");
        }
        head.append("Cache-Control: no-cache\r\n");
        head.append("Connection: close\r\n\r\n");
        out.write(head.toString().getBytes(StandardCharsets.ISO_8859_1));
        if (headOnly) {
            out.flush();
            return;
        }
        FileInputStream in = new FileInputStream(file);
        try {
            long toSkip = start;
            while (toSkip > 0) {
                long skipped = in.skip(toSkip);
                if (skipped <= 0) break;
                toSkip -= skipped;
            }
            byte[] buffer = new byte[BUFFER_SIZE];
            long remaining = length;
            while (remaining > 0) {
                int want = (int) Math.min(buffer.length, remaining);
                int read = in.read(buffer, 0, want);
                if (read <= 0) break;
                out.write(buffer, 0, read);
                remaining -= read;
            }
            out.flush();
        } finally {
            try {
                in.close();
            } catch (IOException ignored) {
            }
        }
    }

    private void writeSimple(OutputStream out, int status, String statusText, String bodyText) throws IOException {
        byte[] body = bodyText.getBytes(StandardCharsets.UTF_8);
        String head = "HTTP/1.1 " + status + " " + statusText + "\r\n"
                + "Content-Type: text/plain; charset=utf-8\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Connection: close\r\n\r\n";
        out.write(head.getBytes(StandardCharsets.ISO_8859_1));
        out.write(body);
        out.flush();
    }

    private String readTextFile(File file) throws IOException {
        FileInputStream in = new FileInputStream(file);
        try {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int read;
            while ((read = in.read(chunk)) > 0) {
                buffer.write(chunk, 0, read);
            }
            return new String(buffer.toByteArray(), StandardCharsets.UTF_8);
        } finally {
            try {
                in.close();
            } catch (IOException ignored) {
            }
        }
    }

    private String readAsset(String name) {
        if (name == null || assets == null) return null;
        InputStream in = null;
        try {
            in = assets.open(name);
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[4096];
            int read;
            while ((read = in.read(chunk)) > 0) {
                buffer.write(chunk, 0, read);
            }
            return new String(buffer.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException err) {
            return null;
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (IOException ignored) {
                }
            }
        }
    }

    private static String mimeType(String name) {
        String lower = name.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".js")) return "text/javascript; charset=utf-8";
        if (lower.endsWith(".json")) return "application/json; charset=utf-8";
        if (lower.endsWith(".webmanifest")) return "application/manifest+json; charset=utf-8";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".mp4")) return "video/mp4";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".ttf")) return "font/ttf";
        if (lower.endsWith(".txt")) return "text/plain; charset=utf-8";
        return "application/octet-stream";
    }
}
