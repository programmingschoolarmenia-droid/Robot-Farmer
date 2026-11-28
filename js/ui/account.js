// Start screen (login / registration / leaderboard), the profile window and the leaderboard table.
import { h, icon, pixelImg, carpetCanvas } from './dom.js';
import { openModal, confirmModal, askText } from './modal.js';
import { formatClock, formatCount, formatTenths, dayKey, prevDayKey, prevMonthKey, dayNumber, keyOfDay, weekKey } from '../core/util.js';
import { boardField, playerRow, ascending, CARPET_RE, NAME_RE } from '../storage/account.js';
import { festivalOn } from '../engine/festivals.js';
import { langSwitch, openPrivacy } from './settingsModal.js';

const AVATAR_COLORS = ['#2d6be0', '#36a852', '#e2483d', '#f08a24', '#7c3aed', '#0e7490', '#c026d3', '#b45309'];
const MEDALS = ['medal1', 'medal2', 'medal3'];
const WHAT = ['points', 'code', 'challenge', 'ranchChallenge', 'perfect', 'ranch', 'carpets', 'festival']; // the festival only while one runs
const WHEN = ['day', 'month', 'all']; // (for points and the ranch's ֏)

export function accountErrorText(i18n, e) {
  if (!e || !e.code) console.error(e);
  const text = i18n.t(`accountErrors.${(e && e.code) || 'unknown'}`);
  return text.startsWith('accountErrors.') ? i18n.t('accountErrors.unknown') : text;
}

const researchTotal = (config) => config.research.nodes.reduce((sum, n) => sum + n.tiers.length, 0);

// A round badge in the player's own colour with their drone hat (or the first letter).
export function avatar(app, name, hat, cls = '') {
  let n = 0;
  for (const ch of name) n = (n * 31 + ch.codePointAt(0)) >>> 0;
  const sprite = `hatSide:${hat}`;
  return h(
    'div',
    { class: `profile-avatar ${cls}`.trim(), style: { background: AVATAR_COLORS[n % AVATAR_COLORS.length] } },
    hat && app.sprites.has(sprite) ? pixelImg(app.sprites.url(sprite, 3)) : name[0].toUpperCase(),
  );
}

// The rank tier for all-time points (settings.json → leaderboard.tiers): { index, tier, next }.
export function tierOf(settings, points) {
  const tiers = (settings.leaderboard && settings.leaderboard.tiers) || [];
  let index = -1;
  tiers.forEach((tier, i) => points >= tier.points && (index = i));
  return { index, tier: tiers[index] || null, next: tiers[index + 1] || null };
}

const todayKey = (app) => dayKey(Date.now(), (app.config.settings.leaderboard || {}).timeZone);

// Days in a row, while the streak is alive (played today or yesterday).
const streakOf = (r, today) => (r.streakDay === today || r.streakDay === prevDayKey(today) ? r.streak || 0 : 0);

// Players and carpets a player reported stay hidden for them (Google Play's «block»): app.prefs.hidden
// holds player ids and «week~id» carpets, and is saved with the farm, so every computer hides them.
// Guests and start-screen visitors can't send a report: theirs stay hidden in this browser (HIDDEN_KEY).
const HIDDEN_KEY = 'hidden';
const browserHidden = (app) => {
  try {
    return JSON.parse(app.account.adapter.get(HIDDEN_KEY)) || [];
  } catch {
    return [];
  }
};
export const isHidden = (app, ...keys) => {
  const list = [...((app.prefs && app.prefs.hidden) || []), ...browserHidden(app)];
  return keys.some((k) => list.includes(k));
};

// Reports a player or a contest carpet (what: see Accounts.report) after one question; true when sent.
// local: only hide it in this browser (no account to send it from).
export async function reportContent(app, what, local = app.account.isGuest) {
  const t = app.i18n.t;
  const carpet = what.kind === 'carpet';
  const ask = local ? (carpet ? 'ui.reportLocalCarpetAsk' : 'ui.reportLocalPlayerAsk') : carpet ? 'ui.reportCarpetAsk' : 'ui.reportPlayerAsk';
  if (!(await confirmModal(app.i18n, { title: t('ui.report'), text: t(ask, { name: what.name }), okLabel: t('ui.report') }))) return false;
  if (local) {
    app.account.adapter.set(HIDDEN_KEY, JSON.stringify([...browserHidden(app), carpet ? `${what.week}~${what.target}` : what.target]));
    app.toast(t('ui.reportLocalDone'));
    return true;
  }
  try {
    const key = await app.account.report(what);
    app.prefs.hidden = [...(app.prefs.hidden || []), key];
  } catch (e) {
    app.toast(accountErrorText(app.i18n, e), 'warn');
    return false;
  }
  app.toast(t('ui.reportDone'));
  return true;
}

