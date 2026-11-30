// The first-time tutorial. A new farm first gets the window «Առաջին անգա՞մ ես այստեղ»; then 11 steps light up
// one thing at a time (the screen darkens around it, a pixel arrow points, Bridgy's bubble talks), and the first
// time the research tree opens after them, 2 tiny steps show the while card and «Գնել».
// Every step checks what really happened in the game (a tab opened, a line typed right, the drone flipped), so a
// step already done is passed, a closed tab resumes in the same place and «◀» never undoes anything. In a "look"
// step only «Հաջորդը» goes on; in a "do" step the lit thing is the only thing that works and the step waits for
// its result. Texts: config/bridgy.json → tutorial. State, saved with the farm: GameScreen.ui.tutorial =
// { state: 'ask' | 'on' | 'done' | 'skipped' | 'off', step, flipped, tree: 'todo' | 'done', offered }.
import { h, pixelImg, mobileQuery, onBack } from './dom.js';
import { commandLine } from '../lang/gate.js';
import { describeError } from './errorText.js';

const STEPS = ['about', 'farm', 'task', 'code', 'flip', 'run', 'harvest', 'storage', 'research', 'help', 'end'];
const GAP = 56; // between the bubble and what its arrow points at (the arrow is 48 px)
const STUCK_SECONDS = 180; // no tutorial and no first wheat after this much play: Bridgy offers the tutorial
const TIP_PAUSE = 2000; // a typing tip waits until the student stops typing this long
const WORD_TIP = 5000; // phones: nothing typed this long → «tap the word below»

