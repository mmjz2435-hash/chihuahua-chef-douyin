'use strict';
// 布局表：能点的东西画在哪、点哪里算数，都从这里取，改位置只改这一处。
// 坐标以 750 × 1334 画布为准；box 是画出来的框，tap 是点击区，都写成 [x, y, 宽, 高]。
var ChefLayout = (function () {
  const grow = (r, dx, dy) => [r[0] - dx, r[1] - dy, r[2] + dx * 2, r[3] + dy * 2];
  const inside = (r, x, y) => x >= r[0] && y >= r[1] && x <= r[0] + r[2] && y <= r[1] + r[3];
  function create(cfg) {
    const center = (cfg.width - cfg.safe.right) / 2 + 10;
    const button = box => ({ box, tap: box });
    // 菜品卡平分同一行，加菜时自动变窄。
    const pitch = 621 / cfg.dishes.length;
    const icon = x => { const box = [x, 123, 62, 73]; return { box, tap: grow(box, 5, 13) }; };
    return {
      center,
      // 座位 0 / 1 / 2 是中 / 左 / 右，锅 0 / 1 是左 / 右，和规则层的编号一致。
      seats: [0, -207, 207].map(dx => ({ x: center + dx, tap: [center + dx - 96, 222, 192, 118] })),
      woks: [-153, 153].map(dx => ({ x: center + dx, tap: [center + dx - 152, 708, 304, 225] })),
      cards: cfg.dishes.map((_, i) => {
        const x = center + pitch * (i - (cfg.dishes.length - 1) / 2), box = [x - pitch / 2 + 8.5, 994, pitch - 17, 198];
        return { x, box, tap: grow(box, 3, 6) };
      }),
      hud: { sound: icon(415), retry: icon(487) },
      result: { upgrade: button([78, 810, 504, 100]), play: button([78, 939, 504, 98]) },
      shop: { rows: [566, 695, 824].map(y => Object.assign({ y }, button([65, y - 55, 530, 110]))),
        play: button([78, 939, 504, 98]), back: button([78, 1053, 504, 72]) }
    };
  }
  return { create, inside };
}());
if (typeof module !== 'undefined') module.exports = ChefLayout;