export class LoginScreen {
  constructor(app, onLogin, notice = '') {
    this.app = app;
    this.onLogin = onLogin;
    const t = app.i18n.t;
    this.name = h('input', { class: 'input', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: '16' });
    this.pass = h('input', { class: 'input', type: 'password', autocomplete: 'current-password' });
    const eye = h('button', {
      type: 'button',
      class: 'btn btn-ghost btn-sm',
      title: t('ui.showPassword'),
      onclick: () => {
        this.pass.type = this.pass.type === 'password' ? 'text' : 'password';
      },
    }, icon(app.sprites, 'eye'));
    this.rule = h('div', { class: 'form-hint' });
    this.terms = h('div', { class: 'form-hint' }, t('ui.termsAgree'), ' ', h('button', { type: 'button', class: 'link-inline', onclick: () => openPrivacy(app, 'rules') }, t('ui.termsLink')));
    this.error = h('div', { class: 'form-error' });
    this.submit = h('button', { class: 'btn btn-run login-submit', type: 'submit' });
    this.form = h(
      'form',
      {
        class: 'login-form',
        onsubmit: (e) => {
          e.preventDefault();
          this.send();
        },
      },
      h('label', { class: 'field' }, h('span', {}, t('ui.username')), this.name),
      h('label', { class: 'field' }, h('span', {}, t('ui.password')), h('div', { class: 'password-row' }, this.pass, eye)),
      this.rule,
      this.terms,
      this.error,
      this.submit,
      h('div', { class: 'login-or' }, h('span', {}, t('ui.or'))),
      h('button', { type: 'button', class: 'btn login-guest', onclick: () => this.guest() }, t('ui.guestPlay')),
    );
    this.board = h('div', { hidden: true });
    this.tabs = ['login', 'register', 'leaders'].map((tab) =>
      h('button', { type: 'button', class: 'login-tab', dataset: { tab }, onclick: () => this.setTab(tab) }, t(`ui.${tab}Tab`)),
    );
    const adapter = app.account.adapter;
    // Shared school computers: the last player is not let in by itself, the next student logs in below.
    const last = app.account.user;
    const resume = last
      ? h(
          'div',
          { class: 'login-continue' },
          h('button', { type: 'button', class: 'btn btn-run', onclick: () => this.onLogin() }, icon(app.sprites, 'player'), t('ui.continueAs', { name: last.name })),
          h('p', { class: 'form-hint' }, t('ui.continueOther')),
        )
      : null;
    this.el = h(
      'section',
      { class: 'screen screen-login' },
      h(
        'div',
        { class: 'login-card' },
        h('div', { class: 'login-hero' }, pixelImg('assets/bridgy/bridgy.png', '', t('ui.bridgyName'))),
        h(
          'div',
          { class: 'login-main' },
          langSwitch(app, (l) => app.switchLang(l)),
          h('h1', { class: 'game-title' }, t('ui.title')),
          h('p', { class: 'game-subtitle' }, t('ui.subtitle')),
          resume,
          h('div', { class: 'login-tabs', role: 'tablist' }, this.tabs),
          this.form,
          this.board,
          adapter.available === false ? h('p', { class: 'form-error' }, t('ui.storageBlocked')) : null,
          h('button', { type: 'button', class: 'link-quiet', onclick: () => openPrivacy(app) }, t('ui.privacy')),
        ),
      ),
    );
    app.root.append(this.el);
    this.setTab('login');
    if (notice) this.error.textContent = notice;
  }

  destroy() {
    this.el.remove();
  }

  setTab(tab) {
    const t = this.app.i18n.t;
    this.tab = tab;
    for (const b of this.tabs) b.classList.toggle('active', b.dataset.tab === tab);
    this.form.hidden = tab === 'leaders';
    this.board.hidden = tab !== 'leaders';
    if (tab === 'leaders') {
      this.board.replaceChildren(leaderboardView(this.app));
      return;
    }
    const reg = tab === 'register';
    this.error.textContent = '';
    this.rule.textContent = reg ? `${t('ui.nameRule')} ${t('ui.realName')} ${t('ui.passwordRule')}` : '';
    this.terms.hidden = !reg;
    this.pass.autocomplete = reg ? 'new-password' : 'current-password';
    this.submit.textContent = t(reg ? 'ui.registerButton' : 'ui.loginButton');
    if (matchMedia('(pointer: fine)').matches) setTimeout(() => this.name.focus(), 30);
  }

  // Play right away. With a guest farm in this browser already: continue it, or start over.
  guest() {
    const { account, i18n } = this.app;
    const t = i18n.t;
    const go = () => {
      account.startGuest(t('ui.guestName'));
      this.onLogin();
    };
    if (!account.hasGuestFarm()) return go();
    openModal({
      title: t('ui.guestFarm'),
      body: h('p', { class: 'form-hint' }, t('ui.guestFarmText')),
      buttons: [
        {
          label: t('ui.guestNew'),
          onClick: async (close) => {
            close();
            if (!(await confirmModal(i18n, { title: t('ui.guestNew'), text: t('ui.guestNewAsk'), okLabel: t('ui.guestNew') }))) return;
            account.dropGuestFarm();
            go();
          },
        },
        {
          label: t('ui.guestContinue'),
          class: 'btn-run',
          onClick: (close) => {
            close();
            go();
          },
        },
      ],
    });
  }

