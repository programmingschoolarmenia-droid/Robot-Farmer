// The main game screen: wires the engine to the farm view, editor, Bridgy and panels.
import { h, icon, pixelImg, mobileQuery, sizeFarm, isPressing, CALENDAR_ICONS, frameError } from './dom.js';
import { Game, SAVE_VERSION } from '../engine/game.js';
import { QuestTracker } from '../engine/quests.js';
import { FarmView } from './farmView.js';
import { EditorPanel } from './editor.js';
import { Controls, InventoryPanel, QuestBar } from './panels.js';
import { ResearchTree } from './researchTree.js';
import { DebugPanel } from './debugPanel.js';
import { Bridgy } from './bridgy.js';
import { Tutorial } from './tutorial.js';
import { openSettings } from './settingsModal.js';
import { describeError, describeWarning } from './errorText.js';
import { openProfile, openKeepFarm, accountErrorText, tierOf } from './account.js';
import { perfection } from '../engine/stickers.js';
import { openBook } from './book.js';
import { openModal } from './modal.js';
import { VillageView, recipeText } from './village.js';
import { ChallengeScreen, schoolPanel } from './challenge.js';
import { RanchChallengeScreen, ranchSchoolPanel } from './ranchChallenge.js';
import { RanchScreen } from './ranch.js';
import { MarketScreen } from './market.js';
import { AccountError } from '../storage/account.js';
import { orderExpired } from '../engine/market.js';
import { formatClock, formatCount, dayKey, dayNumber, keyOfDay, weekKey } from '../core/util.js';
import { SEASON_NAMES } from '../engine/calendar.js';
import { nextFestival, lastFestival } from '../engine/festivals.js';
import { weekTask, givePrize, giveContestPrize } from '../engine/challenge.js';


// Warnings Bridgy explains in a dialog the first time they happen.
const TEACH_WARNINGS = new Set(['plant_wrongGround', 'plant_cost', 'plant_entityLocked', 'hatLocked', 'indexOutOfRange', 'notEnoughItem', 'harvestUnripe', 'fnNoCall', 'fnAsCondition', 'assignInCondition', 'enumVsText', 'pondResting', 'mushroomSide', 'mushroomHid', 'harvest_green', 'harvest_odd', 'harvest_tired', 'swapSideways']);

// Bridgy's news (today's luck, a festival, the season and the weather, a new rank, «you moved up») wait
// while the tutorial is on and for the first minutes of a visit (after the first-time tutorial: of the farm),
// then come one at a time, a minute apart, all by minute 10. What the student causes (a harvest, a research)
// is still said right away.
const NEWS_QUIET = 120000;
const NEWS_GAP = 60000;
const NEWS_END = 600000;

export class GameScreen {
  // save: the player's saved farm (null for a new one); onExit: after logging out.
  constructor(app, save, onExit) {
    this.app = app;
    this.onExit = onExit;
    const saved = save || {};
    const display = app.config.settings.display || {};
    this.ui = { introDone: false, lessonsSeen: [], taught: [], firsts: [], ...(saved.ui || {}) };
    this.rev = saved.rev || 0; // goes up with every trade (see trade())
    this.prefs = {
      animations: display.animations !== false,
      lowGraphics: !!display.lowGraphics,
      fontSize: 'normal',
      sfxVolume: display.sfxVolume ?? 0.5,
      musicVolume: display.musicVolume ?? 0,
      blips: display.blips !== false,
      showGrid: display.showGrid !== false,
      ...(saved.ui && saved.ui.prefs),
    };
    app.prefs = this.prefs;
    this.game = new Game(app.config, saved.game || {});
    this.quests = new QuestTracker(this.game, saved.quests || {});
    this.tier = tierOf(app.config.settings, this.game.stats.points()).index;
    this.lastError = null;
    this.destroyed = false;
    this.startedAt = Date.now(); // (see news)
    this.newsQueue = [];
    this.offs = [];
    this.build();
    this.tutorial = new Tutorial(this);
    this.applyPrefs();
    this.wire();
    if (this.game.research.hasFunction('playNote')) app.audio.prepareNotes();
    this.last = performance.now();
    this.slowTimer = 0;
    this.frame = 0;
    this.raf = requestAnimationFrame((t) => this.tick(t));
    const autosave = ((app.config.settings.game && app.config.settings.game.autosaveSeconds) || 10) * 1000;
    this.lastPush = 0;
    this.saveTimer = setInterval(() => {
      this.save();
      this.syncCloud();
      this.tutorial.checkStuck();
    }, autosave);
    this.onVisibility = () => {
      if (document.hidden) this.leaveSave();
      else if (this.cloudDirty) this.syncCloud({ now: true }); // back in the app: send what didn't go out
    };
    document.addEventListener('visibilitychange', this.onVisibility);
    this.onUnload = () => this.leaveSave();
    window.addEventListener('beforeunload', this.onUnload);
    this.onResize = () => this.layoutSizes();
    window.addEventListener('resize', this.onResize);
    this.onKey = (e) => this.handleKey(e);
    document.addEventListener('keydown', this.onKey);
    this.onInput = () => (this.touched = true); // (see syncCloud)
    document.addEventListener('pointerdown', this.onInput, true);
    document.addEventListener('keydown', this.onInput, true);
    this.layoutSizes();
    setTimeout(() => this.startStory(), 400);
    this.save();
    this.syncCloud({ now: true }).then(() => {
      this.claimPrizes();
      this.collectOrders();
    }); // new players appear on the leaderboard right away
    this.marketTimer = setInterval(() => this.collectOrders(), 300000);
  }

  // ------------------------------------------------------------------ DOM

