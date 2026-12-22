package com.arshia.rustfront;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Small dependency-free RFC6455 WebSocket relay server for LAN play.
 * Pure Java (no Android imports) so it can also be run standalone for tests.
 *
 * Protocol (rustfront-relay-v1):
 *   - Server assigns each connection a numeric id and sends
 *     {"type":"welcome","id":N,"max":12,"clients":[...]}
 *   - Others receive {"type":"join","id":N} / {"type":"leave","id":N}
 *   - Text JSON objects are relayed unchanged except that the top-level
 *     "from" field is set to the sender's id.
 *   - If a top-level "to" field is present, the message is delivered only to
 *     that client id; otherwise it is broadcast to every other client.
 */
public class RelayServer {
    public static final int DEFAULT_PORT = 8765;
    public static final int MAX_CLIENTS = 12;
    public static final int MAX_FRAME_BYTES = 2 * 1024 * 1024;
    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final char[] B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();

    public interface Listener {
        void onLog(String message);
    }

    private final int port;
    private final Listener listener;
    private ServerSocket serverSocket;
    private Thread acceptThread;
    private volatile boolean running;
    private final Object clientsLock = new Object();
    private final Map<Integer, Client> clients = new HashMap<Integer, Client>();
    private final AtomicInteger nextId = new AtomicInteger(1);

    public RelayServer(int port, Listener listener) {
        this.port = port;
        this.listener = listener;
    }

    public RelayServer(int port) {
        this(port, null);
    }

    private void log(String msg) {
        Listener l = listener;
        if (l != null) l.onLog(msg);
        else System.out.println("[Relay] " + msg);
    }

    public synchronized boolean start() throws IOException {
        if (running) return true;
        ServerSocket ss = new ServerSocket();
        ss.setReuseAddress(true);
        ss.bind(new InetSocketAddress("0.0.0.0", port), 32);
        serverSocket = ss;
        running = true;
        acceptThread = new Thread(new Runnable() {
            @Override public void run() { acceptLoop(); }
        }, "relay-accept-" + port);
        acceptThread.setDaemon(true);
        acceptThread.start();
        log("listening on 0.0.0.0:" + port);
        return true;
    }

    public synchronized void stop() {
        if (!running) return;
        running = false;
        try { if (serverSocket != null) serverSocket.close(); } catch (IOException ignored) {}
        List<Client> snapshot;
        synchronized (clientsLock) {
            snapshot = new ArrayList<Client>(clients.values());
            clients.clear();
        }
        for (Client c : snapshot) c.close();
        if (acceptThread != null) acceptThread.interrupt();
        serverSocket = null;
        acceptThread = null;
        log("stopped");
    }

    public boolean isRunning() { return running; }
    public int getPort() { return port; }

