// 规则层测试，只用 Node 自带的测试工具：node --test scripts/core.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ChefConfig from '../src/config.js';
import ChefCore from '../src/core.js';

const TICK = 1 / 16;
const fresh = (over = {}) => ({ day: 1, coins: 0, levels: [1, 1, 1], ...over });
function start(over, cfg = ChefConfig) {
  const account = fresh(over);
  return { account, core: ChefCore.create(cfg, account) };
}
const types = events => events.map(e => e.type);
// 推进到第 k 口锅的火候达到 progress。
function heat(core, k, progress) {
  const w = core.state.woks[k];
  return core.advance((progress - w.progress) * w.rule.seconds + 1e-6);
}

test('开局有一位客人，第一单下锅前不计时', () => {
  const { core } = start();
  assert.equal(core.state.phase, 'ready');
  assert.equal(core.state.queue.length, 1);
  assert.deepEqual(core.advance(30), []);
  assert.equal(core.state.left, ChefConfig.seconds);
  assert.deepEqual(types(core.order(0)), ['started']);
  core.advance(1);
  assert.ok(Math.abs(core.state.left - (ChefConfig.seconds - 1)) < 1e-9);
});

test('金区起锅得 1.5 倍并连击，过金区按原价并断连击', () => {
  const { core, account } = start();
  core.order(0); heat(core, 0, 0.7);
  const [perfect] = core.serve(0);
  assert.deepEqual(perfect, { type: 'served', wok: 0, seat: 0, dish: 0, pay: 38, perfect: true, combo: 1 });
  assert.equal(account.coins, 38);
  while (!core.state.queue.length) core.advance(TICK);
  const id = core.state.queue[0].dish;
  core.order(id); heat(core, 0, 0.95);
  const [plain] = core.serve(0);
  assert.equal(plain.pay, ChefConfig.dishes[id].price);
  assert.equal(plain.perfect, false);
  assert.equal(core.state.combo, 0);
  assert.equal(core.state.best, 1);
});

test('不能执行的命令说明原因，且不改状态', () => {
  const { core } = start();
  const refuse = (events, why) => assert.deepEqual(events.map(e => [e.type, e.why]), [['refused', why]]);
  refuse(core.order(2), 'locked');
  refuse(core.order(1), 'unwanted');
  assert.equal(core.state.phase, 'ready');
  core.order(0);
  refuse(core.order(0), 'cooking');
  refuse(core.serve(0), 'raw');
  assert.ok(core.state.woks[0]);
  core.advance(ChefConfig.arrival + 0.1);
  core.serve(0);
  core.advance(ChefConfig.arrival + 0.1);
  for (const g of core.state.queue) core.order(g.dish);
  assert.ok(!core.state.woks.includes(null));
  refuse(core.order(0), 'full');
});

test('糊锅要先清理才能再用', () => {
  const { core } = start();
  core.order(0);
  assert.deepEqual(types(heat(core, 0, 1)), ['burnt']);
  assert.deepEqual(types(core.serve(0)), ['cleared']);
  assert.equal(core.state.woks[0], null);
  assert.equal(core.state.served, 0);
});

test('客人等急离开记一次差评，锅里无人认领的那份撤掉', () => {
  // 只上一种菜、火很慢，让客人走时菜还在锅里。
  const slow = { ...ChefConfig, arrival: 99, recipe: () => ({ seconds: 99, price: 10, low: 0.5, high: 0.8 }) };
  const { core } = start({}, slow);
  core.order(0);
  assert.deepEqual(core.advance(ChefConfig.guestSeconds(1) + 0.1), [{ type: 'left', seat: 0 }]);
  assert.equal(core.state.bad, 1);
  assert.deepEqual(core.state.woks, [null, null]);
});

test('差评满 3 次立即打烊，不算过关', () => {
  const { core, account } = start();
  core.order(0);
  const events = core.advance(ChefConfig.seconds);
  assert.equal(types(events).filter(t => t === 'left').length, ChefConfig.maxBad);
  assert.deepEqual(events.at(-1), { type: 'closed', stars: 0 });
  assert.ok(core.state.left > 0);
  assert.equal(account.day, 1);
});

test('打烊后下锅和起锅无效，重新开店才继续', () => {
  const { core } = start();
  core.order(0); core.advance(ChefConfig.seconds);
  const closed = JSON.stringify(core.state);
  for (const id of [0, 1]) { assert.deepEqual(core.order(id), []); assert.deepEqual(core.serve(id), []); }
  assert.equal(JSON.stringify(core.state), closed);
  core.openDay();
  assert.equal(core.state.phase, 'ready');
});

