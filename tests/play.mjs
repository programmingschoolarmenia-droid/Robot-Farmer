// Browser play-through: opens the game in headless Chrome in every language at a desktop, a phone, a small
// phone and a landscape phone size, registers a local account, plays the first-time tutorial like a student
// (real taps on what is lit, real typing), runs a tiny program and checks that nothing broke.
// Run: npm run play   (CHROME=/path/to/chrome to choose the browser, SHOTS=<folder> to save screenshots,
//                      LANGS=ru to test one language)
// Safe with the live keys: settings.json is served with empty Firebase keys (local accounts only),
// and any request to Google/Firebase is blocked as well.
import { join } from 'node:path';
import { startServer, launchChrome, openPage, sleep } from './browser.mjs';

const SIZES = [
  [1366, 768],
  [390, 844],
  [320, 640],
  [844, 390],
];
const LANGS = (process.env.LANGS || 'hy,en,ru').split(',');
const PROGRAM = { hy: 'havaqel();\nhavaqel();\n', en: 'gather();\ngather();\n', ru: 'sobrat();\nsobrat();\n' }; // each language's own names
const server = await startServer();
const chrome = await launchChrome();

// ---------- one play-through at one screen size; returns the problems found
// Text that doesn't fit its button or tab, and Armenian letters left in another language.
const LOOK = (lang) => `(() => {
  const out = [];
  for (const el of document.querySelectorAll('button, .btn, .login-tab, .panel-head')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const t = range.getBoundingClientRect(); // the text itself: it may use the padding, not leave the box
    const clipped = getComputedStyle(el).overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 2;
    if (clipped || t.left < r.left - 2 || t.right > r.right + 2) out.push('text cut off: «' + el.innerText.trim().slice(0, 30) + '»');
  }
  if (${JSON.stringify(lang)} !== 'hy') {
    const seg = document.querySelector('.lang-seg');
    const text = document.body.innerText.replace(seg ? seg.innerText : '', '');
    const m = text.match(/[^\\n]{0,20}[\\u0531-\\u058A][^\\n]{0,20}/);
    if (m) out.push('Armenian text left: «' + m[0] + '»');
  }
  return [...new Set(out)].slice(0, 6);
})()`;

// The tutorial's bubble, its «Next» and the lit thing must be on screen (not under a phone's edge or keyboard).
const BUBBLE = `(() => {
  const t = bridgysFarm.screen.tutorial;
  if (!t.root || t.root.classList.contains('watching')) return [];
  const H = window.visualViewport ? visualViewport.height : innerHeight;
  const on = (r, pad = 1) => r.left >= -pad && r.top >= -pad && r.right <= innerWidth + pad && r.bottom <= H + pad;
  const out = [];
  const card = t.card.getBoundingClientRect();
  if (!on(card)) out.push('the bubble is off screen');
  if (!t.nextBtn.hidden) {
    const n = t.nextBtn.getBoundingClientRect();
    if (!on(n) || n.bottom > card.bottom + 1 || n.top < card.top - 1) out.push('its «Next» button is hidden');
  }
  if (!t.hole.classList.contains('none') && !on(t.hole.getBoundingClientRect(), 10)) out.push('the lit thing is off screen');
  // a typing step before the keyboard opens: the line being written and the phone's keys stay in sight
  if (t.beatNow.avoid && t.beatNow.kind === 'do' && !document.documentElement.classList.contains('keyboard')) {
    const hit = (r) => r && r.width && card.left < r.right && r.left < card.right && card.top < r.bottom && r.top < card.bottom;
    const keys = document.querySelector('.screen-game .phone-keys');
    if (hit(t.lineRect())) out.push('the bubble covers the line being written');
    if (keys && hit(keys.getBoundingClientRect())) out.push("the bubble covers the phone's keys");
  }
  return out;
})()`;
const STEPS = ['about', 'farm', 'task', 'code', 'flip', 'run', 'harvest', 'storage', 'research', 'help', 'end'];