  build() {
    const app = this.app;
    const t = app.i18n.t;
    const game = this.game;

    this.questSlot = h('div', { class: 'quest-slot', style: { flex: '1', minWidth: '0', display: 'flex' } });
    this.researchBadge = h('span', { class: 'badge', hidden: true });
    this.researchBtn = h(
      'button',
      { class: 'btn btn-gold research-button', onclick: () => this.openResearch() },
      pixelImg(app.sprites.url('icon:debugger', 2)),
      t('ui.researchButton'),
      this.researchBadge,
    );
    // Phones show this one in the top bar instead (CSS), with a shorter word.
    this.topBadge = h('span', { class: 'badge', hidden: true });
    this.researchTop = h(
      'button',
      { class: 'btn btn-gold research-button research-top', onclick: () => this.openResearch() },
      pixelImg(app.sprites.url('icon:debugger', 2)),
      h('span', { class: 'research-word' }, t('ui.researchShort')),
      this.topBadge,
    );
    // Phone tabs (hidden on wide screens by CSS).
    this.tabButtons = [
      ['farm', icon(app.sprites, 'farm'), t('ui.farm')],
      ['code', '</>', t('ui.codeTab')],
      ['storage', icon(app.sprites, 'storage'), t('ui.inventory')],
    ].map(([id, ico, label]) => h('button', { class: 'btn mobile-tab', dataset: { tab: id }, onclick: () => this.setTab(id) }, h('span', { class: 'ico' }, ico), label));
    this.farmSizeLabel = h('span', { class: 'muted' });
    this.calendarChip = h('button', { class: 'btn btn-sm calendar-chip', title: t('ui.tvButton'), hidden: true, onclick: () => this.openTv() });
    this.boostChips = h('span', { class: 'boost-chips' });
    this.villageBadge = h('span', { class: 'badge', hidden: true });
    this.perfectLabel = h('span', { class: 'perfect-label' });
    this.villageBtn = h('button', { class: 'btn village-button', hidden: true, onclick: () => this.openVillage() }, icon(app.sprites, 'village'), ' ', t('ui.villageButton'), this.villageBadge);
    this.ranchBtn = h('button', { class: 'btn ranch-button', hidden: true, onclick: () => this.openRanch() }, icon(app.sprites, 'ranch'), ' ', t('ui.ranchButton'));
    this.marketBtn = h('button', { class: 'btn ranch-button', hidden: true, onclick: () => this.openMarket() }, icon(app.sprites, 'market'), ' ', t('ui.marketButton'));
    this.farmStage = h('div', { class: 'farm-stage' });
    this.codePanel = h('section', { class: 'panel code-panel' });
    this.inventoryList = h('ul', { class: 'inventory-list' });
    this.controlbar = h('footer', { class: 'controlbar' });

    this.el = h(
      'section',
      { class: 'screen screen-game' },
      h(
        'header',
        { class: 'topbar' },
        h('div', { class: 'logo' }, h('img', { src: app.config.bridgy.avatar || 'assets/bridgy/bridgy-head.png', alt: '' }), h('span', {}, t('ui.title'))),
        this.questSlot,
        (this.helpBtn = h(
          'button',
          { class: 'btn help-button', onclick: () => this.bridgy.helpMenu(), title: t('ui.helpButton') },
          h('img', { src: app.config.bridgy.avatar || 'assets/bridgy/bridgy-head.png', alt: '' }),
          h('span', { class: 'btn-label' }, t('ui.helpButton')),
        )),
        h('button', { class: 'btn btn-icon', title: t('ui.settingsButton'), onclick: () => this.openSettings() }, icon(app.sprites, 'gear')),
        h('button', { class: 'btn player-pill', title: t('ui.profileTitle'), onclick: () => this.openProfile() }, icon(app.sprites, 'player'), h('span', { class: 'btn-label' }, app.account.user.name), this.perfectLabel),
        this.researchTop,
      ),
      h(
        'main',
        { class: 'game-main' },
        h('section', { class: 'panel farm-panel' }, h('div', { class: 'panel-head' }, icon(app.sprites, 'farm'), ' ', t('ui.farm'), h('span', { class: 'spacer' }), this.boostChips, this.calendarChip, this.farmSizeLabel), this.farmStage),
        this.codePanel,
        (this.sidePanel = h(
          'aside',
          { class: 'side-panel' },
          h('section', { class: 'panel grow' }, (this.inventoryHead = h('div', { class: 'panel-head' }, icon(app.sprites, 'storage'), ' ', t('ui.inventory'))), this.inventoryList),
          (this.sideRow = h('div', { class: 'side-row' }, this.villageBtn, this.ranchBtn, this.marketBtn)),
          this.researchBtn,
        )),
      ),
      this.controlbar,
      h('nav', { class: 'mobile-tabs' }, this.tabButtons),
    );
    app.root.append(this.el);
    this.setTab('farm');

    this.farm = new FarmView({ game, sprites: app.sprites, i18n: app.i18n, stage: this.farmStage, prefs: this.prefs });
    this.editor = new EditorPanel({
      app,
      game,
      container: this.codePanel,
      onChange: () => this.markDirty(),
      onRun: () => this.run(),
    });
    this.controls = new Controls({
      app,
      game,
      container: this.controlbar,
      onRun: () => this.run(),
      onStop: () => this.stop(),
      onPause: () => this.togglePause(),
      onStep: () => this.step(),
      onSpeed: (s) => {
        game.speed = s;
        this.app.audio.play('click');
      },
    });
    this.inventory = new InventoryPanel({ app, game, list: this.inventoryList });
    this.debugPanel = new DebugPanel({ app, game, container: this.sidePanel });
    this.sidePanel.insertBefore(this.debugPanel.el, this.sideRow);
    this.questBar = new QuestBar({
      app,
      game,
      quests: this.quests,
      container: this.questSlot,
      onHint: () => this.bridgy.helpHint(true),
      onOpen: () => {
        const q = this.quests.current();
        if (q) this.bridgy.say([{ emotion: 'happy', text: `${q.title}. ${q.text}` }], { key: 'menu', replaceSame: true, interrupt: true });
      },
    });
    this.research = new ResearchTree({ app, game, quests: this.quests, onBuy: (id, card) => this.onResearchBought(id, card), onChange: () => this.tutorial.treeChanged() });
    this.villageView = new VillageView({ app, game, onStory: (b) => this.bridgy.say(b.story, { key: `story:${b.id}`, interrupt: true }), extra: (b, state) => this.schoolPart(b, state) });
    // While the ranch is open, Bridgy helps with the ranch (its quests, commands and errors).
    this.glowing = [];
    this.bridgy = new Bridgy({
      app,
      onPoint: (text) => this.point(text),
      held: () => this.tutorial.active, // (its bubbles wait under the tutorial's dark screen)
      codeKind: (w) => (this.ranchScreen ? game.ranch : game).api.codeKind(w),
      onShowLine: (err) => {
        const screen = this.ranchScreen || this;
        screen.setTab('code');
        screen.editor.jumpTo(err.module, err.loc.line);
      },
      getHelpContext: () =>
        this.ranchScreen
          ? {
              ranch: true,
              quests: game.ranch.quests,
              api: game.ranch.api,
              research: game.ranch,
              lastError: this.ranchScreen.lastError,
              explainLastError: () => this.bridgy.explainError(this.ranchScreen.lastError, describeError(this.ranchScreen.lastError, app.i18n, game.ranch)),
              openBook: (tab) => openBook({ app, game: game.ranch, tab }),
            }
          : {
              quests: this.quests,
              api: game.api,
              research: game.research,
              lastError: this.lastError,
              explainLastError: () => this.explainError(this.lastError),
              openBook: (tab) => openBook({ app, game, tab, onTutorial: () => this.tutorial.start({ replay: true }) }),
              note: game.notes.note(game.notes.active),
              hasNotes: game.notes.got.length > 0,
            },
    });
    this.updateFarmLabel();
    this.updateCalendarChip();
    this.updateVillageButton();
    this.updateRanchButton();
    this.updatePerfection();
  }

  // Bridgy names a button in quotes (ui.quote: «…», in English "…"): it glows while he says so. On phones a button of the side panel
  // is in the Storage tab, so that tab glows too.
  point(text) {
    for (const el of this.glowing) el.classList.remove('glow');
    const screen = this.ranchScreen || this;
    const quote = (name) => this.app.i18n.t('ui.quote', { text: name });
    const els = text ? screen.glowTargets().filter(([name]) => text.includes(quote(name))).flatMap(([, list]) => list.filter(Boolean)) : [];
    if (els.some((el) => screen.sidePanel.contains(el) && getComputedStyle(el).display !== 'none')) els.push(screen.tabButtons[2]);
    this.glowing = els;
    for (const el of els) el.classList.add('glow');
  }

  // [the button's name as Bridgy writes it, [elements]]
  glowTargets() {
    const t = this.app.i18n.t;
    const [farmTab, codeTab, storageTab] = this.tabButtons;
    const c = this.controls;
    return [
      [t('ui.farm'), [farmTab]],
      [t('ui.codeTab'), [codeTab]],
      [t('ui.inventory'), [storageTab, this.inventoryHead]],
      [t('ui.researchButton'), [this.researchBtn, this.researchTop]],
      [t('ui.villageButton'), [this.villageBtn]],
      [t('ui.ranchButton'), [this.ranchBtn]],
      [t('ui.marketButton'), [this.marketBtn]],
      [t('ui.run'), [c.runBtn]],
      [t('ui.stop'), [c.stopBtn]],
      [t('ui.step'), [c.stepBtn]],
      [t('ui.helpButton'), [this.helpBtn]],
    ];
  }

  layoutSizes() {
    sizeFarm(this.el, this.sidePanel);
    if (this.editor) this.editor.refresh();
  }

  setTab(tab) {
    this.tab = tab;
    this.el.dataset.tab = tab;
    for (const b of this.tabButtons) b.classList.toggle('active', b.dataset.tab === tab);
    if (tab === 'code' && this.editor) setTimeout(() => this.editor.refresh(), 0);
    if (this.tutorial) this.tutorial.update();
  }

