'use strict';
var ChefPlatform = (function () {
  function create(cfg, webCanvas) {
    const native = !webCanvas && typeof tt !== 'undefined' && typeof tt.createCanvas === 'function';
    const canvas = native ? tt.createCanvas() : webCanvas;
    const W = cfg.width, H = cfg.height, safe = cfg.safe;
    const info = native ? tt.getSystemInfoSync() : {};
    const width = native ? info.windowWidth || info.screenWidth || W : W;
    const height = native ? info.windowHeight || info.screenHeight || H : H;
    const area = info.safeArea || {};
    const left = Math.max(0, area.left || 0), top = Math.max(0, area.top || 0);
    const right = Math.min(width, area.right || width), bottom = Math.min(height, area.bottom || height);
    const scale = Math.min((right - left) / W, height / H, (bottom - top) / (H - safe.top - safe.bottom),
      bottom / (H - safe.bottom), (height - top) / (H - safe.top));
    const x = left + (right - left - W * scale) / 2;
    const y = Math.max(0, top - safe.top * scale, Math.min((height - H * scale) / 2, bottom - (H - safe.bottom) * scale));
    const dpr = native ? Math.min(3, info.pixelRatio || 1) : Math.min(2, Math.max(1, (window.devicePixelRatio || 1) * canvas.clientWidth / W));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    function begin() {
      ctx.save();
      ctx.fillStyle = '#102428';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(x * dpr, y * dpr);
      ctx.scale(scale * dpr, scale * dpr);
    }
    function offscreen(w, h) {
      const layer = native ? tt.createCanvas() : document.createElement('canvas');
      layer.width = w;
      layer.height = h;
      return layer;
    }
    function bind(tap, pause) {
      function dispatch(px, py) {
        const u = (px - x) / scale, v = (py - y) / scale;
        if (u >= 0 && u < W && v >= 0 && v < H) tap(u, v);
      }
      if (native) {
        tt.onTouchStart(e => {
          // 两根手指同时落下时在同一个事件里，逐个处理。
          const list = e.changedTouches && e.changedTouches.length ? e.changedTouches : [e.touches[0]];
          for (const t of list) if (t) dispatch(t.clientX == null ? t.pageX : t.clientX, t.clientY == null ? t.pageY : t.clientY);
        });
        // 切到后台、从直玩退回推荐流，任何一种都暂停，两种都结束才继续。
        let hidden = false, away = false;
        tt.onHide(() => { hidden = true; pause(true); });
        tt.onShow(() => { hidden = false; pause(away); });
        if (typeof tt.onFeedStatusChange === 'function') {
          tt.onFeedStatusChange(({ type }) => { away = type === 'feedExit'; pause(hidden || away); });
        }
      } else {
        function point(e) {
          if (e.button != null && e.button !== 0) return;
          e.preventDefault();
          const r = canvas.getBoundingClientRect();
          for (const t of e.changedTouches || [e]) dispatch((t.clientX - r.left) * W / r.width, (t.clientY - r.top) * H / r.height);
        }
        if (window.PointerEvent) canvas.addEventListener('pointerdown', point);
        else {
          canvas.addEventListener('touchstart', point, { passive: false });
          canvas.addEventListener('mousedown', point);
        }
        document.addEventListener('visibilitychange', () => pause(document.hidden));
        pause(document.hidden);
      }
    }
    // 推荐流直玩（场景值后四位 3041）要在首屏可玩后上报，否则抖音不展示游戏。
    function ready() {
      if (!native) return;
      try {
        if (String(tt.getLaunchOptionsSync().scene).slice(-4) === '3041') tt.reportScene({ sceneId: 7001 });
      } catch (_) { /* 旧版抖音没有这两个接口，照常开门 */ }
    }
    function load() {
      try {
        const value = native ? tt.getStorageSync(cfg.saveKey) : window.localStorage.getItem(cfg.saveKey);
        return typeof value === 'string' ? JSON.parse(value) : value;
      } catch (_) { return null; }
    }
    function save(data) {
      try {
        const value = JSON.stringify(data);
        if (native) tt.setStorageSync(cfg.saveKey, value);
        else window.localStorage.setItem(cfg.saveKey, value);
        return true;
      } catch (_) { return false; }
    }
    function createAudioContext() {
      if (native) return null;
      const WebAudio = window.AudioContext || window.webkitAudioContext;
      return WebAudio ? new WebAudio() : null;
    }
    return {
      ctx, native, begin, bind, ready, save, load, offscreen, createAudioContext, safeArea: { left, top, right, bottom, scale, x, y, dpr },
      createImage: () => native ? tt.createImage() : new Image(),
      frame: callback => requestAnimationFrame(callback), now: () => Date.now() / 1000
    };
  }
  return { create };
}());
if (typeof module !== 'undefined') module.exports = ChefPlatform;