// The first-time tutorial, played the way a student does: real taps (touch on phones) on what is lit, real typing.
async function playTutorial({ evaluate, waitFor, cmd, phone }, problems, lang) {
  const tapAt = async ({ x, y }) => {
    if (phone) {
      await cmd('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cmd('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    }
    await sleep(300);
  };
  const tap = async (expr) => {
    const at = await evaluate(`(() => { const el = ${expr}; if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    if (!at) throw new Error(`tutorial: nothing to tap (${expr})`);
    await tapAt(at);
  };
  // the line being written, where the arrow points (the bubble may cover the rest of the code)
  const tapLine = async () => tapAt(await evaluate(`(() => { const r = bridgysFarm.screen.tutorial.lineRect(); return { x: r.left + 60, y: (r.top + r.bottom) / 2 }; })()`));
  const type = async (text) => {
    for (const ch of text) await cmd('Input.insertText', { text: ch });
    await sleep(300);
  };
  await waitFor(`!!document.querySelector('.tut-ask')`, 'the first-time window');
  await sleep(700); // (it slides in)
  for (const p of await evaluate(LOOK(lang))) problems.push(`first-time window: ${p}`);
  await tap(`document.querySelector('.tut-go')`);
  await waitFor(`!!bridgysFarm.screen.tutorial.root`, 'the tutorial');
  const [flip, harvest] = await evaluate(`['doAFlip', 'harvest'].map((n) => bridgysFarm.screen.game.api.displayName(n))`);
  let last = '';
  let same = 0;
  for (;;) {
    await sleep(350); // (the bubble glides into place)
    const s = await evaluate(`(() => { const t = bridgysFarm.screen.tutorial; return t.root && { i: t.i, kind: t.beatNow.kind, tab: bridgysFarm.screen.tab, text: t.beatNow.text }; })()`);
    if (!s) break;
    const key = JSON.stringify(s);
    if (key === last && ++same > 4) throw new Error(`tutorial: stuck at step ${s.i + 1} (${STEPS[s.i]})`);
    if (key !== last) {
      same = 0;
      for (const p of await evaluate(BUBBLE)) problems.push(`tutorial step ${s.i + 1} (${STEPS[s.i]}): ${p}`);
      for (const p of await evaluate(LOOK(lang))) problems.push(`tutorial step ${s.i + 1} (${STEPS[s.i]}): ${p}`);
    }
    last = key;
    await evaluate(`bridgysFarm.screen.tutorial.finishTyping()`);
    const id = STEPS[s.i];
    if (s.kind === 'look') await tap(`bridgysFarm.screen.tutorial.nextBtn`);
    else if (id === 'code') await (phone ? tap(`bridgysFarm.screen.tabButtons[1]`) : tapLine());
    else if (phone && s.tab !== 'code' && (id === 'flip' || id === 'harvest')) await tap(`bridgysFarm.screen.tabButtons[1]`);
    else if (id === 'flip') {
      await tapLine();
      await type(`${flip}();`);
    } else if (id === 'harvest' && !(await evaluate(`bridgysFarm.screen.tutorial.typed('harvest').ok`))) {
      await tapLine();
      await evaluate(`(() => { const cm = bridgysFarm.screen.editor.cm; cm.setCursor(cm.lineCount(), 0); })()`);
      await type(`\n${harvest}();`);
    } else if (id === 'run' || id === 'harvest') {
      await tap(`bridgysFarm.screen.tutorial.runButton()`);
      await sleep(1500); // the drone flips / harvests
    } else if (id === 'storage') await tap(`bridgysFarm.screen.tabButtons[2]`);
  }
  const end = await evaluate(`({ ...bridgysFarm.screen.tutorial.s, wheat: bridgysFarm.screen.game.stats.total('Hay') })`);
  if (end.state !== 'done' || !end.wheat) problems.push(`the tutorial did not end with the first wheat: ${JSON.stringify(end)}`);
}

async function play(lang, width, height) {
  const page = await openPage(chrome, { url: `${server.url}?lang=${lang}`, width, height });
  const { evaluate, waitFor, screenshot, problems, phone, close } = page;

  try {
    await waitFor(`!!document.querySelector('.login-tab')`, 'the login screen');
    if ((await evaluate('document.documentElement.lang')) !== lang) problems.push(`the page is not in ${lang}`);
    for (const p of await evaluate(LOOK(lang))) problems.push(`start screen: ${p}`);
    await evaluate(`(() => {
      document.querySelector('.login-tab[data-tab=register]').click();
      const set = (sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      set('input[autocomplete=username]', 'playtest');
      set('input[type=password]', 'secret123');
      document.querySelector('.login-submit').click();
    })()`);
    await waitFor(`!!(window.bridgysFarm.screen && window.bridgysFarm.screen.game)`, 'the farm');
    await playTutorial(page, problems, lang);
    await sleep(500);
    for (const p of await evaluate(LOOK(lang))) problems.push(`farm: ${p}`);

    // A tiny program: it must run, and the game's own rAF loop must keep going after it.
    await evaluate(`(() => { const s = bridgysFarm.screen; s.editor.setCode(s.game.activeScript, ${JSON.stringify(PROGRAM[lang])}); s.run(); })()`);
    const before = await evaluate(`bridgysFarm.screen.raf`);
    await sleep(2000);
    const after = await evaluate(`(() => { const c = bridgysFarm.screen.editor.console.body; return { raf: bridgysFarm.screen.raf, finished: !!c.querySelector('.console-line.ok'), errors: c.querySelectorAll('.console-line.error').length, log: c.innerText.trim().slice(-300) }; })()`);
    if (after.raf - before < 10) problems.push(`game loop stopped (${after.raf - before} frames in 2 s)`);
    if (!after.finished || after.errors) problems.push(`the program did not finish cleanly; console: ${after.log}`);
    if (await evaluate(`document.documentElement.scrollWidth > innerWidth`)) problems.push('the page scrolls sideways');

    // Bridgy's book, opened on its last tab: every tab's word stays inside its tab (a narrow phone's row scrolls
    // instead) and the open tab is in sight.
    await evaluate(`bridgysFarm.screen.bridgy.openBook('notes')`);
    await sleep(400);
    for (const p of await evaluate(`(() => {
      const row = document.querySelector('.book-modal .login-tabs');
      const R = row.getBoundingClientRect();
      const out = [];
      for (const b of row.querySelectorAll('.login-tab')) {
        const r = b.getBoundingClientRect();
        const cs = getComputedStyle(b);
        const range = document.createRange();
        range.selectNodeContents(b);
        const t = range.getBoundingClientRect();
        if (t.left < r.left + parseFloat(cs.borderLeftWidth) - 0.5 || t.right > r.right - parseFloat(cs.borderRightWidth) + 0.5) out.push('book tab cut: «' + b.innerText.trim() + '»');
        if (b.classList.contains('active') && (r.left < R.left - 1 || r.right > R.right + 1)) out.push('the open book tab is out of sight');
      }
      document.querySelector('.book-modal .modal-head .btn').click();
      return out;
    })()`)) problems.push(p);

    if (phone) {
      // Back closes what is on top: Bridgy's dialog before the research tree opened under it, then the tree.
      await evaluate(`(() => { const s = bridgysFarm.screen; s.tutorial.s.tree = 'done'; s.bridgy.say([{ text: '…' }], { key: 'playtest' }); s.openResearch(); })()`);
      await sleep(400);
      await evaluate('history.back()');
      await sleep(500);
      const back = await evaluate(`({ dialog: !document.querySelector('.bridgy-dialog').hidden, tree: bridgysFarm.screen.research.isOpen })`);
      if (back.dialog || !back.tree) problems.push(`Back with Bridgy's dialog over the research tree: ${JSON.stringify(back)} (the dialog should close first)`);
      await evaluate('history.back()');
      await sleep(500);
      if (await evaluate('bridgysFarm.screen.research.isOpen')) problems.push('a second Back did not close the research tree');
      // Code tab: the symbol keys scroll to the last one; the console's button opens it, and its clear button shows.
      await evaluate(`bridgysFarm.screen.setTab('code')`);
      await sleep(400);
      const code = await evaluate(`(() => {
        const inView = (r) => r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
        const bar = document.querySelector('.screen-game .symbol-bar');
        const toggle = document.querySelector('.screen-game .console-toggle');
        if (!bar || !toggle) return { missing: !bar ? 'symbol keys' : 'console button' };
        if (!inView(toggle.getBoundingClientRect())) return { missing: 'console button on screen' };
        toggle.click();
        const clear = document.querySelector('.screen-game .console-head button');
        bar.scrollLeft = bar.scrollWidth;
        const keys = bar.querySelectorAll('.sym');
        const last = keys[keys.length - 1].getBoundingClientRect();
        const shown = { barInView: inView(bar.getBoundingClientRect()), lastKey: inView(last) && last.right <= bar.getBoundingClientRect().right + 1, clear: inView(clear.getBoundingClientRect()) };
        toggle.click();
        return shown;
      })()`);
      if (code.missing) problems.push(`Code tab: no ${code.missing}`);
      else {
        if (!code.barInView) problems.push('Code tab: symbol keys are off screen');
        if (!code.lastKey) problems.push('Code tab: the symbol keys do not scroll to the last one');
        if (!code.clear) problems.push("Code tab: the console's clear button is hidden");
      }
      await evaluate(`bridgysFarm.screen.setTab('farm')`);
    }
    const loop = await evaluate(`new Promise((r) => { const a = bridgysFarm.screen.raf; setTimeout(() => r(bridgysFarm.screen.raf - a), 1000); })`);
    if (loop < 5) problems.push('game loop stopped after switching tabs');
  } catch (e) {
    problems.push(e.message);
  }
  if (process.env.SHOTS) {
    await screenshot(join(process.env.SHOTS, `play-${lang}-${width}x${height}.png`));
  }
  await close();
  return problems;
}

let failed = 0;
try {
  for (const lang of LANGS) {
    for (const [w, h] of SIZES) {
      const problems = await play(lang, w, h);
      console.log(`${problems.length ? '✕' : '✓'} ${lang} ${w}×${h}${problems.map((p) => `\n    ${p}`).join('')}`);
      if (problems.length) failed++;
    }
  }
} finally {
  await chrome.close();
  server.close();
}
process.exit(failed ? 1 : 0);
