'use strict';
// 纯规则层：命令和时间进来，状态和事件出去。不碰画面、声音、存档和时钟，任何画面或测试都可以直接用。
// 座位 0 / 1 / 2 是中 / 左 / 右，锅 0 / 1 是左 / 右，具体坐标由画面决定。
var ChefCore = (function () {
  const SEATS = 3, WOKS = 2, TICK = 0.1;
  const heating = w => !!w && !w.burnt;
  const golden = w => w.progress >= w.rule.low && w.progress <= w.rule.high;
  // 存档可能缺失或损坏，逐项校验，不合格的回到初始值。
  function profile(cfg, data) {
    const d = data || {};
    return { day: Number.isSafeInteger(d.day) && d.day > 0 ? d.day : 1,
      coins: Number.isSafeInteger(d.coins) && d.coins >= 0 ? d.coins : 0,
      levels: cfg.upgrades.map((_, i) => {
        const n = d.levels && d.levels[i];
        return Number.isInteger(n) && n >= 1 && n <= cfg.maxLevel ? n : 1;
      }) };
  }
  // account 由外部读档并保存，这里只改其中的 day、coins、levels。
  function create(cfg, account) {
    let s, events = [];
    function emit(type, data) { events.push(Object.assign({ type }, data)); }
    function refuse(why, data) { emit('refused', Object.assign({ why }, data)); }
    // 每个命令返回它引起的事件，按发生顺序排列。
    function command(run) {
      return arg => { events = []; run(arg); return events; };
    }
    function recipe(id) { return cfg.recipe(id, account.levels); }
    function orders(id) { return s.queue.filter(g => g.dish === id).sort((a, b) => a.remaining - b.remaining); }
    function cooking(id) { return s.woks.filter(w => heating(w) && w.dish === id); }
    function wanted(id) { return orders(id).length > cooking(id).length; }
    function cookingFor(g) { return orders(g.dish).indexOf(g) < cooking(g.dish).length; }
    function openDay() {
      s = { phase: 'ready', day: account.day, left: cfg.seconds, targets: cfg.targets(account.day), revenue: 0, bad: 0,
        combo: 0, best: 0, served: 0, perfect: 0, stars: 0, queue: [], woks: Array(WOKS).fill(null),
        arrivals: 0, next: cfg.arrival };
      arrive();
    }
    function arrive() {
      let seat = 0;
      while (s.queue.some(g => g.seat === seat)) seat++;
      if (seat >= SEATS) return;
      const i = s.arrivals++, menu = cfg.dishes.map((_, id) => id).filter(id => account.day >= cfg.dishes[id].day);
      const duration = cfg.guestSeconds(account.levels[2]);
      s.queue.push({ seat, dish: menu[i % menu.length], kind: cfg.guests[i % cfg.guests.length], remaining: duration, duration });
      s.next = cfg.arrival;
    }
    function order(id) {
      if (s.phase === 'result') return;
      if (cfg.dishes[id].day > account.day) { refuse('locked', { dish: id }); return; }
      const k = s.woks.indexOf(null);
      if (k === -1) { refuse('full'); return; }
      if (!wanted(id)) { refuse(orders(id).length ? 'cooking' : 'unwanted', { dish: id }); return; }
      s.phase = 'playing';
      s.woks[k] = { dish: id, rule: recipe(id), progress: 0, burnt: false };
      emit('started', { wok: k, dish: id });
    }
    function serve(k) {
      const w = s.woks[k];
      if (!w || s.phase === 'result') return;
      if (w.burnt) { s.woks[k] = null; emit('cleared', { wok: k }); return; }
      if (w.progress < w.rule.low) { refuse('raw', { wok: k }); return; }
      const g = orders(w.dish)[0];
      s.woks[k] = null;
      if (!g) return;
      const perfect = golden(w), pay = Math.round(w.rule.price * (perfect ? cfg.perfectPay : 1));
      s.queue.splice(s.queue.indexOf(g), 1);
      s.served++; s.revenue += pay; account.coins += pay;
      s.combo = perfect ? s.combo + 1 : 0; s.best = Math.max(s.best, s.combo);
      if (perfect) s.perfect++;
      if (!s.queue.length) s.next = Math.min(0.48, s.next);
      emit('served', { wok: k, seat: g.seat, dish: w.dish, pay, perfect, combo: s.combo });
    }
    function closeDay() {
      s.phase = 'result';
      s.stars = s.bad >= cfg.maxBad ? 0 : s.targets.filter(t => s.revenue >= t).length;
      // 过关当场进入下一天，在结算页退出也不会退回当天；本局画面仍用 s.day。
      if (s.stars) account.day++;
      emit('closed', { stars: s.stars });
    }
    function buy(i) {
      const level = account.levels[i], cost = cfg.upgrades[i].costs[level - 1];
      if (cost == null) return;
      if (account.coins < cost) { refuse('coins', { short: cost - account.coins }); return; }
      account.coins -= cost; account.levels[i]++;
      emit('upgraded', { item: i, level: level + 1 });
    }
    function step(dt) {
      const delta = Math.min(s.left, dt);
      s.left = Math.max(0, s.left - delta);
      s.woks.forEach((w, k) => {
        if (!heating(w)) return;
        w.progress = Math.min(1, w.progress + delta / w.rule.seconds);
        if (w.progress >= 1) { w.burnt = true; s.combo = 0; emit('burnt', { wok: k }); }
      });
      for (let i = s.queue.length - 1; i >= 0; i--) {
        const g = s.queue[i]; g.remaining -= delta;
        if (g.remaining > 0) continue;
        s.queue.splice(i, 1); s.bad++; s.combo = 0; emit('left', { seat: g.seat });
        // 同菜优先留给仍在等的客人，仅撤掉已无人认领的那份。
        const active = cooking(g.dish).sort((a, b) => a.progress - b.progress);
        if (active.length > orders(g.dish).length) s.woks[s.woks.indexOf(active[0])] = null;
        if (s.bad >= cfg.maxBad) { closeDay(); return; }
      }
      if (s.left <= 0) { closeDay(); return; }
      s.next -= delta;
      if (s.next <= 0 && s.queue.length < SEATS) arrive();
    }
    function advance(seconds) {
      let dt = Math.min(cfg.seconds + 1, seconds);
      while (dt > 0 && s.phase === 'playing') {
        const tick = Math.min(TICK, dt); step(tick); dt -= tick;
      }
    }
    openDay();
    return { get state() { return s; }, openDay, order: command(order), serve: command(serve), buy: command(buy),
      advance: command(advance), recipe, wanted, cookingFor };
  }
  return { create, profile, heating, golden };
}());
if (typeof module !== 'undefined') module.exports = ChefCore;
