'use strict';
var ChefGame = (function () {
  function start(Platform, cfg, Core, Assets, Audio, Particles, canvas, report) {
    const host = Platform.create(cfg, canvas), art = Assets.create(host, cfg, report);
    const p = Assets.pen(host.ctx), fx = Particles.create(p, art);
    const { c, at, oval, box, path, line, arc, text, shade, glow } = p;
    const W = cfg.width, H = cfg.height, PI = Math.PI, TAU = PI * 2;
    const center = (W - cfg.safe.right) / 2 + 10;
    const slots = [center, center - 207, center + 207], cards = [slots[1], slots[0], slots[2]];
    const pans = [center - 153, center + 153];
    const ivory = '#fff2ce', gold = '#ffd365', dark = '#46251c', red = '#a23320';
    const rowY = [566, 695, 824];
    const buttons = { sound: [410, 110, 72, 100], retry: [482, 110, 74, 100],
      shop: [78, 810, 504, 100], play: [78, 939, 504, 98], back: [78, 1053, 504, 72] };
    const inside = (x, y, rect) => x >= rect[0] && y >= rect[1] && x <= rect[0] + rect[2] && y <= rect[1] + rect[3];
    const { heating, golden } = Core;
    function profile(data) {
      return Object.assign(Core.profile(cfg, data), { muted: !!data && data.muted === true });
    }
    let account = profile(host.load()), core = Core.create(cfg, account);
    const audio = Audio.create(host.native, account.muted);
    // s 是规则层的状态，画面只读；ui 是提示、表情和升级面板等只属于画面的状态。
    let s, ui, paused = false, clock = 0, last = host.now();
    function save() { return host.save(account); }
    function enterDay() {
      s = core.state;
      ui = { mood: '', moodEnd: 0, message: '', until: 0, shake: -1, lock: 0, shop: false, shopTip: '', shopUntil: 0 };
      fx.clear(); last = host.now();
    }
    function openDay() { core.openDay(); enterDay(); }
    function sprite(id) { return 'dish_' + cfg.dishes[id].id; }
    function tell(label, shake) { ui.message = label; ui.until = clock + 0.84; ui.shake = shake; }
    function shopTell(label) { ui.shopTip = label; ui.shopUntil = clock + 1.18; }
    function mood(name) {
      ui.mood = name; ui.moodEnd = clock + 1.16; fx.speech(name === 'angry'); audio.play(name);
    }
    const refused = {
      locked() { tell('第 2 天解锁火焰拉面'); },
      full() { tell('锅满啦！', -1); },
      cooking() { tell('这份已经下锅啦'); },
      unwanted() { tell('看看客人想吃什么'); },
      raw(e) { tell('还没熟，等指针进金色区', e.wok); },
      coins(e) { shopTell('还差 ' + e.short + ' 金币'); }
    };
    // 规则层只说发生了什么，声音、特效、提示和存档都在这里接。
    const react = {
      refused(e) { refused[e.why](e); },
      started() { ui.until = 0; audio.play('sizzle'); },
      cleared() { tell('清锅完成'); },
      served(e) {
        save();
        if (e.perfect) { audio.play('perfect'); mood('happy'); }
        fx.deliver(pans[e.wok], slots[e.seat], sprite(e.dish), e.pay, e.combo, account.levels[1]);
        audio.play('coins'); ui.until = 0;
      },
      burnt() { audio.play('burn'); mood('angry'); tell('糊锅啦！点一下清锅'); },
      left() { mood('angry'); tell('客人等急了，差评 +1'); },
      closed() { ui.lock = clock + cfg.resultLock; ui.until = 0; fx.clear(); save(); },
      upgraded(e) { save(); shopTell(cfg.upgrades[e.item].name + '升至 ' + e.level + ' 级'); audio.play('coins'); }
    };
    function play(events) { for (const e of events) react[e.type](e); }
    function advance() {
      const now = host.now(), elapsed = Math.max(0, now - last); last = now;
      clock += elapsed; fx.update(elapsed); play(core.advance(elapsed));
    }
    function tap(x, y) {
      if (paused) return;
      audio.unlock();
      const before = s.phase; advance();
      if (before !== s.phase) return;
      if (inside(x, y, buttons.sound)) {
        account.muted = !account.muted; audio.mute(account.muted); save(); return;
      }
      if (s.phase === 'result') {
        // 结算按钮与铁锅、菜品热区重叠，打烊瞬间的连点不算点按钮。
        if (clock < ui.lock) return;
        if (!ui.shop && inside(x, y, buttons.shop)) { ui.shop = true; return; }
        if (inside(x, y, buttons.play)) { openDay(); return; }
        if (ui.shop) {
          if (inside(x, y, buttons.back)) { ui.shop = false; return; }
          rowY.forEach((v, i) => { if (inside(x, y, [65, v - 55, 530, 110])) play(core.buy(i)); });
        }
        return;
      }
      if (inside(x, y, buttons.retry)) { openDay(); return; }
      for (const g of s.queue) {
        if (inside(x, y, [slots[g.seat] - 96, 222, 192, 112])) { play(core.order(g.dish)); return; }
      }
      for (let i = 0; i < cards.length; i++) {
        if (inside(x, y, [cards[i] - 98, 987, 196, 211])) { play(core.order(i)); return; }
      }
      for (let k = 0; k < pans.length; k++) {
        if (inside(x, y, [pans[k] - 152, 708, 304, 225])) { play(core.serve(k)); return; }
      }
    }
    function scene() {
      art.draw('bg_kitchen', W / 2, H / 2, W, H);
      const level = account.levels[2];
      for (const x of [33, 707]) {
        glow(x, 185, 136 + 42 * level, 'rgba(255,165,45,' + (0.12 + level * 0.082) + ')');
        for (let k = 1; k < level; k++) {
          const u = x < 100 ? x + 40 * k : x - 40 * k, v = 60 - 23 * Math.sin(k * 0.8);
          line(u, 0, u, v, '#5f3626', 3); glow(u, v, 50, '#ffa819'); oval(u, v, 8, 12, '#ffef94');
        }
      }
      box(221, 13, 308, 73, 18, '#461c18', '#c97a32', 4);
      box(228, 20, 294, 59, 12, shade(20, 59, ['#c74b27', '#801c1b']), '#ffcb67', 2);
      for (const x of [247, 503]) { oval(x, 48, 5, 5, '#ffdb86'); line(x, 36, x, 60, '#ffdb86', 2); }
      text('爆 火 铁 锅 馆', 375, 51, 34, '#ffebae', 218);
    }
    function heart(x, y, lost) {
      path([x, y + 13, [x - 26, y - 5, x - 9, y - 20, x, y - 10], [x + 9, y - 20, x + 26, y - 5, x, y + 13]], lost ? '#58403a' : '#ff6652', lost ? '#a3816a' : '#ffb581', 2);
    }
    function hud() {
      const y = cfg.safe.top;
      box(24, y, W - cfg.safe.capsule - 29, 100, 24, 'rgba(35,26,26,.95)', '#d89547', 3);
      box(33, 119, 113, 37, 17, '#ae3824'); text('第 ' + s.day + ' 天', 89, 139, 24, ivory, 102);
      oval(173, 137, 13, 13, null, ivory, 3); line(173, 129, 173, 138, ivory, 2); line(173, 138, 180, 141, ivory, 2);
      text(Math.ceil(s.left) + ' 秒', 230, 139, 26, s.left > 10 ? ivory : '#ff8264', 77);
      for (let i = 0; i < 3; i++) heart(303 + i * 37, 139, i >= cfg.maxBad - s.bad);
      fx.coin(58, 181, 14);
      text(s.revenue + ' / ' + s.targets[0], 150, 183, 25, gold, 138);
      box(230, 173, 172, 19, 10, '#633f2d');
      box(230, 173, 172 * Math.min(1, s.revenue / s.targets[0]), 19, 10, shade(173, 19, ['#fff18a', '#f1921a']));
      for (const x of [446, 518]) box(x - 31, 123, 62, 73, 18, '#50352b', '#956140', 2);
      path([426, 153, [434, 153], [446, 142], [446, 177], [434, 166], [426, 166]], ivory);
      if (account.muted) { line(452, 152, 465, 166, '#ff8161', 4); line(452, 166, 465, 152, '#ff8161', 4); }
      else { arc(445, 159, 12, -0.8, 0.8, ivory, 3); arc(445, 159, 21, -0.8, 0.8, ivory, 3); }
      arc(518, 160, 16, -2.53, 2.92, ivory, 4);
      path([497, 158, [501, 140], [514, 151]], ivory);
    }
    function customers() {
      for (const g of s.queue) {
        const f = g.remaining / g.duration, urgent = f < 0.25, seat = slots[g.seat];
        const x = seat + (urgent ? 4 * Math.sin(clock * 32) : 0), y = 272 + Math.sin(clock * 3 + g.dish) * 3;
        const color = urgent ? '#e94129' : f < 0.52 ? '#e69b0e' : '#208867';
        const busy = core.cookingFor(g);
        oval(x, 448, 72, 8, 'rgba(41,18,10,.35)');
        art.draw(g.kind, x, 380 + Math.sin(clock * 4 + seat) * 3, 146, 146);
        box(x - 94, y - 43, 188, 94, 28, '#6e361f');
        path([x - 15, y + 38, [x, y + 65], [x + 17, y + 38]], ivory);
        box(x - 94, y - 46, 188, 91, 27, ivory, busy ? '#f49833' : '#ffc76a', 4);
        oval(x - 47, y, 37, 37, '#f5d496');
        arc(x - 47, y, 37, -PI / 2, -PI / 2 + TAU * f, color, 6);
        art.draw(sprite(g.dish), x - 47, y - 1, 75, 75);
        text(['蛋炒饭', '锅贴', '火焰拉面'][g.dish], x + 39, y - 14, 24, dark, 88);
        text(busy ? '烹饪中' : '点我下锅', x + 39, y + 16, 20, busy ? '#a45b22' : '#b92c18', 87);
      }
    }
    function cook() {
      const busy = s.woks.some(heating);
      const state = ui.moodEnd > clock ? ui.mood : busy ? 'cooking' : 'idle';
      const phase = Math.max(0, ui.moodEnd - clock);
      const dx = state === 'angry' ? 6 * Math.sin(clock * 52) : busy ? 2 * Math.sin(clock * 20) : 0;
      const bob = state === 'happy' ? 16 * Math.abs(Math.sin(phase * 9)) : busy ? 6 * Math.abs(Math.sin(clock * 10)) : 2.6 * Math.sin(clock * 3.2);
      oval(352, 751, 123, 14, 'rgba(9,16,19,.38)');
      if (state === 'happy') glow(352, 579, 179, 'rgba(255,212,67,.67)');
      at(352 + dx, 751, state === 'happy' ? Math.sin(phase * 19) * 0.033 : 0, 1, 1 + bob / 312, () => {
        art.draw('chef_' + state, 0, -156, 312, 312, clock % 3.6 > 3.45);
      });
    }
    function gauge(x, w) {
      const start = PI * 1.135, sweep = PI * 0.73, cy = 863, r = 133;
      const angle = v => start + v * sweep;
      const low = w.rule.low, high = w.rule.high;
      arc(x, cy, r, start, angle(1), '#241c20', 32);
      arc(x, cy, r, start, angle(1), '#a83527', 22);
      arc(x, cy, r, start, angle(Math.min(low, w.progress)), '#ff8130', 21);
      arc(x, cy, r, angle(low), angle(high), '#fff5a3', 25 + 4 * Math.sin(clock * 10));
      arc(x, cy, r, angle(low), angle(high), '#ffca12', 18);
      const a = angle(w.progress), u = x + r * Math.cos(a), v = cy + r * Math.sin(a);
      if (golden(w)) glow(u, v, 53, '#fff798');
      oval(u, v, 15, 15, '#fffce6', '#632b18', 4); oval(u, v, 6, 6, '#9b2c1e');
    }
    function station(k) {
      const w = s.woks[k], burnt = w && w.burnt, active = heating(w), level = account.levels[0];
      const x = pans[k] + (clock < ui.until && (ui.shake === k || ui.shake === -1) ? Math.sin(clock * 45) * 5 : 0);
      oval(x, 890, 138, 43, '#101b22', '#715642', 5);
      oval(x, 881, 128, 37, '#332225', ['#696465', '#bd672e', '#eda34a', '#8297a2', '#ffd075'][level - 1], 4 + level);
      if (!burnt) fx.fire(x, 900, clock + k, level, !!active);
      const bounce = active ? 3 * Math.sin(clock * 13) : 0;
      at(x, 814 + bounce, 0, k ? 1 : -1, 1, () => art.draw('wok_empty', 0, 0, 310, 233));
      if (level > 1) path([x - 100, 865, [x, 931, x + 100, 865]], null, level > 3 ? '#a6b9c2' : '#e99b4e', level + 1);
      if (burnt) {
        oval(x, 817, 86, 34, '#251a1c');
        for (let j = 0; j < 7; j++) oval(x - 56 + j * 18, 807 + 8 * Math.sin(j * 8), 21, 13, '#402925');
      } else if (active) art.draw(sprite(w.dish), x, 806 + bounce * 2, 142, 142);
      fx.steam(x, 806, clock + k * 1.4, !!burnt, !!active);
      if (active) gauge(x, w);
      const ready = active && golden(w);
      const label = !w ? '空锅' : burnt ? '点我清锅' : ready ? '完美！起锅' : w.progress > w.rule.high ? '快起锅！' : '加热中';
      if (ready) fx.pulse(x - 137, 762, 274, 147, clock * 2, 70);
      const y = w ? 875 : 819;
      box(x - 77, y - 22, 154, 44, 22, ready ? '#ffdf47' : burnt ? '#ae3624' : 'rgba(26,24,26,.78)', ready ? '#fff6c4' : '#997452', 2);
      text(label, x, y + 1, 25, ready ? '#682511' : ivory, 135);
    }
    function menu() {
      let hint = '点亮起的菜品，或点客人的气泡';
      if (s.woks.some(w => w && w.burnt)) hint = '点糊锅清理，再接单';
      if (s.woks.some(heating)) hint = '指针进金色区，点铁锅起锅';
      if (s.woks.some(w => heating(w) && golden(w))) hint = '就是现在！点发光的锅';
      if (clock < ui.until) hint = ui.message;
      box(35, 933, 590, 49, 24, 'rgba(53,23,17,.93)', '#cd874f', 2);
      text(hint, center, 959, 26, '#fff0b7', 552);
      cfg.dishes.forEach((d, i) => {
        const x = cards[i], locked = s.day < d.day, needed = !locked && core.wanted(i);
        const frame = needed ? '#ffcb44' : locked ? '#705444' : '#d99a60';
        box(x - 95, 1000, 190, 200, 24, '#411e18');
        box(x - 95, 994, 190, 198, 24, shade(994, 198, locked ? ['#988572', '#574139'] : ['#fff4d1', '#ffdb90', '#d67c39']), frame, 4);
        if (needed) fx.pulse(x - 96, 992, 192, 201, clock, 25);
        c.save(); if (locked) c.globalAlpha = 0.55;
        art.draw(sprite(i), x, 1050, 133, 133); c.restore();
        text(d.name, x, 1122, 26, locked ? '#f7e5c9' : dark, 171);
        box(x - 84, 1143, 168, 40, 19, locked ? '#443834' : needed ? red : '#754224');
        if (locked) text('第 2 天解锁', x, 1164, 21, '#f4d8b5', 154);
        else {
          fx.coin(x - 55, 1162, 11);
          text(Math.round(core.recipe(i).price) + (needed ? '  ·  下锅' : ' 金币'), x + 13, 1165, 22, ivory, 116);
        }
      });
    }
    function action(rect, label, primary) {
      const [x, y, w, h] = rect;
      box(x, y + 7, w, h, 29, primary ? '#7e281c' : '#153e3c');
      box(x, y, w, h, 29, shade(y, h, primary ? ['#ff8c37', '#d83d20'] : ['#369780', '#175d58']), primary ? '#ffb95e' : '#6acbbb', 3);
      text(label, x + w / 2, y + h / 2 + 2, 34, '#fff8d7', w - 36);
    }
    function star(x, y, on) {
      const points = [];
      for (let j = 0; j < 10; j++) {
        const a = j * PI / 5 - PI / 2, r = j % 2 ? 19 : 40;
        const u = x + Math.cos(a) * r, v = y + Math.sin(a) * r;
        if (j) points.push([u, v]); else points.push(u, v);
      }
      path(points, on ? '#ffcc29' : '#dac19e', on ? '#c76b1e' : '#ad8967', 4);
    }
    function result() {
      box(0, 214, W, H - 214, 0, 'rgba(16,17,23,.67)');
      const h = ui.shop ? 895 : 829;
      box(39, 252, 582, h, 42, '#6b321f', '#e6a150', 5);
      box(49, 262, 562, h - 24, 34, shade(262, h, ['#fff2cf', '#f4ce8f']));
      text(ui.shop ? '升级灶具再战' : s.stars ? '第 ' + s.day + ' 天 · 营业达标' : '第 ' + s.day + ' 天 · 打烊了', center, 324, 43, red, 510);
      const next = s.stars ? '下一天' : '一键重开';
      if (!ui.shop) {
        for (let i = 0; i < 3; i++) star(center + (i - 1) * 104, 414 - (i % 2) * 16, i < s.stars);
        text(s.bad >= cfg.maxBad ? '累计 3 次差评' : s.stars ? '营业结束' : '营业额未达标', center, 485, 26, dark);
        text('本局营收  ' + s.revenue + ' / ' + s.targets[0], center, 549, 37, red, 495);
        const rate = s.served ? Math.round(100 * s.perfect / s.served) : 0;
        text('完美出锅率 ' + rate + '%     最高连击 ' + s.best, center, 613, 26, dark, 490);
        box(76, 659, 508, 106, 25, '#f5c477', '#e1a75e', 2);
        text('本局金币全额保留  +' + s.revenue, center, 691, 28, '#762f1b', 480);
        text('金库余额  ' + account.coins, center, 733, 24, dark, 482);
        c.save(); if (clock < ui.lock) c.globalAlpha = 0.55;
        action(buttons.shop, '升级灶具再战', true); action(buttons.play, next, false); c.restore();
      } else {
        fx.coin(194, 401, 20); text('金库  ' + account.coins, 364, 403, 32, dark, 288);
        text(clock < ui.shopUntil ? ui.shopTip : '点击升级，立即生效', center, 463, 25, red, 493);
        cfg.upgrades.forEach((u, i) => {
          const v = rowY[i], lv = account.levels[i], cost = u.costs[lv - 1], full = lv >= cfg.maxLevel;
          box(65, v - 55, 530, 110, 22, '#fff1cc', '#dca564', 3);
          text(u.name + '  ' + lv + '级', 235, v - 19, 27, dark, 311);
          text(u.note, 235, v + 21, 22, '#955225', 311);
          box(402, v - 36, 176, 72, 20, full || account.coins < cost ? '#856752' : red);
          text(full ? '已满级' : cost + ' 金币', 490, v, 25, ivory, 158);
        });
        action(buttons.play, next, true); text('返回结算', center, 1089, 27, dark);
      }
    }
    function render() {
      host.begin(); c.lineCap = 'round'; c.lineJoin = 'round';
      scene(); customers(); cook(); station(0); station(1); menu(); hud(); fx.render();
      if (s.phase === 'result') result();
      c.restore();
    }
    function frame() {
      if (!paused) { advance(); render(); }
      host.frame(frame);
    }
    enterDay();
    host.bind(tap, hidden => {
      if (hidden === paused) return;
      if (hidden) advance();
      paused = hidden; last = host.now(); audio.pause(hidden);
    });
    frame();
    return { refresh: art.refresh, reset() {
      account = profile(null); core = Core.create(cfg, account); audio.mute(false); enterDay(); return save();
    } };
  }
  return { start };
}());
if (typeof module !== 'undefined') module.exports = ChefGame;