  async send() {
    if (this.submit.disabled) return;
    this.submit.disabled = true;
    this.error.textContent = '';
    try {
      await this.app.account[this.tab === 'register' ? 'register' : 'login'](this.name.value, this.pass.value);
      this.onLogin();
    } catch (e) {
      this.error.textContent = accountErrorText(this.app.i18n, e);
      this.submit.disabled = false;
    }
  }
}

// The #1 players of yesterday, last month and last week's challenge (for the crowns).
export function championsOf(app, today) {
  return app.account.champions(`d${prevDayKey(today)}`, `m${prevMonthKey(today.slice(0, 6))}`, `c${weekKey(keyOfDay(dayNumber(today) - 7))}`).catch((e) => {
    console.warn('Champions not loaded:', e);
    return null;
  });
}

// The leaderboard with two dropdowns: what (points / code words / this week's challenge /
// Perfection / the running festival) × when (today / this month / all time, for points). `me` =
// { id, ...Game.leaderStats() } highlights the player, adds their own row when they are outside
// the top and the rival line; `before` (the fresh online save, a promise) is awaited first.
export function leaderboardView(app, me = null, before = null) {
  const t = app.i18n.t;
  const store = app.account.adapter;
  const festival = festivalOn(app.config.events, todayKey(app));
  const whats = WHAT.filter((w) => w !== 'festival' || festival);
  let what = whats.includes(store.get('boardWhat')) ? store.get('boardWhat') : 'points';
  let when = WHEN.includes(store.get('boardWhen')) ? store.get('boardWhen') : 'day';
  let seq = 0; // answers for a list the player already left are dropped
  const body = h('div', { class: 'board-body' });
  const help = h('div', { class: 'board-help', hidden: true });
  const select = (list, value, label, pick) =>
    h('select', { class: 'input board-select', onchange: (e) => pick(e.target.value) }, list.map((v) => h('option', { value: v, selected: v === value }, label(v))));
  const whenSelect = select(WHEN, when, (v) => t(`ui.board_${v}`), (v) => {
    when = v;
    store.set('boardWhen', v);
    load();
  });
  const whatSelect = select(whats, what, (v) => (v === 'festival' ? festival.name : t(`ui.boardWhat.${v}`)), (v) => {
    what = v;
    store.set('boardWhat', v);
    load();
  });
  const load = async (refresh = false) => {
    const mine = ++seq;
    const tab = what === 'points' ? when : what === 'ranch' || what === 'carpets' ? `${what}_${when}` : what;
    whenSelect.hidden = what !== 'points' && what !== 'ranch' && what !== 'carpets';
    help.textContent = t(`ui.boardHelp.${what}`);
    body.replaceChildren(h('div', { class: 'board-note' }, t('ui.loading')));
    const today = todayKey(app);
    const field = boardField(tab, today, festival && festival.key);
    try {
      await before;
      const meRow = me && { id: me.id, ...playerRow(app.account.user.name, me) };
      const [board, champs] = await Promise.all([app.account.leaderboard(field, meRow && { id: meRow.id, value: meRow[field] || 0 }, refresh), championsOf(app, today)]);
      if (mine === seq) body.replaceChildren(...boardContent(app, { ...board, tab, field, today, me: meRow, champs, reload: () => load(true) }));
    } catch (e) {
      if (mine === seq) body.replaceChildren(h('div', { class: 'board-note form-error' }, accountErrorText(app.i18n, e)));
    }
  };
  load();
  return h(
    'div',
    { class: 'board-wrap' },
    h(
      'div',
      { class: 'board-head' },
      h('span', {}, icon(app.sprites, 'trophy'), ` ${t('ui.leadersTitle')} `, questionButton(help)),
      h('button', { class: 'btn btn-ghost btn-sm', onclick: () => load(true) }, `↻ ${t('ui.refresh')}`),
    ),
    h('div', { class: 'board-selects' }, whatSelect, whenSelect),
    help,
    body,
  );
}

