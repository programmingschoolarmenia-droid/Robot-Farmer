// Plays the app on a real Android (emulator) and checks it, like tests/play.mjs does in Chrome:
// installs the APK, registers a local account, answers the first-time window with the Back key, runs a program, checks the game loop, the Code tab,
// that it stays portrait when the phone turns, the on-screen keyboard, the Back key and a start without internet. Screenshots and the log go to OUT.
// The APK must be a test build (npm run web:test): no live Firebase keys inside.
// Run (with adb and a started emulator): node android-test.mjs <app.apk> [OUT folder]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [APK, OUT = 'android-report'] = process.argv.slice(2);
const APP = 'app.bridgysfarm.game';
const PORT = 9333;
const PROGRAM = 'havaqel();\nhavaqel();\n';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 26 });
const problems = [];
const notes = [];
mkdirSync(OUT, { recursive: true });

const appInFront = () => adb('shell', 'dumpsys', 'activity', 'activities').split('\n').some((l) => /ResumedActivity/.test(l) && l.includes(APP));
const shot = (name) => writeFileSync(join(OUT, `${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 }));

// ---- the app's WebView over the DevTools protocol (debug builds, and the test build with webContentsDebuggingEnabled, allow it)
async function connect() {
  let socket;
  // The socket of this app process (a closed one can still be listed for a moment after a restart).
  for (let i = 0; i < 60 && !socket; i++, await sleep(500)) {
    const pid = adb('shell', `pidof ${APP} || true`).trim(); // (pidof fails while the app is still starting)
    if (pid) socket = adb('shell', 'cat', '/proc/net/unix').match(new RegExp(`@(webview_devtools_remote_${pid})\\b`))?.[1];
  }
  if (!socket) throw new Error('the app WebView did not start');
  adb('forward', `tcp:${PORT}`, `localabstract:${socket}`);
  let page;
  for (let i = 0; i < 30 && !page; i++, await sleep(500)) page = (await (await fetch(`http://127.0.0.1:${PORT}/json`).catch(() => null))?.json().catch(() => null))?.find((t) => t.type === 'page');
  if (!page) throw new Error('no page in the app WebView');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => (ws.addEventListener('open', r), ws.addEventListener('error', j)));
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') problems.push(`exception: ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(`console.error: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(`log: ${m.params.entry.text} ${m.params.entry.url || ''}`);
  });
  const cmd = (method, params = {}) => new Promise((resolve, reject) => (waiting.set(++id, { resolve, reject }), ws.send(JSON.stringify({ id, method, params }))));
  const evaluate = async (expression) => {
    const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expression, what, ms = 30000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (await evaluate(expression).catch(() => false)) return;
    throw new Error(`timed out waiting for ${what}`);
  };
  await cmd('Runtime.enable');
  await cmd('Log.enable');
  await cmd('Page.enable');
  await cmd('Page.reload'); // from the start, now that errors are being collected
  await sleep(1000);
  return { cmd, evaluate, waitFor, close: () => ws.close() };
}

const start = async () => {
  adb('shell', 'am', 'force-stop', APP);
  adb('shell', 'am', 'start', '-W', '-n', `${APP}/.MainActivity`);
  return connect();
};
const loopFrames = (p) => p.evaluate(`new Promise((r) => { const a = bridgysFarm.screen.raf; setTimeout(() => r(bridgysFarm.screen.raf - a), 2000); })`);
const fontsLoaded = `Promise.all([document.fonts.load('16px "Noto Sans Armenian"', 'Բ'), document.fonts.load('16px "JetBrains Mono"', 'a')]).then((f) => f.every((x) => x.length > 0))`;
const rotate = (landscape) => {
  adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0');
  adb('shell', 'settings', 'put', 'system', 'user_rotation', landscape ? '1' : '0');
};
const step = async (name, fn) => {
  try {
    await fn();
  } catch (e) {
    problems.push(`${name}: ${e.message}`);
  }
};

let p;
// A busy emulator often shows "Pixel Launcher isn't responding" (the home screen, not the game);
// that window would cover the screenshots and take the keyboard, so Android is told not to show it.
adb('shell', 'settings', 'put', 'secure', 'anr_show_background', '0');
adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1');
adb('install', '-r', '-g', APK);
rotate(false);
await step('start', async () => {
  p = await start();
  await p.waitFor(`!!document.querySelector('.login-tab')`, 'the login screen');
  notes.push(`screen: ${await p.evaluate(`JSON.stringify({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio, ua: navigator.userAgent.match(/Chrome\\/[\\d.]+/)?.[0] })`)}`);
  notes.push(`fonts inside the app: ${await p.evaluate(fontsLoaded)}`);
  shot('1-login');
});

