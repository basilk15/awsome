const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const { dirname, join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');

function loadNativeInvoker(home, startWorker) {
  const filename = require.resolve('../electron/main.cjs');
  const requireFromMain = createRequire(filename);
  const electron = {
    app: {
      isPackaged: true,
      getPath: () => home,
      setPath() {},
      whenReady: () => new Promise(() => {}),
      on() {}
    },
    protocol: { registerSchemesAsPrivileged() {} }
  };
  const source = readFileSync(filename, 'utf8');
  return runInNewContext(`${source}\ninvokeNative`, {
    __dirname: dirname(filename),
    console,
    process: { platform: process.platform, resourcesPath: home, env: { XDG_DATA_HOME: home } },
    require(id) {
      if (id === 'electron') return electron;
      if (id === 'node:child_process') return { spawn: startWorker };
      return requireFromMain(id);
    }
  }, { filename });
}

const closedInputWorker = `
  const { closeSync, readSync } = require('node:fs');
  readSync(0, Buffer.alloc(1), 0, 1, null);
  closeSync(0);
  process.stdout.write('stdin closed\\n');
  setInterval(() => {}, 1000);
`;

const replacementWorker = `
  const lines = require('node:readline').createInterface({ input: process.stdin });
  lines.on('line', (line) => {
    const { id } = JSON.parse(line);
    process.stdout.write(JSON.stringify({ id, ok: true, result: 'replacement' }) + '\\n');
  });
`;

test('rejects pending native calls when the companion closes its input and restarts on retry', { timeout: 5000 }, async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'awsome-native-companion-'));
  const workers = [];
  t.after(() => {
    for (const worker of workers) worker.kill();
    rmSync(home, { recursive: true, force: true });
  });
  const invoke = loadNativeInvoker(home, (_binary, _args, options) => {
    const script = workers.length ? replacementWorker : closedInputWorker;
    const worker = spawn(process.execPath, ['-e', script], options);
    workers.push(worker);
    return worker;
  });

  const first = assert.rejects(invoke('migration_status', {}), /Native companion unavailable/);
  await once(workers[0].stdout, 'data');
  // Windows can still accept writes after the child closes fd 0. Close the
  // parent stream as well so the next write reports a real stream error.
  if (process.platform === 'win32') workers[0].stdin.destroy();
  const second = assert.rejects(invoke('list_snapshots', {}), /Native companion unavailable/);
  await Promise.all([first, second]);

  const retried = invoke('list_snapshots', {});
  workers[0].stdout.emit('data', '{"id":3,"ok":true,"result":"stale response"}\n');
  workers[0].emit('exit', 1);
  assert.equal(await retried, 'replacement');
});