  updateFarmLabel() {
    const w = this.game.world;
    this.farmSizeLabel.textContent = `${w.width}×${w.height}`;
  }

  updatePerfection() {
    this.perfectLabel.replaceChildren(icon(this.app.sprites, 'star'), ` ${perfection(this.game).percent}%`);
  }

  // ------------------------------------------------------------------ events

  wire() {
    const ev = this.game.events;
    const app = this.app;
    const t = app.i18n.t;
    const con = this.editor.console;
    const on = (name, fn) => this.offs.push(ev.on(name, fn));

    on('runStart', (e) => {
      app.audio.stopNotes();
      this.editor.setRunning(true);
      this.editor.clearRunError();
      this.lastError = null;
      this.idle = { actions: this.game.mainDrone.actions, since: this.game.time, warned: false };
      con.log(t('ui.runStarted', { name: e.script }), 'info');
      app.audio.play('run');
    });
    on('runEnd', (e) => {
      if (e.reason !== 'done') app.audio.stopNotes();
      this.editor.setRunning(false);
      con.log(e.reason === 'done' ? t('ui.runFinished') : t('ui.runStopped'), e.reason === 'done' ? 'ok' : 'info');
      if (e.code > 0) con.log(t('ui.codeWordsEarned', { n: e.code, total: this.game.stats.codeWords }), 'ok');
      if (e.reason !== 'done' && e.reason !== 'restart') app.audio.play('stop');
      this.save();
    });
    on('runError', (e) => {
      app.audio.stopNotes();
      this.editor.setRunning(false);
      const err = e.error;
      this.lastError = err;
      this.editor.showRunError(err);
      const d = describeError(err, app.i18n, this.game);
      const where = err.loc ? t('ui.runErrorLine', { file: err.module || this.game.activeScript, line: err.loc.line }) : t('ui.runErrorNoLine');
      con.log(`${where}: ${d.message}${d.suggestion ? `  (${d.suggestion})` : ''}`, 'error', { loc: err.loc, module: err.module });
      app.audio.play('error');
      this.explainError(err);
    });
    on('runPause', () => app.audio.stopNotes());
    on('print', (e) => con.log(e.text, 'print', { drone: e.drone || null }));
    // alert(): the program waits until its window is closed («Լավ», ✕, Escape, the Back key) or stopped.
    // Several drones can open several windows: the program goes on when the last one is closed.
    on('alert', (e) => {
      const r = this.game.runner;
      if (r.state === 'running') {
        r.pause();
        this.alertPaused = true;
      }
      this.alerts = (this.alerts || 0) + 1;
      openModal({
        title: t('ui.bridgyName'),
        className: 'alert-modal',
        body: h('div', { class: 'alert-body' }, h('img', { class: 'pixel', src: this.bridgy.portraitFor('happy'), alt: '' }), h('p', {}, e.text)),
        buttons: [
          { label: `⏹ ${t('ui.stop')}`, class: 'btn-ghost', onClick: (close) => (r.stop('user'), close()) },
          { label: t('ui.ok'), class: 'btn-primary' },
        ],
        onClose: () => {
          if (--this.alerts || !this.alertPaused) return;
          this.alertPaused = false;
          r.resume();
        },
      });
    });
    on('warning', (w) => {
      const text = describeWarning(w, app.i18n, this.game);
      con.log(`${w.loc ? `${t('ui.warningLine', { line: w.loc.line })}: ` : '⚠ '}${text}`, 'warn', { loc: w.loc, module: w.module });
      app.audio.play('warn');
      if (TEACH_WARNINGS.has(w.code) && !this.ui.taught.includes(w.code) && !this.tutorial.busy) {
        this.ui.taught.push(w.code);
        this.bridgy.say([{ emotion: 'thinking', text: `${this.bridgy.pick('warning')} ${text}`.trim() }], { key: 'warn' });
      }
    });
    on('research', (e) => this.onResearch(e));
    for (const name of ['research', 'village', 'ranch']) on(name, () => this.updatePerfection());
    on('research', () => this.updateRanchButton());
    on('sticker', (e) => {
      const list = this.game.stickers.list.filter((s) => e.ids.includes(s.id));
      app.audio.play('unlock');
      app.haptics.play('celebrate');
      this.bridgy.toast(t('ui.stickerEarned', { list: list.map((s) => s.name).join(', ') }), 7000);
    });
    on('questComplete', (e) => this.onQuestComplete(e));
    on('questProgress', () => {
      this.questDirty = true;
    });
    on('harvest', (e) => {
      if (e.ok) app.audio.play('harvest');
      if (e.giantSize >= 2) {
        app.audio.play('giant');
        if (this.first('giant')) this.bridgy.toast(this.bridgy.pick('giantPumpkin'));
      }
    });
    on('plant', () => app.audio.play('plant'));
    on('till', () => app.audio.play('till'));
    on('dig', () => app.audio.play('till'));
    on('fish', (e) => {
      app.audio.play(e.species === 'Golden_Fish' ? 'quest' : 'harvest');
      if (e.species === 'Golden_Fish') {
        if (this.prefs.animations !== false && !this.prefs.lowGraphics) app.confetti.burst(window.innerWidth / 2, window.innerHeight / 3, 80);
        this.bridgy.toast(this.bridgy.pick('goldenFish'));
      }
      if (e.hat) setTimeout(() => !this.destroyed && this.bridgy.toast(t('ui.hatUnlocked', { hatName: app.i18n.hat(e.hat) }), 8000), 1200);
    });
    on('flip', () => app.audio.play('flip'));
    on('music', (e) => {
      const speed = this.game.speed || 1;
      app.audio.note(e.frequencies, e.seconds / speed, { at: e.at, now: this.game.time, speed });
    });
    on('research', () => {
      if (this.game.research.hasFunction('playNote')) app.audio.prepareNotes();
    });
    on('pumpkinDied', () => {
      app.audio.play('died');
      if (this.first('melonRot')) this.bridgy.say([{ emotion: 'worried', text: this.bridgy.pick('pumpkinDied') }], { key: 'died' });
    });
    on('appleEaten', () => this.first('mouse') && this.bridgy.toast(this.bridgy.pick('mouseCaught')));
    on('worldResized', () => this.updateFarmLabel());
    on('calendar', (e) => {
      this.updateCalendarChip();
      if (!e.before) return;
      if (e.day !== e.before.day) {
        this.news(() => this.showLuck());
        this.news(() => this.greetFestival());
      }
      const season = e.season !== e.before.season;
      const weather = e.weather !== e.before.weather;
      if (season || weather) this.news(() => this.calendarToast(season, weather));
    });
    on('festivalFound', () => app.audio.play('harvest'));
    on('note', () => this.bridgy.toast(t('ui.noteGiven', { name: this.lastVillager || '' }), 9000));
    on('noteSolved', () => {
      app.audio.play('quest');
      if (this.prefs.animations !== false && !this.prefs.lowGraphics) app.confetti.burst(window.innerWidth / 2, window.innerHeight / 3, 60);
      this.bridgy.toast(t('ui.noteSolved', { n: (this.game.config.events.notes || {}).stars ?? 3 }), 7000);
    });
    on('noteFailed', () => {
      app.audio.play('error');
      this.bridgy.toast(t('ui.noteFailed'), 8000);
    });
    on('festivalMiss', () => {
      if (this.first('festivalMiss')) this.bridgy.toast(t('ui.festivalMiss'), 7000);
    });
    on('hatEarned', (e) => {
      app.audio.play('quest');
      app.haptics.play('celebrate');
      if (this.prefs.animations !== false && !this.prefs.lowGraphics) app.confetti.burst(window.innerWidth / 2, window.innerHeight / 3, 80);
      this.bridgy.toast(t('ui.hatEarned', { hatName: app.i18n.hat(e.hat), code: String(this.game.api.enums.Hats.get(e.hat)) }), 9000);
    });
    on('lightning', (e) => {
      app.audio.play('thunder');
      if (e.charged && this.first('lightning')) this.bridgy.toast(t('ui.lightningFirst', { n: this.game.calendar.lightningMultiplier }), 7000);
    });
    on('useItem', (e) => {
      if (e.item === 'Water' && this.game.calendar.frozen && this.game.world.tile(e.x, e.y).ground !== 'Pond' && this.first('winterWater')) this.bridgy.toast(t('ui.winterWater'), 7000);
    });
    on('village', (e) => this.onVillage(e));
    on('challengePrize', (e) => {
      const cfg = this.game.config.events.challenge || {};
      const place = e.place === 1 ? t('ui.ordinalFirst') : t('ui.ordinal', { n: e.place });
      this.bridgy.toast(t('ui.challengePrize', { place, n: (cfg.medals || [])[e.place - 1] || 0 }), 10000);
    });
    on('contestPrize', (e) => {
      const cfg = this.game.config.events.contest || {};
      const place = e.place === 1 ? t('ui.ordinalFirst') : t('ui.ordinal', { n: e.place });
      this.bridgy.toast(t('ui.contestPrize', { place, n: (cfg.medals || [])[e.place - 1] || 0 }), 10000);
    });
    on('request', (e) => {
      const board = this.game.village.board;
      const v = this.game.village.cfg.requests.villagers[board.list[e.index].who];
      this.lastVillager = v.name;
      app.audio.play('quest');
      this.bridgy.toast(t('ui.requestThanks', { name: v.name, n: e.stars }), 5000);
      this.villageDirty = true;
    });
    on('boost', (e) => {
      this.updateBoostChips();
      if (!e.until) return;
      const b = this.game.boosts[e.kind];
      this.bridgy.toast(t(e.item === 'Star' ? 'ui.boostStartStars' : 'ui.boostStart', { effect: t(`ui.boostEffects.${e.kind}`, { n: b.multiplier }), seconds: Math.round(b.until - this.game.time) }), 5000);
    });
    on('items', () => {
      this.itemsDirty = true;
    });
  }