await step('farm', async () => {
  await p.evaluate(`(() => {
    document.querySelector('.login-tab[data-tab=register]').click();
    const set = (sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('input[autocomplete=username]', 'playtest');
    set('input[type=password]', 'secret123');
    document.querySelector('.login-submit').click();
  })()`);
  await p.waitFor(`!!(window.bridgysFarm.screen && window.bridgysFarm.screen.game)`, 'the farm');
  // A new farm asks «Առաջին անգա՞մ ես այստեղ» (js/ui/tutorial.js); the Back key answers "no" and the app stays open.
  await p.waitFor(`!!document.querySelector('.tut-ask')`, 'the first-time window');
  await sleep(1500);
  shot('2-first-time');
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await sleep(1500);
  if (!appInFront()) throw new Error('Back on the first-time window closed the app');
  const answer = await p.evaluate(`({ open: !!document.querySelector('.tut-ask'), state: bridgysFarm.screen.tutorial.s.state })`);
  notes.push(`Back on the first-time window: ${JSON.stringify(answer)}`);
  if (answer.open || answer.state !== 'off') problems.push(`Back did not answer the first-time window: ${JSON.stringify(answer)}`);
  await sleep(500);
  shot('2-farm');
  await p.evaluate(`(() => { const s = bridgysFarm.screen; s.editor.setCode(s.game.activeScript, ${JSON.stringify(PROGRAM)}); s.run(); })()`);
  // the emulator draws only 5–7 frames a second, so a fixed wait was sometimes too short: wait for the end line
  await p.waitFor(`!!bridgysFarm.screen.editor.console.body.querySelector('.console-line.ok, .console-line.error')`, 'the program to end', 20000).catch(() => {});
  const r = await p.evaluate(`(() => { const c = bridgysFarm.screen.editor.console.body; return { ok: !!c.querySelector('.console-line.ok'), errors: c.querySelectorAll('.console-line.error').length, log: c.innerText.trim().slice(-300) }; })()`);
  if (!r.ok || r.errors) problems.push(`the program did not finish cleanly; console: ${r.log}`);
  const frames = await loopFrames(p);
  notes.push(`frames per second on the farm (emulator, not a real phone's speed): ${frames / 2}`);
  if (frames < 10) problems.push(`game loop stopped (${frames} frames in 2 s)`);
  if (await p.evaluate(`document.documentElement.scrollWidth > innerWidth`)) problems.push('the page scrolls sideways');
});

await step('vibration', async () => {
  const result = await p.evaluate(`(async () => {
    const app = bridgysFarm, s = app.screen, h = app.haptics;
    if (!h.available || typeof Capacitor.Plugins.GameHaptics.play !== 'function') throw new Error('the native vibration plugin is missing');
    h.cancel();
    await new Promise(r => setTimeout(r, 750));
    await Capacitor.Plugins.GameHaptics.play({ type: 'success' });
    const prefs = JSON.stringify(s.prefs), enabled = h.enabled;
    s.bridgy.closeAll();
    s.openSettings();
    const button = [...document.querySelectorAll('[role="switch"]')].find(b => b.getAttribute('aria-label') === app.i18n.t('ui.vibration'));
    if (!button) throw new Error('the vibration switch is missing');
    if (h.enabled) button.click();
    if (h.enabled || button.getAttribute('aria-checked') !== 'false') throw new Error('the switch did not turn feedback off');
    const { GameHaptics } = await import('./js/haptics.js');
    if (new GameHaptics().enabled) throw new Error('the phone did not remember the disabled setting');
    button.click();
    await new Promise(r => setTimeout(r, 150));
    if (!h.enabled || button.getAttribute('aria-checked') !== 'true') throw new Error('the switch did not turn feedback on');
    if (JSON.stringify(s.prefs) !== prefs) throw new Error('vibration changed account preferences');
    h.setEnabled(enabled);
    document.querySelector('.modal-head button').click();
    return { native: true, switch: true, remembered: true, accountPreferencesUnchanged: true };
  })()`);
  notes.push(`vibration: ${JSON.stringify(result)}`);
});