function boardContent(app, ctx) {
  const t = app.i18n.t;
  const { rows, place, rival, me, champs, field, tab } = ctx;
  const out = [];
  const crowns = ['day', 'month', 'week'].map((k) => champs && champs[k] && !isHidden(app, champs[k].id) && t(`ui.champion_${k}`, { name: champs[k].name })).filter(Boolean);
  if (crowns.length) out.push(h('div', { class: 'board-champs' }, crowns.map((c) => h('span', {}, c))));
  if (rows.length) out.push(h('ol', { class: 'board' }, rows.map((r, i) => !isHidden(app, r.id) && boardRow(app, r, i + 1, ctx)).filter(Boolean))); // (a hidden player keeps their place)
  else out.push(h('div', { class: 'board-note' }, t({ day: 'ui.leadersEmptyDay', code: 'ui.leadersEmptyCode', challenge: 'ui.leadersEmptyChallenge' }[tab] || (tab === 'ranchChallenge' ? 'ui.leadersEmptyChallenge' : tab.startsWith('carpets') ? 'ui.leadersEmptyCarpets' : tab.startsWith('ranch') ? 'ui.leadersEmptyRanch' : 'ui.leadersEmpty'))));
  const myValue = me ? me[field] || 0 : 0;
  if (myValue > 0 && !rows.some((r) => r.id === me.id)) out.push(h('ol', { class: 'board board-mine' }, boardRow(app, me, place, ctx)));
  const what = ['day', 'month', 'all'].includes(tab) ? 'points' : tab === 'ranchChallenge' ? tab : tab.startsWith('carpets') ? 'carpets' : tab.startsWith('ranch') ? 'ranch' : tab;
  const gap = Math.abs(myValue - (rival ? rival[field] : 0));
  if (rival) {
    if (!isHidden(app, rival.id)) out.push(h('div', { class: 'board-place' }, t(`ui.rival.${what}`, { name: rival.name, n: what === 'challenge' || what === 'ranchChallenge' ? (gap / 10).toFixed(1) : formatCount(gap) })));
  } else if (myValue > 0 && (place === 1 || !ascending(field))) out.push(h('div', { class: 'board-place' }, t('ui.rivalFirst')));
  return out;
}

// A row's number as its list shows it: a time, a percent or a count.
export function boardValue(field, v) {
  if (ascending(field)) return formatTenths(v || 0);
  if (field === 'ranch' || /^r[dm]\d/.test(field)) return `${formatCount(v || 0)} ֏`;
  return field === 'perfect' ? `${v || 0}%` : formatCount(v || 0);
}

// A small "?" that shows / hides an explanation, so the windows stay simple.
const questionButton = (el) => h('button', { type: 'button', class: 'btn btn-sm question', onclick: () => (el.hidden = !el.hidden) }, '?');

function boardRow(app, r, place, ctx) {
  const t = app.i18n.t;
  return h(
    'li',
    { class: `board-row${ctx.me && r.id === ctx.me.id ? ' me' : ''}`, title: t('ui.cardTitle'), onclick: () => openCard(app, r, ctx) },
    h('span', { class: 'board-rank' }, MEDALS[place - 1] ? icon(app.sprites, MEDALS[place - 1]) : String(place)),
    avatar(app, r.name, r.hat, 'small'),
    h('span', { class: 'board-who' }, h('span', { class: 'board-name' }, r.name), badges(app, r, ctx)),
    h('span', { class: 'board-value' }, boardValue(ctx.field, r[ctx.field])),
    h('span', { class: 'board-stat', title: t('ui.colResearch') }, icon(app.sprites, 'research'), ` ${r.research || 0}`),
    h('span', { class: 'board-stat', title: t('ui.colTime') }, formatClock(r.playSeconds || 0)),
  );
}

// [[icon, title]] for the crown (yesterday's), the trophy (last month's) and the cap (last week's challenge champion).
function crownsOf(app, r, champs) {
  const t = app.i18n.t;
  const out = [];
  if (champs && champs.day && champs.day.id === r.id) out.push(['crown', t('ui.crownDay')]);
  if (champs && champs.month && champs.month.id === r.id) out.push(['trophy', t('ui.crownMonth')]);
  if (champs && champs.week && champs.week.id === r.id) out.push(['cap', t('ui.crownWeek')]);
  return out;
}

// Crowns, the rank tier and the day streak (a flame) next to a name.
function badges(app, r, { champs, today }) {
  const tier = tierOf(app.config.settings, r.points || 0).tier;
  const streak = streakOf(r, today);
  const badge = ([name, title, text = '']) => h('span', { class: 'board-badge', title }, icon(app.sprites, name), text);
  return [
    ...crownsOf(app, r, champs).map(badge),
    tier ? badge([tier.icon, tier.name]) : null,
    streak >= 2 ? badge(['flame', app.i18n.t('ui.streakDays', { n: streak }), String(streak)]) : null,
  ];
}