  // show() returns true when it said something (else the next news goes at once).
  news(show) {
    this.newsQueue.push(show);
    this.planNews();
  }

  planNews() {
    if (this.newsTimer || !this.newsQueue.length || this.tutorial.active) return; // (tutorialClosed plans them)
    const now = Date.now();
    const end = this.startedAt + NEWS_END;
    const gap = now >= end ? 0 : Math.min(NEWS_GAP, (end - now) / this.newsQueue.length);
    const at = Math.max(this.startedAt + NEWS_QUIET, (this.newsAt || 0) + gap, now);
    this.newsTimer = setTimeout(() => {
      this.newsTimer = null;
      if (this.destroyed) return;
      this.newsAt = Date.now();
      while (this.newsQueue.length && !this.newsQueue.shift()());
      this.planNews();
    }, at - now);
  }

  first(key) {
    if (this.ui.firsts.includes(key)) return false;
    this.ui.firsts.push(key);
    return true;
  }

  // ------------------------------------------------------------------ village

  // «Գյուղ» appears after its research (village.json → research); the badge counts requests that
  // can be done now (or shows ! when a building can get everything it still needs).
  updateVillageButton() {
    const game = this.game;
    const v = game.village;
    const shown = !v.cfg.research || game.research.level(v.cfg.research) > 0;
    if (shown && this.villageBtn.hidden && this.first('villageNew')) this.bridgy.toast(this.app.i18n.t('ui.villageNew'), 7000);
    this.villageBtn.hidden = !shown;
    if (!shown) return;
    const board = v.requests();
    const ready = board ? board.list.filter((q) => !q.done && game.inventory.get(q.item) >= q.amount).length : 0;
    const complete = v.buildings.some((b) => v.state(b.id) === 'open' && game.inventory.canAfford(v.missing(b.id)));
    this.villageBadge.hidden = !ready && !complete;
    this.villageBadge.textContent = ready ? String(ready) : '!';
    if (this.villageView.isOpen) this.villageView.refresh();
  }

  // ------------------------------------------------------------------ ranch

  // «Ռանչո» appears with the ranch's research (research.json → grants.panels: ["ranch"]).
  updateRanchButton() {
    const shown = this.game.research.hasPanel('ranch');
    if (shown && this.ranchBtn.hidden && this.first('ranchNew')) this.bridgy.toast(this.app.i18n.t('ui.ranchNew'), 7000);
    this.ranchBtn.hidden = !shown;
    const market = this.game.research.hasPanel('market');
    if (market && this.marketBtn.hidden && this.first('marketNew')) this.bridgy.toast(this.app.i18n.t('ui.marketNew'), 7000);
    this.marketBtn.hidden = !market;
  }

  // The ranch's screen: only the open world runs, so the farm waits (no frames, no keys) until «Ֆերմա».
  openRanch() {
    if (this.ranchScreen || this.challenge) return;
    this.villageView.close();
    cancelAnimationFrame(this.raf);
    this.el.hidden = true;
    this.ranchScreen = new RanchScreen({
      app: this.app,
      main: this.game,
      bridgy: this.bridgy,
      first: (key) => this.first(key),
      onDirty: () => this.markDirty(),
      onClose: () => {
        this.ranchScreen = null;
        this.el.hidden = false;
        this.save();
        this.layoutSizes();
        this.last = performance.now();
        this.raf = requestAnimationFrame((t) => this.tick(t));
        this.bridgy.point();
      },
    });
    this.bridgy.point();
  }

  // ------------------------------------------------------------------ player market

  get me() {
    return this.app.account.user.id;
  }

  openMarket() {
    if (this.app.account.isGuest) return this.guestOnly();
    if (this.market) return;
    this.collectOrders();
    this.market = new MarketScreen({ screen: this, onClose: () => (this.market = null) });
  }

  takenToday() {
    const m = this.ui.market;
    return m && m.day === this.today() ? m.taken : 0;
  }

  // One market step: my farm and the order go online in a single write, so a closed tab can't
  // lose or copy goods, and they count as moved goods (no points). `rev` goes up, so a save from
  // an older tab is refused. pay leaves at once and comes back if the write fails; get arrives after it.
  async trade({ pay, get, op }) {
    while (this.pushing) await this.pushing;
    if (this.destroyed || !this.app.account.user) throw new AccountError('relogin');
    const inv = this.game.inventory;
    if (pay) {
      if (inv.get(pay[0]) < pay[1]) throw new AccountError('unknown', 'not enough goods');
      inv.add(pay[0], -pay[1], 'transfer');
    }
    this.save();
    const game = { ...this.lastData.game };
    if (get) game.inventory = { ...game.inventory, [get[0]]: (game.inventory[get[0]] || 0) + get[1] };
    const saving = this.app.account.tradeSave({ ...this.lastData, game, rev: this.rev + 1, updated: Date.now() }, this.game.leaderStats(), op);
    this.pushing = saving.then(
      () => true,
      () => false,
    );
    this.pushing.finally(() => (this.pushing = null));
    try {
      await saving;
    } catch (e) {
      if (pay) inv.add(pay[0], pay[1], 'transfer');
      this.save();
      throw e;
    }
    this.rev++;
    if (get) inv.add(get[0], get[1], 'transfer');
    this.save();
  }

  async takeOrder(o) {
    await this.trade({ pay: [o.want, o.wantN], get: [o.give, o.giveN], op: { order: o, fields: { status: 'taken', taker: this.me } } });
    this.ui.market = { day: this.today(), taken: this.takenToday() + 1 };
    this.save();
  }

