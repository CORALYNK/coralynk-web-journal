// Visual check: opens demo/index.html in headless Firefox, drives the journal with real pointer
// input over WebDriver BiDi, and saves screenshots of each step to the given directory.
//
//   npm run build && node scripts/screenshots.mjs /tmp/journal-shots
//   NO_WEBGL=1 node scripts/screenshots.mjs /tmp/journal-shots-2d   (checks the 2D fallback)
//   PAGE=authored.html node scripts/screenshots.mjs /tmp/journal-authored  (spreads of demo/authored.html)
//
// Needs Firefox on PATH (or FIREFOX=/path/to/firefox).
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import WebSocket from 'ws';

const outDir = resolve(process.argv[2] ?? 'screenshots');
mkdirSync(outDir, { recursive: true });
const root = resolve('.');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

const server = createServer((req, res) => {
  const path = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try {
    if (!path.startsWith(root) || !statSync(path).isFile()) throw new Error();
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
    createReadStream(path).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const pagePort = server.address().port;

// Snap Firefox cannot read /tmp; its own common directory works.
const snapDir = join(homedir(), 'snap/firefox/common');
const profile = mkdtempSync(join(existsSync(snapDir) ? snapDir : tmpdir(), 'journal-ff-'));
if (process.env.NO_WEBGL) writeFileSync(join(profile, 'user.js'), 'user_pref("webgl.disabled", true);\n');
const debugPort = 9300 + Math.floor(Math.random() * 500);
const firefox = spawn(
  process.env.FIREFOX ?? 'firefox',
  ['--headless', '--no-remote', '--profile', profile, `--remote-debugging-port=${debugPort}`, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);
let stderr = '';
firefox.stderr.on('data', (d) => (stderr += d));

let closeBrowser = async () => {};
const cleanup = async () => {
  await closeBrowser().catch(() => {});
  try {
    firefox.kill();
  } catch {
    // Snap Firefox may refuse signals; browser.close above has ended it.
  }
  server.close();
  setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500);
};

try {
  const ws = await connect(`ws://127.0.0.1:${debugPort}/session`);
  let nextId = 1;
  const pending = new Map();
  ws.on('message', (data) => {
    const msg = JSON.parse(data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve: ok, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.type === 'error') reject(new Error(`${msg.error}: ${msg.message}`));
      else ok(msg.result);
    } else if (msg.method === 'log.entryAdded') {
      console.log(`[page ${msg.params.level}]`, msg.params.text);
    }
  });
  const send = (method, params = {}) =>
    new Promise((ok, reject) => {
      const id = nextId++;
      pending.set(id, { resolve: ok, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('session.new', { capabilities: {} });
  closeBrowser = () => Promise.race([send('browser.close'), new Promise((r) => setTimeout(r, 2000))]);
  await send('session.subscribe', { events: ['log.entryAdded'] });
  const tree = await send('browsingContext.getTree');
  const context = tree.contexts[0].context;
  await send('browsingContext.setViewport', { context, viewport: { width: 1200, height: 1400 }, devicePixelRatio: 1.5 });
  const pageName = process.env.PAGE ?? 'index.html';
  await send('browsingContext.navigate', { context, url: `http://127.0.0.1:${pagePort}/demo/${pageName}`, wait: 'complete' });

  const evaluate = async (expression) => {
    const r = await send('script.evaluate', { expression, target: { context }, awaitPromise: true });
    if (r.type === 'exception') throw new Error(r.exceptionDetails.text);
    return r.result?.value;
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (name) => {
    const box = await evaluate(
      `(() => { const r = document.getElementById('journal').getBoundingClientRect(); return JSON.stringify([r.x, r.y, r.width, r.height]); })()`,
    );
    const [x, y, width, height] = JSON.parse(box);
    // The canvas overflows the element for curls and shadows; include some of it.
    const pad = 0.06 * width;
    const { data } = await send('browsingContext.captureScreenshot', {
      context,
      clip: { type: 'box', x: x - pad, y: y - pad, width: width + 2 * pad, height: height + 2 * pad },
    });
    writeFileSync(join(outDir, `${name}.png`), Buffer.from(data, 'base64'));
    console.log('saved', name, 'turned', await evaluate(`document.getElementById('journal').turned`));
  };
  // Book point (fractions of the journal box) to viewport coordinates.
  const at = async (fx, fy) => {
    const box = JSON.parse(
      await evaluate(`(() => { const r = document.getElementById('journal').getBoundingClientRect(); return JSON.stringify([r.x, r.y, r.width, r.height]); })()`),
    );
    return { x: Math.round(box[0] + fx * box[2]), y: Math.round(box[1] + fy * box[3]) };
  };
  const pointer = (actions) =>
    send('input.performActions', {
      context,
      actions: [{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions }],
    });

  await evaluate(`customElements.whenDefined('coralynk-journal')`);
  await wait(800);
  console.log('renderer:', await evaluate(`(() => { const c = document.getElementById('journal').shadowRoot.querySelector('canvas'); return c.getContext('webgl2') ? 'webgl2' : c.getContext('webgl') ? 'webgl' : '2d'; })()`));
  if (pageName !== 'index.html') {
    // Each spread at rest, then one turn in the middle.
    const count = await evaluate(`document.getElementById('journal').leafCount`);
    for (let t = 1; t < count; t++) {
      await evaluate(`document.getElementById('journal').goTo(${t})`);
      await wait(1600);
      await shot(`spread-${t}`);
      console.log('  status:', await evaluate(`document.getElementById('journal').shadowRoot.querySelector('.status').textContent`));
    }
    await evaluate(`document.getElementById('journal').goTo(1)`);
    await wait(2500);
    await evaluate(`document.getElementById('journal').next()`);
    await wait(380);
    await shot('turning');
  } else {
  await shot('01-closed-front');

  // Hover near the cover's outer bottom corner: the corner lifts.
  const corner = await at(0.74, 0.84);
  await pointer([{ type: 'pointerMove', x: corner.x, y: corner.y, duration: 100 }]);
  await wait(600);
  await shot('02-hover-peel');

  // Drag the cover halfway open and hold.
  const grab = await at(0.72, 0.5);
  const mid = await at(0.45, 0.42);
  await pointer([
    { type: 'pointerMove', x: grab.x, y: grab.y },
    { type: 'pointerDown', button: 0 },
    { type: 'pointerMove', x: mid.x, y: mid.y, duration: 300 },
  ]);
  await wait(150);
  await shot('03-cover-dragging');
  await pointer([{ type: 'pointerUp', button: 0 }]);
  await wait(900);
  await shot('04-open-first-spread');

  // Drag a page from the right, past the spine.
  const pageGrab = await at(0.9, 0.62);
  const pageMid = await at(0.62, 0.5);
  await pointer([
    { type: 'pointerMove', x: pageGrab.x, y: pageGrab.y },
    { type: 'pointerDown', button: 0 },
    { type: 'pointerMove', x: pageMid.x, y: pageMid.y, duration: 300 },
  ]);
  await wait(150);
  await shot('05-page-curl');
  const pageFar = await at(0.3, 0.55);
  await pointer([{ type: 'pointerMove', x: pageFar.x, y: pageFar.y, duration: 200 }]);
  await wait(100);
  await shot('06-page-past-spine');
  await pointer([{ type: 'pointerUp', button: 0 }]);
  await wait(900);
  await shot('07-spread-2');

  // Click turns, mid-animation and settled.
  const right = await at(0.8, 0.5);
  await pointer([
    { type: 'pointerMove', x: right.x, y: right.y },
    { type: 'pointerDown', button: 0 },
    { type: 'pointerUp', button: 0 },
  ]);
  await wait(330);
  await shot('08-click-turn-mid');
  await wait(900);
  await shot('09-spread-3');

  // Backward drag from the left page.
  const left = await at(0.12, 0.55);
  const leftMid = await at(0.42, 0.5);
  await pointer([
    { type: 'pointerMove', x: left.x, y: left.y },
    { type: 'pointerDown', button: 0 },
    { type: 'pointerMove', x: leftMid.x, y: leftMid.y, duration: 300 },
  ]);
  await wait(150);
  await shot('10-backward-drag');
  // Too short to commit: falls back.
  const leftBack = await at(0.2, 0.55);
  await pointer([{ type: 'pointerMove', x: leftBack.x, y: leftBack.y, duration: 300 }, { type: 'pointerUp', button: 0 }]);
  await wait(900);
  await shot('11-fell-back');

  // Close on the back cover.
  await evaluate(`document.getElementById('journal').close('back')`);
  await wait(450);
  await shot('12-closing-back');
  await wait(3500);
  await shot('13-closed-back');
  console.log('state:', await evaluate(`document.getElementById('state').textContent`));

  await evaluate(`document.getElementById('journal').goTo(5)`);
  await wait(1500);
  await shot('14-last-spread');

  // Covers turn as rigid boards: the back cover closing, then the front cover opening.
  await evaluate(`document.getElementById('journal').next()`);
  await wait(300);
  await shot('15-back-cover-lifting');
  await wait(220);
  await shot('16-back-cover-past-upright');
  await wait(1200);
  await evaluate(`document.getElementById('journal').goTo(0)`);
  await wait(4500);
  await evaluate(`document.getElementById('journal').next()`);
  await wait(380);
  await shot('17-front-cover-opening');
  }
} catch (error) {
  console.error(error);
  if (stderr) console.error(stderr.split('\n').slice(-15).join('\n'));
  process.exitCode = 1;
} finally {
  await cleanup();
}

async function connect(url) {
  for (let i = 0; i < 100; i++) {
    try {
      return await new Promise((ok, reject) => {
        const ws = new WebSocket(url);
        ws.once('open', () => ok(ws));
        ws.once('error', reject);
      });
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error('Firefox remote agent did not start');
}
