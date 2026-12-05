// Pruebas de mcp-antigravity-server.js con un agy falso (test/fake-agy.js).
// Nunca ejecutan el agy real: AGY_BRIDGE_BIN siempre apunta al falso o a algo inexistente.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SERVER = path.join(__dirname, '..', 'mcp-antigravity-server.js');
const FAKE = path.join(__dirname, 'fake-agy.js');

function startServer(env = {}) {
  const log = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-test-')), 'log.jsonl');
  const srv = spawn(process.execPath, [SERVER], {
    env: { ...process.env, AGY_BRIDGE_BIN: FAKE, FAKE_AGY_LOG: log, AGY_BRIDGE_KILL_MARGIN_S: '0.5', ...env },
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const pending = new Map();
  let buf = '';
  let next = 1;
  srv.stdout.setEncoding('utf8');
  srv.stdout.on('data', (d) => {
    buf += d;
    let nl;
    while ((nl = buf.indexOf('\n')) !== -1) {
      const m = JSON.parse(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
      if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    }
  });
  const exited = new Promise((r) => srv.on('exit', r));
  return {
    exited,
    raw: (line) => srv.stdin.write(line + '\n'),
    send(method, params) {
      const id = next++;
      return new Promise((res) => {
        pending.set(id, res);
        srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      });
    },
    ask(args) { return this.send('tools/call', { name: 'agy_ask', arguments: args }).then((m) => m.result); },
    runs: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : []),
    close() {
      srv.stdin.end();
      return exited.then(() => fs.rmSync(path.dirname(log), { recursive: true, force: true }));
    },
  };
}

const text = (res) => res.content[0].text;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

function assertMarked(t) {
  const open = t.match(/<<<TERCEROS ([0-9a-f]{16}):/);
  assert.ok(open, 'falta la marca de apertura: ' + t);
  assert.ok(t.includes('<<<FIN TERCEROS ' + open[1] + '>>>'), 'falta el cierre con la misma etiqueta');
  return open[1];
}

test('exito: marca de terceros, UTF-8 intacto, sin auto-aprobar y en sandbox vacio que se borra', async () => {
  const s = startServer();
  const res = await s.ask({ prompt: 'hola' });
  assert.strictEqual(res.isError, false);
  assertMarked(text(res));
  assert.ok(text(res).includes('respuesta: hola ñandú'));
  const [run] = s.runs();
  assert.ok(!run.args.includes('--dangerously-skip-permissions'));
  assert.deepStrictEqual(run.entries, []);
  assert.ok(path.basename(run.cwd).startsWith('antigravity-bridge-'));
  assert.ok(!fs.existsSync(run.cwd), 'el sandbox debia borrarse');
  await s.close();
});

test('allow_tools agrega --dangerously-skip-permissions', async () => {
  const s = startServer();
  await s.ask({ prompt: 'hola', allow_tools: true });
  assert.ok(s.runs()[0].args.includes('--dangerously-skip-permissions'));
  await s.close();
});

test('el contenido no puede fingir el cierre de la marca', async () => {
  const s = startServer();
  const t = text(await s.ask({ prompt: 'CERRAR' }));
  const tag = assertMarked(t);
  assert.ok(t.trimEnd().endsWith('<<<FIN TERCEROS ' + tag + '>>>'), 'lo ultimo debe ser el cierre real');
  await s.close();
});

test('timeout: mata el arbol y marca la salida parcial', { timeout: 30000 }, async () => {
  const s = startServer();
  const res = await s.ask({ prompt: 'COLGAR', timeout_seconds: 10 });
  assert.strictEqual(res.isError, true);
  assert.ok(text(res).includes('no respondio'));
  assertMarked(text(res));
  assert.ok(text(res).includes('parcial'));
  const [run] = s.runs();
  await new Promise((r) => setTimeout(r, 500));
  assert.ok(!alive(run.pid), 'agy falso sigue vivo');
  if (process.platform === 'win32') assert.ok(!alive(run.grandchild), 'el nieto sigue vivo');
  await s.close();
});

test('cerrar stdin mata a agy y el servidor sale enseguida', { timeout: 15000 }, async () => {
  const s = startServer();
  s.ask({ prompt: 'COLGAR', timeout_seconds: 900 });
  while (s.runs().length === 0) await new Promise((r) => setTimeout(r, 100));
  const [run] = s.runs();
  await s.close();
  await new Promise((r) => setTimeout(r, 500));
  assert.ok(!alive(run.pid));
});

test('una linea null no tumba el servidor', async () => {
  const s = startServer();
  s.raw('null');
  s.raw('[1]');
  const pong = await s.send('ping');
  assert.deepStrictEqual(pong.result, {});
  await s.close();
});

test('read_dir inexistente da error y no ejecuta agy', async () => {
  const s = startServer();
  const res = await s.ask({ prompt: 'hola', read_dir: path.join(os.tmpdir(), 'no-existe-agy-test') });
  assert.strictEqual(res.isError, true);
  assert.ok(text(res).includes('read_dir'));
  assert.strictEqual(s.runs().length, 0);
  await s.close();
});

test('read_dir relativo se pasa como ruta absoluta', async () => {
  const s = startServer();
  await s.ask({ prompt: 'hola', read_dir: '.' });
  const args = s.runs()[0].args;
  assert.strictEqual(args[args.indexOf('--add-dir') + 1], path.resolve('.'));
  await s.close();
});

test('model que empieza con "-" se rechaza sin ejecutar agy', async () => {
  const s = startServer();
  const res = await s.ask({ prompt: 'hola', model: '--dangerously-skip-permissions' });
  assert.strictEqual(res.isError, true);
  assert.strictEqual(s.runs().length, 0);
  await s.close();
});

for (const bin of [path.join(os.tmpdir(), 'no-existe-agy.js'), '']) {
  test('AGY_BRIDGE_BIN inexistente o vacio no ejecuta nada: ' + JSON.stringify(bin), async () => {
    const s = startServer({ AGY_BRIDGE_BIN: bin });
    const res = await s.ask({ prompt: 'hola' });
    assert.strictEqual(res.isError, true);
    assert.ok(text(res).includes('AGY_BRIDGE_BIN'));
    assert.strictEqual(s.runs().length, 0);
    await s.close();
  });
}

test('auth: stderr de login da la ayuda; citarlo en una respuesta normal no', async () => {
  const s = startServer();
  const sinSesion = await s.ask({ prompt: 'AUTH' });
  assert.strictEqual(sinSesion.isError, true);
  assert.ok(text(sinSesion).includes('no hay sesion iniciada'));
  const cita = await s.ask({ prompt: 'CITAR_AUTH' });
  assert.strictEqual(cita.isError, false);
  assertMarked(text(cita));
  await s.close();
});
