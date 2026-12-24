// GLB 模型读取、静态场景与骨骼动画测试，覆盖全部三份正式 3D 资产：node --test scripts/glb.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ChefGlb from '../src/glb.js';

const loadRaw = rel => readFileSync(new URL(rel, import.meta.url));
const toBuffer = buf => Uint8Array.from(buf).buffer;
const pngInfo = ab => {
  const bytes = new Uint8Array(ab);
  assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const dv = new DataView(ab);
  return { width: dv.getUint32(16, false), height: dv.getUint32(20, false) };
};
const near = (a, b, slack = 1e-4) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= slack);
const flat = pose => pose.flatMap(p => [...p.translation, ...p.rotation, ...p.scale]);

const chefRaw = loadRaw('../assets/3d/chihuahua_chef.glb');
const kitchenRaw = loadRaw('../assets/3d/kitchen_scene.glb');
const guestsRaw = loadRaw('../assets/3d/guests.glb');

const chef = ChefGlb.parse(toBuffer(chefRaw));
const kitchen = ChefGlb.parse(toBuffer(kitchenRaw));
const guests = ChefGlb.parse(toBuffer(guestsRaw));

// 按骨骼把指定网格的每个顶点摆到该在的位置，和顶点着色器算法一致。
function skinned(model, prim, pose) {
  const bones = new Float32Array(model.joints.length * 16), points = [];
  ChefGlb.skeleton(model, pose, bones, prim.skin || 0);
  for (let v = 0; v < prim.position.length / 3; v++) {
    const [x, y, z] = prim.position.subarray(v * 3, v * 3 + 3), out = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const weight = prim.weight[v * 4 + k], m = prim.joint[v * 4 + k] * 16;
      for (let r = 0; r < 3; r++) {
        out[r] += weight * (bones[m + r] * x + bones[m + 4 + r] * y + bones[m + 8 + r] * z + bones[m + 12 + r]);
      }
    }
    points.push(out);
  }
  return points;
}

// 打包自定义 JSON + BIN 块为合法 GLB，用于构造层级与边界测试。
function packGlb(doc, binBytes = new Uint8Array([0, 0, 0, 0])) {
  const jsonBuf = Buffer.from(JSON.stringify(doc), 'utf8');
  const jsonPad = Buffer.concat([jsonBuf, Buffer.alloc(-jsonBuf.length & 3, 0x20)]);
  const binBuf = Buffer.from(binBytes);
  const binPad = Buffer.concat([binBuf, Buffer.alloc(-binBuf.length & 3, 0)]);
  const total = 12 + 8 + jsonPad.length + 8 + binPad.length;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonPad.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonPad.copy(out, 20);
  const binOff = 20 + jsonPad.length;
  out.writeUInt32LE(binPad.length, binOff);
  out.writeUInt32LE(0x004e4942, binOff + 4);
  binPad.copy(out, binOff + 8);
  return toBuffer(out);
}

