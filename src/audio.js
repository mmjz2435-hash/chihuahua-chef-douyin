'use strict';
var ChefAudio = (function () {
  function create(hostOrNative, initialMute) {
    const native = typeof hostOrNative === 'boolean' ? hostOrNative : !!(hostOrNative && hostOrNative.native);
    const createContext = hostOrNative && typeof hostOrNative === 'object' && typeof hostOrNative.createAudioContext === 'function'
      ? () => hostOrNative.createAudioContext() : null;
    let ctx, gain, noise, muted = initialMute, hidden = false;
    // 原生音频仅在有本地音源且已触控后实例化，首版不请求空路径。
    const clips = {};
    let unlocked = false;
    function unlock() {
      unlocked = true;
      if (native || hidden || muted) return;
      try {
        if (!ctx) {
          ctx = createContext && createContext();
          if (!ctx) return;
          gain = ctx.createGain(); gain.gain.value = 0.48; gain.connect(ctx.destination);
          noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
          const data = noise.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (0.45 + 0.55 * Math.random());
        }
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      } catch (_) { ctx = null; }
    }
    function output() {
      const quiet = hidden || muted;
      if (gain) gain.gain.value = quiet ? 0 : 0.48;
      try {
        if (native && quiet) Object.keys(clips).forEach(key => clips[key].stop());
        if (ctx && hidden) ctx.suspend().catch(() => {});
        else if (unlocked && !quiet) unlock();
      } catch (_) { /* 音频不可用时不打断营业 */ }
    }
    function note(type, hz, end, delay, length, volume) {
      const t = ctx.currentTime + delay, envelope = ctx.createGain();
      const hiss = type === 'noise';
      const src = hiss ? ctx.createBufferSource() : ctx.createOscillator();
      if (hiss) {
        src.buffer = noise;
        const filter = ctx.createBiquadFilter(); filter.type = 'bandpass';
        filter.frequency.setValueAtTime(hz, t); filter.frequency.exponentialRampToValueAtTime(end, t + length);
        src.connect(filter); filter.connect(envelope);
      } else {
        src.type = type; src.frequency.setValueAtTime(hz, t); src.frequency.exponentialRampToValueAtTime(end, t + length);
        src.connect(envelope);
      }
      envelope.gain.setValueAtTime(0.0001, t); envelope.gain.linearRampToValueAtTime(volume, t + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, t + length);
      envelope.connect(gain); src.start(t); src.stop(t + length + 0.02);
    }
    function play(name, localSource) {
      if (hidden || muted || !unlocked) return;
      try {
        if (native) {
          if (!localSource || typeof tt.createInnerAudioContext !== 'function') return;
          if (!clips[name]) {
            const clip = tt.createInnerAudioContext(); clip.src = localSource; clips[name] = clip;
          }
          clips[name].play(); return;
        }
        if (!ctx) return;
        switch (name) {
          case 'sizzle':
            for (let i = 0; i < 6; i++) note('noise', 5300 + i * 200, 1800, i * 0.085, 0.36, 0.27);
            note('triangle', 290, 85, 0, 0.12, 0.24); break;
          case 'perfect':
            note('noise', 350, 5100, 0, 0.3, 0.7);
            [659, 988, 1318].forEach((f, i) => note('sine', f, f * 1.003, 0.06 * i, 0.42, 0.26)); break;
          case 'burn':
            note('noise', 1200, 170, 0, 0.47, 0.86); note('triangle', 315, 54, 0, 0.38, 0.52); break;
          case 'coins':
            note('sine', 1175, 1175, 0.24, 0.2, 0.22); note('sine', 1568, 1568, 0.32, 0.38, 0.23); break;
          case 'happy': case 'angry': {
            const voice = name === 'happy' ? [460, 758] : [490, 770, 475, 755, 380];
            voice.forEach((f, i) => {
              const t = i * 0.112 + 0.1, end = i === 4 ? 165 : f * (i % 2 ? 0.79 : 1.54);
              note('triangle', f, end, t, i === 4 ? 0.27 : 0.16, 0.28);
              note('sine', f * 2, end * 2, t, 0.115, 0.11);
            }); break;
          }
        }
      } catch (_) { /* 静音降级 */ }
    }
    return { unlock, play, mute(value) { muted = value; output(); }, pause(value) { hidden = value; output(); } };
  }
  return { create };
}());
if (typeof module !== 'undefined') module.exports = ChefAudio;
