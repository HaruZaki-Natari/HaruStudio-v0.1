package com.harustudio.v01;

import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import fi.iki.elonen.NanoHTTPD;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;
import org.json.JSONTokener;

/** Opt-in, foreground-only, loopback-only MCP endpoint. No LAN plaintext exposure. */
@CapacitorPlugin(name = "HaruMcp")
public class HaruMcpPlugin extends Plugin {
    private static final int MAX_BODY = 65536;
    private static final SecureRandom RANDOM = new SecureRandom();
    private final Semaphore active = new Semaphore(4);
    private volatile McpServer server;
    private String token;
    private int port;

    @Override public void load() {
        try { token = readOrCreateToken(); } catch (Exception e) { token = null; }
        port = getContext().getSharedPreferences("haru_mcp", 0).getInt("port", 0);
        if (port < 30000 || port > 59999) { port = randomPort(); savePort(); }
    }

    private int randomPort() { return 30000 + RANDOM.nextInt(30000); }
    private void savePort() { getContext().getSharedPreferences("haru_mcp", 0).edit().putInt("port", port).apply(); }
    private File tokenFile() { return new File(getContext().getNoBackupFilesDir(), "haru-mcp-token"); }
    private String createToken() throws Exception {
        byte[] bytes = new byte[32]; RANDOM.nextBytes(bytes);
        StringBuilder value = new StringBuilder();
        for (byte b : bytes) value.append(String.format(Locale.US, "%02x", b & 255));
        File file = tokenFile();
        try (FileOutputStream out = new FileOutputStream(file, false)) {
            out.write(value.toString().getBytes(StandardCharsets.US_ASCII)); out.getFD().sync();
        }
        return value.toString();
    }
    private String readOrCreateToken() throws Exception {
        File file = tokenFile();
        if (file.exists()) {
            byte[] bytes = new byte[64];
            try (FileInputStream in = new FileInputStream(file)) {
                int count = 0, n;
                while (count < bytes.length && (n = in.read(bytes, count, bytes.length - count)) > 0) count += n;
                String value = new String(bytes, 0, count, StandardCharsets.US_ASCII);
                if (count == 64 && in.read() == -1 && value.matches("[0-9a-f]{64}")) return value;
            }
            throw new Exception("Stored token could not be read. Reset it explicitly.");
        }
        return createToken();
    }
    private synchronized void stopServer() { if (server != null) { server.stop(); server = null; } }
    private JSObject status() {
        JSObject out = new JSObject();
        out.put("running", server != null && server.isAlive());
        out.put("url", "http://127.0.0.1:" + port + "/mcp");
        out.put("token", token == null ? "" : token);
        return out;
    }
    @PluginMethod public void getStatus(PluginCall call) { call.resolve(status()); }
    @PluginMethod public synchronized void start(PluginCall call) {
        if (token == null) { call.reject("Token unavailable. Reset it first."); return; }
        try {
            if (server == null || !server.isAlive()) { server = new McpServer(port); server.start(5000, false); }
            call.resolve(status());
        } catch (Exception e) { stopServer(); call.reject("Could not start MCP on this port. Generate a new address or stop the other service.", e); }
    }
    @PluginMethod public void stop(PluginCall call) { stopServer(); call.resolve(status()); }
    @PluginMethod public synchronized void rotateToken(PluginCall call) {
        stopServer();
        try { token = createToken(); call.resolve(status()); }
        catch (Exception e) { token = null; call.reject("Could not save a new token", e); }
    }
    @PluginMethod public synchronized void rotateAddress(PluginCall call) {
        stopServer();
        int previous = port;
        do { port = randomPort(); } while (port == previous);
        savePort(); call.resolve(status());
    }
    @Override protected void handleOnPause() {
        stopServer();
        getActivity().runOnUiThread(() -> getBridge().getWebView().evaluateJavascript("window.__haruStopCloud && window.__haruStopCloud()", null));
    }
    @Override protected void handleOnDestroy() { stopServer(); }

    private class McpServer extends NanoHTTPD {
        McpServer(int port) { super("127.0.0.1", port); }
        private Response response(Response.Status status, String body) {
            Response r = newFixedLengthResponse(status, "application/json; charset=utf-8", body);
            r.addHeader("Cache-Control", "no-store");
            r.addHeader("X-Content-Type-Options", "nosniff");
            return r;
        }
        @Override public Response serve(IHTTPSession session) {
            Map<String, String> headers = session.getHeaders();
            String host = headers.getOrDefault("host", "").toLowerCase(Locale.US);
            if (!(host.equals("127.0.0.1:" + port) || host.equals("localhost:" + port)) || headers.containsKey("origin")) return response(Response.Status.FORBIDDEN, "{}");
            String authorization = headers.getOrDefault("authorization", "");
            byte[] actual = authorization.getBytes(StandardCharsets.UTF_8);
            byte[] expected = ("Bearer " + token).getBytes(StandardCharsets.UTF_8);
            if (token == null || !MessageDigest.isEqual(expected, actual)) return response(Response.Status.UNAUTHORIZED, "{}");
            if (!session.getUri().equals("/mcp")) return response(Response.Status.NOT_FOUND, "{}");
            if (session.getMethod() != Method.POST) return response(Response.Status.METHOD_NOT_ALLOWED, "{}");
            if (!headers.getOrDefault("content-type", "").toLowerCase(Locale.US).startsWith("application/json")) return response(Response.Status.BAD_REQUEST, "{}");
            int length;
            try { length = Integer.parseInt(headers.getOrDefault("content-length", "-1")); }
            catch (Exception e) { return response(Response.Status.BAD_REQUEST, "{}"); }
            if (length < 1 || length > MAX_BODY || headers.containsKey("transfer-encoding")) return response(Response.Status.BAD_REQUEST, "{}");
            if (!active.tryAcquire()) return response(Response.Status.SERVICE_UNAVAILABLE, "{}");
            try {
                Map<String, String> files = new HashMap<>();
                session.parseBody(files);
                String body = files.get("postData");
                Object json = new JSONTokener(body == null ? "" : body).nextValue();
                if (!(json instanceof JSONObject)) return response(Response.Status.BAD_REQUEST, "{}");
                String result = dispatch((JSONObject) json);
                if (result == null) return response(Response.Status.SERVICE_UNAVAILABLE, "{}");
                if ("null".equals(result)) return newFixedLengthResponse(Response.Status.ACCEPTED, "application/json", "");
                return response(Response.Status.OK, result);
            } catch (Exception e) { return response(Response.Status.BAD_REQUEST, "{}"); }
            finally { active.release(); }
        }
        private String dispatch(JSONObject message) throws InterruptedException {
            CountDownLatch done = new CountDownLatch(1);
            AtomicReference<String> answer = new AtomicReference<>();
            long deadline = SystemClock.elapsedRealtime() + 5000;
            String script = "window.__haruMcpDispatch ? JSON.stringify(window.__haruMcpDispatch(JSON.parse(" + JSONObject.quote(message.toString()) + "))) : null";
            getActivity().runOnUiThread(() -> {
                if (server != this || SystemClock.elapsedRealtime() > deadline) { done.countDown(); return; }
                getBridge().getWebView().evaluateJavascript(script, value -> {
                    try {
                        Object decoded = new JSONTokener(value).nextValue();
                        if (decoded instanceof String) answer.set((String) decoded);
                    } catch (Exception ignored) { }
                    done.countDown();
                });
            });
            return done.await(5, TimeUnit.SECONDS) ? answer.get() : null;
        }
    }
}
