// 画面和点击测试，用假画布跑真的 src/game.js：node --test scripts/view.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import ChefAssets from '../src/assets.js';
import ChefConfig from '../src/config.js';
import ChefCore from '../src/core.js';
import ChefGame from '../src/game.js';
import ChefLayout from '../src/layout.js';
import ChefParticles from '../src/particles.js';
import ChefPlatform from '../src/platform.js';

const L = ChefLayout.create(ChefConfig);
const middle = ([x, y, w, h]) => [x + w / 2, y + h / 2];

// 画布只记下最近一帧写了哪些字，时间由测试推进。
function open(saved, storage = { ok: true }) {
  let now = 0, frame, touch, texts = [], data = saved;
  const known = { fillText: s => texts.push(s), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }) };
  const ctx = new Proxy(known, { get: (o, key) => key in o ? o[key] : () => {}, set: () => true });
  const host = { ctx, native: true, begin() {}, load: () => data, now: () => now, bind: tap => { touch = tap; }, frame: next => { frame = next; },
    save(value) { if (storage.ok) data = JSON.parse(JSON.stringify(value)); return storage.ok; },
    offscreen: (width, height) => ({ width, height, getContext: () => ctx }), createImage: () => ({}) };
  const silent = { create: () => ({ unlock() {}, mute() {}, play() {}, pause() {} }) };
  ChefGame.start({ create: () => host }, ChefConfig, ChefCore, ChefLayout, ChefAssets, silent, ChefParticles);
  return {
    get saved() { return data; },
    tap: point => touch(...point),
    wait(seconds) { now += seconds; texts = []; frame(); },
    sees(label) { return texts.some(s => s.includes(label)); }
  };
}
// 下一单后一直不管，客人走光，停在结算页且按钮已可点。
function closed(saved, storage) {
  const game = open(saved, storage);
  game.tap(middle(L.cards[0].tap)); game.wait(60); game.wait(ChefConfig.resultLock);
  assert.ok(game.sees('打烊了'));
  return game;
}

const pages = {
  营业: [L.hud.sound, L.hud.retry, ...L.seats, ...L.cards, ...L.woks],
  结算: [L.hud.sound, ...Object.values(L.result)],
  升级: [L.hud.sound, L.shop.play, L.shop.back, ...L.shop.rows]
};
for (const [name, areas] of Object.entries(pages)) {
  test(`${name}画面的点击区包住画框、不出安全区、互不重叠`, () => {
    const { width, height, safe } = ChefConfig;
    areas.forEach(({ box, tap: [x, y, w, h] }, i) => {
      assert.ok(x >= 0 && x + w <= width - safe.right && y >= safe.top && y + h <= height - safe.bottom);
      if (box) assert.ok(x <= box[0] && y <= box[1] && x + w >= box[0] + box[2] && y + h >= box[1] + box[3]);
      for (const { tap: [u, v, m, n] } of areas.slice(i + 1)) assert.ok(x + w <= u || u + m <= x || y + h <= v || v + n <= y);
    });
  });
}

test('打开就在营业画面，第一单下锅前不计时', () => {
  const game = open(null);
  game.wait(10);
  assert.ok(game.sees('60 秒'));
  game.tap(middle(L.seats[0].tap)); game.wait(1);
  assert.ok(game.sees('59 秒'));
});

test('在「一键重开」任何位置连点两下，都不会误下单', () => {
  const [x, y, w, h] = L.result.play.tap;
  for (let u = x + 1; u < x + w; u += 25) for (const v of [y + 1, y + h / 2, y + h - 1]) {
    const game = closed(null);
    game.tap([u, v]); game.wait(0.15); game.tap([u, v]); game.wait(3);
    assert.ok(game.sees('60 秒'), `(${u}, ${v})`);
  }
});

test('连点「升级灶具再战」只打开升级页，不会误花金币', () => {
  const [x, y, w, h] = L.result.upgrade.tap;
  for (let u = x + 1; u < x + w; u += 50) for (const v of [y + 1, y + h / 2, y + h - 1]) {
    const game = closed({ day: 1, coins: 900, levels: [1, 1, 1] });
    game.tap([u, v]); game.wait(0.15); game.tap([u, v]); game.wait(1);
    assert.ok(game.sees('返回结算'));
    assert.equal(game.saved.coins, 900);
  }
});

test('换画面的短锁过后，按钮照常可用', () => {
  const game = closed({ day: 1, coins: 900, levels: [1, 1, 1] });
  game.tap(middle(L.result.upgrade.tap)); game.wait(ChefConfig.turnLock);
  game.tap(middle(L.shop.rows[0].tap));
  assert.deepEqual(game.saved.levels, [2, 1, 1]);
  game.tap(middle(L.shop.play.tap)); game.wait(ChefConfig.turnLock);
  game.tap(middle(L.cards[0].tap)); game.wait(1);
  assert.ok(game.sees('59 秒'));
});

test('存档写不进时在结算和升级页提示，恢复后提示消失', () => {
  const storage = { ok: false }, lost = '进度未能保存';
  const game = closed({ day: 1, coins: 900, levels: [1, 1, 1] }, storage);
  assert.ok(game.sees(lost));
  game.tap(middle(L.result.upgrade.tap)); game.wait(1);
  assert.ok(game.sees(lost));
  storage.ok = true;
  game.tap(middle(L.shop.rows[0].tap)); game.wait(2);
  assert.ok(!game.sees(lost));
  assert.equal(game.saved.coins, 860);
});

test('抖音端两根手指同时落下，两处都算', () => {
  let start;
  const taps = [], canvas = { getContext: () => ({}) };
  globalThis.tt = { createCanvas: () => canvas, getSystemInfoSync: () => ({ windowWidth: 750, windowHeight: 1334 }),
    onTouchStart: f => { start = f; }, onHide() {}, onShow() {} };
  try { ChefPlatform.create(ChefConfig).bind((x, y) => taps.push([x, y]), () => {}); } finally { delete globalThis.tt; }
  const points = L.woks.map(wok => middle(wok.tap));
  start({ changedTouches: points.map(([clientX, clientY]) => ({ clientX, clientY })) });
  assert.deepEqual(taps, points);
});
