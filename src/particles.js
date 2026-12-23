'use strict';
var ChefParticles = (function () {
  const TAU = 2 * Math.PI;
  function create(p, art) {
    const { c, at, oval, box, shade, glow, path, line, text } = p;
    let items = [];
    function emit(type, x, y, life, props) {
      if (items.length >= 110) items.shift();
      items.push(Object.assign({ type, x, y, life, age: 0 }, props));
    }
    function coin(x, y, r) {
      oval(x, y + 2, r, r, '#b25319'); oval(x, y, r, r, '#ffca28', '#fff3a8', 2);
      oval(x, y, r * 0.69, r * 0.69, '#f2a317', '#cc6e17', 1.4);
      line(x, y - r * 0.38, x, y + r * 0.38, '#fff2a2', 3);
    }
    function fire(x, y, t, level, hot) {
      const h = (hot ? 73 : 31) + (level - 1) * 7;
      glow(x, y - 13, 145, hot ? 'rgba(255,126,21,.8)' : 'rgba(255,101,22,.45)');
      for (let i = -5; i <= 5; i++) {
        const u = x + i * 20, v = y - 0.92 * i * i, len = h * (0.85 + 0.23 * Math.sin(t * 13 + i * 9));
        const tip = u + Math.sin(t * 9 + i) * 12;
        path([u - 16, v, [u - 22, v - 16, tip, v - len], [u + 3, v - len / 3, u + 23, v - 13, u + 13, v], [u, v + 13, u - 16, v]],
          shade(v - len, len, ['#fa4c12', '#ffad15', '#fff7a0']));
      }
    }
    function steam(x, y, t, burnt, active) {
      const n = burnt ? 9 : active ? 7 : 3;
      for (let i = 0; i < n; i++) {
        const f = (t * (active ? 0.79 : 0.49) + i / n) % 1;
        const dx = Math.sin(i * 7 + f * 5) * 16 + 38 * Math.sin(i * 23);
        const r = 6 + f * (burnt ? 25 : 14);
        c.save(); c.globalAlpha *= Math.sin(f * Math.PI) * (burnt ? 0.64 : active ? 0.32 : 0.19);
        oval(x + dx, y - f * 108, r, r * 1.65, burnt ? '#241f24' : '#fff3d5'); c.restore();
      }
    }
    function pulse(x, y, w, h, t, round) {
      c.save(); c.globalAlpha *= 0.65 + 0.32 * Math.sin(t * 5);
      box(x, y, w, h, round, null, '#ffdc40', 10);
      box(x, y, w, h, round, null, '#fffbb4', 4); c.restore();
    }
    function deliver(x, dest, dish, pay, combo, level) {
      emit('dish', x, 824, 0.43, { dest, dish });
      emit('caption', x, 757, 0.94, { label: (combo ? '完美  ×' + combo : '出餐') + '  +' + pay });
      for (let i = 0; i < 4 + level * 2; i++) {
        emit('coin', dest, 356, 0.98 + i * 0.038, { delay: 0.29 + i * 0.038, spread: (Math.random() - 0.5) * 240 });
      }
      if (!combo) return;
      for (let i = 0; i < 23; i++) {
        const a = Math.random() * TAU;
        emit('oil', x + 68 * Math.cos(a), 861, 0.35 + Math.random() * 0.43,
          { vx: 124 * Math.cos(a), vy: 140 + Math.random() * 200, size: 3 + Math.random() * 8 });
      }
      emit('burst', x, 859, 0.38, {});
    }
    function speech(angry) {
      items = items.filter(f => f.type !== 'bubble');
      emit('bubble', 0, 0, 1.18, { angry });
    }
    function update(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        items[i].age += dt;
        if (items[i].age >= items[i].life) items.splice(i, 1);
      }
    }
    function render() {
      for (const f of items) {
        const q = f.age / f.life, x = f.x, y = f.y;
        c.save(); c.globalAlpha *= Math.min(1, (1 - q) * 4);
        switch (f.type) {
          case 'burst':
            glow(x, y - 56, 170, 'rgba(255,199,37,.75)');
            for (let i = -3; i <= 3; i++) {
              const u = x + i * 33;
              path([u - 27, y, [u, y - 75, u + i * 13, y - 214 * Math.sin(q * Math.PI)], [u + 44, y - 27, u + 21, y]],
                shade(y - 180, 180, ['#ff6123', '#ffcd28', '#fff2a6']));
            }
            break;
          case 'oil': {
            const dx = x + f.vx * q, dy = y - q * f.vy + 176 * q * q;
            oval(dx, dy, f.size * 0.62, f.size, '#ffa718', '#ffef78', 2); oval(dx - 2, dy - 2, 2, 3, '#fffed6'); break;
          }
          case 'dish': {
            const size = 175 - q * 69, u = x + (f.dest - x) * q, v = y - q * 508 - Math.sin(q * Math.PI) * 99;
            glow(u, v, size * 0.71, '#ffdc56'); art.draw(f.dish, u, v, size, size); break;
          }
          case 'coin': {
            if (f.age < f.delay) break;
            const v = (f.age - f.delay) / (f.life - f.delay);
            coin(x + (64 - x) * v + f.spread * Math.sin(v * Math.PI), y + (183 - y) * v - 87 * Math.sin(Math.PI * v), 11); break;
          }
          case 'caption':
            box(x - 106, y - 21 - 77 * q, 212, 45, 23, '#642916', '#ffe378', 3);
            text(f.label, x, y + 2 - 77 * q, 25, '#fff6a5', 195); break;
          case 'bubble': {
            const n = Math.min(1, 0.7 + 3 * q);
            at(145, 562 - 15 * q, -0.1, n, n, () => {
              const color = f.angry ? '#a62422' : '#933511';
              box(-112, -36, 222, 70, 31, '#fff5d6', color, 5);
              path([80, 22, [125, 54], [98, 13]], '#fff5d6');
              text(f.angry ? '哇叽哇叽汪！' : '哇叽！', 3, 1, 33, color, 198);
            }); break;
          }
        }
        c.restore();
      }
    }
    return { coin, fire, steam, pulse, deliver, speech, update, render, clear() { items = []; } };
  }
  return { create };
}());
if (typeof module !== 'undefined') module.exports = ChefParticles;