// A player's card: hat, tier, crowns and every number of their row.
function openCard(app, r, ctx) {
  const t = app.i18n.t;
  const { tier } = tierOf(app.config.settings, r.points || 0);
  const stat = ([name, label], value) => h('div', { class: 'card-stat' }, h('span', {}, name ? icon(app.sprites, name) : null, ` ${label}`), h('b', {}, value));
  const account = app.account;
  // Teachers: delete this player (after a question).
  const remove = async (close) => {
    if (!(await confirmModal(app.i18n, { title: t('ui.deletePlayer'), text: t('ui.deletePlayerAsk', { name: r.name }), okLabel: t('ui.deletePlayer') }))) return;
    try {
      await account.removePlayer(r.id);
      close();
      app.toast(t('ui.deletePlayerDone', { name: r.name }));
      ctx.reload();
    } catch (e) {
      app.toast(accountErrorText(app.i18n, e), 'warn');
    }
  };
  // Teachers: a forgotten password, the farm goes to the student's new account.
  const move = async (close) => {
    const valid = (v) => (NAME_RE.test(v) && v.toLowerCase() !== r.id ? null : t('accountErrors.nameInvalid'));
    const to = await askText(app.i18n, { title: t('ui.moveFarm'), label: t('ui.moveFarmAsk', { name: r.name }), validate: valid });
    if (!to) return;
    try {
      await account.moveFarm(r.id, to);
      close();
      app.toast(t('ui.moveFarmDone', { name: r.name, to }));
      ctx.reload();
    } catch (e) {
      app.toast(accountErrorText(app.i18n, e), 'warn');
    }
  };
  const teacher = account.isAdmin && r.id !== account.user.id;
  // A player reports another one. Guests and the start screen (no ctx.me: nobody plays yet) only hide them here.
  const report = async (close) => {
    if (!(await reportContent(app, { kind: 'player', target: r.id, name: r.name, cells: r.carpet }, !ctx.me))) return;
    close();
    ctx.reload();
  };
  const reportable = !account.isAdmin && r.id !== (account.user && account.user.id);
  openModal({
    title: t('ui.cardTitle'),
    width: 'min(420px, calc(100vw - 32px))',
    body: h(
      'div',
      { class: 'player-card' },
      avatar(app, r.name, r.hat, 'big'),
      h('div', { class: 'card-name' }, r.name),
      tier ? h('div', { class: 'card-tier' }, icon(app.sprites, tier.icon), ` ${tier.name}`) : null,
      h('div', { class: 'card-badges' }, crownsOf(app, r, ctx.champs).map(([name, title]) => h('span', { class: 'chip' }, icon(app.sprites, name), ` ${title}`)), r.ranchPlus ? h('span', { class: 'chip' }, icon(app.sprites, 'ranch'), ` ${t('ui.ranchPlusBadge', { n: r.ranchPlus })}`) : null),
      CARPET_RE.test(r.carpet) ? h('div', { class: 'card-carpet' }, h('div', { class: 'muted' }, t('ui.cardCarpet')), carpetCanvas(app.config.ranch.carpets.palette, r.carpet, 10)) : null,
      h(
        'div',
        { class: 'card-stats' },
        stat(['star', t('ui.colPoints')], formatCount(r.points || 0)),
        stat(['code', t('ui.colCode')], formatCount(r.code || 0)),
        stat(['research', t('ui.colResearch')], `${r.research || 0} / ${researchTotal(app.config)}`),
        stat(['', t('ui.colTime')], formatClock(r.playSeconds || 0)),
        stat(['farm', t('ui.colFarm')], r.farm || '1×1'),
        stat(['flame', t('ui.colStreak')], String(streakOf(r, ctx.today))),
        stat(['star', t('ui.colPerfect')], `${r.perfect || 0}%`),
      ),
    ),
    buttons: [
      reportable ? { label: t('ui.report'), onClick: report } : null,
      teacher ? { label: t('ui.moveFarm'), onClick: move } : null,
      teacher ? { label: t('ui.deletePlayer'), class: 'btn-danger', onClick: remove } : null,
      { label: t('ui.close'), class: 'btn-primary' },
    ].filter(Boolean),
  });
}

// My carpets (the newest first), each can go on my player card; a free one can enter the contest
// (onEnter: async (cells), no button without it).
export function carpetGallery(app, ranch, { onEnter = null } = {}) {
  const t = app.i18n.t;
  const box = h('div', { class: 'loom-grid' });
  const render = () => {
    const list = ranch.gallery.slice().reverse();
    if (!list.length) return box.replaceChildren(h('div', { class: 'board-note' }, t('ui.loomGalleryEmpty', { n: ranch.carpetCfg.gallery ?? 12 })));
    box.replaceChildren(
      ...list.map((c) =>
        h(
          'div',
          { class: 'loom-card' },
          carpetCanvas(ranch.carpetCfg.palette, c.cells, 10),
          h('div', {}, c.alike === null ? t('ui.loomGalleryFree') : `${ranch.sample(c.sample) ? ranch.sample(c.sample).name : ''} · ${Math.round(c.alike * 100)}%`),
          h(
            'button',
            {
              class: 'btn btn-sm',
              disabled: ranch.favorite === c.cells,
              onclick: () => {
                ranch.favorite = c.cells;
                render();
              },
            },
            t(ranch.favorite === c.cells ? 'ui.loomFavoriteOn' : 'ui.loomFavorite'),
          ),
          onEnter && c.alike === null
            ? h(
                'button',
                {
                  class: 'btn btn-sm btn-gold',
                  onclick: () =>
                    onEnter(c.cells).catch((e) => {
                      console.warn('Contest:', e);
                      app.toast(t('ui.contestOffline'), 'warn');
                    }),
                },
                t('ui.loomEnter'),
              )
            : null,
        ),
      ),
    );
  };
  render();
  return box;
}

