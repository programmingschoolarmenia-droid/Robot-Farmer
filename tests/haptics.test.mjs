import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameHaptics } from '../js/haptics.js';

function setup(t, platform = 'android') {
  const originals = Object.fromEntries(['Capacitor', 'window', 'document'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const values = new Map();
  const calls = [];
  const plugin = { play: (options) => { calls.push(options); return Promise.resolve(); } };
  globalThis.Capacitor = platform === 'web' ? undefined : { getPlatform: () => platform, Plugins: { GameHaptics: plugin } };
  globalThis.document = { hidden: false };
  globalThis.window = { localStorage: {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  } };
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return { calls, plugin, values, advance: (ms) => { now += ms; t.mock.timers.tick(ms); } };
}

test('haptics: website, desktop and older apps without the plugin remain silent', (t) => {
  const { calls, values, advance } = setup(t, 'web');
  for (const cap of [undefined, { getPlatform: () => 'android', Plugins: {} }, { getPlatform: () => 'ios', Plugins: { GameHaptics: { play() { throw new Error('must not run'); } } } }]) {
    globalThis.Capacitor = cap;
    const haptics = new GameHaptics();
    assert.equal(haptics.available, false);
    haptics.play();
    advance(1000);
  }
  assert.deepEqual(calls, []);
  assert.equal(values.size, 0);
});

test('haptics: overlapping rewards give one strongest effect and rapid rewards are limited', (t) => {
  const { calls, advance } = setup(t);
  const haptics = new GameHaptics();
  haptics.play('success');
  haptics.play('celebrate');
  haptics.play('light');
  advance(50);
  assert.deepEqual(calls, [{ type: 'celebrate' }]);
  haptics.play('success');
  advance(699);
  assert.equal(calls.length, 1);
  advance(1);
  haptics.play('light');
  advance(50);
  assert.deepEqual(calls, [{ type: 'celebrate' }, { type: 'light' }]);
});

test('haptics: switching off cancels pending feedback and survives reload outside farm saves', (t) => {
  const { calls, values, advance } = setup(t);
  const haptics = new GameHaptics();
  haptics.play();
  haptics.setEnabled(false);
  advance(1000);
  assert.deepEqual(calls, []);
  assert.deepEqual([...values], [['bridgysFarm.vibration', '0']]);
  const reloaded = new GameHaptics();
  assert.equal(reloaded.enabled, false);
  reloaded.play('celebrate');
  advance(1000);
  assert.deepEqual(calls, []);
  reloaded.setEnabled(true);
  reloaded.play('light');
  advance(50);
  assert.deepEqual(calls, [{ type: 'light' }]);
  assert.equal(new GameHaptics().enabled, true);
});

test('haptics: hidden pages and leaving a game discard feedback instead of replaying it', (t) => {
  const { calls, advance } = setup(t);
  const haptics = new GameHaptics();
  document.hidden = true;
  haptics.play();
  advance(1000);
  document.hidden = false;
  haptics.play();
  document.hidden = true;
  advance(50);
  document.hidden = false;
  advance(1000);
  assert.deepEqual(calls, []);
  haptics.play();
  haptics.cancel();
  advance(1000);
  assert.deepEqual(calls, []);
  haptics.play();
  advance(50);
  assert.deepEqual(calls, [{ type: 'success' }]);
});

test('haptics: a blocked preference store keeps the switch working in memory', (t) => {
  const { calls, advance } = setup(t);
  window.localStorage.setItem = () => { throw new Error('storage blocked'); };
  const haptics = new GameHaptics();
  haptics.setEnabled(false);
  haptics.play();
  advance(1000);
  assert.deepEqual(calls, []);
  haptics.setEnabled(true);
  haptics.play();
  advance(50);
  assert.deepEqual(calls, [{ type: 'success' }]);
});

test('haptics: a timer delayed by background suspension drops an old reward', (t) => {
  const { calls, advance } = setup(t);
  const haptics = new GameHaptics();
  haptics.play('celebrate');
  advance(1000);
  assert.deepEqual(calls, []);
  haptics.play();
  advance(50);
  assert.deepEqual(calls, [{ type: 'success' }]);
});

for (const async of [false, true]) {
  test(`haptics: a ${async ? 'rejected' : 'throwing'} native call cannot interrupt the game`, async (t) => {
    const { plugin, advance } = setup(t);
    const warning = t.mock.method(console, 'warn', () => {});
    plugin.play = () => {
      const error = new Error('native feedback unavailable');
      if (async) return Promise.reject(error);
      throw error;
    };
    const haptics = new GameHaptics();
    assert.doesNotThrow(() => { haptics.play(); advance(50); });
    await Promise.resolve();
    assert.equal(haptics.available, false);
    assert.equal(warning.mock.callCount(), 1);
    assert.doesNotThrow(() => { haptics.play(); advance(1000); });
  });
}
