// 画面和点击测试，用假画布跑真的 src/game.js：node --test scripts/view.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ChefAssets from '../src/assets.js';
import ChefAudio from '../src/audio.js';
import ChefConfig from '../src/config.js';
import ChefCore from '../src/core.js';
import ChefGame from '../src/game.js';
import ChefLayout from '../src/layout.js';
import ChefParticles from '../src/particles.js';
import ChefPlatform from '../src/platform.js';

const L = ChefLayout.create(ChefConfig);
const middle = ([x, y, w, h]) => [x + w / 2, y + h / 2];

// 画布只记下最近一帧写了哪些字，时间由测试推进；load 决定每张图怎么加载，默认立刻加载好。
function open(saved, storage = { ok: true }, cfg = ChefConfig, load = img => img.onload()) {
  let now = 0, frame, touch, texts = [], data = saved, opened = 0;
  const known = { fillText: s => texts.push(s), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }) };
  const ctx = new Proxy(known, { get: (o, key) => key in o ? o[key] : () => {}, set: () => true });
  const host = { ctx, native: true, begin() {}, load: () => data, now: () => now, bind: tap => { touch = tap; }, frame: next => { frame = next; },
    save(value) { if (storage.ok) data = JSON.parse(JSON.stringify(value)); return storage.ok; },
    offscreen: (width, height) => ({ width, height, getContext: () => ctx }), createImage: () => ({ width: 1, height: 1, set src(_) { load(this); } }), ready() { opened++; } };
  const silent = { create: () => ({ unlock() {}, mute() {}, play() {}, pause() {} }) };
  ChefGame.start({ create: () => host }, cfg, ChefCore, ChefLayout, ChefAssets, silent, ChefParticles);
  return {
    get saved() { return data; },
    get opened() { return opened; },
    tap: point => touch(...point),
    wait(seconds) { now += seconds; texts = []; frame(); },
    sees(label) { return texts.some(s => s.includes(label)); }
  };
}
// 下一单后一直不管，客人走光，停在结算页且按钮已可点。
function closed(saved, storage, cfg) {
  const game = open(saved, storage, cfg);
  game.tap(middle(L.cards[0].tap)); game.wait(60); game.wait(ChefConfig.resultLock);
  assert.ok(game.sees('打烊了'));
  return game;
}

function apart(areas) {
  const { width, height, safe } = ChefConfig;
  areas.forEach(({ box, tap: [x, y, w, h] }, i) => {
    assert.ok(x >= 0 && x + w <= width - safe.right && y >= safe.top && y + h <= height - safe.bottom);
    if (box) assert.ok(x <= box[0] && y <= box[1] && x + w >= box[0] + box[2] && y + h >= box[1] + box[3]);
    for (const { tap: [u, v, m, n] } of areas.slice(i + 1)) assert.ok(x + w <= u || u + m <= x || y + h <= v || v + n <= y);
  });
}
const pages = {
  营业: [L.hud.sound, L.hud.retry, ...L.seats, ...L.cards, ...L.woks],
  结算: [L.hud.sound, ...Object.values(L.result)],
  升级: [L.hud.sound, L.shop.play, L.shop.back, ...L.shop.rows]
};
for (const [name, areas] of Object.entries(pages)) {
  test(`${name}画面的点击区包住画框、不出安全区、互不重叠`, () => apart(areas));
}

test('菜单从 1 道到 6 道，菜品卡都不出安全区、互不重叠', () => {
  for (let n = 1; n <= 6; n++) apart(ChefLayout.create({ ...ChefConfig, dishes: Array(n).fill(ChefConfig.dishes[0]) }).cards);
});

test('在 config.js 里加一行，就多一道能解锁、能点、能卖的菜', () => {
  const source = readFileSync(new URL('../src/config.js', import.meta.url), 'utf8'), end = '\n  ];\n  const upgrades';
  assert.ok(source.includes(end));
  const line = ",\n    { id: 'mapo_tofu', name: '麻辣麻婆豆腐', short: '麻婆豆腐', day: 3, seconds: 3, gold: [0.5, 0.8], price: 60 }";
  const box = vm.createContext({});
  vm.runInContext(source.replace(end, line + end), box);
  const cfg = box.ChefConfig, card = middle(ChefLayout.create(cfg).cards[3].tap);
  assert.equal(cfg.images.dish_mapo_tofu, 'dish_mapo_tofu.png');
  const early = open({ day: 2, coins: 0, levels: [1, 1, 1] }, undefined, cfg);
  early.wait(0); assert.ok(early.sees('第 3 天解锁'));
  early.tap(card); early.wait(0.1); assert.ok(early.sees('第 3 天解锁麻婆豆腐'));
  const game = open({ day: 3, coins: 0, levels: [1, 1, 1] }, undefined, cfg);
  game.tap(middle(L.seats[0].tap));
  // 第四位客人点第四道菜，前面的客人走掉一位后才有座。
  for (let t = 0; t < 14.5; t += 0.5) game.wait(0.5);
  game.tap(middle(L.woks[0].tap)); game.wait(0.1);
  game.tap(card); game.wait(2);
  game.tap(middle(L.woks[0].tap));
  assert.equal(game.saved.coins, 90);
});