const phone = () => mobileQuery.matches;
const shown = (el) => {
  if (!el || !el.isConnected) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
};
// One rect around several elements (the code lines and the phone's keys), or null when none is on screen.
const around = (els) => {
  const rs = els.map(shown).filter(Boolean);
  if (!rs.length) return null;
  const left = Math.min(...rs.map((r) => r.left));
  const top = Math.min(...rs.map((r) => r.top));
  const right = Math.max(...rs.map((r) => r.right));
  const bottom = Math.max(...rs.map((r) => r.bottom));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
};
const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export class Tutorial {
  constructor(screen) {
    this.screen = screen;
    this.app = screen.app;
    this.game = screen.game;
    this.api = screen.game.api;
    this.cfg = this.app.config.bridgy.tutorial;
    const ui = screen.ui;
    // A farm from before the tutorial (or one that has already played) is past it.
    ui.tutorial ||= ui.introDone || this.game.research.totalLevels() > 0 ? { state: 'done', tree: 'done' } : { state: 'ask' };
    this.s = ui.tutorial;
    this.root = null; // the overlay while a tour is on
    this.tour = null; // 'main' | 'tree'
    this.offs = [];
  }

  // The overlay is on screen (the main tour or the tree's 2 steps): Bridgy's bubbles and news wait.
  get active() {
    return !!this.root;
  }

  // The main tour is on: Bridgy's dialogs (a mistake, the first task done) stay out of its way.
  get busy() {
    return this.tour === 'main';
  }

  destroy() {
    this.close();
    if (this.askEl) this.askEl.remove();
  }

  // The farm's first wheat: the end of the typing part.
  get harvested() {
    return this.game.stats.total('Hay') > 0;
  }

  // A text with the command names put in ({flip} salto, {harvest} havaqel) and any params.
  text(s, params = {}) {
    return this.app.i18n.fill(s, { flip: this.api.displayName('doAFlip'), harvest: this.api.displayName('harvest'), ...params });
  }

  // ------------------------------------------------------------------ the "first time?" window

  ask() {
    const t = this.cfg.ask;
    let on = true;
    // The window slides in where «Խաղալ որպես հյուր» / «Գրանցվել» was: the second tap of a double tap must not
    // turn the switch off, so taps count only once it stands (its drop takes 0.45 s from the first frame).
    let ready = Infinity;
    requestAnimationFrame(() => (ready = performance.now() + 450));
    const tap = (fn) => () => performance.now() >= ready && fn();
    const say = h('p', { class: 'tut-say' }, t.on);
    const check = h(
      'button',
      { class: 'tut-check', role: 'switch', 'aria-checked': 'true', onclick: tap(() => flip()) },
      h('span', { class: 'tut-switch' }),
      h('span', {}, h('span', { class: 'label' }, t.switch), h('span', { class: 'time' }, `⏱ ${t.time}`)),
    );
    const go = h('button', { class: 'btn btn-run tut-go', onclick: tap(() => answer(on)) }, t.start);
    const bridgy = h('img', { class: 'tut-ask-bridgy', src: this.app.config.bridgy.portraits?.happy || 'assets/bridgy/bridgy.png', alt: '' });
    // Bridgy answers the switch: he jumps and says something else, and the button says where it goes.
    const flip = () => {
      on = !on;
      check.classList.toggle('off', !on);
      check.setAttribute('aria-checked', String(on));
      say.textContent = on ? t.on : t.off;
      go.textContent = on ? t.start : t.farm;
      bridgy.classList.remove('react');
      void bridgy.offsetWidth;
      bridgy.classList.add('react');
      this.app.audio.play('click');
    };
    bridgy.addEventListener('animationend', (e) => e.animationName === 'tut-jump' && bridgy.classList.remove('react'));
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      answer(false);
    };
    let unback = null;
    const answer = (yes) => {
      if (!this.askEl) return;
      this.askEl.remove();
      this.askEl = null;
      document.removeEventListener('keydown', onKey, true);
      if (unback) unback();
      this.screen.ui.introDone = true;
      this.s.state = yes ? 'on' : 'off';
      this.screen.save();
      if (yes) this.start();
      else this.screen.afterIntro();
    };
    this.askEl = h('div', { class: 'tut-ask-back' }, h('div', { class: 'tut-ask', role: 'dialog', 'aria-modal': 'true' }, bridgy, say, h('h2', {}, t.title), check, go));
    document.body.append(this.askEl);
    unback = onBack(() => {
      unback = null;
      answer(false);
    }, this.askEl);
    document.addEventListener('keydown', onKey, true);
    if (matchMedia('(pointer: fine)').matches) go.focus();
  }

  // ------------------------------------------------------------------ the main tour

  // From the saved step (or the first). replay: from Bridgy's book. A farm that already has its first wheat
  // replays without typing (its code is never touched); one without it gets the real tutorial.
  start({ replay = false } = {}) {
    if (this.root || this.askEl) return;
    this.replay = replay && this.harvested;
    if (!this.replay) this.s.state = 'on';
    this.i = this.replay ? 0 : Math.max(0, STEPS.indexOf(this.s.step));
    this.reviewing = false;
    this.open('main');
    this.update();
  }

  open(tour) {
    const t = this.cfg;
    this.tour = tour;
    this.beatNow = null;
    this.shownText = this.extraKey = this.placed = null;
    this.hole = h('div', { class: 'tut-hole' });
    this.blocks = [0, 1, 2, 3].map(() => h('div', { class: 'tut-block', onpointerdown: (e) => this.blocked(e) }));
    this.cover = h('div', { class: 'tut-cover', onpointerdown: (e) => this.blocked(e) });
    this.arrow = pixelImg(this.app.sprites.url('icon:pointer', 3), 'tut-arrow');
    this.textEl = h('div', { class: 'tut-text', onclick: () => this.finishTyping() });
    this.extraEl = h('div', {});
    this.tipEl = h('div', { class: 'tut-tip', hidden: true });
    this.barEl = h('span', { class: 'tut-bar' });
    this.countEl = h('span', {});
    this.backBtn = h('button', { class: 'btn btn-sm tut-back', title: t.back, 'aria-label': t.back, onclick: () => this.back() }, '◀');
    this.nextBtn = h('button', { class: 'btn btn-primary tut-next', onclick: () => this.next() });
    this.waitEl = h('span', { class: 'tut-wait' }, h('i'), h('i'), h('i'));
    this.card = h(
      'div',
      { class: 'tut-card' },
      h('button', { class: 'tut-skip', onclick: () => this.skip() }, `${t.skip} ✕`),
      this.textEl,
      this.extraEl,
      this.tipEl,
      h('div', { class: 'tut-foot' }, h('span', { class: 'tut-count' }, this.barEl, this.countEl), this.backBtn, this.waitEl, this.nextBtn),
    );
    this.bubble = h(
      'div',
      { class: 'tut-bubble pop', role: 'dialog' },
      h('img', { class: 'tut-head', src: this.app.config.bridgy.avatar || 'assets/bridgy/bridgy-head.png', alt: '' }),
      h('span', { class: 'tut-name' }, this.app.i18n.t('ui.bridgyName')),
      this.card,
    );
    this.root = h('div', { class: 'tut-root' }, this.hole, ...this.blocks, this.cover, this.arrow, this.bubble);
    document.body.append(this.root);
    this.screen.bridgy.closeAll(); // (a hint or the help menu left open)

    const ev = this.game.events;
    const on = (name, fn) => this.offs.push(ev.on(name, fn));
    on('runStart', () => {
      this.flippedNow = false;
      this.harvestedNow = false;
      if (this.tour === 'main') this.root.classList.add('watching'); // the student watches the drone
    });
    on('flip', () => (this.flippedNow = true));
    on('harvest', (e) => e.ok && (this.harvestedNow = true));
    on('runEnd', (e) => this.runEnded(e));
    on('items', () => this.update());
    on('research', () => this.tour === 'tree' && this.treeChanged());
    const cm = this.screen.editor.cm;
    this.onCode = () => this.codeChanged();
    this.onCursor = () => this.place();
    cm.on('changes', this.onCode);
    cm.on('cursorActivity', this.onCursor);
    cm.on('focus', this.onCode);
    cm.on('blur', this.onCode);
    this.onResize = () => this.update();
    window.addEventListener('resize', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
    this.onKey = (e) => this.key(e);
    document.addEventListener('keydown', this.onKey, true);
    // What the light follows can move (a scrolled list, the panned tree, a bar that hides): a light check.
    this.ticker = setInterval(() => this.place(), 250);
    if (tour === 'main') this.backHook();
  }

  close() {
    if (!this.root) return;
    clearInterval(this.ticker);
    clearInterval(this.typer);
    clearTimeout(this.tipTimer);
    clearTimeout(this.wordTimer);
    this.offs.forEach((f) => f());
    this.offs = [];
    const cm = this.screen.editor.cm;
    cm.off('changes', this.onCode);
    cm.off('cursorActivity', this.onCursor);
    cm.off('focus', this.onCode);
    cm.off('blur', this.onCode);
    window.removeEventListener('resize', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    document.removeEventListener('keydown', this.onKey, true);
    if (this.unback) this.unback();
    this.unback = null;
    this.root.remove();
    this.root = null;
    this.tour = null;
    this.typing = null;
  }

  // The phone's Back key works like «◀» (on the first step it skips). Each press takes the registration, so the
  // next one is made after it.
  backHook() {
    this.unback = onBack(() => {
      this.unback = null;
      if (this.tour !== 'main') return;
      if (this.i > 0) {
        this.back();
        this.backHook();
      } else this.skip();
    }, this.root);
  }

  key(e) {
    if (this.tour !== 'main') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.skip();
      return;
    }
    const inEditor = e.target && e.target.closest && e.target.closest('.CodeMirror');
    const onButton = e.target && e.target.tagName === 'BUTTON';
    if (inEditor || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === 'Enter' && !onButton) || e.key === 'ArrowRight') {
      if (this.beatNow && this.beatNow.kind === 'look') {
        e.preventDefault();
        this.next();
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.back();
    }
  }

  next() {
    if (this.typing) return this.finishTyping();
    if (this.tour === 'tree') {
      this.treeLater = true; // «Լավ» on "it costs 5 wheat": again the next time the tree opens
      this.close();
      this.screen.tutorialClosed(false);
      return;
    }
    if (STEPS[this.i] === 'end') return this.finish();
    this.i++;
    this.reviewing = false;
    this.update();
  }

  back() {
    if (this.tour !== 'main' || this.i === 0) return;
    this.i--;
    this.reviewing = true; // a step already done shows again as a look step; «Հաջորդը» comes back
    this.update();
  }

  skip() {
    const { tour, replay } = this;
    this.close();
    if (tour === 'tree') {
      this.s.tree = 'done';
      this.screen.tutorialClosed(false);
      return;
    }
    if (!replay) {
      this.s.state = 'skipped';
      this.s.step = null;
    }
    this.screen.tutorialClosed(!replay);
    // (the «Բրիջի, օգնի՛ր» it names glows; {tab}: the book's tab as it reads here, its short word on phones)
    if (!replay) this.screen.bridgy.toast(this.text(this.cfg.skipped, { tab: this.app.i18n.t(phone() ? 'ui.short.helpTutorial' : 'ui.helpTutorial') }), 9000);
  }

  finish() {
    const replay = this.replay;
    this.close();
    if (!replay) {
      Object.assign(this.s, { state: 'done', step: null, tree: this.game.research.level('Loops') > 0 ? 'done' : 'todo' });
      this.app.haptics.play('celebrate');
      if (this.app.prefs.animations !== false && !this.app.prefs.lowGraphics) this.app.confetti.burst(window.innerWidth / 2, window.innerHeight / 3, 80);
      this.app.audio.play('quest');
    }
    this.screen.tutorialClosed(!replay);
  }

  // ------------------------------------------------------------------ what each step shows now

  // done(step): true / false for a step that waits for something, null for a look step.
  done(id) {
    const s = this.s;
    const later = this.harvested || s.flipped; // the typing part is behind the student
    switch (id) {
      case 'code':
        return later || this.typed('doAFlip').ok || (phone() ? this.screen.tab === 'code' : this.screen.editor.cm.hasFocus());
      case 'flip':
        return later || this.typed('doAFlip').ok;
      case 'run':
        return later;
      case 'harvest':
        return this.harvested;
      default:
        return null;
    }
  }

  update() {
    if (!this.root) return;
    if (this.tour === 'tree') return this.show(this.treeBeat());
    if (!this.replay && !this.reviewing) {
      while (this.i < STEPS.length - 1 && this.done(STEPS[this.i]) === true) this.i++;
      // the line was deleted before ▶: back to writing it
      if (STEPS[this.i] === 'run' && !this.done('flip')) this.i = STEPS.indexOf('flip');
    }
    if (this.tipStep !== this.i) {
      this.tipStep = this.i; // a new step starts without the last one's tip
      this.tip = null;
      clearTimeout(this.tipTimer);
    }
    if (!this.replay && this.s.step !== STEPS[this.i]) {
      this.s.step = STEPS[this.i];
      this.screen.save();
    }
    this.show(this.beat(STEPS[this.i]));
  }

  // { kind: 'look' | 'do', hole() → element(s) lit, aim() → what the arrow points at, avoid() → rects the bubble
  //   keeps clear of, text, extra() + extraKey, tip, next (label), compact, fit (compact when the whole bubble has
  //   no place beside what is aimed at) }
  beat(id) {
    const sc = this.screen;
    const st = this.cfg.steps;
    const look = (b) => ({ kind: 'look', ...b });
    const act = (b) => ({ kind: this.reviewing || this.replay ? 'look' : 'do', ...b });
    const pick = (o) => (phone() ? o.phone : o.computer);
    switch (id) {
      case 'about':
        return look({ text: st.about.text, extraKey: 'loop', extra: () => this.loopPicture() });
      case 'farm':
        return look({ hole: () => sc.farmStage, aim: () => this.droneRect(), text: st.farm.text });
      case 'task':
        return look({ hole: () => sc.questBar.el, text: pick(st.task) });
      case 'code':
        return phone() && sc.tab !== 'code' ? act({ hole: () => sc.tabButtons[1], text: st.code.phone }) : act({ hole: () => this.codeArea(), aim: () => this.lineRect(), text: pick(st.code) });
      case 'flip':
        return this.typingBeat('doAFlip', this.text(st.flip.text), true);
      case 'run':
        return act({ hole: () => this.runButton(), text: st.run.text });
      case 'harvest': {
        // «Ուռա՜, սալտո» right after the flip (on phones only until the student is back in the Code tab)
        const cheer = this.justFlipped && !(phone() && sc.tab === 'code') ? `${st.harvest.cheer}\n` : '';
        if (phone() && sc.tab !== 'code' && !this.reviewing && !this.replay) {
          if (this.typed('harvest').ok) return act({ hole: () => this.runButton(), text: this.text(st.harvest.text), tip: this.tip });
          return act({ hole: () => sc.tabButtons[1], text: cheer + st.harvest.tab, tip: this.tip });
        }
        return this.typingBeat('harvest', this.text(st.harvest.text), false, cheer);
      }
      case 'storage':
        if (phone() && sc.tab !== 'storage') return act({ hole: () => sc.tabButtons[2], text: st.storage.tab });
        return look({ hole: () => sc.inventoryList.closest('.panel'), aim: () => sc.inventory.rows.get('Hay')?.el, text: phone() ? st.storage.phone : st.storage.computer });
      case 'research':
        return look({ hole: () => (phone() ? sc.researchTop : sc.researchBtn), text: st.research.text });
      case 'help':
        return look({ hole: () => sc.helpBtn, text: st.help.text });
      default:
        return look({ hole: () => sc.questBar.el, text: this.replay ? st.end.replay : st.end.text, next: st.end.button });
    }
  }

  // Writing a command: the code lines are lit; the arrow shows where to tap or type next (the word in the
  // phone's strip, then the ; key, else the line itself); ▶ once the line is right.
  typingBeat(want, text, example, cheer = '') {
    const sc = this.screen;
    const review = this.reviewing || this.replay;
    if (phone() && sc.tab !== 'code') return { kind: review ? 'look' : 'do', hole: () => sc.tabButtons[1], text: review ? cheer + text : this.cfg.steps.code.phone, tip: this.tip };
    const extra = example ? { extraKey: 'shape', extra: () => this.shape() } : {};
    const line = this.typed(want);
    if (line.ok && want === 'harvest' && !review) return { kind: 'do', hole: () => this.runButton(), text: cheer + text, ...extra };
    const keyboard = document.documentElement.classList.contains('keyboard');
    return {
      kind: review ? 'look' : 'do',
      hole: () => this.codeArea(),
      aim: () => (review ? null : this.typingAim(want, line)),
      avoid: () => [this.lineRect(), phone() ? shown(sc.codePanel.querySelector('.phone-keys')) : null].filter(Boolean),
      text: cheer + text,
      tip: this.tip,
      compact: keyboard && !review,
      fit: !review, // (a short phone before the keyboard opens)
      ...extra,
    };
  }

  // The thing to press next while writing `want`.
  typingAim(want, line) {
    const ed = this.screen.editor;
    if (phone() && ed.cm.hasFocus()) {
      const name = this.api.displayName(want);
      const code = ed.cm.getValue();
      if (line.tip === 'semi') return this.symbolKey(';');
      if (!code.includes(name)) {
        const word = this.stripWord(name);
        if (shown(word)) return word;
      }
    }
    return this.lineRect();
  }

  // The command in the phone's word strip (it shows while the code has the focus).
  stripWord(name) {
    return [...this.screen.editor.suggestBar.querySelectorAll('.suggest')].find((b) => b.textContent === `${name}()`) || null;
  }

  // A key of the phone's symbol bar, scrolled into view.
  symbolKey(sym) {
    const bar = this.screen.codePanel.querySelector('.symbol-bar');
    const key = bar && [...bar.querySelectorAll('.sym')].find((b) => b.textContent === sym);
    if (!key) return this.lineRect();
    const kr = key.getBoundingClientRect();
    const br = bar.getBoundingClientRect();
    if (kr.right > br.right || kr.left < br.left) bar.scrollLeft += kr.left - br.left - br.width / 2 + kr.width / 2;
    return key;
  }

  // The code lines (and on phones the word strip and symbol keys under them).
  codeArea() {
    const p = this.screen.codePanel;
    return [p.querySelector('.editor-wrap'), phone() ? p.querySelector('.phone-keys') : null].filter(Boolean);
  }

  // The line with the cursor: from the code's left edge to a little past its text (the bubble may stand beside it).
  lineRect() {
    const ed = this.screen.editor;
    const cm = ed.cm;
    const wrap = shown(ed.wrap);
    if (!wrap) return null;
    const cur = cm.getCursor();
    const c = cm.cursorCoords(cur, 'window');
    const end = cm.charCoords({ line: cur.line, ch: cm.getLine(cur.line).length }, 'window');
    const top = Math.max(wrap.top, c.top - 2);
    const bottom = Math.min(wrap.bottom, Math.max(c.bottom, top + 18) + 2);
    const right = Math.min(wrap.right, Math.max(c.right, end.right, wrap.left + 120) + 40);
    return { left: wrap.left, right, top, bottom, width: right - wrap.left, height: bottom - top };
  }

  // ▶: on a phone's Code tab the green one on the symbol keys (it stays above the keyboard), else the bar's.
  runButton() {
    const sc = this.screen;
    const sym = phone() && sc.tab === 'code' && sc.codePanel.querySelector('.sym-run');
    if (!shown(sym)) return sc.controls.runBtn;
    const bar = sym.parentElement; // (scrolled to show ; a moment ago: back to its start)
    if (sym.getBoundingClientRect().left < bar.getBoundingClientRect().left) bar.scrollLeft = 0;
    return sym;
  }

  droneRect() {
    const fv = this.screen.farm;
    const c = shown(fv.canvas);
    if (!c || !fv.tile) return null;
    const d = this.game.mainDrone;
    const r = fv.tileRect(d.x, d.y);
    const k = c.width / fv.canvas.width;
    return { left: c.left + r.x * k, top: c.top + r.y * k, right: c.left + (r.x + r.s) * k, bottom: c.top + (r.y + r.s) * k, width: r.s * k, height: r.s * k };
  }

  // ------------------------------------------------------------------ typing: checks and tips

  // Is there a right `want(); ` line, with no other mistake in the code? { ok, tip, error }
  typed(want) {
    const code = this.screen.editor.cm.getValue();
    const canonical = (n) => {
      const c = this.api.canonicalName(n);
      return this.api.globals.has(c) ? c : null;
    };
    const line = commandLine(code, want, canonical, this.api.displayName(want));
    if (!line.ok) return line;
    const errors = this.api.check(this.game.activeScript, code);
    return errors.length ? { ok: false, tip: null, error: errors[0] } : line;
  }

  // What the student is told about the line they are writing (null: nothing yet).
  tipFor(want) {
    const r = this.typed(want);
    if (r.ok) return null;
    if (r.error) return this.errorTip(r.error);
    let key = r.tip;
    if (!key || (key === 'other' && want !== 'doAFlip')) return null; // (the line before, written right)
    if (key === 'look') {
      const err = this.api.check(this.game.activeScript, this.screen.editor.cm.getValue())[0];
      if (err && err.code === 'notDefined') return this.errorTip(err); // «I don't know saltoo»
    }
    if (phone() && key === 'latin') key = 'latinPhone';
    if (phone() && key === 'shift') key = 'look';
    return this.text(this.cfg.tips[key], { name: this.api.displayName(want) });
  }

  errorTip(err) {
    const tips = this.cfg.tips;
    if (err.code === 'notDefined') return this.text(tips.unknown, { bad: err.params.name });
    if (err.code === 'syntaxArmenianPunct') return this.text(tips[phone() ? 'latinPhone' : 'latin'], { name: this.api.displayName(this.wanted() || 'doAFlip') });
    if (/^syntax/.test(err.code)) return this.text(tips.syntax);
    return describeError(err, this.app.i18n, this.game).message;
  }

  wanted() {
    const id = this.tour === 'main' && STEPS[this.i];
    return id === 'harvest' ? 'harvest' : id === 'flip' || id === 'run' ? 'doAFlip' : null;
  }

  codeChanged() {
    if (!this.root || this.tour !== 'main') return;
    const want = this.wanted();
    clearTimeout(this.tipTimer);
    if (want) {
      if (this.typed(want).ok) this.tip = null; // right now: the tip goes at once
      else this.tipTimer = setTimeout(() => this.setTip(this.tipFor(want)), TIP_PAUSE);
    }
    this.update();
  }

  setTip(text) {
    if (this.tip === text) return;
    this.tip = text;
    this.update();
  }

  // A run ended during the tour: the drone did (or didn't do) what the step asked.
  runEnded(e) {
    if (!this.root) return;
    this.root.classList.remove('watching');
    if (this.tour !== 'main') return;
    if (e.reason === 'done' && this.flippedNow && !this.s.flipped) {
      this.s.flipped = true;
      this.justFlipped = true;
      this.tip = null;
    }
    if (STEPS[this.i] === 'harvest' && e.reason === 'done' && !this.harvestedNow && !this.harvested) this.tip = this.text(this.cfg.tips.noHarvest);
    this.update();
  }

  // GameScreen: a run stopped on a mistake. During the main tour it is said in the bubble, in one sentence.
  runError(err) {
    if (this.tour !== 'main') return false;
    clearTimeout(this.tipTimer); // (this tip, not the one for what was being typed)
    this.root.classList.remove('watching');
    this.tip = this.errorTip(err);
    this.update();
    return true;
  }

  // ------------------------------------------------------------------ drawing

  show(b) {
    this.beatNow = b;
    if (b.text !== this.shownText) {
      this.shownText = b.text;
      this.type(b.text);
      this.armWordTip();
    }
    if (b.extraKey !== this.extraKey) {
      this.extraKey = b.extraKey;
      this.extraEl.replaceChildren(...(b.extra ? [b.extra()] : []));
    }
    if ((b.tip || null) !== (this.tipShown || null)) {
      this.tipShown = b.tip || null;
      this.tipEl.hidden = !b.tip;
      this.tipEl.textContent = b.tip || '';
      this.tipEl.classList.remove('pop');
      void this.tipEl.offsetWidth;
      this.tipEl.classList.add('pop');
    }
    const look = b.kind === 'look';
    this.nextBtn.hidden = !look;
    this.waitEl.hidden = look;
    const label = b.next || this.app.i18n.t('ui.next');
    if (this.nextBtn.textContent !== label) this.nextBtn.textContent = label;
    this.backBtn.hidden = !(this.tour === 'main' && this.i > 0);
    this.bubble.classList.toggle('compact', !!b.compact);
    this.bubble.classList.toggle('tiny', !!b.compact && (window.visualViewport ? visualViewport.height : innerHeight) < 400); // (no room for the example)
    this.renderCount(b);
    this.place();
  }

  renderCount(b) {
    const total = this.tour === 'tree' ? 2 : STEPS.length;
    const n = this.tour === 'tree' ? b.n : this.i + 1;
    const key = `${n}/${total}`;
    if (this.countEl.textContent === key) return;
    this.countEl.textContent = key;
    this.barEl.replaceChildren(...Array.from({ length: total }, (_, k) => h('span', { class: k + 1 < n ? 'on' : k + 1 === n ? 'now' : '' })));
  }

  // Bridgy's text, letter by letter with his blips (all at once with low graphics); the space it will take is
  // kept from the start, so the bubble doesn't grow while he talks.
  type(text) {
    clearInterval(this.typer);
    this.bubble.classList.remove('talking');
    const instant = this.app.prefs.lowGraphics || this.app.prefs.animations === false;
    if (instant) {
      this.textEl.textContent = text;
      this.typing = null;
      return;
    }
    const chars = [...text];
    let i = 0;
    const said = document.createTextNode('');
    const rest = h('span', { style: { visibility: 'hidden' } }, text);
    this.textEl.replaceChildren(said, h('span', { class: 'caret' }), rest);
    this.typing = { text };
    this.bubble.classList.add('talking');
    this.typer = setInterval(() => {
      const step = chars.length > 220 ? 3 : 2;
      for (let k = 0; k < step && i < chars.length; k++, i++) {
        said.data += chars[i];
        if (i % 4 === 0 && chars[i].trim()) this.app.audio.blip();
      }
      rest.textContent = chars.slice(i).join('');
      if (i >= chars.length) this.finishTyping();
    }, 28);
  }

  finishTyping() {
    if (!this.typing) return;
    clearInterval(this.typer);
    this.textEl.textContent = this.typing.text;
    this.typing = null;
    this.bubble.classList.remove('talking');
  }

  // Phones: a typing step with nothing typed for a while gets «tap the word below».
  armWordTip() {
    clearTimeout(this.wordTimer);
    const want = this.wanted();
    if (!want || !phone() || this.replay) return;
    this.wordTimer = setTimeout(() => {
      const name = this.api.displayName(want);
      if (this.root && !this.tip && !this.screen.editor.cm.getValue().includes(name) && shown(this.stripWord(name))) this.setTip(this.text(this.cfg.tips.word, { name }));
      else if (this.root) this.armWordTip(); // (the strip shows once the student taps the line)
    }, WORD_TIP);
  }

  // A tap outside the lit thing: the way on wiggles (the arrow's bubble, or «Հաջորդը» in a look step).
  blocked(e) {
    e.preventDefault();
    const el = this.beatNow && this.beatNow.kind === 'look' ? this.nextBtn : this.bubble;
    el.classList.remove('nudge');
    void el.offsetWidth;
    el.classList.add('nudge');
  }

  // The hole, the 4 blockers around it, the arrow and the bubble, from where things are now (written only
  // when something moved).
  place() {
    const b = this.beatNow;
    if (!this.root || !b) return;
    const vv = window.visualViewport;
    const W = document.documentElement.clientWidth;
    const H = vv ? vv.height : window.innerHeight; // what is visible (not under the phone's keyboard)
    const full = Math.max(H, window.innerHeight);
    const lit = b.hole ? b.hole() : null;
    const els = (Array.isArray(lit) ? lit : [lit]).filter(Boolean);
    const box = els.length ? around(els) : null;
    const pad = 6;
    const r = box && { left: box.left - pad, top: box.top - pad, right: box.right + pad, bottom: box.bottom + pad };
    const aimed = b.aim ? b.aim() : null;
    const A = aimed ? (aimed.nodeType ? shown(aimed) : aimed) : box;
    const avoid = (b.avoid ? b.avoid() : []).concat(A && A !== box ? [A] : []);
    const where = () => {
      const bw = this.bubble.offsetWidth;
      const bh = this.bubble.offsetHeight;
      return A ? this.spot(A, bw, bh, W, H, avoid, box) : { x: (W - bw) / 2, y: Math.max(40, (H - bh) / 2 - 10), side: null };
    };
    let spot = where();
    // A short phone has no room beside the line for the whole bubble: the small one, as when the keyboard is open.
    if (b.fit && !spot.side && !this.bubble.classList.contains('compact')) {
      this.bubble.classList.add('compact');
      spot = where();
    }
    const key = JSON.stringify([r && [r.left, r.top, r.right, r.bottom].map(Math.round), A && [A.left, A.top, A.right, A.bottom].map(Math.round), Math.round(spot.x), Math.round(spot.y), spot.side, W, full, b.kind]);
    if (key === this.placed) return;
    this.placed = key;
    const set = (el, x, y, w, hh) => Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${Math.max(0, w)}px`, height: `${Math.max(0, hh)}px` });
    if (r) {
      this.hole.classList.remove('none');
      set(this.hole, r.left, r.top, r.right - r.left, r.bottom - r.top);
      set(this.blocks[0], 0, 0, W, r.top);
      set(this.blocks[1], 0, r.bottom, W, full - r.bottom);
      set(this.blocks[2], 0, r.top, r.left, r.bottom - r.top);
      set(this.blocks[3], r.right, r.top, W - r.right, r.bottom - r.top);
      set(this.cover, r.left, r.top, r.right - r.left, r.bottom - r.top);
    } else {
      this.hole.classList.add('none');
      set(this.hole, W / 2, H / 2, 0, 0);
      set(this.blocks[0], 0, 0, W, full);
      for (const el of this.blocks.slice(1)) set(el, 0, 0, 0, 0);
      set(this.cover, 0, 0, 0, 0);
    }
    this.cover.hidden = b.kind !== 'look';
    this.bubble.style.left = `${spot.x}px`;
    this.bubble.style.top = `${spot.y}px`;
    this.arrow.hidden = !spot.side;
    if (spot.side) {
      const at = this.arrowRect(A, spot.side, W, H);
      this.arrow.className = `pixel tut-arrow ${{ below: 'up', above: '', right: 'left', left: 'right' }[spot.side]}`;
      this.arrow.style.left = `${at.left}px`;
      this.arrow.style.top = `${at.top}px`;
    }
  }

  // The arrow (48 px) on one side of A, pointing at it.
  arrowRect(A, side, W, H) {
    const cx = Math.max(4, Math.min(W - 52, (A.left + A.right) / 2 - 24));
    const cy = Math.max(4, Math.min(H - 52, (A.top + A.bottom) / 2 - 24));
    const [left, top] = { below: [cx, A.bottom + 4], above: [cx, A.top - 52], right: [A.right + 4, cy], left: [A.left - 52, cy] }[side];
    return { left, top, right: left + 48, bottom: top + 48 };
  }

  // Where the bubble goes: beside what the arrow points at (A), on screen, clear of `avoid`; the side with
  // room first (under things at the top, over things at the bottom). Else the nearest free place, with the
  // arrow on a side the bubble leaves free. Without any: the largest free band of the screen, with no arrow.
  spot(A, bw, bh, W, H, avoid, box) {
    const head = this.bubble.classList.contains('compact') ? 6 : H < 520 ? 26 : 40; // Bridgy's head over the bubble
    const sides = (A.top + A.bottom) / 2 < H / 2 ? ['below', 'above', 'right', 'left'] : ['above', 'below', 'right', 'left'];
    const cx = (A.left + A.right) / 2;
    const cy = (A.top + A.bottom) / 2;
    const clampX = (x) => Math.max(8, Math.min(W - 8 - bw, x));
    const clampY = (y) => Math.max(head, Math.min(H - 8 - bh, y));
    for (const side of sides) {
      const want = {
        below: [clampX(cx - bw / 2), A.bottom + GAP + head - 8], // (the arrow ends where Bridgy's head starts)
        above: [clampX(cx - bw / 2), A.top - GAP - bh],
        right: [A.right + GAP, clampY(cy - bh / 2)],
        left: [A.left - GAP - bw, clampY(cy - bh / 2)],
      }[side];
      const [x, y] = want;
      if (x < 8 || x + bw > W - 8 || y < head || y + bh > H - 8) continue;
      const rect = { left: x, top: y - head, right: x + bw, bottom: y + bh };
      if (avoid.some((a) => overlap(rect, a))) continue;
      // a small lit thing stays in sight (a big one, like the farm, may have the bubble on it)
      if (box && box !== A && box.width * box.height < (W * H) / 4 && overlap(rect, box)) continue;
      return { x, y, side };
    }
    // anywhere on screen clear of them (beside a short line of code, say), the nearest to what is aimed at, and
    // clear of the arrow (a short phone: the small bubble under the line, the arrow over it)
    const nearest = (arrow) => {
      let near = null;
      for (const x of [8, (W - bw) / 2, W - 8 - bw]) {
        for (let y = head; y + bh <= H - 8; y += 12) {
          const rect = { left: x, top: y - head, right: x + bw, bottom: y + bh };
          if (avoid.some((a) => overlap(rect, a)) || overlap(rect, A) || (arrow && overlap(rect, arrow)) || (box && box.width * box.height < (W * H) / 4 && overlap(rect, box))) continue;
          const d = Math.hypot(x + bw / 2 - cx, y + bh / 2 - cy);
          if (!near || d < near.d) near = { x, y, d };
        }
      }
      return near;
    };
    const holds = (a) => a.left <= A.left && a.top <= A.top && a.right >= A.right && a.bottom >= A.bottom; // (the keys, for a key it points at)
    for (const side of [...sides, null]) {
      const arrow = side && this.arrowRect(A, side, W, H);
      if (arrow && (arrow.left < 0 || arrow.top < 0 || arrow.right > W || arrow.bottom > H || avoid.some((a) => !holds(a) && overlap(arrow, a)))) continue;
      const near = nearest(arrow);
      if (near) return { x: near.x, y: near.y, side };
    }
    // the largest free band between the things to keep clear (and the screen's edges)
    const cuts = [0, H, ...avoid.flatMap((a) => [a.top, a.bottom])].filter((v) => v >= 0 && v <= H).sort((a, b) => a - b);
    let best = { top: 0, size: -1 };
    for (let k = 0; k < cuts.length - 1; k++) {
      const top = cuts[k];
      const bottom = cuts[k + 1];
      const mid = (top + bottom) / 2;
      if (avoid.some((a) => a.top < mid && mid < a.bottom)) continue;
      if (bottom - top > best.size) best = { top, size: bottom - top };
    }
    const y = Math.max(head, Math.min(H - 8 - bh, best.top + Math.max(head, (best.size - bh) / 2)));
    return { x: clampX(cx - bw / 2), y, side: null };
  }

  // ------------------------------------------------------------------ the pictures in the bubble

  loopPicture() {
    const sprites = this.app.sprites;
    const node = (pic, label) => h('div', { class: 'node' }, h('div', { class: 'disc' }, pic), h('b', {}, label));
    const [code, drone, harvest, research] = this.cfg.loop;
    return h(
      'div',
      {},
      h(
        'div',
        { class: 'tut-loop' },
        node(h('code', {}, '</>'), code),
        node(h('img', { class: 'wide pixel', src: 'assets/sprites/drone.png', alt: '' }), drone),
        node(pixelImg(sprites.url('item:Hay', 3)), harvest),
        node(pixelImg(sprites.url('icon:debugger', 3)), research),
        h('div', { class: 'back' }),
      ),
      h('div', { class: 'tut-later' }, this.cfg.steps.about.later),
    );
  }

  // name · () · ; in three colours, each with its name under it.
  shape() {
    const [name, parens, semi] = this.cfg.steps.flip.parts;
    const part = (cls, code, label) => h('span', { class: `tut-part ${cls}` }, h('code', {}, code), h('small', {}, label));
    return h('div', { class: 'tut-shape' }, part('name', this.api.displayName('doAFlip'), name), part('paren', '()', parens), part('semi', ';', semi));
  }

  // ------------------------------------------------------------------ the research tree's 2 steps

  // ResearchTree: opened, a card chosen, closed. The first time after the tutorial: the while card, then «Գնել».
  treeChanged() {
    if (this.tour === 'main' || this.askEl) return;
    const tree = this.screen.research;
    const bought = this.game.research.level('Loops') > 0;
    if (this.s.tree !== 'todo' || bought) {
      if (this.s.tree === 'todo') this.s.tree = 'done';
      if (this.tour === 'tree') {
        this.close();
        this.screen.tutorialClosed(false);
      }
      return;
    }
    if (!tree.isOpen) {
      this.treeLater = false;
      if (this.tour === 'tree') {
        this.close();
        this.screen.tutorialClosed(false);
      }
      return;
    }
    if (this.treeLater) return;
    if (!this.root) this.open('tree');
    this.update();
  }

  treeBeat() {
    const tree = this.screen.research;
    const t = this.cfg.tree;
    if (tree.selected !== 'Loops') return { kind: 'do', n: 1, hole: () => tree.cards.get('Loops'), text: t.card };
    const buy = () => tree.details && tree.details.querySelector('.btn-run');
    if (this.game.research.state('Loops') === 'affordable') return { kind: 'do', n: 2, hole: buy, text: t.buy };
    const cost = this.app.i18n.costText(this.game.research.nextCost('Loops'));
    return { kind: 'look', n: 2, hole: buy, text: this.text(t.cost, { cost }), next: this.app.i18n.t('ui.ok') };
  }

  // ------------------------------------------------------------------ the offer to a stuck student

  // Every autosave: a farm that skipped (or unticked) the tutorial and has no wheat after 3 minutes of play gets
  // Bridgy's offer, once.
  checkStuck() {
    const s = this.s;
    const sc = this.screen;
    if (this.root || this.askEl || s.offered || (s.state !== 'off' && s.state !== 'skipped') || this.harvested) return;
    if (this.game.playSeconds < STUCK_SECONDS || sc.ranchScreen || sc.challenge || sc.research.isOpen) return;
    s.offered = true;
    sc.save();
    const t = this.cfg;
    sc.bridgy.say(
      [
        {
          emotion: 'thinking',
          text: t.offer,
          options: [
            {
              label: t.offerYes,
              class: 'btn-gold',
              onClick: () => {
                sc.bridgy.end();
                this.start();
              },
            },
            { label: t.offerNo, onClick: () => sc.bridgy.end() },
          ],
        },
      ],
      { key: 'tutorialOffer' },
    );
  }
}