// What the points are made of: amount × weight = points for each item (gold counts ×20, …).
function breakdownView(app, list) {
  const { t, item } = app.i18n;
  return h(
    'div',
    { class: 'breakdown' },
    h('div', { class: 'breakdown-title' }, t('ui.breakdownTitle')),
    list.length
      ? h(
          'div',
          { class: 'breakdown-list' },
          list.map((b) =>
            h(
              'span',
              { class: 'chip', title: t('ui.breakdownItem', { amount: formatCount(b.amount), item: item(b.item), points: formatCount(b.points) }) },
              pixelImg(app.sprites.url(`item:${b.item}`, 2)),
              h('small', {}, `${formatCount(b.amount)} × ${b.weight} =`),
              formatCount(b.points),
            ),
          ),
        )
      : h('div', { class: 'board-note' }, t('ui.breakdownEmpty')),
  );
}

// Perfection: how far each part is (research levels, repaired buildings), and the hat for 100%.
function perfectionView(app, parts) {
  const t = app.i18n.t;
  const hat = ((app.config.events || {}).perfection || {}).hat;
  return h(
    'div',
    { class: 'breakdown' },
    h('div', { class: 'breakdown-title' }, t('ui.perfectTitle')),
    h('div', { class: 'breakdown-list' }, parts.map((p) => h('span', { class: 'chip' }, `${t(`ui.perfectParts.${p.id}`)} ${p.value} / ${p.max}`))),
    hat ? h('div', { class: 'board-note' }, t('ui.perfectHat', { hatName: app.i18n.hat(hat) })) : null,
  );
}

// The sticker album (events.json → stickers): earned ones in color, a secret one is «?» until
// earned. A tap on a sticker tells how to get it (phones have no hover titles).
function albumView(app, earned) {
  const t = app.i18n.t;
  const list = (app.config.events || {}).stickers || [];
  const info = h('div', { class: 'board-note' }, t('ui.stickerHint'));
  const sticker = (s) => {
    const got = earned.includes(s.id);
    const hide = s.secret && !got;
    return h(
      'button',
      { type: 'button', class: `sticker${got ? ' got' : ''}`, onclick: () => (info.textContent = hide ? t('ui.stickerSecretAbout') : `${s.name}․ ${s.about}`) },
      h('span', { class: 'sticker-icon' }, hide ? '?' : icon(app.sprites, s.icon)),
      h('small', {}, hide ? t('ui.stickerSecret') : s.name),
    );
  };
  return h(
    'div',
    { class: 'breakdown' },
    h('div', { class: 'breakdown-title' }, t('ui.stickersTitle', { n: earned.length, total: list.length })),
    [...new Set(list.map((s) => s.group))].map((g) => [h('div', { class: 'sticker-group' }, t(`ui.stickerGroups.${g}`)), h('div', { class: 'sticker-album' }, list.filter((s) => s.group === g).map(sticker))]),
    info,
  );
}

// A new username: the new name and the password (asked again, like any account change).
const openRename = (app, onRename, closeProfile) =>
  nameForm(app, { title: 'ui.renameTitle', hints: ['ui.renameHint'], label: 'ui.renameNew', save: 'ui.renameSave', done: 'ui.renameDone' }, onRename, closeProfile);

// A guest keeps the farm: a new name and password (the registration rules).
export const openKeepFarm = (app, onKeep, onDone = () => {}) =>
  nameForm(app, { title: 'ui.guestKeep', hints: ['ui.guestKeepHint', 'ui.nameRule', 'ui.realName', 'ui.passwordRule', 'ui.termsAgree'], label: 'ui.username', save: 'ui.guestKeep', done: 'ui.guestKept', fresh: true }, onKeep, onDone);