// 拆解现有 GLB 以便按字段定向篡改做边界测试。
function patchGlb(rawBuf, mutate) {
  const jsonLen = rawBuf.readUInt32LE(12);
  const doc = JSON.parse(rawBuf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binOff = 20 + jsonLen;
  const binLen = rawBuf.readUInt32LE(binOff);
  const bin = rawBuf.subarray(binOff + 8, binOff + 8 + binLen);
  mutate(doc);
  return packGlb(doc, bin);
}

test('正式主角 chihuahua_chef.glb 的骨骼、动作、面数与内嵌贴图符合契约', () => {
  const mesh = chef.meshes[0];
  assert.equal(chef.skins.length, 1);
  assert.equal(chef.joints.length, 18);
  assert.equal(chef.parts.length, 1);
  assert.equal(chef.parts[0].skinned, true);
  assert.deepEqual(Object.keys(chef.clips).sort(), ['Angry_Shake', 'Cook_Toss', 'Happy_Jump', 'Hop_Turn', 'Idle']);
  assert.ok(chef.nodeByName.Wok_Socket);
  assert.equal(mesh.index.length / 3, 1392);
  assert.equal(chef.images.length, 1);
  assert.equal(mesh.image, chef.images[0].bytes);
  assert.deepEqual(pngInfo(mesh.image), { width: 128, height: 128 });
  assert.equal(chef.images[0].sampler.magFilter, 9728);
  assert.equal(chef.images[0].sampler.minFilter, 9728);
  for (let v = 0; v < mesh.weight.length; v += 4) {
    assert.ok(Math.abs(mesh.weight.subarray(v, v + 4).reduce((a, b) => a + b) - 1) < 1e-3);
  }
});

test('主角静止姿势恒等，五个动作都会动且全程不散架，循环动作首尾相接', () => {
  const mesh = chef.meshes[0];
  const rest = skinned(chef, mesh, ChefGlb.restPose(chef));
  assert.ok(rest.every((p, v) => near(p, [...mesh.position.subarray(v * 3, v * 3 + 3)], 1e-3)));
  for (const [name, clip] of Object.entries(chef.clips)) {
    let moved = 0;
    for (let i = 0; i <= 12; i++) {
      skinned(chef, mesh, ChefGlb.sample(chef, name, clip.length * i / 12)).forEach((p, v) => {
        assert.ok(p.every(n => Math.abs(n) < 1.6), `${name} 第 ${v} 个顶点跑到了 ${p}`);
        moved = Math.max(moved, Math.hypot(p[0] - rest[v][0], p[1] - rest[v][1], p[2] - rest[v][2]));
      });
    }
    assert.ok(moved > 0.02, `${name} 几乎没有动`);
  }
  for (const name of ['Idle', 'Cook_Toss']) {
    const clip = chef.clips[name];
    assert.ok(near(flat(ChefGlb.sample(chef, clip, 0)), flat(ChefGlb.sample(chef, clip, clip.length)), 5e-3), name);
  }
});

test('静态厨房 kitchen_scene.glb 的 13 节点、底面原点、世界平移与共用贴图完整可读', () => {
  const expectedNames = [
    'Dish_DongpoPork', 'Dish_FlameRamen', 'Dish_FriedRice', 'Dish_Gyoza', 'Dish_MapoTofu',
    'Floor_Tiles', 'Pendant_Lamp', 'Service_Counter', 'Step_Basin', 'Stove_Counter',
    'Wok_Left', 'Wok_Right', 'Wok_Third'
  ];
  assert.equal(kitchen.skins.length, 0);
  assert.equal(kitchen.joints.length, 0);
  assert.equal(kitchen.inverse, null);
  assert.deepEqual(Object.keys(kitchen.clips), []);
  assert.deepEqual(kitchen.parts.map(p => p.name).sort(), expectedNames);
  assert.equal(kitchen.meshes.length, 13);
  assert.equal(kitchen.images.length, 1);
  assert.deepEqual(pngInfo(kitchen.images[0].bytes), { width: 256, height: 256 });
  assert.equal(kitchen.images[0].sampler.magFilter, 9728);
  assert.equal(kitchen.images[0].sampler.minFilter, 9728);

  let triangles = 0;
  for (const part of kitchen.parts) {
    assert.equal(part.skinned, false);
    assert.equal(kitchen.partByName[part.name], part);
    assert.ok(Math.abs(part.bounds.min[1]) < 1e-5, `${part.name} 底面原点 y=${part.bounds.min[1]}`);
    assert.ok(near([...part.matrix.subarray(12, 15)], part.translation, 1e-5), `${part.name} 世界矩阵平移不符`);
    for (const pr of part.primitives) {
      assert.equal(pr.joint, null);
      assert.equal(pr.weight, null);
      assert.ok(pr.position.length > 0 && pr.normal.length === pr.position.length);
      assert.equal(pr.uv.length / 2, pr.position.length / 3);
      assert.equal(pr.imageIndex, 0);
      assert.equal(pr.image, kitchen.images[0].bytes);
      triangles += pr.index.length / 3;
    }
  }
  assert.equal(triangles, 3278);

  // 核对关键摆放坐标（单位：米，Y-up）
  const expectPos = {
    Floor_Tiles: [0, -0.20, 0],
    Step_Basin: [0, 0, -0.15],
    Stove_Counter: [0, 0, 0.62],
    Service_Counter: [0, 0, -1.10],
    Wok_Left: [-0.60, 0.82, 0.62],
    Wok_Third: [0, 0.82, 0.62],
    Wok_Right: [0.60, 0.82, 0.62],
    Pendant_Lamp: [-1.28, 2.025, 0.24]
  };
  for (const [name, xyz] of Object.entries(expectPos)) {
    assert.ok(near([...kitchen.partByName[name].matrix.subarray(12, 15)], xyz, 1e-4), name);
  }
  assert.equal(ChefGlb.worldMatrices(kitchen).length, 13);
  assert.equal(ChefGlb.skeleton(kitchen).length, 13);
});

test('共享骨架食客集 guests.glb 正确拆分 4 只食客、12 骨骨架与 5 套共享动画', () => {
  const names = ['guest_cat', 'guest_panda', 'guest_shiba', 'guest_tabby'];
  assert.equal(guests.skins.length, 1);
  assert.equal(guests.joints.length, 12);
  assert.equal(guests.parts.length, 4);
  assert.equal(guests.meshes.length, 4);
  assert.deepEqual(guests.parts.map(p => p.name).sort(), names);
  assert.deepEqual(Object.keys(guests.clips).sort(), ['Angry_Stomp', 'Happy_Bounce', 'Idle_Wait', 'Run', 'Walk']);
  assert.equal(guests.images.length, 1);
  assert.deepEqual(pngInfo(guests.images[0].bytes), { width: 256, height: 256 });

  let totalTriangles = 0;
  for (const name of names) {
    const part = guests.partByName[name];
    assert.ok(part && part.skinned && part.skin === 0, name);
    assert.ok(Math.abs(part.bounds.min[1]) < 1e-5, `${name} 应脚踏地面 y=0`);
    const prim = part.primitives[0];
    assert.equal(prim.image, guests.images[0].bytes);
    totalTriangles += prim.index.length / 3;

    const rest = skinned(guests, prim, ChefGlb.restPose(guests));
    assert.ok(rest.every((p, v) => near(p, [...prim.position.subarray(v * 3, v * 3 + 3)], 1e-3)), `${name} 静止态变形异常`);

    for (const [clipName, clip] of Object.entries(guests.clips)) {
      let moved = 0;
      for (let i = 0; i <= 8; i++) {
        skinned(guests, prim, ChefGlb.sample(guests, clip, clip.length * i / 8)).forEach((p, v) => {
          assert.ok(p.every(n => Math.abs(n) < 1.5), `${name}/${clipName} 第 ${v} 个顶点跑飞: ${p}`);
          moved = Math.max(moved, Math.hypot(p[0] - rest[v][0], p[1] - rest[v][1], p[2] - rest[v][2]));
        });
      }
      assert.ok(moved > 0.015, `${name}/${clipName} 几乎没有动`);
    }
  }
  assert.equal(totalTriangles, 1368);
});

test('采样插值、时间钳制、重复时间戳防 NaN 与两姿态平滑过渡', () => {
  const node = chef.joints[0];
  const clip = {
    length: 2,
    tracks: [{ node, path: 'translation', step: false, times: new Float32Array([0, 2]), values: new Float32Array([0, 0, 0, 4, 0, 0]) }]
  };
  const x = (time, step = false) => { clip.tracks[0].step = step; return ChefGlb.sample(chef, clip, time)[node].translation[0]; };
  assert.deepEqual([x(-1), x(0.5), x(2), x(9)], [0, 1, 4, 4]);
  assert.deepEqual([x(0.5, true), x(1.9, true), x(2, true)], [0, 0, 4]);

  const flatTimeClip = {
    length: 1,
    tracks: [{ node, path: 'translation', step: false, times: new Float32Array([1, 1]), values: new Float32Array([2, 0, 0, 5, 0, 0]) }]
  };
  assert.equal(ChefGlb.sample(chef, flatTimeClip, 1)[node].translation[0], 5);

  const a = ChefGlb.sample(chef, 'Idle', 0), b = ChefGlb.sample(chef, 'Happy_Jump', 0.6);
  assert.ok(near(flat(ChefGlb.blend(a, b, 0)), flat(a)));
  for (const p of ChefGlb.blend(a, b, 0.5)) assert.ok(Math.abs(Math.hypot(...p.rotation) - 1) < 1e-6);
});

test('支持带偏移量的 TypedArray 切片输入与父子嵌套世界矩阵累乘', () => {
  // 模拟 Node 池化 Buffer 的非零 byteOffset 子视图。
  const padded = new Uint8Array(kitchenRaw.length + 17);
  padded.set(kitchenRaw, 11);
  const slice = padded.subarray(11, 11 + kitchenRaw.length);
  const parsed = ChefGlb.parse(slice);
  assert.equal(parsed.parts.length, 13);
  assert.deepEqual(pngInfo(parsed.images[0].bytes), { width: 256, height: 256 });

  // 父节点沿 Y 轴逆时针旋转 90° 并平移 (1, 0, 0)，子节点局部平移 (1, 2, 0)，世界位置应为 (1, 2, -1)。
  const tri = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const bin = new Uint8Array(tri.buffer);
  const sin45 = Math.SQRT1_2;
  const mini = ChefGlb.parse(packGlb({
    asset: { version: '2.0' },
    buffers: [{ byteLength: bin.byteLength }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: bin.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    nodes: [
      { name: 'Parent', translation: [1, 0, 0], rotation: [0, sin45, 0, sin45], children: [1] },
      { name: 'Child', mesh: 0, translation: [1, 2, 0] }
    ]
  }, bin));
  assert.ok(near([...mini.partByName.Child.matrix.subarray(12, 15)], [1, 2, -1], 1e-5));
  assert.equal(mini.partByName.Child.primitives[0].image, null);
});

test('畸形头、截断块、非法 JSON、不支持扩展与循环节点树都会确定性报错', () => {
  assert.throws(() => ChefGlb.parse(null), /ArrayBuffer/);
  assert.throws(() => ChefGlb.parse(new ArrayBuffer(8)), /文件头不完整/);

  const badMagic = toBuffer(chefRaw);
  new DataView(badMagic).setUint32(0, 0x12345678, true);
  assert.throws(() => ChefGlb.parse(badMagic), /glTF 2\.0/);

  const badVer = toBuffer(chefRaw);
  new DataView(badVer).setUint32(4, 1, true);
  assert.throws(() => ChefGlb.parse(badVer), /glTF 2\.0/);

  assert.throws(() => ChefGlb.parse(toBuffer(chefRaw.subarray(0, chefRaw.length - 8))), /头长度/);

  // 伪造截断 chunk：把头部总长改小到 JSON 块中间。
  const trunc = toBuffer(chefRaw.subarray(0, 64));
  new DataView(trunc).setUint32(8, 64, true);
  assert.throws(() => ChefGlb.parse(trunc), /对齐或数据截断/);

  // 仅含 JSON 块、缺少 BIN 块。
  const jsonOnly = Buffer.alloc(20 + 24);
  jsonOnly.writeUInt32LE(0x46546c67, 0);
  jsonOnly.writeUInt32LE(2, 4);
  jsonOnly.writeUInt32LE(jsonOnly.length, 8);
  jsonOnly.writeUInt32LE(24, 12);
  jsonOnly.writeUInt32LE(0x4e4f534a, 16);
  Buffer.from('{"asset":{"version":"2.0"}}').subarray(0, 24).copy(jsonOnly, 20);
  assert.throws(() => ChefGlb.parse(toBuffer(jsonOnly)), /JSON 与 BIN/);

  // 非法 JSON。
  const badJson = Buffer.from(kitchenRaw);
  badJson[20] = 0x7b; badJson[21] = 0x7b;
  assert.throws(() => ChefGlb.parse(toBuffer(badJson)), /JSON 解析失败/);

  // 不支持外部 URI。
  assert.throws(() => ChefGlb.parse(patchGlb(kitchenRaw, doc => { doc.buffers[0].uri = 'ext.bin'; })), /外部 URI/);

  // 不支持 CUBICSPLINE。
  assert.throws(() => ChefGlb.parse(patchGlb(chefRaw, doc => { doc.animations[0].samplers[0].interpolation = 'CUBICSPLINE'; })), /CUBICSPLINE/);

  // 不支持 Draco 压缩。
  assert.throws(() => ChefGlb.parse(patchGlb(kitchenRaw, doc => {
    doc.meshes[0].primitives[0].extensions = { KHR_draco_mesh_compression: {} };
  })), /Draco/);

  // 节点树循环引用。
  assert.throws(() => ChefGlb.parse(patchGlb(kitchenRaw, doc => {
    doc.nodes[0].children = [1];
    doc.nodes[1].children = [0];
  })), /环/);
});

test('零平台依赖：在裸 VM 沙箱中可解析全部三份真实 GLB', () => {
  const bare = vm.createContext({});
  vm.runInContext(readFileSync(new URL('../src/glb.js', import.meta.url), 'utf8'), bare);
  const c = bare.ChefGlb.parse(toBuffer(chefRaw));
  const k = bare.ChefGlb.parse(toBuffer(kitchenRaw));
  const g = bare.ChefGlb.parse(toBuffer(guestsRaw));
  assert.equal(c.joints.length, 18);
  assert.equal(k.parts.length, 13);
  assert.equal(g.parts.length, 4);
});