  // Sold, expired or removed orders of mine: the goods arrive and the order goes.
  async collectOrders() {
    if (this.collecting || this.destroyed || this.app.account.isGuest || !this.game.research.hasPanel('market')) return;
    this.collecting = true;
    const t = this.app.i18n.t;
    try {
      for (const o of await this.app.account.myOrders()) {
        const sold = o.status === 'taken';
        const back = sold ? [o.want, o.wantN] : o.status === 'removed' || orderExpired(this.app.config.settings, o, Date.now()) ? [o.give, o.giveN] : null;
        if (!back) continue;
        await this.trade({ get: back, op: { order: o } });
        const words = this.app.i18n.amount(formatCount(back[1]), back[0]);
        this.app.toast(sold ? t('ui.marketSold', { name: o.taker, get: words }) : t('ui.marketBack', { get: words }));
      }
    } catch (e) {
      console.warn('Market orders not collected:', e); // the next look tries again
    }
    this.collecting = false;
  }

  openVillage() {
    this.villageView.open();
    if (this.first('villageIntro')) this.bridgy.say(this.game.village.cfg.intro || [], { key: 'villageIntro', interrupt: true });
  }

  // ------------------------------------------------------------------ weekly challenge

  today() {
    return dayKey(this.game.stats.clock(), (this.app.config.settings.leaderboard || {}).timeZone);
  }

  // The repaired School's panel shows the challenge (built once a minute: the village panel is
  // redrawn often, and its lists come from the leaderboard).
  schoolPart(b, state) {
    const task = weekTask(this.app.config.events, this.today());
    if (!task || state !== 'repaired' || b.id !== (this.app.config.events.challenge || {}).building) return null;
    if (!this.school || Date.now() - this.school.at > 60000) {
      const ranchTask = this.game.research.hasPanel('ranch') && weekTask(this.app.config.events, this.today(), 'ranchChallenges');
      this.school = { at: Date.now(), el: h('div', {}, schoolPanel(this.app, this.game, task, this.today(), () => this.openChallenge(task)), ranchTask ? ranchSchoolPanel(this.app, this.game, ranchTask, this.today(), () => this.openRanchChallenge(ranchTask)) : null) };
    }
    return this.school.el;
  }

  // The ranch's challenge page: like the farm's, on a test ranch.
  openRanchChallenge(task) {
    if (this.challenge) return;
    this.villageView.close();
    cancelAnimationFrame(this.raf);
    this.el.hidden = true;
    this.challenge = new RanchChallengeScreen({
      app: this.app,
      main: this.game,
      task,
      bridgy: this.bridgy,
      onResult: () => {
        this.save();
        return this.syncCloud({ now: true });
      },
      onClose: () => {
        this.challenge = this.school = null;
        this.el.hidden = false;
        this.save();
        this.layoutSizes();
        this.last = performance.now();
        this.raf = requestAnimationFrame((t) => this.tick(t));
        this.openVillage();
        this.villageView.select(this.app.config.events.challenge.building);
      },
    });
  }

  // The challenge page: the main farm waits (no frames, no keys) until «back to the village».
  openChallenge(task) {
    if (this.challenge) return;
    this.villageView.close();
    cancelAnimationFrame(this.raf);
    this.el.hidden = true;
    this.challenge = new ChallengeScreen({
      app: this.app,
      main: this.game,
      task,
      onResult: () => {
        this.save();
        return this.syncCloud({ now: true });
      },
      onClose: () => {
        this.challenge = this.school = null;
        this.el.hidden = false;
        this.save();
        this.layoutSizes();
        this.last = performance.now();
        this.raf = requestAnimationFrame((t) => this.tick(t));
        this.openVillage();
        this.villageView.select(this.app.config.events.challenge.building);
      },
    });
  }

  // On login: last week's challenge top 3 and the last festival's top 3 get their prizes (each
  // looked for once; without internet it is tried again next time).
  async claimPrizes() {
    if (this.app.account.isGuest) return; // not on the lists
    const game = this.game;
    const me = this.app.account.user.id;
    const today = this.today();
    try {
      const week = weekKey(keyOfDay(dayNumber(today) - 7));
      if (game.challenge.prizeWeek !== week) {
        const place = (await this.app.account.top(`c${week}`)).findIndex((r) => r.id === me) + 1;
        game.challenge.prizeWeek = week;
        if (place) givePrize(game, place);
      }
      const f = lastFestival(game.config.events, today);
      if (f && !game.festivals.claimed.includes(f.key)) {
        const top = await this.app.account.top(`f${f.key}`);
        game.festivals.claimed.push(f.key);
        if (top.some((r) => r.id === me)) game.earnHat(f.goldHat);
      }
      if (game.research.hasPanel('ranch') && game.ranch.challenge.prizeWeek !== week) {
        const place = (await this.app.account.top(`rc${week}`)).findIndex((r) => r.id === me) + 1;
        game.ranch.challenge.prizeWeek = week;
        if (place) givePrize(game, place);
      }
      this.save();
    } catch (e) {
      console.warn('Prizes not checked:', e);
    }
    await this.claimContestPrize();
  }

  // Last week's carpet contest: its top 3 with at least one like (it needs its own Firestore rules, so
  // it is looked for by itself).
  async claimContestPrize() {
    const game = this.game;
    const week = weekKey(keyOfDay(dayNumber(this.today()) - 7));
    if (!game.research.hasPanel('ranch') || game.ranch.contestPrizeWeek === week) return;
    try {
      const me = this.app.account.user.id;
      const place = (await this.app.account.contest(week)).filter((e) => e.likes >= 1).slice(0, 3).findIndex((e) => e.id === me) + 1;
      game.ranch.contestPrizeWeek = week;
      if (place) giveContestPrize(game, place);
      this.save();
    } catch (e) {
      console.warn('The contest prize was not checked:', e);
    }
  }

  // A repaired building: confetti, Bridgy's story chapter (and the finale with the last one).
  onVillage(e) {
    this.villageDirty = true;
    if (!e.repaired) return;
    const app = this.app;
    app.haptics.play('celebrate');
    const b = this.game.village.building(e.id);
    app.audio.play('unlock');
    if (this.prefs.animations !== false && !this.prefs.lowGraphics) app.confetti.burst(window.innerWidth / 2, window.innerHeight / 3, 90);
    this.bridgy.toast(app.i18n.t('ui.villageRepairedToast', { name: b.name }), 6000);
    const pages = [...(b.story || []), ...(e.all ? this.game.village.cfg.finale || [] : [])];
    if (pages.length) this.bridgy.say(pages, { key: `story:${b.id}`, interrupt: true });
    this.save();
  }

  // Chips with the eaten dishes' boosts and their seconds left, next to the TV chip.
  updateBoostChips() {
    const game = this.game;
    this.boostChips.replaceChildren(
      ...Object.values(game.boosts).map((b) =>
        h('span', { class: 'chip boost-chip', title: this.app.i18n.item(b.item) }, pixelImg(this.app.sprites.url(`item:${b.item}`, 2), '', ''), formatClock(Math.max(0, b.until - game.time))),
      ),
    );
  }

  // ------------------------------------------------------------------ calendar (seasons, weather, luck)

  // TV, season and weather pictures in the farm panel's head; it opens Bridgy's TV.
  updateCalendarChip() {
    const s = this.game.calendar.state;
    this.calendarChip.hidden = !s;
    const ico = (name) => icon(this.app.sprites, name);
    if (s) this.calendarChip.replaceChildren(ico('tv'), ico(CALENDAR_ICONS[s.season]), h('span', { class: 'btn-label' }, this.app.i18n.t(`seasons.${s.season}`)), ico(CALENDAR_ICONS[s.weather]));
  }

  // The plants that grow fast in a season (settings.json → entities.X.seasons).
  fastCrops(season) {
    const { i18n } = this.app;
    return Object.entries(this.game.settings.entities)
      .filter(([, e]) => e.seasons && e.seasons.includes(season))
      .map(([name]) => i18n.entity(name))
      .join(', ');
  }