// A name + password form. keys: ui text keys; fresh: a new password (for the browser's password keeper).
function nameForm(app, keys, onSubmit, onDone) {
  const t = app.i18n.t;
  const name = h('input', { class: 'input', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: '16' });
  const pass = h('input', { class: 'input', type: 'password', autocomplete: keys.fresh ? 'new-password' : 'current-password' });
  const error = h('div', { class: 'form-error' });
  const submit = h('button', { class: 'btn btn-primary', type: 'submit' }, t(keys.save));
  const { close } = openModal({
    title: t(keys.title),
    body: h(
      'form',
      {
        class: 'login-form',
        onsubmit: async (e) => {
          e.preventDefault();
          submit.disabled = true;
          error.textContent = '';
          try {
            const user = await onSubmit(name.value, pass.value);
            close();
            onDone();
            app.toast(t(keys.done, { name: user.name }));
          } catch (err) {
            error.textContent = accountErrorText(app.i18n, err);
            submit.disabled = false;
          }
        },
      },
      h('p', { class: 'form-hint' }, keys.hints.map((k) => t(k)).join(' ')),
      h('label', { class: 'field' }, h('span', {}, t(keys.label)), name),
      h('label', { class: 'field' }, h('span', {}, t('ui.password')), pass),
      error,
      submit,
    ),
  });
  name.focus();
}

// The player deletes their own account: what goes, the password again, then one red button.
// onDelete(password) resolves once the account is gone (the game then shows the start screen).
function openDeleteMe(app, onDelete, closeProfile) {
  const t = app.i18n.t;
  const pass = h('input', { class: 'input', type: 'password', autocomplete: 'current-password' });
  const error = h('div', { class: 'form-error' });
  const submit = h('button', { class: 'btn btn-danger', type: 'submit' }, t('ui.deleteMeButton'));
  const { close } = openModal({
    title: t('ui.deleteMeTitle'),
    body: h(
      'form',
      {
        class: 'login-form',
        onsubmit: async (e) => {
          e.preventDefault();
          submit.disabled = true;
          error.textContent = '';
          try {
            await onDelete(pass.value);
            close();
            closeProfile();
          } catch (err) {
            error.textContent = accountErrorText(app.i18n, err);
            submit.disabled = false;
          }
        },
      },
      h('p', { class: 'form-hint' }, t('ui.deleteMeText')),
      h('label', { class: 'field' }, h('span', {}, t('ui.password')), pass),
      error,
      submit,
    ),
  });
  pass.focus();
}

// Teachers: the players' reports, the newest first. Each opens the player's card (Delete is there),
// a reported carpet can leave the contest, and a handled report is closed.
function openReports(app, onChange) {
  const t = app.i18n.t;
  const account = app.account;
  const list = h('div', { class: 'report-list' });
  const act = (fn) => async () => {
    try {
      await fn();
    } catch (e) {
      app.toast(accountErrorText(app.i18n, e), 'warn');
    }
    load();
  };
  const openPlayer = async (id) => {
    const row = await account.player(id).catch((e) => (app.toast(accountErrorText(app.i18n, e), 'warn'), undefined));
    if (row === null) app.toast(t('ui.reportGone'), 'warn');
    if (row) openCard(app, row, { champs: null, today: todayKey(app), reload: load });
  };
  const item = (r) => {
    const day = dayKey(r.at, (app.config.settings.leaderboard || {}).timeZone);
    return h(
      'div',
      { class: 'report-item' },
      r.cells ? carpetCanvas(app.config.ranch.carpets.palette, r.cells, 4) : avatar(app, r.name, null, 'small'),
      h('div', { class: 'report-text' }, h('b', {}, r.name), ` · ${t(`ui.reportKind.${r.kind}`)}`, h('div', { class: 'muted' }, t('ui.reportBy', { name: r.by, date: `${day.slice(6)}.${day.slice(4, 6)}.${day.slice(0, 4)}` }))),
      h(
        'div',
        { class: 'report-actions' },
        h('button', { class: 'btn btn-sm', onclick: () => openPlayer(r.target) }, t('ui.reportOpen')),
        r.kind === 'carpet' ? h('button', { class: 'btn btn-sm btn-danger', onclick: act(() => account.removeEntry(r.week, r.target).then(() => account.closeReport(r.id))) }, t('ui.contestRemove')) : null,
        h('button', { class: 'btn btn-sm', onclick: act(() => account.closeReport(r.id)) }, t('ui.reportClose')),
      ),
    );
  };
  const load = async () => {
    try {
      const rows = await account.reports();
      list.replaceChildren(...(rows.length ? rows.map(item) : [h('div', { class: 'board-note' }, t('ui.reportsEmpty'))]));
      onChange(rows.length);
    } catch (e) {
      list.replaceChildren(h('div', { class: 'board-note form-error' }, accountErrorText(app.i18n, e)));
    }
  };
  list.replaceChildren(h('div', { class: 'board-note' }, t('ui.loading')));
  load();
  openModal({ title: t('ui.reportsTitle'), width: 'min(560px, calc(100vw - 32px))', body: list, buttons: [{ label: t('ui.close'), class: 'btn-primary' }] });
}