await step('code tab', async () => {
  await p.evaluate(`bridgysFarm.screen.setTab('code')`);
  await sleep(800);
  shot('3-code');
  const code = await p.evaluate(`(() => {
    const inView = (r) => r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
    const bar = document.querySelector('.screen-game .symbol-bar');
    const toggle = document.querySelector('.screen-game .console-toggle');
    if (!bar || !toggle) return { missing: !bar ? 'symbol keys' : 'console button' };
    toggle.click(); // (the console hides until its button opens it)
    const clear = document.querySelector('.screen-game .console-head button');
    const shown = { bar: inView(bar.getBoundingClientRect()), clear: inView(clear.getBoundingClientRect()) && inView(toggle.getBoundingClientRect()) };
    toggle.click();
    return shown;
  })()`);
  if (code.missing) problems.push(`Code tab: no ${code.missing}`);
  else if (!code.bar || !code.clear) problems.push(`Code tab: ${!code.bar ? 'symbol keys' : "console's clear button"} off screen`);
});

// A real tap on the editor: does Android's keyboard open, and does the game notice (.keyboard)?
await step('keyboard', async () => {
  const at = await p.evaluate(`(() => { const r = document.querySelector('.screen-game .CodeMirror').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 20 }; })()`);
  for (const type of ['touchStart', 'touchEnd']) await p.cmd('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: at.x, y: at.y }] });
  await sleep(2000);
  const shown = /mInputShown=true|isInputViewShown=true/.test(adb('shell', 'dumpsys', 'input_method'));
  const game = await p.evaluate(`({ keyboard: document.documentElement.classList.contains('keyboard'), h: innerHeight })`);
  notes.push(`keyboard: Android shows it ${shown}, the game sees it ${game.keyboard}, page height with it ${game.h}`);
  if (shown && !game.keyboard) problems.push('the keyboard is open but the game does not notice it (bars may cover the editor)');
  shot('4-keyboard');
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); // closes the keyboard
  await sleep(1000);
  await p.evaluate(`(document.activeElement && document.activeElement.blur(), bridgysFarm.screen.setTab('farm'))`);
});

// The app is portrait only (AndroidManifest.xml): turning the phone must not turn the game.
await step('turned phone', async () => {
  rotate(true);
  await sleep(3000);
  shot('5-turned');
  const size = await p.evaluate(`innerWidth + '×' + innerHeight`);
  notes.push(`phone turned sideways: page ${size}`);
  if (await p.evaluate(`innerWidth > innerHeight`)) problems.push(`the game turned to landscape (${size}), it must stay portrait`);
  if ((await loopFrames(p)) < 10) problems.push('turned phone: game loop stopped');
  rotate(false);
  await sleep(1500);
});

// Android's Back key closes the window on top (MainActivity goes back in the game's history steps,
// js/ui/dom.js onBack) and keeps the app open; with nothing open it leaves the app.
await step('back key', async () => {
  await p.evaluate(`bridgysFarm.screen.openSettings()`);
  await sleep(800);
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await sleep(1500);
  const front = appInFront();
  notes.push(`Back with the settings open: app still open ${front}`);
  if (!front) throw new Error('Back closed the app instead of the settings window');
  if (await p.evaluate(`!!document.querySelector('.modal-backdrop')`)) problems.push('Back did not close the settings window');
  shot('6-back');
  // (a Bridgy dialog that came meanwhile would be closed by the next Back); with nothing open, Back leaves.
  await p.evaluate(`bridgysFarm.screen.bridgy.closeAll()`);
  await sleep(1000);
  if (await p.evaluate(`!!document.querySelector('.modal-backdrop') || bridgysFarm.screen.bridgy.isOpen`)) throw new Error('something is still open');
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await sleep(1500);
  notes.push(`Back with nothing open: app left ${!appInFront()}`);
  if (appInFront()) problems.push('Back with nothing open did not leave the app');
});

// No internet at all: the app must still open (its files and fonts are inside) and continue the farm.
await step('offline', async () => {
  p.close();
  adb('shell', 'svc', 'wifi', 'disable');
  adb('shell', 'svc', 'data', 'disable');
  await sleep(1500);
  p = await start();
  await p.waitFor(`!!document.querySelector('.login-submit, .login-tab')`, 'the start screen without internet');
  notes.push(`fonts without internet: ${await p.evaluate(fontsLoaded)}`);
  shot('7-offline');
});
adb('shell', 'svc', 'wifi', 'enable');
adb('shell', 'svc', 'data', 'enable');

writeFileSync(join(OUT, 'logcat.txt'), adb('logcat', '-d', '-v', 'time'));
const crash = adb('logcat', '-d', '-b', 'crash');
if (crash.trim()) problems.push(`the app crashed:\n${crash.slice(0, 2000)}`);
const report = [...notes.map((n) => `• ${n}`), '', problems.length ? `✕ ${problems.length} problem(s):` : '✓ no problems', ...problems.map((x) => `  - ${x}`)].join('\n');
writeFileSync(join(OUT, 'report.txt'), report);
console.log(report);
p?.close();
process.exit(problems.length ? 1 : 0);