    private void acceptLoop() {
        while (running) {
            try {
                final Socket sock = serverSocket.accept();
                sock.setTcpNoDelay(true);
                if (sock.getInetAddress() != null) log("connection from " + sock.getInetAddress().getHostAddress());
                int count;
                synchronized (clientsLock) { count = clients.size(); }
                if (count >= MAX_CLIENTS) {
                    try {
                        OutputStream os = sock.getOutputStream();
                        os.write(("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nContent-Length: 0\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
                        os.flush();
                    } catch (IOException ignored) {}
                    try { sock.close(); } catch (IOException ignored) {}
                    continue;
                }
                Thread t = new Thread(new Runnable() {
                    @Override public void run() { handleSocket(sock); }
                }, "relay-client");
                t.setDaemon(true);
                t.start();
            } catch (IOException e) {
                if (running) log("accept error: " + e.getMessage());
                if (!running) break;
            } catch (Throwable t) {
                if (running) log("accept unexpected: " + t);
            }
        }
    }

    private void handleSocket(Socket sock) {
        Client client = null;
        try {
            sock.setSoTimeout(15000);
            InputStream in = sock.getInputStream();
            OutputStream out = sock.getOutputStream();
            String key = readHandshake(in);
            if (key == null) {
                sock.close();
                return;
            }
            String accept = base64(sha1((key + WS_GUID).getBytes(StandardCharsets.US_ASCII)));
            String resp = "HTTP/1.1 101 Switching Protocols\r\n" +
                    "Upgrade: websocket\r\n" +
                    "Connection: Upgrade\r\n" +
                    "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
            out.write(resp.getBytes(StandardCharsets.US_ASCII));
            out.flush();
            sock.setSoTimeout(0);

            int id = nextId.getAndIncrement();
            client = new Client(id, sock, in, out);
            List<Integer> existing = new ArrayList<Integer>();
            synchronized (clientsLock) {
                for (Integer cid : clients.keySet()) existing.add(cid);
                clients.put(id, client);
            }
            Collections.sort(existing);
            StringBuilder sb = new StringBuilder();
            sb.append("{\"type\":\"welcome\",\"id\":").append(id)
              .append(",\"max\":").append(MAX_CLIENTS)
              .append(",\"protocol\":\"rustfront-relay-v1\",\"clients\":[");
            for (int i = 0; i < existing.size(); i++) {
                if (i > 0) sb.append(',');
                sb.append(existing.get(i));
            }
            sb.append("]}");
            client.sendText(sb.toString());
            broadcastRaw("{\"type\":\"join\",\"id\":" + id + "}", id);
            log("client " + id + " joined (" + (existing.size() + 1) + " connected)");

            readLoop(client);
        } catch (Throwable t) {
            if (running && !(t instanceof IOException)) log("client error: " + t);
        } finally {
            if (client != null) {
                boolean removed;
                synchronized (clientsLock) { removed = clients.remove(client.id) != null; }
                client.close();
                if (removed) {
                    broadcastRaw("{\"type\":\"leave\",\"id\":" + client.id + "}", client.id);
                    log("client " + client.id + " left");
                }
            } else {
                try { sock.close(); } catch (IOException ignored) {}
            }
        }
    }

    private String readHandshake(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int state = 0;
        int b;
        while ((b = in.read()) != -1) {
            buf.write(b);
            if (buf.size() > 16384) return null;
            if (state == 0 && b == '\r') state = 1;
            else if (state == 1 && b == '\n') state = 2;
            else if (state == 2 && b == '\r') state = 3;
            else if (state == 3 && b == '\n') break;
            else state = (b == '\r') ? 1 : 0;
        }
        if (buf.size() == 0) return null;
        String req = new String(buf.toByteArray(), StandardCharsets.ISO_8859_1);
        String key = null;
        String[] lines = req.split("\r\n");
        for (String line : lines) {
            int colon = line.indexOf(':');
            if (colon > 0) {
                String name = line.substring(0, colon).trim();
                if (name.equalsIgnoreCase("Sec-WebSocket-Key")) {
                    key = line.substring(colon + 1).trim();
                }
            }
        }
        if (key == null || key.length() == 0) {
            // Not a valid WebSocket handshake
            return null;
        }
        return key;
    }

    private void readLoop(Client client) throws IOException {
        InputStream in = client.in;
        ByteArrayOutputStream fragments = null;
        int fragmentOpcode = -1;
        while (running && !client.closed) {
            int b0 = in.read();
            if (b0 < 0) break;
            int b1 = in.read();
            if (b1 < 0) break;
            boolean fin = (b0 & 0x80) != 0;
            int opcode = b0 & 0x0F;
            boolean masked = (b1 & 0x80) != 0;
            long len = b1 & 0x7F;
            if (len == 126) {
                len = ((long) readByte(in) << 8) | readByte(in);
            } else if (len == 127) {
                len = 0;
                for (int i = 0; i < 8; i++) len = (len << 8) | readByte(in);
            }
            if (len < 0 || len > MAX_FRAME_BYTES) {
                client.sendClose(1009, "message too big");
                break;
            }
            byte[] mask = null;
            if (masked) {
                mask = new byte[4];
                readFully(in, mask, 0, 4);
            } else {
                // RFC6455: clients MUST mask frames.
                client.sendClose(1002, "unmasked frame");
                break;
            }
            byte[] payload = new byte[(int) len];
            readFully(in, payload, 0, (int) len);
            for (int i = 0; i < payload.length; i++) {
                payload[i] ^= mask[i & 3];
            }

            if (opcode == 0x8) { // close
                String reason = "";
                if (payload.length >= 2) {
                    int code = ((payload[0] & 0xFF) << 8) | (payload[1] & 0xFF);
                    try { client.sendClose(code, ""); } catch (IOException ignored) {}
                    reason = "code=" + code;
                } else {
                    try { client.sendClose(1000, ""); } catch (IOException ignored) {}
                }
                break;
            } else if (opcode == 0x9) { // ping
                client.sendFrame(0xA, payload, 0, payload.length);
                continue;
            } else if (opcode == 0xA) { // pong
                continue;
            } else if (opcode == 0x1 || opcode == 0x2) { // text or binary
                if (fin) {
                    if (opcode == 0x1) handleText(client, new String(payload, StandardCharsets.UTF_8));
                    // binary frames are ignored
                } else {
                    fragments = new ByteArrayOutputStream();
                    fragments.write(payload);
                    fragmentOpcode = opcode;
                }
            } else if (opcode == 0x0) { // continuation
                if (fragments == null) {
                    client.sendClose(1002, "unexpected continuation");
                    break;
                }
                if (fragments.size() + payload.length > MAX_FRAME_BYTES) {
                    client.sendClose(1009, "message too big");
                    break;
                }
                fragments.write(payload);
                if (fin) {
                    byte[] full = fragments.toByteArray();
                    fragments = null;
                    if (fragmentOpcode == 0x1) {
                        handleText(client, new String(full, StandardCharsets.UTF_8));
                    }
                    fragmentOpcode = -1;
                }
            } else {
                client.sendClose(1002, "unsupported opcode");
                break;
            }
        }
    }

    private static int readByte(InputStream in) throws IOException {
        int b = in.read();
        if (b < 0) throw new IOException("unexpected EOF");
        return b;
    }

    private static void readFully(InputStream in, byte[] buf, int off, int len) throws IOException {
        int got = 0;
        while (got < len) {
            int n = in.read(buf, off + got, len - got);
            if (n < 0) throw new IOException("unexpected EOF");
            got += n;
        }
    }

    private void handleText(Client sender, String text) {
        if (text == null) return;
        String trimmed = text.trim();
        String out = null;
        Integer toId = null;
        boolean isObject = trimmed.startsWith("{") && trimmed.endsWith("}");
        if (isObject) {
            Map<String, Field> fields = scanTopLevelFields(trimmed);
            if (fields == null) {
                isObject = false;
            } else {
                Field toField = fields.get("to");
                if (toField != null) toId = parseIdValue(trimmed.substring(toField.valStart, toField.valEnd));
                out = injectFrom(trimmed, fields, sender.id);
            }
        }
        if (out == null) {
            out = "{\"type\":\"message\",\"from\":" + sender.id + ",\"data\":\"" + escapeJson(text) + "\"}";
        }
        if (toId != null) {
            Client target = null;
            synchronized (clientsLock) { target = clients.get(toId); }
            if (target != null) {
                try { target.sendText(out); } catch (IOException ignored) {}
            } else {
                try {
                    sender.sendText("{\"type\":\"error\",\"error\":\"no_such_client\",\"to\":" + toId + "}");
                } catch (IOException ignored) {}
            }
        } else {
            broadcastRaw(out, sender.id);
        }
    }

    private void broadcastRaw(String text, int excludeId) {
        List<Client> snapshot;
        synchronized (clientsLock) {
            snapshot = new ArrayList<Client>(clients.values());
        }
        for (Client c : snapshot) {
            if (c.id == excludeId) continue;
            try { c.sendText(text); } catch (IOException ignored) {}
        }
    }

    private static Integer parseIdValue(String raw) {
        String v = raw.trim();
        if (v.startsWith("\"") && v.endsWith("\"") && v.length() >= 2) v = v.substring(1, v.length() - 1);
        try {
            return Integer.valueOf(Integer.parseInt(v.trim()));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String injectFrom(String obj, Map<String, Field> fields, int fromId) {
        Field fromField = fields.get("from");
        String fromToken = "\"from\":" + fromId;
        if (fromField != null) {
            // Replace value of first top-level "from" with the authoritative sender id.
            return obj.substring(0, fromField.valStart) + fromId + obj.substring(fromField.valEnd);
        }
        if (fields.isEmpty()) {
            return "{" + fromToken + "}";
        }
        // Insert right after the opening brace (preserve leading whitespace after '{').
        return "{" + fromToken + "," + obj.substring(1);
    }

    private static String escapeJson(String s) {
        StringBuilder sb = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
                    else sb.append(c);
            }
        }
        return sb.toString();
    }

    private static class Field {
        int valStart;
        int valEnd;
    }

    /** Scans only the top-level fields of a JSON object; returns null if malformed. */
    private static Map<String, Field> scanTopLevelFields(String s) {
        Map<String, Field> map = new HashMap<String, Field>();
        int n = s.length();
        int i = 0;
        if (i >= n || s.charAt(i) != '{') return null;
        i++;
        while (true) {
            i = skipWs(s, i);
            if (i >= n) return null;
            char c = s.charAt(i);
            if (c == '}') return map;
            if (c != '"') return null;
            int keyStart = i;
            int keyEnd = scanString(s, i);
            if (keyEnd < 0) return null;
            String key = decodeSimpleString(s.substring(keyStart + 1, keyEnd - 1));
            i = skipWs(s, keyEnd);
            if (i >= n || s.charAt(i) != ':') return null;
            i = skipWs(s, i + 1);
            int valStart = i;
            int valEnd = scanValue(s, i);
            if (valEnd < 0) return null;
            Field f = new Field();
            f.valStart = valStart;
            f.valEnd = valEnd;
            if (!map.containsKey(key)) map.put(key, f);
            i = skipWs(s, valEnd);
            if (i >= n) return null;
            c = s.charAt(i);
            if (c == ',') { i++; continue; }
            if (c == '}') return map;
            return null;
        }
    }

    private static int skipWs(String s, int i) {
        while (i < s.length()) {
            char c = s.charAt(i);
            if (c == ' ' || c == '\t' || c == '\r' || c == '\n') i++;
            else break;
        }
        return i;
    }

    /** Returns index just past closing quote, or -1. */
    private static int scanString(String s, int i) {
        if (i >= s.length() || s.charAt(i) != '"') return -1;
        i++;
        while (i < s.length()) {
            char c = s.charAt(i);
            if (c == '\\') { i += 2; continue; }
            if (c == '"') return i + 1;
            i++;
        }
        return -1;
    }

    private static int scanValue(String s, int i) {
        int n = s.length();
        if (i >= n) return -1;
        char c = s.charAt(i);
        if (c == '"') return scanString(s, i);
        if (c == '{' || c == '[') {
            int depth = 0;
            while (i < n) {
                char ch = s.charAt(i);
                if (ch == '"') {
                    int e = scanString(s, i);
                    if (e < 0) return -1;
                    i = e;
                    continue;
                }
                if (ch == '{' || ch == '[') depth++;
                else if (ch == '}' || ch == ']') {
                    depth--;
                    if (depth == 0) return i + 1;
                }
                i++;
            }
            return -1;
        }
        int start = i;
        while (i < n) {
            char ch = s.charAt(i);
            if (ch == ',' || ch == '}' || ch == ']' || ch == ' ' || ch == '\t' || ch == '\r' || ch == '\n') break;
            i++;
        }
        return i > start ? i : -1;
    }

    private static String decodeSimpleString(String s) {
        if (s.indexOf('\\') < 0) return s;
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\' && i + 1 < s.length()) {
                char e = s.charAt(++i);
                switch (e) {
                    case 'n': sb.append('\n'); break;
                    case 'r': sb.append('\r'); break;
                    case 't': sb.append('\t'); break;
                    case 'b': sb.append('\b'); break;
                    case 'f': sb.append('\f'); break;
                    case 'u':
                        if (i + 4 < s.length()) {
                            try {
                                sb.append((char) Integer.parseInt(s.substring(i + 1, i + 5), 16));
                                i += 4;
                            } catch (NumberFormatException ex) { sb.append('u'); }
                        }
                        break;
                    default: sb.append(e);
                }
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    private static byte[] sha1(byte[] data) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            return md.digest(data);
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    /** Minimal Base64 encoder (java.util.Base64 requires Android API 26). */
    private static String base64(byte[] data) {
        StringBuilder sb = new StringBuilder(((data.length + 2) / 3) * 4);
        int i = 0;
        while (i < data.length) {
            int b0 = data[i++] & 0xFF;
            int b1 = (i < data.length) ? (data[i++] & 0xFF) : -1;
            int b2 = (i < data.length) ? (data[i++] & 0xFF) : -1;
            sb.append(B64[b0 >> 2]);
            if (b1 < 0) {
                sb.append(B64[(b0 & 0x03) << 4]);
                sb.append("==");
            } else {
                sb.append(B64[((b0 & 0x03) << 4) | (b1 >> 4)]);
                if (b2 < 0) {
                    sb.append(B64[(b1 & 0x0F) << 2]);
                    sb.append('=');
                } else {
                    sb.append(B64[((b1 & 0x0F) << 2) | (b2 >> 6)]);
                    sb.append(B64[b2 & 0x3F]);
                }
            }
        }
        return sb.toString();
    }

    private class Client {
        final int id;
        final Socket socket;
        final InputStream in;
        final OutputStream out;
        final Object sendLock = new Object();
        volatile boolean closed;

        Client(int id, Socket socket, InputStream in, OutputStream out) {
            this.id = id;
            this.socket = socket;
            this.in = in;
            this.out = out;
        }

        void sendText(String text) throws IOException {
            byte[] data = text.getBytes(StandardCharsets.UTF_8);
            sendFrame(0x1, data, 0, data.length);
        }

        void sendFrame(int opcode, byte[] data, int off, int len) throws IOException {
            if (closed) throw new IOException("closed");
            synchronized (sendLock) {
                ByteArrayOutputStream frame = new ByteArrayOutputStream(len + 10);
                frame.write(0x80 | (opcode & 0x0F));
                if (len < 126) {
                    frame.write(len);
                } else if (len <= 0xFFFF) {
                    frame.write(126);
                    frame.write((len >> 8) & 0xFF);
                    frame.write(len & 0xFF);
                } else {
                    frame.write(127);
                    long l = len;
                    for (int i = 7; i >= 0; i--) frame.write((int) ((l >> (8 * i)) & 0xFF));
                }
                frame.write(data, off, len);
                out.write(frame.toByteArray());
                out.flush();
            }
        }

        void sendClose(int code, String reason) throws IOException {
            byte[] r = reason == null ? new byte[0] : reason.getBytes(StandardCharsets.UTF_8);
            byte[] payload = new byte[2 + r.length];
            payload[0] = (byte) ((code >> 8) & 0xFF);
            payload[1] = (byte) (code & 0xFF);
            System.arraycopy(r, 0, payload, 2, r.length);
            try { sendFrame(0x8, payload, 0, payload.length); } catch (IOException ignored) {}
        }

        void close() {
            if (closed) return;
            closed = true;
            try { socket.close(); } catch (IOException ignored) {}
        }
    }

    /** Standalone entry point used by the Node relay test. */
    public static void main(String[] args) throws Exception {
        int p = args.length > 0 ? Integer.parseInt(args[0]) : DEFAULT_PORT;
        final RelayServer server = new RelayServer(p);
        server.start();
        System.out.println("READY " + p);
        System.out.flush();
        Runtime.getRuntime().addShutdownHook(new Thread(new Runnable() {
            @Override public void run() { server.stop(); }
        }));
        while (server.isRunning()) {
            try { Thread.sleep(1000); } catch (InterruptedException e) { break; }
        }
    }
}
