// Minimal RF LAN relay: broadcasts every text frame to all other connected clients.
// Usage: node relay-server.mjs [port]   (default 8765)
// The Android wrapper can use any WebSocket server that broadcasts text frames this way.
import http from 'node:http';
import crypto from 'node:crypto';

const PORT = parseInt(process.argv[2] || '8765', 10);
const HOST = process.argv[3] || '0.0.0.0';
const clients = new Set();

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Rust Front LAN relay is running. Connect with WebSocket on ws://<ip>:' + PORT + '\n');
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  clients.add(socket);
  let buf = Buffer.alloc(0);
  socket.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) break;
      const op = buf[0] & 0x0f;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) break; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const masked = (buf[1] & 0x80) !== 0;
      const maskOff = off; if (masked) off += 4;
      if (buf.length < off + len) break;
      let payload = buf.subarray(off, off + len);
      if (masked) { const mask = buf.subarray(maskOff, maskOff + 4); payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3]; }
      buf = buf.subarray(off + len);
      if (op === 0x1) {
        const text = payload.toString('utf8');
        for (const c of clients) if (c !== socket) sendFrame(c, payload, 0x1);
      } else if (op === 0x8) { try { socket.end(); } catch (e) {} clients.delete(socket); return; }
      else if (op === 0x9) { sendFrame(socket, payload, 0xA); }
    }
  });
  const drop = () => clients.delete(socket);
  socket.on('close', drop); socket.on('error', drop);
});

function sendFrame(sock, payload, op) {
  const len = payload.length; let header;
  if (len < 126) header = Buffer.from([0x80 | op, len]);
  else if (len < 65536) { header = Buffer.alloc(4); header[0] = 0x80 | op; header[1] = 126; header.writeUInt16BE(len, 2); }
  else { header = Buffer.alloc(10); header[0] = 0x80 | op; header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2); }
  try { sock.write(Buffer.concat([header, payload])); } catch (e) { clients.delete(sock); }
}

server.listen(PORT, HOST, () => console.log('RF relay listening on ws://' + HOST + ':' + PORT));
