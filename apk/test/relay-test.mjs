// Node test for the RustFront Java WebSocket relay.
// Usage: node work/apk/test/relay-test.mjs [port]
import { spawn } from 'node:child_process';
import net from 'node:net';

const PORT = Number(process.argv[2] || 18765);
const JAVA = '/home/user/jdk/bin/java';
const CLASSES = '/home/user/rustfront-build/classes';

function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; throw new Error(msg); }
  console.log('PASS:', msg);
}

function connectClient() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/game`);
    const inbox = [];
    const waiters = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      const idx = waiters.findIndex(w => w.pred(msg));
      if (idx >= 0) { const w = waiters.splice(idx, 1)[0]; clearTimeout(w.timer); w.resolve(msg); }
      else inbox.push(msg);
    });
    ws.addEventListener('error', (e) => reject(new Error('ws error: ' + (e.message || e))));
    ws.addEventListener('open', () => {
      const client = {
        ws, inbox,
        next(pred, timeout = 3000, label = 'message') {
          const i = inbox.findIndex(pred);
          if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
          return new Promise((res, rej) => {
            const w = { pred, resolve: res };
            w.timer = setTimeout(() => {
              const k = waiters.indexOf(w); if (k >= 0) waiters.splice(k, 1);
              rej(new Error(`timeout waiting for ${label}`));
            }, timeout);
            waiters.push(w);
          });
        },
        send(obj) { ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); },
        close() { ws.close(); }
      };
      resolve(client);
    });
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitPort(port, tries = 100) {
  for (let i = 0; i < tries; i++) {
    try {
      await new Promise((res, rej) => {
        const s = net.connect(port, '127.0.0.1', () => { s.end(); res(); });
        s.on('error', rej);
      });
      return;
    } catch { await sleep(50); }
  }
  throw new Error('server did not start');
}

const server = spawn(JAVA, ['-cp', CLASSES, 'com.arshia.rustfront.RelayServer', String(PORT)], {
  stdio: ['ignore', 'pipe', 'pipe']
});
server.stdout.on('data', d => process.stdout.write('[java] ' + d));
server.stderr.on('data', d => process.stderr.write('[java-err] ' + d));

try {
  await waitPort(PORT);
  console.log('Relay listening on', PORT);

  // 1. Three clients connect; welcome + join semantics
  const c1 = await connectClient();
  const w1 = await c1.next(m => m.type === 'welcome', 3000, 'welcome c1');
  assert(w1.id === 1 && w1.max >= 10 && w1.protocol === 'rustfront-relay-v1', `c1 welcome id=${w1.id} max=${w1.max}`);

  const c2 = await connectClient();
  const w2 = await c2.next(m => m.type === 'welcome', 3000, 'welcome c2');
  assert(w2.id === 2 && w2.clients.includes(1), `c2 welcome id=${w2.id} clients=${JSON.stringify(w2.clients)}`);
  const j2 = await c1.next(m => m.type === 'join' && m.id === 2, 3000, 'join c2');
  assert(j2.id === 2, 'c1 notified join of c2');

  const c3 = await connectClient();
  const w3 = await c3.next(m => m.type === 'welcome', 3000, 'welcome c3');
  assert(w3.id === 3 && w3.clients.includes(1) && w3.clients.includes(2), `c3 welcome id=${w3.id}`);
  await c1.next(m => m.type === 'join' && m.id === 3, 3000, 'join c3');
  await c2.next(m => m.type === 'join' && m.id === 3, 3000, 'join c3');

  // 2. Broadcast from c1: gets from=1, reaches c2 and c3, not c1
  c1.send({ type: 'chat', text: 'hello all', n: 5 });
  const b2 = await c2.next(m => m.type === 'chat', 3000, 'broadcast c2');
  const b3 = await c3.next(m => m.type === 'chat', 3000, 'broadcast c3');
  assert(b2.from === 1 && b2.text === 'hello all' && b2.n === 5, 'c2 got broadcast with from=1');
  assert(b3.from === 1 && b3.text === 'hello all', 'c3 got broadcast with from=1');
  await sleep(150);
  assert(!c1.inbox.some(m => m.type === 'chat'), 'sender does not receive own broadcast');

  // 3. Sender-supplied from is overwritten
  c2.send({ from: 999, type: 'spoof', v: 'x' });
  const sp = await c1.next(m => m.type === 'spoof', 3000, 'spoof c1');
  assert(sp.from === 2, `server overwrites from (got ${sp.from})`);

  // 4. Targeted message to id=1 only
  c2.send({ to: 1, type: 'order', unit: 'tank', x: 10 });
  const t1 = await c1.next(m => m.type === 'order', 3000, 'target c1');
  assert(t1.from === 2 && t1.to === 1 && t1.unit === 'tank', 'targeted message delivered to c1 with from=2');
  await sleep(150);
  assert(!c3.inbox.some(m => m.type === 'order'), 'targeted message not sent to c3');

  // 5. Targeted to nonexistent client -> error to sender
  c3.send({ to: 99, type: 'nope' });
  const err = await c3.next(m => m.type === 'error', 3000, 'no_such_client');
  assert(err.error === 'no_such_client' && err.to === 99, 'error for missing target');

  // 6. Large payload > 125 and > 65535 bytes (tests 16-bit & 64-bit lengths + fragmentation)
  const medium = 'M'.repeat(500);
  const big = 'B'.repeat(70000);
  c1.send({ type: 'med', data: medium });
  const m2 = await c2.next(m => m.type === 'med', 3000, 'medium');
  assert(m2.data.length === 500 && m2.from === 1, 'relayed 500-byte payload (16-bit length)');
  c3.send({ type: 'big', data: big });
  const m1 = await c1.next(m => m.type === 'big', 5000, 'big');
  assert(m1.data.length === 70000 && m1.from === 3, 'relayed 70KB payload (64-bit length)');

  // 7. Non-object text is wrapped
  c2.send('plain text');
  const pl = await c1.next(m => m.type === 'message', 3000, 'wrapped plain');
  assert(pl.from === 2 && pl.data === 'plain text', 'non-JSON text wrapped with from');

  // 8. Nested "to" key must NOT trigger routing (top-level only)
  c1.send({ type: 'nested', payload: { to: 2, nested: true } });
  const n2 = await c2.next(m => m.type === 'nested', 3000, 'nested c2');
  const n3 = await c3.next(m => m.type === 'nested', 3000, 'nested c3');
  assert(n2.from === 1 && n3.from === 1, 'nested "to" does not route; broadcast to all');

  // 9. Disconnect broadcasts leave
  c3.close();
  const lv = await c1.next(m => m.type === 'leave' && m.id === 3, 3000, 'leave c3');
  assert(lv.id === 3, 'leave broadcast on disconnect');

  // 10. 10 concurrent players (host + 9) all receive a broadcast
  const many = [];
  for (let i = 0; i < 8; i++) { // c1, c2 already connected -> total 10
    const c = await connectClient();
    await c.next(m => m.type === 'welcome', 3000, 'welcome many');
    many.push(c);
  }
  const all = [c1, c2, ...many];
  all[0].send({ type: 'tick', t: 1 });
  let got = 0;
  for (let i = 1; i < all.length; i++) {
    const msg = await all[i].next(m => m.type === 'tick', 3000, 'tick ' + i);
    if (msg.from === all[0].inbox.length + 1 || msg.from > 0) got++;
  }
  assert(got === 9, `10-client broadcast delivered to all 9 peers (${got}/9)`);

  for (const c of all) c.close();
  await sleep(200);
  console.log('ALL RELAY TESTS PASSED');
} catch (e) {
  console.error('TEST ERROR:', e);
  process.exitCode = 1;
} finally {
  server.kill('SIGTERM');
  await sleep(200);
  server.kill('SIGKILL');
}