  seasonText(season) {
    const t = this.app.i18n.t;
    const crops = this.fastCrops(season);
    const name = t(`seasons.${season}`);
    const text = crops ? t('ui.seasonStart', { season: name, crops }) : t('ui.seasonStartPlain', { season: name });
    return season === 'Winter' ? `${text} ${t('ui.winterInfo')}` : text;
  }

  weatherInfo(weather) {
    const c = this.game.settings.calendar || {};
    return this.app.i18n.t(`ui.weatherInfo.${weather}`, { n: weather === 'Heat' ? c.heatEvaporation ?? 3 : this.game.calendar.lightningMultiplier });
  }

  weatherText(weather) {
    const t = this.app.i18n.t;
    return t('ui.weatherFirst', { weather: t(`weathers.${weather}`), info: this.weatherInfo(weather) });
  }

  // Bridgy announces today's luck once a day.
  showLuck() {
    const s = this.game.calendar.state;
    if (!s || !s.luck || this.ui.luckDay === s.day) return false;
    this.ui.luckDay = s.day;
    this.bridgy.toast(this.app.i18n.t('ui.luckToday', { text: s.luck.text }), 9000);
    return true;
  }

  // One toast for a new season (every time) and a weather seen for the first time.
  calendarToast(newSeason, newWeather) {
    const s = this.game.calendar.state;
    const parts = [];
    if (newSeason) {
      this.first('season');
      parts.push(this.seasonText(s.season));
    }
    if (newWeather && s.weather !== 'Sunny' && this.first(`weather_${s.weather}`)) parts.push(this.weatherText(s.weather));
    if (parts.length) this.bridgy.toast(parts.join(' '), 5000 + 2500 * parts.length);
    return parts.length > 0;
  }

  // After the intro: today's luck, and what the season and the weather do (the first time).
  greetCalendar() {
    if (this.destroyed || !this.game.calendar.state) return;
    this.news(() => this.showLuck());
    this.news(() => this.greetFestival());
    this.news(() => this.calendarToast(!this.ui.firsts.includes('season'), true));
    this.news(() => this.juiceNote());
  }

  // A farm from before xmel(): its juice no longer speeds the drone by itself. Said once.
  juiceNote() {
    if (!this.game.flags.juiceNote) return false;
    delete this.game.flags.juiceNote;
    this.bridgy.say([{ emotion: 'thinking', text: this.bridgy.pick('juiceNote') }], { key: 'juice' });
    return true;
  }

  // Bridgy's greeting, once per festival (without the Festival square: only its bonus works).
  greetFestival() {
    const f = this.game.festivals.today;
    if (!f || !this.first(`festival:${f.key}`)) return false;
    const extra = this.game.festivals.active ? '' : ` ${this.app.i18n.t('ui.festivalNeedSquare')}`;
    this.bridgy.say([{ emotion: 'celebrating', text: `${f.greeting}${extra}` }], { key: `festival:${f.key}` });
    return true;
  }

  // Bridgy's TV: today's luck, the season and the weather with live countdowns.
  openTv() {
    const t = this.app.i18n.t;
    const ico = (name) => icon(this.app.sprites, name);
    const body = h('div', { class: 'tv' });
    const render = () => {
      const s = this.game.calendar.state;
      if (!s) return;
      const now = this.game.stats.clock();
      const next = (ends, label) => h('span', { class: 'muted' }, ` · ${t('ui.tvNext', { time: formatClock((ends - now) / 1000), next: label })}`);
      const nextSeason = SEASON_NAMES[(SEASON_NAMES.indexOf(s.season) + 1) % SEASON_NAMES.length];
      const crops = this.fastCrops(s.season);
      const recipe = this.game.village.weeklyRecipe();
      const fest = s.festival;
      const coming = nextFestival(this.game.config.events, s.day);
      const total = (this.game.config.events.festival || {}).count;
      body.replaceChildren(
        fest
          ? h(
              'div',
              { class: 'tv-row' },
              h('b', {}, ico(fest.icon), ` ${fest.name}`),
              h('div', {}, this.game.festivals.active ? t('ui.festivalProgress', { n: this.game.festivals.count(fest.key), total, object: fest.objectName }) : t('ui.festivalNeedSquare')),
            )
          : '',
        s.luck ? h('div', { class: 'tv-row' }, h('b', {}, t('ui.tvLuck')), h('div', {}, s.luck.text)) : '',
        h(
          'div',
          { class: 'tv-row' },
          h('b', {}, ico(CALENDAR_ICONS[s.season]), ` ${t(`seasons.${s.season}`)}`),
          next(s.seasonEnds, t(`seasons.${nextSeason}`)),
          crops ? h('div', {}, t('ui.tvFast', { crops })) : '',
          s.season === 'Winter' ? h('div', {}, t('ui.winterInfo')) : '',
        ),
        h(
          'div',
          { class: 'tv-row' },
          h('b', {}, ico(CALENDAR_ICONS[s.weather]), ` ${t(`weathers.${s.weather}`)}`),
          next(s.weatherEnds, t(`weathers.${s.next}`)),
          h('div', {}, this.weatherInfo(s.weather)),
        ),
        recipe ? h('div', { class: 'tv-row' }, h('b', {}, t('ui.tvRecipe')), h('div', {}, t('ui.recipeLine', { machine: t(`machines.${recipe.machine}`), recipe: recipeText(this.app.i18n, recipe.item, recipe) }))) : '',
        coming ? h('div', { class: 'muted' }, t('ui.festivalNext', { name: coming.name, n: coming.inDays })) : '',
        h('p', { class: 'muted tv-note' }, t('ui.tvSame')),
      );
    };
    render();
    const timer = setInterval(render, 1000);
    openModal({ title: [ico('tv'), ` ${t('ui.tvTitle')}`], body, className: 'tv-modal', onClose: () => clearInterval(timer) });
  }

  explainError(err) {
    if (!err || this.tutorial.runError(err)) return; // (during the tutorial: one sentence in its bubble)
    const d = describeError(err, this.app.i18n, this.game);
    this.bridgy.explainError(err, d);
  }

  onResearch({ id }) {
    const app = this.app;
    app.haptics.play();
    app.audio.play('unlock');
    if (this.prefs.animations !== false && !this.prefs.lowGraphics) app.confetti.burst(window.innerWidth / 2, window.innerHeight / 3, 70);
    const node = this.game.research.node(id);
    if (node.final) {
      this.showCredits();
      this.save();
      return;
    }
    const lesson = app.config.bridgy.lessons && app.config.bridgy.lessons[id];
    if (lesson && !this.ui.lessonsSeen.includes(id)) {
      this.ui.lessonsSeen.push(id);
      this.bridgy.say(lesson, { key: `lesson:${id}` });
    } else {
      const special = app.config.bridgy.reactions && app.config.bridgy.reactions[id];
      this.bridgy.toast(special ? this.bridgy.pick(id) : `${this.bridgy.pick('research')} ${app.i18n.t('ui.researchBought', { name: node.name })}`);
    }
    this.editor.scheduleCheck(50);
    this.questDirty = true;
    this.cloudSoon = true;
    this.save();
  }

  showCredits() {
    const app = this.app;
    this.ui.finished = true;
    if (this.research.isOpen) this.research.close();
    if (this.prefs.animations !== false && !this.prefs.lowGraphics) {
      [0, 600, 1200, 1800].forEach((ms, i) =>
        setTimeout(() => app.confetti.burst(window.innerWidth * (0.2 + 0.2 * i), window.innerHeight * 0.3, 120), ms),
      );
    }
    const t = app.i18n.t;
    const pages = (app.config.bridgy.credits || []).slice();
    pages.push({
      emotion: 'happy',
      text: t('ui.creditsStats', { time: formatClock(this.game.playSeconds), research: this.game.research.totalLevels() }),
    });
    this.bridgy.say(pages, { key: 'credits', interrupt: true });
  }