test('客人只点已解锁的菜，与菜单顺序无关', () => {
  const dishes = ChefConfig.dishes.map((d, i) => ({ ...d, day: [3, 1, 2][i] }));
  for (const [day, menu] of [[1, [1]], [2, [1, 2]], [3, [0, 1, 2]]]) {
    const { core } = start({ day }, { ...ChefConfig, dishes });
    const seen = new Set();
    core.order(core.state.queue[0].dish);
    while (core.state.phase === 'playing') { for (const g of core.state.queue) seen.add(g.dish); core.advance(TICK); }
    assert.deepEqual([...seen].sort(), menu);
  }
});

test('升级扣金币，金币不够或已满级时不变', () => {
  const { core, account } = start({ coins: 45, levels: [1, 1, 5] });
  assert.deepEqual(core.buy(1), [{ type: 'refused', why: 'coins', short: 5 }]);
  assert.deepEqual(core.buy(0), [{ type: 'upgraded', item: 0, level: 2 }]);
  assert.deepEqual(core.buy(2), []);
  assert.deepEqual(account, { day: 1, coins: 5, levels: [2, 1, 5] });
});

test('缺失或损坏的存档逐项回到初始值', () => {
  assert.deepEqual(ChefCore.profile(ChefConfig, null), fresh());
  assert.deepEqual(ChefCore.profile(ChefConfig, { day: -2, coins: 1.5, levels: [9, 'x'] }), fresh());
  assert.deepEqual(ChefCore.profile(ChefConfig, { day: 4, coins: 70, levels: [2, 0, 5] }), fresh({ day: 4, coins: 70, levels: [2, 1, 5] }));
});

// 固定打法的玩家：两次点击至少隔 rest 个时间步，每 4 份有 1 份起锅偏晚。
function playDay(core, rest) {
  let wait = rest;
  core.order(0);
  for (;;) {
    core.advance(TICK);
    const s = core.state;
    if (s.phase === 'result') return s;
    if (--wait > 0) continue;
    const late = s.served % 4 === 3;
    const k = s.woks.findIndex(w => w && (w.burnt || w.progress >= (late ? w.rule.high : w.rule.low) + 0.01));
    const g = s.woks.includes(null) && [...s.queue].sort((a, b) => a.remaining - b.remaining).find(q => core.wanted(q.dish));
    if (k >= 0) core.serve(k); else if (g) core.order(g.dish); else continue;
    wait = rest;
  }
}
// 连玩若干天，每天打烊后三项升级各试买一次。
function career(core, account, rest, days) {
  const rows = [];
  for (let i = 0; i < days; i++) {
    const s = playDay(core, rest);
    for (const item of [0, 1, 2]) core.buy(item);
    rows.push([s.day, s.revenue, s.served, s.perfect, s.best, s.bad, s.stars, account.coins, account.levels.join('')].join(' '));
    core.openDay();
  }
  return rows;
}

// 由拆分前的 src/game.js（6a520c9）录下，证明拆分没有改动玩法。
// 以后有意改规则或数值时，用失败信息里的新结果替换，差异就是难度的变化。
// 每行：天数 营收 出餐 完美 最高连击 差评 星级 余额 升级
const GOLDEN = {
  快手: [5, [
    '1 817 19 15 3 0 3 667 222',
    '2 1232 19 15 3 0 3 1609 333',
    '3 1498 20 15 3 0 3 2617 444',
    '4 1897 22 17 3 0 3 3754 555',
    '5 2245 23 18 3 0 3 5999 555',
    '6 2245 23 18 3 0 3 8244 555'
  ]],
  慢手: [24, [
    '1 646 15 12 3 0 3 496 222',
    '2 934 15 9 3 0 3 1140 333',
    '3 794 10 7 3 2 3 1444 444',
    '4 606 7 6 3 3 0 1290 555',
    '4 1457 15 11 3 0 3 2747 555',
    '5 1457 15 11 3 0 3 4204 555'
  ]]
};
for (const [name, [rest, rows]] of Object.entries(GOLDEN)) {
  test(`${name}连玩 ${rows.length} 天，结果和拆分前一致`, () => {
    const { core, account } = start();
    assert.deepEqual(career(core, account, rest, rows.length), rows);
  });
}

test('不依赖浏览器、抖音和 Node 的任何接口', () => {
  const bare = vm.createContext({});
  for (const name of ['config', 'core']) vm.runInContext(readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8'), bare);
  const account = fresh(), [rest, rows] = GOLDEN.快手;
  assert.deepEqual(career(bare.ChefCore.create(bare.ChefConfig, account), account, rest, rows.length), rows);
});
