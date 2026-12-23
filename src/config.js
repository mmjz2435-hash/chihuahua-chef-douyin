'use strict';
var ChefConfig = (function () {
  // 加一道菜只需在这里加一行，再放一张 assets/img/dish_<id>.png；short 是客人气泡和窄卡片里的短名。
  const dishes = [
    { id: 'fried_rice', name: '猛火蛋炒饭', short: '蛋炒饭', day: 1, seconds: 3.6, gold: [0.58, 0.85], price: 25 },
    { id: 'gyoza', name: '爆汁锅贴', short: '锅贴', day: 1, seconds: 4.6, gold: [0.60, 0.86], price: 38 },
    { id: 'flame_ramen', name: '招牌火焰拉面', short: '火焰拉面', day: 2, seconds: 5.6, gold: [0.62, 0.86], price: 55 }
  ];
  const upgrades = [
    { name: '猛火铁锅', note: '烹饪速度 +12%', costs: [40, 80, 140, 220] },
    { name: '招牌摆盘', note: '菜品售价 +20%', costs: [50, 100, 170, 260] },
    { name: '暖光小馆装潢', note: '耐心 +15% · 金区 +3%', costs: [60, 110, 180, 280] }
  ];
  const images = {
    bg_kitchen: 'bg_kitchen.png', chef_idle: 'chef_idle.png', chef_cooking: 'chef_cooking.png',
    chef_happy: 'chef_happy.png', chef_angry: 'chef_angry.png', wok_empty: 'wok_empty.png',
    guest_cat: 'guest_cat.png', guest_shiba: 'guest_shiba.png', guest_panda: 'guest_panda.png'
  };
  dishes.forEach(d => { images['dish_' + d.id] = 'dish_' + d.id + '.png'; });
  const patience = 14;
  function targets(day) {
    const base = 220 + (day - 1) * 95;
    return [base, base + 100, base + 200];
  }
  function recipe(index, levels) {
    const d = dishes[index], extra = (levels[2] - 1) * 0.015;
    return {
      seconds: d.seconds / (1 + (levels[0] - 1) * 0.12),
      price: d.price * (1 + (levels[1] - 1) * 0.20),
      low: d.gold[0] - extra, high: d.gold[1] + extra
    };
  }
  return {
    width: 750, height: 1334, safe: { top: 110, capsule: 190, right: 110, bottom: 120 },
    seconds: 60, maxBad: 3, maxLevel: 5, perfectPay: 1.5, patience, arrival: 3.9, resultLock: 0.6, turnLock: 0.4, artWait: 1.5,
    guests: ['guest_cat', 'guest_shiba', 'guest_panda'], dishes, upgrades, images, targets, recipe,
    guestSeconds: level => patience * (1 + (level - 1) * 0.15), saveKey: 'chihuahua-chef-v1'
  };
}());
if (typeof module !== 'undefined') module.exports = ChefConfig;