  onResearchBought(id, card) {
    if (card && this.prefs.animations !== false && !this.prefs.lowGraphics) {
      const r = card.getBoundingClientRect();
      this.app.confetti.burst(r.left + r.width / 2, r.top + r.height / 2, 50);
    }
  }

  onQuestComplete({ quest, next }) {
    const app = this.app;
    app.haptics.play();
    app.audio.play('quest');
    this.questBar.render();
    this.questBar.flash();
    if (this.tutorial.busy) return this.save(); // (the tutorial's own steps say it)
    const pages = [{ emotion: 'celebrating', text: quest.done || this.bridgy.pick('questDone') }];
    if (next) pages.push({ emotion: 'happy', text: app.i18n.t('ui.questLine', { title: next.title, text: next.text }) });
    this.bridgy.say(pages, { key: `quest:${quest.id}` });
    this.save();
  }

  // A new farm asks «Առաջին անգա՞մ ես այստեղ» (js/ui/tutorial.js), one left halfway goes on with the tutorial;
  // the news and a guest's reminder come after it.
  startStory() {
    if (this.destroyed) return;
    this.quests.check();
    const state = this.tutorial.s.state;
    this.introPending = state === 'ask' || state === 'on';
    if (state === 'ask') this.tutorial.ask();
    else if (state === 'on') this.tutorial.start();
    else this.afterIntro();
  }

  afterIntro() {
    this.introPending = false;
    setTimeout(() => this.greetCalendar(), 1500);
    if (!this.app.account.isGuest) return;
    // A guest farm with no wheat yet (a new one after «Բաց թողնել», say) has nothing to save: the reminder waits
    // like the news, so the start stays calm.
    if (this.game.stats.total('Hay') > 0) this.remindGuest();
    else this.news(() => this.remindGuest());
  }

  // The tutorial (or the tree's 2 steps) closed. first: the student's own tutorial ended or was skipped (not a
  // replay from the book): Bridgy's quiet minutes start now.
  tutorialClosed(first) {
    if (this.destroyed) return;
    this.save();
    if (first) this.startedAt = Date.now();
    if (this.introPending) this.afterIntro();
    this.planNews();
    this.questBar.render();
  }

  // ------------------------------------------------------------------ controls

  run() {
    const r = this.game.runner;
    if (r.state === 'paused') {
      r.resume();
      return;
    }
    if (r.isActive()) r.stop('restart', true);
    this.editor.clearRunError();
    this.save();
    this.setTab('farm');
    r.start(this.game.activeScript);
  }

  stop() {
    this.game.runner.stop('user');
  }

  togglePause() {
    const r = this.game.runner;
    if (r.state === 'running') r.pause();
    else if (r.state === 'paused') r.resume();
  }

  step() {
    this.game.runner.step();
  }