// stats = { ...Game.leaderStats(), breakdown, parts (Perfection), stickers (earned ids) };
// sync = promise of the fresh online save.
export function openProfile(app, { stats, sync, onLogout, onRename, onKeep, onDeleteMe, ranch }) {
  const t = app.i18n.t;
  const user = app.account.user;
  const guest = app.account.isGuest;
  const { tier, next } = tierOf(app.config.settings, stats.points);
  const from = tier ? tier.points : 0;
  const streak = streakOf({ streak: stats.streak, streakDay: stats.day.key }, todayKey(app));
  const breakdown = breakdownView(app, stats.breakdown);
  const perfect = perfectionView(app, stats.parts);
  const album = albumView(app, stats.stickers);
  const carpets = ranch && ranch.gallery.length ? h('div', { class: 'profile-carpets' }, h('h4', {}, t('ui.profileCarpets')), carpetGallery(app, ranch)) : null;
  if (carpets) carpets.hidden = true;
  breakdown.hidden = perfect.hidden = album.hidden = true;
  // Teachers: the reports, with their number once it is known.
  let reports = null;
  if (app.account.isAdmin) {
    const count = (n) => (reports.textContent = n ? `${t('ui.reportsTitle')} (${n})` : t('ui.reportsTitle'));
    reports = h('button', { class: 'link-quiet', onclick: () => openReports(app, count) }, t('ui.reportsTitle'));
    app.account.reports().then((rows) => count(rows.length), (e) => console.warn('Reports not loaded:', e));
  }
  const profile = openModal({
    title: [icon(app.sprites, 'player'), ` ${t('ui.profileTitle')}`],
    body: [
      h(
        'div',
        { class: 'profile-head' },
        avatar(app, user.name, stats.hat),
        h(
          'div',
          { class: 'profile-info' },
          h('div', { class: 'profile-name' }, user.name, tier ? h('span', { class: 'profile-tier' }, icon(app.sprites, tier.icon), ` ${tier.name}`) : null),
          h('div', { class: 'profile-meta' }, t('ui.profileStats', { research: stats.research, total: researchTotal(app.config), time: formatClock(stats.playSeconds) })),
          next ? h('div', { class: 'tier-bar' }, h('span', { style: { width: `${Math.min(100, ((stats.points - from) / (next.points - from)) * 100)}%` } })) : null,
          h('div', { class: 'profile-meta' }, next ? t('ui.tierNext', { n: formatCount(next.points - stats.points), name: next.name }) : t('ui.tierMax')),
        ),
      ),
      h(
        'div',
        { class: 'profile-chips' },
        h('span', { class: 'chip', title: t('ui.colPoints') }, icon(app.sprites, 'star'), ` ${formatCount(stats.points)}`, questionButton(breakdown)),
        h('span', { class: 'chip', title: t('ui.colCode') }, icon(app.sprites, 'code'), ` ${formatCount(stats.code)}`),
        h('span', { class: 'chip', title: t('ui.colPerfect') }, icon(app.sprites, 'star'), ` ${stats.perfect}%`, questionButton(perfect)),
        h('span', { class: 'chip', title: t('ui.stickersShort') }, icon(app.sprites, 'tag'), ` ${stats.stickers.length} / ${((app.config.events || {}).stickers || []).length}`, questionButton(album)),
        carpets ? h('span', { class: 'chip', title: t('ui.profileCarpets') }, icon(app.sprites, 'carpet'), ` ${ranch.gallery.length}`, questionButton(carpets)) : null,
        ranch && ranch.plus ? h('span', { class: 'chip' }, icon(app.sprites, 'ranch'), ` ${t('ui.ranchPlusBadge', { n: ranch.plus })}`) : null,
        streak >= 2 ? h('span', { class: 'chip', title: t('ui.colStreak') }, t('ui.streakDays', { n: streak })) : null,
      ),
      breakdown,
      perfect,
      album,
      carpets,
      guest ? h('div', { class: 'guest-keep' }, h('p', { class: 'form-hint' }, t('ui.guestNote')), h('button', { class: 'btn btn-gold', onclick: () => openKeepFarm(app, onKeep, profile.close) }, t('ui.guestKeep'))) : null,
      leaderboardView(app, guest ? null : { id: user.id, ...stats }, sync),
      app.account.online ? null : h('p', { class: 'form-hint' }, t('ui.localMode')),
      guest ? null : h('button', { class: 'link-quiet', onclick: () => openRename(app, onRename, profile.close) }, t('ui.renameTitle')),
      reports,
      guest || app.account.isAdmin ? null : h('button', { class: 'link-quiet', onclick: () => openDeleteMe(app, onDeleteMe, profile.close) }, t('ui.deleteMeTitle')),
    ],
    buttons: [
      {
        label: t('ui.logout'),
        class: 'btn-danger',
        onClick: (close) => {
          close();
          onLogout();
        },
      },
      { label: t('ui.close'), class: 'btn-primary' },
    ],
  });
}
