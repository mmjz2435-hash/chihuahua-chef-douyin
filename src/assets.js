'use strict';
var ChefAssets = (function () {
  const PI = Math.PI, TAU = PI * 2;
  function pen(c) {
    function paint(fill, stroke, width) {
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = width || 1; c.stroke(); }
    }
    function at(x, y, rotation, sx, sy, draw) {
      c.save(); c.translate(x, y); c.rotate(rotation); c.scale(sx, sy); draw(); c.restore();
    }
    function box(x, y, w, h, r, fill, stroke, sw) {
      if (w <= 0 || h <= 0) return;
      r = Math.min(w / 2, h / 2, r);
      c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y);
      c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r);
      c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
      c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r);
      c.quadraticCurveTo(x, y, x + r, y); c.closePath(); paint(fill, stroke, sw);
    }
    function oval(x, y, rx, ry, fill, stroke, sw) {
      c.save(); c.translate(x, y); c.scale(rx, ry); c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.restore();
      paint(fill, stroke, sw);
    }
    function path(points, fill, stroke, sw) {
      c.beginPath(); c.moveTo(points[0], points[1]);
      for (let i = 2; i < points.length; i++) {
        const p = points[i];
        if (p.length === 2) c.lineTo(p[0], p[1]);
        else if (p.length === 4) c.quadraticCurveTo(p[0], p[1], p[2], p[3]);
        else c.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
      }
      if (fill) c.closePath();
      paint(fill, stroke, sw);
    }
    function line(x, y, xx, yy, color, sw) { path([x, y, [xx, yy]], null, color, sw); }
    function gradient(x, y, xx, yy, colors) {
      const g = c.createLinearGradient(x, y, xx, yy);
      colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
      return g;
    }
    function shade(y, h, colors) { return gradient(0, y, 0, y + h, colors); }
    function glow(x, y, r, color, edge) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color); g.addColorStop(1, edge || 'rgba(255,157,50,0)');
      oval(x, y, r, r, g);
    }
    function arc(x, y, r, a, b, color, sw) {
      c.beginPath(); c.arc(x, y, r, a, b); paint(null, color, sw);
    }
    function text(s, x, y, size, color, max, weight) {
      c.fillStyle = color; c.font = (weight || 'bold') + ' ' + size + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (max) c.fillText(String(s), x, y, max); else c.fillText(String(s), x, y);
    }
    return { c, at, box, oval, path, line, gradient, shade, glow, arc, text };
  }
  function kitchen(p) {
    const { box, line, path, oval, shade, gradient, glow, at } = p;
    const wood = ['#e19853', '#914421', '#47201e'];
    const steel = ['#26373e', '#99ada9', '#fce0ae', '#495558', '#172830'];
    box(0, 0, 750, 1334, 0, shade(0, 850, ['#161f2c', '#3b6163', '#142b35']));
    for (let y = 440; y < 730; y += 55) for (let x = -65; x < 750; x += 112) {
      box(x + (y % 2) * 56, y, 109, 52, 6, shade(y, 55, ['#466462', '#1b3941']), '#587778', 1);
    }
    box(22, 112, 706, 342, 0, shade(112, 340, ['#16273a', '#285062', '#c18254']));
    for (let i = 0; i < 16; i++) {
      const x = 26 + i * 44, y = 238 + 52 * Math.sin(i * 4.3);
      box(x, y, 45, 453 - y, 0, '#22343d');
      for (let k = 0; k < 4; k++) box(x + 5 + 19 * (k % 2), y + 9 + 40 * (k >> 1), 12, 30, 3, k === i % 4 ? '#e29450' : '#544342');
    }
    for (let i = 1; i < 50; i++) {
      const x = 40 + (i * 83) % 670, y = 230 + (i * 67) % 212;
      glow(x, y, 32, 'rgba(255,142,46,.46)');
      oval(x, y, 3 + i % 8, 3 + i % 8, i % 3 ? 'rgba(255,208,103,.56)' : 'rgba(255,101,51,.6)');
    }
    [8, 669].forEach(x => {
      box(x, 154, 72, 306, 0, '#3c2420');
      for (let j = 0; j < 5; j++) box(x + 11, 169 + j * 56, 50, 46, 0, '#cf6c37', '#8d4b32', 5);
      line(x + 35, 154, x + 35, 460, '#4b241d', 7);
    });
    box(0, 0, 750, 115, 0, shade(0, 115, ['#101f26', '#533328', '#251d21']));
    for (let i = 0; i < 10; i++) {
      const x = i * 77 - 10;
      box(x, 80, 76, 140, 15, gradient(x, 0, x + 76, 0, ['#652226', '#c0452c', '#80211e']), '#501f1c', 2);
      line(x + 7, 203, x + 69, 203, '#f29c52', 3);
    }
    box(0, 77, 750, 18, 0, shade(77, 18, wood));
    function lantern(x, y, size) {
      at(x, y, 0, size, size, () => {
        line(0, -180, 0, 89, '#391c17', 5);
        glow(0, 9, 158, 'rgba(255,129,16,.75)');
        box(-31, -68, 62, 135, 8, '#421e19', '#f7bd66', 3);
        line(0, 68, 0, 105, '#fcb541', 6);
        for (let i = -3; i <= 3; i++) oval(0, i * 14, 53 - i * i * 2.5, 17, '#ff7226', '#992f19', 3);
        glow(-5, 3, 57, '#fff6a2');
      });
    }
    lantern(17, 146, 0.94); lantern(694, 151, 1.18); lantern(611, 203, 0.57);
    box(0, 440, 750, 54, 0, shade(440, 54, wood));
    for (let i = 0; i < 16; i++) line(i * 49, 444, i * 49 - 9, 456, '#643422', 2);
    box(0, 449, 750, 4, 0, '#ffcd7d');
    box(0, 493, 750, 12, 0, '#131c24');
    line(0, 525, 750, 525, '#1b2026', 13); line(0, 520, 750, 520, '#caa87a', 3);
    [36, 112, 183, 613, 699].forEach((x, i) => {
      const r = i % 2 ? 24 : 37;
      line(x, 523, x, 590, '#14242c', 14); line(x - 4, 522, x - 4, 582, '#c4945e', 3);
      oval(x, 598, r, r + 5, shade(553, 85, steel), '#202e35', 4);
      oval(x, 600, r - 4, r, shade(568, 61, ['#111921', '#445254', '#18212a']));
    });
    box(0, 670, 750, 304, 0, shade(670, 304, ['#839590', '#304148', '#182931', '#413433']));
    for (let i = 0; i < 26; i++) line(0, 675 + 11 * i, 750, 675 + 11 * i, 'rgba(248,228,191,.055)', 2);
    for (let i = 0; i < 4; i++) {
      const x = [34, 82, 650, 709][i], y = 666 - (i % 2) * 28;
      box(x - 9, y - 45, 18, 47, 6, '#b36921'); box(x - 13, y - 49, 26, 13, 3, '#bb3622');
      box(x - 21, y - 22, 42, 66, 11, gradient(x - 21, 0, x + 21, 0, ['#47241a', '#f8ae31', '#8c3313', '#331d1c']), '#51261b', 2);
      box(x - 17, y, 34, 24, 4, '#eac585'); oval(x, y + 12, 8, 9, '#ba4227');
    }
    path([0, 702, [220, 737], [0, 805]], 'rgba(255,177,72,.12)');
    box(0, 930, 750, 404, 0, shade(930, 404, ['#48302a', '#8b4324', '#46241c', '#241a1b']));
    for (let y = 937; y < 1334; y += 73) {
      box(0, y, 750, 70, 0, shade(y, 70, ['rgba(242,151,64,.25)', 'rgba(24,10,14,.21)']));
      for (let i = 0; i < 9; i++) line((i * 137) % 611, y + i * 7, 162 + (i * 137) % 611, y + i * 7 + 2, 'rgba(52,19,16,.17)', 3);
    }
    box(0, 1207, 750, 19, 0, shade(1207, 19, wood));
    box(0, 1226, 750, 108, 0, shade(1226, 108, ['#211e21', '#26383a', '#11242a']));
    for (let i = 0; i < 26; i++) line(i * 30, 1233, i * 30, 1334, '#19272c', 8);
    glow(357, 586, 300, 'rgba(255,164,61,.32)');
  }
  function chef(p, state) {
    const { at, box, path, line, oval, gradient, shade, arc, glow } = p;
    const angry = state === 'angry', happy = state === 'happy', cooking = state === 'cooking';
    const cream = '#fff3d8', brown = '#834328';
    const metal = gradient(79, 0, 241, 0, ['#253236', '#eeedcf', '#798b8c', '#f9fffa', '#6e858c', '#263039', '#fbd18c']);
    oval(160, 311, 101, 8, 'rgba(12,16,22,.5)');
    path([70, 305, [76, 265, 111, 265], [209, 265], [245, 266, 250, 305], [221, 320, 95, 320, 70, 305]], metal, '#2c3233', 3);
    oval(160, 268, 56, 9, '#aabbb6', '#fff5d3', 3);
    path([68, 304, [158, 324, 252, 304]], null, '#eef2d6', 5);
    for (const s of [-1, 1]) {
      line(160 + 29 * s, 240, 160 + 28 * s, 264, '#cb8047', 16);
      oval(160 + 29 * s, 265, 15, 7, '#ffe5b8', brown, 2);
    }
    path([127, 163, [86, 180, 102, 248], [158, 263, 219, 248], [225, 187, 192, 163]],
      gradient(100, 0, 220, 0, ['#d09165', '#fff9eb', '#f8e6c8', '#b77a58']), '#83412e', 3);
    box(130, 215, 60, 29, 8, '#fff0d6', '#d4ac82', 2);
    for (let i = 0; i < 6; i++) oval(177 + 7 * Math.sin(i * 2), 236 - i * 2, 3 + i % 3, 3, 'rgba(172,90,27,.31)');
    for (const s of [-1, 1]) {
      [194, 207].forEach(y => oval(160 + s * 18, y, 3, 3, brown));
      at(160, 174, s * 0.24, s, 1, () => {
        box(-1, 0, 52, 13, 5, '#ba2921');
        for (let i = 4; i < 50; i += 10) box(i, 0, 5, 13, 0, '#ffd5ac');
        line(0, 6, 51, 6, 'rgba(255,240,196,.6)', 4);
      });
    }
    path([158, 184, [147, 205], [160, 199], [173, 210], [168, 181]], '#c63124');
    oval(160, 186, 9, 8, '#ed5232');
    at(160, 160, angry ? -0.07 : happy ? -0.11 : cooking ? 0.07 : 0, 1, 1, () => {
      for (const s of [-1, 1]) at(0, 0, s * (happy ? -0.14 : angry ? 0.13 : 0), s, 1, () => {
        path([53, -88, [78, -124, 126, -142, 127, -119], [135, -64, 96, -22, 65, -31]], shade(-132, 103, ['#fff0c4', '#e8944d', '#a4592e']), '#9f552d', 3);
        path([68, -82, [117, -131, 116, -105], [112, -58, 81, -41]], shade(-113, 69, ['#ffb883', '#d06950', '#954233']));
        if (angry) path([63, -58, [105, -59], [91, -41], [111, -32], [76, -14]], '#f8ac54');
      });
      oval(0, -47, 88, 70, shade(-117, 140, ['#fff2cc', '#ffca78', '#db823e', '#f8be74', '#f8deae']), '#ae5f34', 2);
      path([-19, -107, [0, -50], [-14, -25], [14, -25], [0, -50], [17, -107]], '#fff0c8');
      for (const s of [-1, 1]) {
        const x = 39 * s;
        oval(x, -36, 29, 27, 'rgba(109,45,20,.25)');
        if (state === 'blink' || (happy && s < 0)) path([x - 20, -33, [x, -57, x + 20, -33]], null, '#391e1b', 6);
        else {
          oval(x, -39, 26, 24, shade(-63, 48, ['#e9c4a1', '#fffdf6', '#fff7e0']), '#683521', 2);
          oval(x - 7 * s, -37, 17, 20, shade(-57, 40, ['#0f151b', '#1a181a', '#73412a']));
          oval(x - 8 * s, -37, 11, 14, '#171217');
          oval(x - 7 * s - 6, -46, 5, 6, 'white'); oval(x - 7 * s + 6, -32, 2.2, 2.2, '#ffedc7');
        }
        if (angry || cooking) line(s * 16, -55, s * 57, -75, '#683324', 8);
        else path([s * 27, -69, [s * 42, -80, s * 55, -72]], null, '#fff3cd', 7);
        oval(s * 62, -13, 14, 7, angry ? '#e7744b' : '#f8996c');
        oval(17 * s, -8, angry ? 34 : 27, 19, cream);
        for (let i = 0; i < 3; i++) oval(s * (21 + i * 6), -10 + (i % 2) * 6, 1.4, 1.4, '#98522b');
      }
      if (happy || cooking) {
        path([-22, -1, [0, 5, 22, -1], [13, 26, -12, 26, -22, -1]], '#542124');
        if (cooking) box(-13, 2, 26, 7, 3, 'white'); else oval(0, 11, 10, 6, '#ff8c83');
      } else if (angry) path([-14, 7, [0, -5, 14, 7]], null, '#63272a', 4);
      else {
        oval(10, 7, 8, 9, '#fa8174', '#a24439', 1.5);
        path([-17, 1, [-4, 4, 0, -4], [7, 5, 19, 0]], null, '#4c2822', 3);
      }
      path([-13, -20, [-12, -29, 12, -29, 13, -20], [15, -11, 0, -5], [-16, -12, -13, -20]], '#221c1d');
      oval(-4, -22, 5, 2, '#a9a9a1');
      const white = shade(-156, 64, ['#fffdf8', '#ffedd3', '#d9ac88']);
      for (let i = -2; i <= 2; i++) oval(i * 22, -124 + Math.abs(i) * 5, 25, 27, white, '#e3bc94', 1.6);
      path([-54, -113, [-4, -127, 54, -113], [51, -92], [0, -102, -51, -92]], shade(-119, 28, ['#e9c5a3', '#fffdf2', '#fff2d9']), '#d3a77d', 2);
      if (angry) { oval(20, -112, 13, 8, '#716054'); oval(35, -122, 5, 5, '#564944'); }
    });
    for (const s of [-1, 1]) {
      const x = 160 + s * 63, y = (happy && s === 1) || angry ? 169 : cooking ? 192 : 213;
      line(160 + s * 43, 188, x, y, '#995936', 32); line(160 + s * 43, 188, x, y, cream, 27);
      if (s === 1) at(x, y, happy ? 0.52 : 0.8, 1, 1, () => {
        box(-6, -73, 12, 104, 5, '#884424', '#4f261c', 2); line(-2, -64, -2, 22, '#e69752', 3);
        if (angry) oval(0, -76, 37, 23, shade(-99, 46, ['#e5eee1', '#586678', '#fff2d2']), '#393238', 3);
        else {
          path([-6, -59, [-20, -78], [-17, -99], [17, -99], [20, -78], [6, -59]], shade(-99, 40, ['#fff9d0', '#818c91', '#f4efe0']), '#455258', 2);
          for (let i = -1; i <= 1; i++) line(i * 8, -91, i * 8, -77, '#566677', 3);
        }
      });
      oval(x, y, 14, 13, '#ffcf84', brown, 2);
    }
    if (happy) { glow(67, 112, 33, '#fff6a1'); arc(67, 112, 10, 0, TAU, '#fff8d0', 3); }
  }
  function guest(p, id) {
    const { oval, line, path, box, shade } = p;
    const panda = id === 'guest_panda', cat = id === 'guest_cat';
    const black = '#2a2325', fur = panda ? '#fff8e8' : cat ? '#ef903a' : '#c36c29';
    oval(128, 216, 92, 40, panda ? black : cat ? '#287e70' : '#f9e3c1');
    if (!panda && !cat) path([111, 205, [145, 205], [136, 225], [145, 255], [111, 255], [120, 225]], '#913029');
    if (cat) box(62, 194, 132, 35, 16, '#258b77', '#ffc878', 6);
    for (const s of [-1, 1]) {
      if (panda) oval(128 + s * 72, 66, 38, 39, black);
      else {
        path([128 + s * 24, 69, [128 + s * 86, 0, 128 + s * 92, 28], [128 + s * 105, 100]], fur, '#7a3822', 4);
        path([128 + s * 54, 66, [128 + s * 84, 32], [128 + s * 87, 84]], '#f5ac80');
      }
    }
    oval(128, 134, 106, 83, shade(51, 166, [panda ? '#e0e3e1' : '#ffcc74', fur, '#fff1cc']), '#672f26', 3);
    if (cat) for (let j = -1; j <= 1; j++) path([119 + j * 27, 58, [128 + j * 25, 91 - Math.abs(j) * 8], [137 + j * 27, 58]], '#b85320');
    for (const s of [-1, 1]) {
      const x = 128 + s * 46;
      oval(x, 168, 47, 35, '#fff3d8');
      if (panda) oval(x, 131, 29, 33, black);
      else if (!cat) oval(x, 95, 14, 7, '#fff2cc');
      oval(x, 133, 16, 22, '#201e21'); oval(x - 5, 125, 6, 7, '#fff'); oval(x + 6, 143, 3, 3, '#dd9b67');
      if (panda) oval(x, 133, 36, 34, null, '#b38345', 5);
      else oval(x + s * 20, 159, 14, 7, '#ff9679');
      if (cat) for (let j = 0; j < 3; j++) line(128 + s * 68, 165 + j * 7, 128 + s * 117, 153 + j * 16, '#5e3329', 3);
      oval(128 + s * 73, 231, 24, 16, panda ? black : '#ffdf9f');
    }
    oval(128, 163, cat ? 10 : 16, 10, cat ? '#b65746' : black);
    path([105, 178, [117, 192, 128, 175], [140, 192, 151, 178]], null, black, 4);
    if (panda) { line(118, 133, 138, 133, '#bb8b49', 6); line(215, 249, 234, 156, '#b86732', 6); line(224, 249, 250, 159, '#edaf67', 6); }
  }
  function wok(p) {
    const { at, box, oval, path, shade, line } = p;
    at(256, 136, -0.68, 1, 1, () => {
      box(-29, -11, 104, 24, 11, shade(-11, 24, ['#ffc675', '#9f4825', '#48201a']), '#281f20', 4);
      box(-7, -13, 24, 27, 3, shade(-13, 27, ['#dddaba', '#475059', '#949699']));
    });
    oval(43, 116, 35, 18, null, '#161d25', 13); oval(43, 113, 35, 18, null, '#8a8d82', 4);
    path([27, 124, [47, 242, 251, 246, 281, 124]], shade(123, 95, ['#78828a', '#162331', '#0b1219', '#984022', '#ff9d3b']), '#17141b', 5);
    oval(154, 122, 129, 65, shade(55, 133, ['#141e27', '#374049', '#0e1620', '#4a392c']), '#10131a', 10);
    oval(154, 119, 130, 65, null, shade(54, 130, ['#fff0c5', '#596371', '#c9b89a', '#827767']), 5);
    path([50, 116, [59, 79, 129, 73]], null, 'rgba(251,244,211,.44)', 6);
    oval(158, 147, 73, 21, 'rgba(186,119,41,.16)');
    line(96, 145, 131, 137, '#cf9d52', 3); line(185, 154, 215, 146, '#e4b769', 2);
  }
  function dish(p, id) {
    const { box, oval, path, shade, at, line } = p;
    const rice = id === 'dish_fried_rice', dumpling = id === 'dish_gyoza';
    const bottom = dumpling ? 194 : 226;
    oval(128, bottom, 93, 13, 'rgba(43,17,11,.25)');
    path([14, 133, [39, bottom + 24, 216, bottom + 24, 242, 133]], shade(135, bottom - 135, ['#e6ad64', '#432922', '#1d2731', '#78513a']), '#3a231e', 5);
    oval(128, 131, 113, 64, dumpling ? '#35363b' : '#be4216', '#ffc878', 9);
    oval(128, 131, 106, 57, rice ? '#db852a' : dumpling ? '#77381d' : '#e55718', '#713421', 4);
    if (rice) {
      oval(128, 112, 101, 66, shade(46, 132, ['#ffef96', '#efa324', '#bb4c18']));
      for (let i = 0; i < 185; i++) {
        const r = Math.sqrt((i + 1) / 185), a = i * 2.4;
        const x = 128 + Math.cos(a) * r * 99, y = 111 + Math.sin(a) * r * 61;
        at(x, y, a * 1.7, 1, 1, () => oval(0, 0, 8, 4, ['#ffde57', '#fff1ae', '#f39817', '#ffe897', '#ffbd24'][i % 5], '#e69627', 1));
      }
    } else if (dumpling) {
      for (let j = 0; j < 5; j++) at(69 + j % 3 * 59 + (j > 2 ? 25 : 0), j < 3 ? 99 : 148, -0.52, 0.89, 0.92, () => {
        path([-50, 9, [-37, -44, 29, -48, 53, 10], [40, 37, -37, 34, -50, 9]], shade(-33, 62, ['#fff5cb', '#ffce6e', '#db7620', '#702417']), '#803818', 3);
        for (let i = -3; i <= 3; i++) path([i * 11, -28 + i * i * 2, [i * 10 - 8, -9, i * 11 - 5, 3]], null, '#ffefb2', 5);
        line(-29, 15, 26, 15, '#ffb332', 5);
      });
    } else {
      for (let i = 0; i < 7; i++) path([39, 106 + i * 7, [84, 35 + i * 8, 123, 208 + i * 6, 218, 94 + i * 7]], null, '#ffce55', 5);
      for (let i = 0; i < 3; i++) {
        oval(79 + i * 18, 115 + i * 13, 39, 27, '#9d361e', '#ff9c67', 5);
        oval(79 + i * 18, 115 + i * 13, 22, 16, '#e87442', '#ffcd96', 5);
      }
      oval(176, 101, 40, 36, '#fff4c1', '#ad5626', 3); oval(177, 104, 24, 22, '#ff8410'); oval(170, 97, 9, 5, '#ffda52');
    }
    for (let i = 0; i < 26; i++) {
      const x = 128 + Math.sin(31 * i) * (21 + i * 2.7), y = 108 + Math.cos(25 * i + i * i) * 43;
      at(x, y, i, 1, 1, () => box(-6, -4, 13, 8, 2, ['#427526', '#90c936', '#fe6a24', '#fff6c2'][i % 4]));
    }
    path([48, 184, [126, 224, 203, 184]], null, '#f0a755', 4);
  }
  function create(platform, cfg, report) {
    const images = {}, cache = {}, status = {};
    let generation = 0;
    function refresh() {
      const batch = ++generation;
      Object.keys(cfg.images).forEach(key => {
        status[key] = '加载中';
        let img;
        function finish(ok) {
          if (batch !== generation) return;
          if (ok && img.width && img.height) {
            images[key] = img; delete cache[key]; status[key] = 'PNG';
          } else { delete images[key]; status[key] = '手绘'; }
          if (report) report(status);
        }
        try {
          img = platform.createImage();
          img.onload = () => finish(true); img.onerror = () => finish(false);
          const suffix = platform.native || batch === 1 ? '' : '?v=' + Date.now() + '-' + batch;
          img.src = 'assets/img/' + cfg.images[key] + suffix;
        } catch (_) { finish(false); }
      });
      if (report) report(status);
    }
    function fallback(key) {
      if (cache[key]) return cache[key];
      const bg = key === 'bg_kitchen', pan = key === 'wok_empty', dog = key.indexOf('chef_') === 0;
      const w = bg ? 750 : pan || dog ? 320 : 256, h = bg ? 1334 : pan ? 240 : w;
      const layer = platform.offscreen(w, h), c = layer.getContext('2d');
      c.lineJoin = 'round'; c.lineCap = 'round';
      const p = pen(c);
      if (bg) kitchen(p);
      else if (pan) p.at(-2, 22, 0, 0.8, 0.8, () => wok(p));
      else if (dog) chef(p, key.slice(5));
      else if (key.indexOf('guest_') === 0) guest(p, key);
      else dish(p, key);
      cache[key] = layer;
      return layer;
    }
    function draw(key, x, y, w, h, blink) {
      const image = images[key] || fallback(blink && key === 'chef_idle' ? 'chef_blink' : key);
      const scale = Math.min(w / image.width, h / image.height);
      const dw = image.width * scale, dh = image.height * scale;
      platform.ctx.drawImage(image, x - dw / 2, y - dh / 2, dw, dh);
    }
    // 每张图都有了结果：要么加载好，要么确定用手绘。
    function settled() { return Object.keys(status).every(key => status[key] !== '加载中'); }
    refresh();
    return { draw, refresh, settled };
  }
  return { create, pen };
}());
if (typeof module !== 'undefined') module.exports = ChefAssets;
