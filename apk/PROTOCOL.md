# RustFront LAN Multiplayer Protocol (`rustfront-relay-v1`)

The Android wrapper embeds a raw-Java WebSocket relay server that listens on
`0.0.0.0:8765` (configurable via `startRelay(port)`). It has no dependencies,
speaks RFC 6455, supports text messages of any size up to 2 MB (including
fragmented frames), ping/pong and clean close, and allows up to **12 concurrent
connections** (comfortably supports 10 players). No internet connection is
needed; all traffic stays on the local Wi-Fi network.

## JavaScript Bridge (`window.Android`)

The Android WebView injects a `@JavascriptInterface` object named `Android`.
All methods are synchronous (they return immediately) and callable from any
frame after page load.

| Call | Returns | Description |
|------|---------|-------------|
| `window.Android.getLocalIp()` | `string` | Device Wi-Fi/IPv4 LAN address, e.g. `"192.168.1.42"`. Empty string if no LAN interface is up. |
| `window.Android.startRelay(port)` | `boolean` | Starts the WebSocket relay bound to `0.0.0.0:<port>`. `port` is an integer (use `8765`). Returns `true` on success. Calling again on the same port while running returns `true`; a different port restarts the relay. |
| `window.Android.startRelay()` | `boolean` | Same as `startRelay(8765)`. |
| `window.Android.stopRelay()` | `boolean` | Stops the relay and disconnects all clients. Always returns `true`. |
| `window.Android.isRelayRunning()` | `boolean` | Whether the relay server is currently running. |
| `window.Android.getRelayPort()` | `number` | Last/current relay port (default `8765`). |
| `window.Android.getRelayUrl()` | `string` | `ws://<getLocalIp()>:<port>` when the relay is running, otherwise `""`. Useful to display the join address to other players. |
| `window.Android.vibrate(ms)` | `void` | Optional haptic feedback (clamped to 1–1000 ms). |

`window.onAndroidBack` (optional JS function) or the `androidback` DOM event is
fired when the hardware Back button is pressed and the WebView has no history
to go back to. The WebView may then call `stopRelay()`/exit as desired.

### Typical game-side usage

```js
const isAndroid = !!(window.Android && window.Android.startRelay);

// HOST
if (isAndroid) {
  const ip = window.Android.getLocalIp();          // e.g. "192.168.1.42"
  if (window.Android.startRelay(8765)) {
    const url = window.Android.getRelayUrl();      // "ws://192.168.1.42:8765"
    showJoinAddress(url);
    const hostWs = new WebSocket("ws://127.0.0.1:8765"); // host can also connect locally
    // ... normal WebSocket JSON messaging ...
  }
}

// CLIENT (same APK on another phone on the same Wi-Fi)
const ws = new WebSocket("ws://192.168.1.42:8765");
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  // msg.from = sender id, msg.type/... = game payload
};

// On teardown / leaving lobby:
if (isAndroid) window.Android.stopRelay();
```

The relay is a dumb, generic JSON message bus: the game defines its own
message `type`s. The server only interprets `to` and `from`.

## WebSocket endpoint

- URL: `ws://<host-ip>:8765/` (path is ignored; any path works)
- Subprotocols: none required. Text frames carry UTF-8 JSON.
- Max frame/message size: 2 MB. Binary frames are accepted and ignored.
- The server sends WebSocket Ping only if needed; it answers client Pings with
  Pongs automatically. Clients should send JSON text frames.

## Connection lifecycle

1. Client connects. Server assigns a monotonically increasing numeric id
   (`1, 2, 3, ...`) and sends to the new client:

   ```json
   {"type":"welcome","id":2,"max":12,"protocol":"rustfront-relay-v1","clients":[1]}
   ```

   `clients` lists ids that were already connected (before this client).
   If the server is full (12 clients), it responds with HTTP 503 and closes.

2. Every already-connected client receives:

   ```json
   {"type":"join","id":2}
   ```

3. When a client disconnects (or sends a Close frame), all remaining clients
   receive:

   ```json
   {"type":"leave","id":2}
   ```

## Message relay semantics

For every text message received from client `S`:

- The server parses the top-level JSON object fields.
- **Sender id**: the server sets a top-level `"from": S` field. If the message
  already had `"from"`, it is overwritten with the authoritative sender id.
- **Targeted routing**: if the top-level object contains `"to": <id>`
  (number or numeric string), the message is delivered **only** to the client
  with that id. If no such client exists, the sender receives:

  ```json
  {"type":"error","error":"no_such_client","to":99}
  ```

- **Broadcast**: otherwise the message is sent to **all other connected
  clients** (not echoed back to the sender).
- Non-object / invalid JSON text is wrapped as:

  ```json
  {"type":"message","from":3,"data":"<original text escaped as a JSON string>"}
  ```

### Example exchange

Client 1 sends:

```json
{"type":"state","tick":42,"units":[]}
```

Client 2 and 3 receive:

```json
{"from":1,"type":"state","tick":42,"units":[]}
```

Client 2 sends a private order to client 1:

```json
{"to":1,"type":"order","unit":"tank","x":10,"y":20}
```

Only client 1 receives:

```json
{"from":2,"to":1,"type":"order","unit":"tank","x":10,"y":20}
```

Note: `to` is preserved in the delivered message, so clients can ignore or
display it as they like. `from` is always added/overwritten by the server.

## Implementation notes

- Source: `src/com/arshia/rustfront/RelayServer.java` (pure Java, no Android
  imports, also runnable standalone: `java -cp <classes> com.arshia.rustfront.RelayServer 8765`).
- Each client has a dedicated reader thread; writes are serialized per client
  with a lock; client table is synchronized. Broadcasts iterate over a snapshot.
- Handshake: RFC 6455 `Sec-WebSocket-Accept` = Base64(SHA-1(key + GUID)).
- Frames: masked client frames required; 7-bit, 16-bit and 64-bit payload
  lengths; fragmented text messages reassembled; Ping -> Pong; Close echoed.
- Cleartext `ws://` is allowed by the app manifest (`usesCleartextTraffic=true`)
  and WebView mixed-content settings.