  handleKey(e) {
    if (e.defaultPrevented || this.challenge || this.ranchScreen) return; // (their editors have their own Ctrl+Enter)
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) this.run();
    }
  }

  openResearch(id) {
    this.research.open(id);
  }

  openSettings() {
    openSettings({
      app: this.app,
      prefs: this.prefs,
      onChange: () => {
        this.applyPrefs();
        this.save();
      },
      onLogout: () => this.exit(),
      onLang: async (lang) => {
        this.prefs.lang = lang; // the account keeps it (other computers follow, see main.js)
        this.save();
        await this.syncCloud({ now: true }).catch(() => {});
        this.app.switchLang(lang, { enter: true });
      },
    });
  }

  openProfile() {
    this.save();
    openProfile(this.app, {
      stats: { ...this.game.leaderStats(), breakdown: this.game.stats.breakdown(), parts: perfection(this.game).parts, stickers: [...this.game.stickers.earned] },
      sync: this.syncCloud({ now: true }),
      onLogout: () => this.exit(),
      onRename: (name, password) => this.rename(name, password),
      onKeep: (name, password) => this.keepFarm(name, password),
      onDeleteMe: (password) => this.deleteAccount(password),
      ranch: this.game.research.hasPanel('ranch') ? this.game.ranch : null,
    });
  }

  // A guest keeps the farm under a name: from now on it is saved online too.
  async keepFarm(name, password) {
    this.save();
    const user = await this.app.account.keepGuestFarm(name, password, this.lastData);
    this.el.querySelector('.player-pill .btn-label').textContent = user.name;
    this.syncCloud({ now: true }).then(() => this.claimPrizes());
    return user;
  }

  // The market, the contest and the challenge lists are for players with an account.
  guestOnly() {
    const t = this.app.i18n.t;
    openModal({
      title: t('ui.guestKeep'),
      body: h('p', { class: 'form-hint' }, t('ui.guestOnly')),
      buttons: [
        { label: t('ui.guestLater') },
        {
          label: t('ui.guestKeep'),
          class: 'btn-gold',
          onClick: (close) => {
            close();
            openKeepFarm(this.app, (name, password) => this.keepFarm(name, password));
          },
        },
      ],
    });
  }

  // Each time a guest comes in, Bridgy says once that the farm lives only in this browser.
  remindGuest() {
    if (!this.app.account.isGuest) return false; // (kept under a name while the reminder waited)
    const t = this.app.i18n.t;
    const keep = () => {
      this.bridgy.end();
      openKeepFarm(this.app, (name, password) => this.keepFarm(name, password));
    };
    this.bridgy.say([{ emotion: 'thinking', text: t('ui.guestRemind'), buttons: [{ label: t('ui.guestKeep'), class: 'btn-gold', onClick: keep }] }], { key: 'guest' });
    return true;
  }

  // The player deletes their account. An online save still on its way finishes first, and none goes
  // after (it would bring the farm back); then the start screen.
  async deleteAccount(password) {
    this.save();
    this.erasing = true; // (syncCloud sends nothing now)
    while (this.pushing) await this.pushing;
    try {
      await this.app.account.deleteMe(password);
    } catch (e) {
      this.erasing = false;
      throw e;
    }
    this.leaving = true;
    this.destroy();
    this.onExit();
    this.app.toast(this.app.i18n.t('ui.deleteMeDone'));
  }

  // The farm moves to the new account (an online save still on its way finishes first).
  async rename(name, password) {
    this.save();
    if (this.pushing) await this.pushing;
    const user = await this.app.account.rename(name, password, this.lastData, this.game.leaderStats());
    this.cloudDirty = false;
    this.el.querySelector('.player-pill .btn-label').textContent = user.name;
    return user;
  }

  applyPrefs() {
    const p = this.prefs;
    const root = document.documentElement;
    root.classList.remove('font-small', 'font-normal', 'font-large');
    root.classList.add(`font-${p.fontSize || 'normal'}`);
    root.classList.toggle('low-gfx', !!p.lowGraphics);
    this.app.audio.setVolumes({ sfx: p.sfxVolume, music: p.musicVolume, blips: p.blips });
    this.app.confetti.enabled = !p.lowGraphics && p.animations !== false;
    if (this.editor) setTimeout(() => this.editor.refresh(), 30);
  }

  // ------------------------------------------------------------------ loop

  tick(now) {
    if (this.destroyed) return;
    try {
      const dt = Math.max(0, (now - this.last) / 1000);
      this.last = now;
      this.frame++;
      const game = this.game;
      game.update(dt);
      // (not behind the full-screen research tree and village: weak computers need the time)
      const farmShown = (this.tab === 'farm' || !mobileQuery.matches) && !this.research.isOpen && !this.villageView.isOpen;
      if (farmShown && (!this.prefs.lowGraphics || this.frame % 2 === 0)) this.farm.render(now);
      this.controls.update(!!this.lastError);

      const r = game.runner;
      if (r.isActive()) {
        const d = game.mainDrone;
        const node = d.interp && d.interp.currentNode;
        if (node && node.loc) this.editor.setExecLine(node._mod, node.loc.start.line);
        this.checkIdle();
      }

      this.slowTimer += dt;
      if (this.slowTimer > 0.2) {
        this.slowTimer = 0;
        if ((this.itemsDirty || this.villageDirty) && !isPressing()) {
          this.itemsDirty = false;
          this.villageDirty = false;
          this.inventory.update();
          this.updateResearchBadge();
          this.updateVillageButton();
          if (this.research.isOpen) this.research.refresh();
          this.checkTier();
        } else this.inventory.update();
        if (Object.keys(this.game.boosts).length) this.updateBoostChips();
        this.debugPanel.update();
        if (this.questDirty) {
          this.questDirty = false;
          this.questBar.render();
          this.updateResearchBadge();
        }
      }
    } catch (e) {
      frameError(this.app, e);
    }
    if (this.destroyed) return;
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  checkIdle() {
    const d = this.game.mainDrone;
    const idle = this.idle;
    if (!idle || this.game.runner.state !== 'running') return;
    if (d.actions !== idle.actions) {
      idle.actions = d.actions;
      idle.since = this.game.time;
      return;
    }
    if (!idle.warned && this.game.time - idle.since > 15) {
      idle.warned = true;
      this.bridgy.toast(this.bridgy.pick('idle'), 6000);
    }
  }

  updateResearchBadge() {
    const research = this.game.research;
    let n = 0;
    for (const node of research.nodes) if (research.state(node.id) === 'affordable') n++;
    for (const badge of [this.researchBadge, this.topBadge]) {
      badge.hidden = n === 0;
      badge.textContent = String(n);
    }
    for (const btn of [this.researchBtn, this.researchTop]) btn.classList.toggle('has-new', n > 0);
  }

  markDirty() {
    this.dirty = true;
  }

  // A new rank tier (settings.json → leaderboard.tiers): confetti and a word from Bridgy.
  checkTier() {
    const { index, tier } = tierOf(this.app.config.settings, this.game.stats.points());
    if (index > this.tier) {
      this.news(() => {
        this.app.audio.play('quest');
        if (this.prefs.animations !== false && !this.prefs.lowGraphics) this.app.confetti.burst(window.innerWidth / 2, window.innerHeight / 3, 90);
        this.bridgy.toast(this.app.i18n.t('ui.tierUp', { name: tier.name }), 6000);
        return true;
      });
    }
    this.tier = index;
  }

  // «You moved up»: today's place after an online save (one count query; the first only remembers).
  async checkPlace(stats) {
    const today = dayKey(Date.now(), (this.app.config.settings.leaderboard || {}).timeZone);
    const value = stats.day.key === today ? Math.floor(stats.day.points) : 0;
    if (value < 1) return;
    try {
      const place = await this.app.account.place(`d${today}`, value);
      const last = this.dayPlace;
      this.dayPlace = { today, place };
      if (last && last.today === today && place < last.place && !this.destroyed) {
        const t = this.app.i18n.t;
        const text = t('ui.movedUp', { place: place === 1 ? t('ui.ordinalFirst') : t('ui.ordinal', { n: place }) });
        this.news(() => {
          this.bridgy.toast(text, 6000);
          return true;
        });
      }
    } catch (e) {
      console.warn("Today's place not checked:", e); // the save itself worked; the next one tries again
    }
  }

  // ------------------------------------------------------------------ saving

  // The browser copy is written on every save; the online copy by syncCloud().
  save() {
    if (this.destroyed) return;
    this.lastData = {
      v: SAVE_VERSION,
      rev: this.rev,
      game: this.game.toSave(),
      quests: this.quests.toSave(),
      ui: { ...this.ui, prefs: this.prefs },
    };
    // A full device keeps the save only in memory: a farm with no online copy (a guest's, local mode) says so once.
    const { account } = this.app;
    if (!account.saveLocal(this.lastData) && (account.isGuest || !account.online) && !this.storageWarned) {
      this.storageWarned = true;
      this.app.toast(this.app.i18n.t(account.isGuest ? 'ui.storageFullGuest' : 'ui.storageFull'), 'warn');
    }
    this.cloudDirty = true;
    this.dirty = false;
  }

  // Online copy + leaderboard row: every `online.cloudSaveSeconds` when something changed, at the
  // next autosave after a research, and right away when asked. Resolves to true when saved.
  syncCloud({ now = false, keepalive = false } = {}) {
    if (this.app.account.isGuest || this.erasing) return Promise.resolve(true); // a guest's farm stays in this browser
    if (this.pushing) return this.pushing.then(() => this.syncCloud({ now, keepalive }));
    const every = ((this.app.config.settings.online || {}).cloudSaveSeconds || 60) * 1000;
    if (!this.cloudDirty || (!now && !this.cloudSoon && Date.now() - this.lastPush < every)) return Promise.resolve(true);
    // An open tab nobody uses sends nothing (plants grow, so the save always differs): only after a
    // click, a key or with a program running. A hidden or closing tab still sends (now).
    const busy = this.game.runner.isActive() || this.game.ranch.state() !== 'idle';
    if (!now && !this.touched && !busy) return Promise.resolve(true);
    this.cloudDirty = this.cloudSoon = this.touched = false;
    this.lastPush = Date.now();
    const t = this.app.i18n.t;
    const stats = this.game.leaderStats();
    this.pushing = this.app.account
      .saveOnline(this.lastData, stats, keepalive)
      .then(
        () => {
          if (this.syncFailed) this.app.toast(t('ui.syncBack'));
          this.syncFailed = false;
          if (!keepalive) this.checkPlace(stats);
          return true;
        },
        (e) => {
          this.cloudDirty = true;
          console.warn('Online save failed:', e);
          if (e.code === 'deleted' || e.code === 'stale') return this.removed(e), false;
          if (keepalive) return false; // best effort while the page is hidden or closing
          if (!this.syncFailed && !this.destroyed) this.app.toast(`${t('ui.syncFailed')} ${accountErrorText(this.app.i18n, e)}`, 'warn');
          this.syncFailed = true;
          return false;
        },
      )
      .finally(() => {
        this.pushing = null;
      });
    return this.pushing;
  }

  // Page hidden or closing (phones switch apps without closing): save everywhere now.
  leaveSave() {
    this.save();
    this.syncCloud({ now: true, keepalive: true });
  }

  // The teacher deleted this account, or an older tab after a trade: back to the login screen without saving anything.
  removed(e) {
    if (this.destroyed) return;
    this.leaving = true;
    this.game.runner.stop('exit', true);
    this.destroy();
    this.onExit(accountErrorText(this.app.i18n, e));
  }

  async exit() {
    if (this.leaving) return;
    this.leaving = true;
    this.game.runner.stop('exit', true); // a running program's code words go into this last save
    this.save();
    const saved = await Promise.race([this.syncCloud({ now: true }), new Promise((r) => setTimeout(() => r(false), 5000))]);
    if (!saved) this.app.toast(this.app.i18n.t('ui.logoutOffline'), 'warn');
    this.destroy();
    this.onExit();
  }

  destroy() {
    if (this.destroyed) return;
    this.app.audio.stopNotes();
    if (this.challenge) this.challenge.destroy();
    if (this.ranchScreen) this.ranchScreen.destroy();
    if (this.market) this.market.close();
    this.game.runner.stop('exit', true);
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    clearInterval(this.saveTimer);
    clearInterval(this.marketTimer);
    clearTimeout(this.newsTimer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('beforeunload', this.onUnload);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('keydown', this.onKey);
    document.removeEventListener('pointerdown', this.onInput, true);
    document.removeEventListener('keydown', this.onInput, true);
    this.offs.forEach((f) => f());
    this.quests.destroy();
    this.editor.destroy();
    this.farm.destroy();
    this.bridgy.destroy();
    this.tutorial.destroy();
    if (this.research.isOpen) this.research.close();
    this.el.remove();
    this.app.haptics.cancel();
  }
}

export { formatClock };