test('差评上限按配置走', () => {
  const game = closed(null, undefined, { ...ChefConfig, maxBad: 5 });
  assert.ok(game.sees('累计 5 次差评'));
});

test('首帧等图片到齐才画，之前的点击不算，到齐后只上报一次可玩', () => {
  const images = [], game = open(null, undefined, undefined, img => images.push(img));
  game.wait(0.5);
  assert.ok(!game.sees('第 1 天'));
  game.tap(middle(L.seats[0].tap));
  images.pop().onerror(); images.forEach(img => img.onload());
  assert.equal(game.opened, 0);
  game.wait(0.1); game.wait(1);
  assert.ok(game.sees('第 1 天') && game.sees('60 秒'));
  assert.equal(game.opened, 1);
});

test('有图卡住时，等到 artWait 就先开门', () => {
  const game = open(null, undefined, undefined, () => {});
  game.wait(ChefConfig.artWait - 0.1); assert.ok(!game.sees('第 1 天'));
  game.wait(0.1); assert.ok(game.sees('第 1 天'));
  assert.equal(game.opened, 1);
});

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

// 装上假的抖音接口跑一段，on 里是游戏注册的回调。
function douyin(extra, run) {
  const on = {}, canvas = { getContext: () => ({}) };
  globalThis.tt = { createCanvas: () => canvas, getSystemInfoSync: () => ({ windowWidth: 750, windowHeight: 1334 }),
    onTouchStart: f => { on.touch = f; }, onHide: f => { on.hide = f; }, onShow: f => { on.show = f; }, ...extra(on) };
  try { return run(ChefPlatform.create(ChefConfig), on); } finally { delete globalThis.tt; }
}

test('只有从推荐流直玩打开，才上报可玩；旧版抖音缺接口也不报错', () => {
  const reports = scene => {
    const sent = [];
    douyin(() => ({ getLaunchOptionsSync: () => ({ scene }), reportScene: e => sent.push(e) }), host => host.ready());
    return sent;
  };
  assert.deepEqual(reports('023041'), [{ sceneId: 7001 }]);
  assert.deepEqual(reports('021001'), []);
  douyin(() => ({}), host => host.ready());
  douyin(() => ({ getLaunchOptionsSync: () => ({ scene: '023041' }) }), host => host.ready());
});

test('退回推荐流和切到后台都暂停，两样都结束才继续', () => {
  let paused = false;
  douyin(on => ({ onFeedStatusChange: f => { on.feed = f; } }), (host, on) => {
    host.bind(() => {}, value => { paused = value; });
    const after = (event, ...args) => { on[event](...args); return paused; };
    assert.equal(after('feed', { type: 'feedEnter' }), false);
    assert.equal(after('feed', { type: 'feedExit' }), true);
    assert.equal(after('hide'), true);
    assert.equal(after('show'), true);
    assert.equal(after('feed', { type: 'feedEnter' }), false);
    assert.equal(after('hide'), true);
    assert.equal(after('show'), false);
  });
});

test('抖音端两根手指同时落下，两处都算', () => {
  const taps = [];
  const start = douyin(() => ({}), (host, on) => { host.bind((x, y) => taps.push([x, y]), () => {}); return on.touch; });
  const points = L.woks.map(wok => middle(wok.tap));
  start({ changedTouches: points.map(([clientX, clientY]) => ({ clientX, clientY })) });
  assert.deepEqual(taps, points);
});

test('音频模块通过平台适配层创建 WebAudio，不直接访问浏览器全局', () => {
  let created = 0, resumed = 0;
  const fakeCtx = {
    state: 'suspended',
    sampleRate: 8000,
    destination: {},
    createGain: () => ({ gain: { value: 0 }, connect() {} }),
    createBuffer: () => ({ getChannelData: () => new Float32Array(16) }),
    resume: () => { resumed++; return Promise.resolve(); }
  };
  const audio = ChefAudio.create({ native: false, createAudioContext: () => { created++; return fakeCtx; } }, false);
  audio.unlock();
  assert.equal(created, 1);
  assert.equal(resumed, 1);
});
