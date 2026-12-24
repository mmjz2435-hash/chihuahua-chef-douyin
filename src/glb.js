'use strict';
// 读 glTF 2.0 (.glb) 静态场景与骨骼动画模型、算世界矩阵与骨骼姿势。
// 纯计算，零依赖，不触碰画布或平台 API，抖音与 Node 裸环境均可运行。
var ChefGlb = (function () {
  const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const READ = {
    5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255],
    5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535],
    5125: ['getUint32', 4, 1], 5126: ['getFloat32', 4, 1]
  };
  const MAGIC = 0x46546c67, JSON_TAG = 0x4e4f534a, BIN_TAG = 0x004e4942;
  const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  function req(ok, msg) { if (!ok) throw new Error(msg); }
  function uint(n, name, low = 0) { req(Number.isInteger(n) && n >= low, name + ' 非法'); return n; }
  function at(list, i, name) { req(Array.isArray(list) && Number.isInteger(i) && i >= 0 && i < list.length, name + '[' + i + '] 越界'); return list[i]; }

  function multiply(a, b, out) {
    const d = out || new Float32Array(16);
    const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7];
    const a8 = a[8], a9 = a[9], aa = a[10], ab = a[11], ac = a[12], ad = a[13], ae = a[14], af = a[15];
    for (let c = 0; c < 16; c += 4) {
      const b0 = b[c], b1 = b[c + 1], b2 = b[c + 2], b3 = b[c + 3];
      d[c] = a0 * b0 + a4 * b1 + a8 * b2 + ac * b3;
      d[c + 1] = a1 * b0 + a5 * b1 + a9 * b2 + ad * b3;
      d[c + 2] = a2 * b0 + a6 * b1 + aa * b2 + ae * b3;
      d[c + 3] = a3 * b0 + a7 * b1 + ab * b2 + af * b3;
    }
    return d;
  }

  function compose([x, y, z], [i, j, k, w], [a, b, c]) {
    return new Float32Array([
      (1 - 2 * (j * j + k * k)) * a, 2 * (i * j + k * w) * a, 2 * (i * k - j * w) * a, 0,
      2 * (i * j - k * w) * b, (1 - 2 * (i * i + k * k)) * b, 2 * (j * k + i * w) * b, 0,
      2 * (i * k + j * w) * c, 2 * (j * k - i * w) * c, (1 - 2 * (i * i + j * j)) * c, 0,
      x, y, z, 1
    ]);
  }

  // 标准 UTF-8 解码，避免依赖浏览器 TextDecoder 或遗留 escape()。
  function utf8(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length;) {
      const b0 = bytes[i++];
      if (b0 < 0x80) { out += String.fromCharCode(b0); continue; }
      const n = (b0 & 0xe0) === 0xc0 ? 1 : (b0 & 0xf0) === 0xe0 ? 2 : (b0 & 0xf8) === 0xf0 ? 3 : 0;
      req(n > 0 && i + n <= bytes.length, 'GLB JSON UTF-8 非法或截断');
      let cp = b0 & (0x3f >> n);
      for (let k = 0; k < n; k++) {
        const b = bytes[i++];
        req((b & 0xc0) === 0x80, 'GLB JSON UTF-8 非法字节');
        cp = (cp << 6) | (b & 0x3f);
      }
      const min = n === 1 ? 0x80 : n === 2 ? 0x800 : 0x10000;
      req(cp >= min && cp <= 0x10ffff && (cp < 0xd800 || cp > 0xdfff), 'GLB JSON UTF-8 码点非法');
      out += cp < 0x10000 ? String.fromCharCode(cp) : String.fromCharCode(0xd800 + ((cp - 0x10000) >> 10), 0xdc00 + ((cp - 0x10000) & 0x3ff));
    }
    return out;
  }

  function asView(input) {
    if (ArrayBuffer.isView(input)) return { buffer: input.buffer, offset: input.byteOffset, length: input.byteLength };
    if (input && Object.prototype.toString.call(input) === '[object ArrayBuffer]') return { buffer: input, offset: 0, length: input.byteLength };
    throw new Error('GLB 输入必须是 ArrayBuffer 或类型化数组');
  }

  function boundsOf(pos) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) {
      if (pos[i + k] < min[k]) min[k] = pos[i + k];
      if (pos[i + k] > max[k]) max[k] = pos[i + k];
    }
    return { min, max };
  }

  function mergeBounds(list) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const b of list) for (let k = 0; k < 3; k++) {
      if (b.min[k] < min[k]) min[k] = b.min[k];
      if (b.max[k] > max[k]) max[k] = b.max[k];
    }
    return { min, max };
  }

  function restPose(model) {
    return model.nodes.map(n => ({ translation: n.translation, rotation: n.rotation, scale: n.scale, matrix: n.matrix }));
  }

  function worldMatrices(model, pose) {
    const list = pose || model.nodes, world = new Array(model.nodes.length);
    for (const i of model.order) {
      const p = list[i], local = p.matrix && p === model.nodes[i] ? p.matrix : compose(p.translation, p.rotation, p.scale);
      const pid = model.parent[i];
      world[i] = pid == null ? new Float32Array(local) : multiply(world[pid], local, new Float32Array(16));
    }
    return world;
  }

  function parse(input) {
    const { buffer, offset, length } = asView(input);
    req(length >= 12, 'GLB 文件头不完整');
    const data = new DataView(buffer, offset, length);
    req(data.getUint32(0, true) === MAGIC && data.getUint32(4, true) === 2, '不是 glTF 2.0 的 .glb');
    req(data.getUint32(8, true) === length, 'GLB 头长度与实际字节数不符');

    const chunks = [];
    for (let pos = 12; pos < length;) {
      req(pos + 8 <= length, 'GLB 块头截断');
      const size = data.getUint32(pos, true), tag = data.getUint32(pos + 4, true);
      pos += 8;
      req(size % 4 === 0 && pos + size <= length, 'GLB 块未按 4 字节对齐或数据截断');
      chunks.push({ tag, start: pos, length: size });
      pos += size;
    }
    req(chunks.length >= 2 && chunks[0].tag === JSON_TAG && chunks[1].tag === BIN_TAG, 'GLB 必须依次包含 JSON 与 BIN 块');
    for (let i = 2; i < chunks.length; i++) req(chunks[i].tag !== JSON_TAG && chunks[i].tag !== BIN_TAG, 'GLB 含重复 JSON/BIN 块');

    let doc;
    try { doc = JSON.parse(utf8(new Uint8Array(buffer, offset + chunks[0].start, chunks[0].length))); }
    catch (e) { throw new Error('GLB JSON 解析失败: ' + e.message); }
    req(doc && typeof doc === 'object' && !Array.isArray(doc) && doc.asset && doc.asset.version === '2.0', 'GLB asset.version 必须为 2.0');
    req(!Array.isArray(doc.extensionsRequired) || !doc.extensionsRequired.length, '不支持必需扩展');

    const bins = doc.buffers;
    req(Array.isArray(bins) && bins.length === 1 && bins[0] && !('uri' in bins[0]), '仅支持单个内置 BIN，不支持外部 URI');
    const binLen = uint(bins[0].byteLength, 'buffers[0].byteLength', 1), binStart = chunks[1].start, binChunk = chunks[1].length;
    req(binChunk >= binLen && binChunk - binLen <= 3, 'BIN 块长度与 buffer.byteLength 不符');
    for (let i = binLen; i < binChunk; i++) req(data.getUint8(binStart + i) === 0, 'BIN 填充字节必须为 0');

    const [bvs, accs, rawNodes, rawMeshes] = [doc.bufferViews || [], doc.accessors || [], doc.nodes || [], doc.meshes || []];
    req(Array.isArray(bvs) && Array.isArray(accs) && Array.isArray(rawNodes) && Array.isArray(rawMeshes), 'GLB 数组字段非法');
    const views = bvs.map((v, i) => {
      req(v && v.buffer === 0 && !(v.extensions && v.extensions.EXT_meshopt_compression), 'bufferViews[' + i + '] 非法或含 Meshopt');
      const start = uint(v.byteOffset || 0, 'byteOffset'), len = uint(v.byteLength, 'byteLength', 1);
      req(start + len <= binLen, 'bufferViews[' + i + '] 超出 BIN');
      const stride = v.byteStride != null ? uint(v.byteStride, 'byteStride', 4) : 0;
      req(!stride || (stride <= 252 && stride % 4 === 0), 'byteStride 非法');
      return { start, end: start + len, length: len, stride };
    });

    function rawSlice(viewId, off, count, type, width, packed) {
      const v = at(views, viewId, 'bufferView'), spec = READ[type];
      req(!!spec, '不支持的 componentType: ' + type);
      const [get, step] = spec, bo = uint(off || 0, 'byteOffset');
      req(bo % step === 0 && (v.start + bo) % step === 0 && (!packed || !v.stride), 'accessor 对齐或 stride 非法');
      const stride = v.stride || width * step, start = v.start + bo;
      req(stride >= width * step && start + stride * (count - 1) + width * step <= v.end, 'accessor 超出 bufferView');
      return { get, step, stride, start: binStart + start };
    }

    function readAcc(id, as) {
      const a = at(accs, id, 'accessor'), w = WIDTH[a.type], spec = READ[a.componentType];
      req(!!w && !!spec, 'accessor[' + id + '] 类型非法');
      const count = uint(a.count, 'accessor.count', 1);
      req(count <= 5000000, 'accessor 元素数量超限');
      const norm = !!a.normalized, toFloat = as === 'float' || a.componentType === 5126 || norm, toU16 = as === 'uint16';
      const out = toFloat ? new Float32Array(count * w) : toU16 || a.componentType !== 5125 ? new Uint16Array(count * w) : new Uint32Array(count * w);
      const max = spec[2], signed = a.componentType === 5120 || a.componentType === 5122;
      const dec = raw => { const v = norm ? raw / max : raw; return signed && norm && v < -1 ? -1 : v; };
      if (a.bufferView != null) {
        const s = rawSlice(a.bufferView, a.byteOffset, count, a.componentType, w, false);
        for (let i = 0; i < count; i++) for (let k = 0; k < w; k++) {
          const v = dec(data[s.get](s.start + i * s.stride + k * s.step, true));
          if (toU16) req(v >= 0 && v <= 65535, '索引超出 Uint16 上限');
          out[i * w + k] = v;
        }
      } else req(!!a.sparse && !a.byteOffset, 'accessor 缺少 bufferView 与 sparse');
      if (a.sparse) {
        const sp = a.sparse, n = uint(sp.count, 'sparse.count', 1);
        req(n <= count && sp.indices && [5121, 5123, 5125].includes(sp.indices.componentType), 'sparse 格式非法');
        const idxS = rawSlice(sp.indices.bufferView, sp.indices.byteOffset, n, sp.indices.componentType, 1, true);
        const valS = rawSlice(sp.values.bufferView, sp.values.byteOffset, n, a.componentType, w, true);
        for (let i = 0, last = -1; i < n; i++) {
          const t = data[idxS.get](idxS.start + i * idxS.stride, true);
          req(t > last && t < count, 'sparse 索引无序或越界');
          last = t;
          for (let k = 0; k < w; k++) out[t * w + k] = dec(data[valS.get](valS.start + i * valS.stride + k * valS.step, true));
        }
      }
      return { count, width: w, data: out, componentType: a.componentType, type: a.type };
    }

    const samplers = (doc.samplers || []).map(s => ({
      magFilter: s && s.magFilter != null ? s.magFilter : null, minFilter: s && s.minFilter != null ? s.minFilter : null,
      wrapS: s && s.wrapS != null ? s.wrapS : 10497, wrapT: s && s.wrapT != null ? s.wrapT : 10497
    }));
    const images = (doc.images || []).map((img, i) => {
      req(img && !('uri' in img) && img.bufferView != null, 'images[' + i + '] 必须是内嵌贴图');
      const v = at(views, img.bufferView, 'image.bufferView'), start = offset + binStart + v.start;
      return { index: i, name: img.name || '', mimeType: img.mimeType || '', bytes: buffer.slice(start, start + v.length), sampler: null };
    });
    const textures = (doc.textures || []).map((t, i) => {
      const source = at(images, t.source, 'texture.source').index;
      const sampler = t.sampler != null ? at(samplers, t.sampler, 'texture.sampler') : null;
      if (sampler && !images[source].sampler) images[source].sampler = sampler;
      return { index: i, source, sampler };
    });

    const parent = {}, nodeByName = {};
    const nodes = rawNodes.map((n, i) => {
      req(n && typeof n === 'object', 'nodes[' + i + '] 非法');
      if (Array.isArray(n.matrix)) req(n.matrix.length === 16, 'node.matrix 非法');
      return {
        index: i, name: typeof n.name === 'string' ? n.name : '',
        children: Array.isArray(n.children) ? n.children.slice() : [], parent: null,
        translation: Array.isArray(n.translation) && n.translation.length === 3 ? n.translation.slice() : [0, 0, 0],
        rotation: Array.isArray(n.rotation) && n.rotation.length === 4 ? n.rotation.slice() : [0, 0, 0, 1],
        scale: Array.isArray(n.scale) && n.scale.length === 3 ? n.scale.slice() : [1, 1, 1],
        matrix: Array.isArray(n.matrix) ? Float32Array.from(n.matrix) : null,
        mesh: n.mesh != null ? uint(n.mesh, 'node.mesh') : null,
        skin: n.skin != null ? uint(n.skin, 'node.skin') : null
      };
    });
    for (const n of nodes) for (const c of n.children) {
      at(nodes, c, 'node.children');
      req(parent[c] == null, '节点存在多个父节点');
      parent[c] = n.index; nodes[c].parent = n.index;
    }
    const order = [], mark = new Uint8Array(nodes.length);
    const visit = i => { req(mark[i] !== 1, '节点层级存在循环引用'); if (mark[i]) return; mark[i] = 1; order.push(i); nodes[i].children.forEach(visit); mark[i] = 2; };
    nodes.forEach((_, i) => { if (parent[i] == null) visit(i); });
    req(order.length === nodes.length, '节点层级存在不可达环路');
    for (const n of nodes) if (n.name && !(n.name in nodeByName)) nodeByName[n.name] = n;
    const world = worldMatrices({ nodes, order, parent });

    const skins = (doc.skins || []).map((sk, i) => {
      req(sk && Array.isArray(sk.joints) && sk.joints.length > 0 && new Set(sk.joints).size === sk.joints.length, 'skins[' + i + '] 关节非法');
      sk.joints.forEach(j => at(nodes, j, 'skin.joints'));
      let inverse;
      if (sk.inverseBindMatrices != null) {
        const inv = readAcc(sk.inverseBindMatrices, 'float');
        req(inv.type === 'MAT4' && inv.componentType === 5126 && inv.count >= sk.joints.length, 'inverseBindMatrices 非法');
        inverse = inv.data;
      } else {
        inverse = new Float32Array(sk.joints.length * 16);
        for (let k = 0; k < sk.joints.length; k++) inverse.set(IDENTITY, k * 16);
      }
      return { index: i, name: sk.name || '', joints: sk.joints.slice(), inverse, skeleton: sk.skeleton != null ? at(nodes, sk.skeleton, 'skin.skeleton').index : null };
    });

    const materials = doc.materials || [];
    const decodedMeshes = rawMeshes.map((m, mi) => {
      req(m && Array.isArray(m.primitives) && m.primitives.length > 0, 'meshes[' + mi + '] 无图元');
      return m.primitives.map(p => {
        req(p && p.attributes && p.attributes.POSITION != null, '图元缺少 POSITION');
        req(!(p.extensions && p.extensions.KHR_draco_mesh_compression), '不支持 Draco 压缩');
        req((p.mode == null ? 4 : p.mode) === 4, '仅支持 TRIANGLES 图元');
        const pos = readAcc(p.attributes.POSITION, 'float'), a = p.attributes;
        req(pos.type === 'VEC3' && pos.componentType === 5126 && pos.count <= 65535, 'POSITION 格式非法或顶点超过 65535');
        const normal = a.NORMAL != null ? readAcc(a.NORMAL, 'float') : null;
        if (normal) req(normal.type === 'VEC3' && normal.count === pos.count, 'NORMAL 不匹配');
        const uv = a.TEXCOORD_0 != null ? readAcc(a.TEXCOORD_0, 'float') : null;
        if (uv) req(uv.type === 'VEC2' && uv.count === pos.count, 'TEXCOORD_0 不匹配');
        let joint = null, weight = null;
        if (a.JOINTS_0 != null || a.WEIGHTS_0 != null) {
          req(a.JOINTS_0 != null && a.WEIGHTS_0 != null, 'JOINTS_0/WEIGHTS_0 须成对');
          const j = readAcc(a.JOINTS_0, 'float'), wt = readAcc(a.WEIGHTS_0, 'float');
          req(j.type === 'VEC4' && wt.type === 'VEC4' && j.count === pos.count && wt.count === pos.count, '蒙皮属性不匹配');
          joint = j.data; weight = wt.data;
        }
        let index = null;
        if (p.indices != null) {
          const idx = readAcc(p.indices, 'uint16');
          req(idx.type === 'SCALAR' && idx.count % 3 === 0, 'indices 非法');
          for (let j = 0; j < idx.data.length; j++) req(idx.data[j] < pos.count, '三角形索引越界');
          index = idx.data;
        } else req(pos.count % 3 === 0, '无索引图元顶点数非 3 的倍数');
        let imageIndex = -1;
        if (p.material != null) {
          const texRef = at(materials, p.material, 'material').pbrMetallicRoughness && materials[p.material].pbrMetallicRoughness.baseColorTexture;
          if (texRef && texRef.index != null) imageIndex = at(textures, texRef.index, 'texture').source;
        }
        return {
          position: pos.data, normal: normal ? normal.data : null, uv: uv ? uv.data : null, joint, weight, index,
          material: p.material != null ? p.material : -1, imageIndex, image: imageIndex >= 0 ? images[imageIndex].bytes : null, bounds: boundsOf(pos.data)
        };
      });
    });

    const parts = [], partByName = {}, meshes = [];
    for (const node of nodes) {
      if (node.mesh == null) continue;
      const prims = at(decodedMeshes, node.mesh, 'node.mesh'), skin = node.skin != null ? at(skins, node.skin, 'node.skin') : null;
      if (skin) for (const pr of prims) {
        req(pr.joint && pr.weight, '蒙皮节点缺少骨骼权重');
        for (let j = 0; j < pr.joint.length; j++) req(pr.joint[j] >= 0 && pr.joint[j] < skin.joints.length, '骨骼索引越界');
      }
      const list = prims.map(pr => Object.assign({ name: node.name, node: node.index, mesh: node.mesh, skin: node.skin, skinned: !!skin }, pr));
      const part = {
        name: node.name, node: node.index, mesh: node.mesh, skin: node.skin, skinned: !!skin,
        translation: node.translation, rotation: node.rotation, scale: node.scale,
        matrix: world[node.index], bounds: mergeBounds(prims.map(pr => pr.bounds)), primitives: list
      };
      parts.push(part);
      if (node.name && !(node.name in partByName)) partByName[node.name] = part;
      list.forEach(pr => meshes.push(pr));
    }
    req(parts.length > 0, 'GLB 不含可渲染网格节点');

    const clips = {};
    (doc.animations || []).forEach((a, ai) => {
      req(a && Array.isArray(a.channels) && Array.isArray(a.samplers), 'animations[' + ai + '] 非法');
      const name = typeof a.name === 'string' && a.name ? a.name : 'clip_' + ai, tracks = [];
      for (const c of a.channels) {
        if (!c || !c.target || c.target.node == null) continue;
        at(nodes, c.target.node, 'animation.node');
        const path = c.target.path;
        req(path === 'translation' || path === 'rotation' || path === 'scale', '不支持动画属性: ' + path);
        const s = at(a.samplers, c.sampler, 'animation.sampler'), interp = s.interpolation || 'LINEAR';
        req(interp !== 'CUBICSPLINE', name + ' 用了 CUBICSPLINE，导出时请改成 LINEAR');
        req(interp === 'LINEAR' || interp === 'STEP', '不支持插值: ' + interp);
        const t = readAcc(s.input, 'float'), v = readAcc(s.output, 'float');
        req(t.type === 'SCALAR' && v.width === (path === 'rotation' ? 4 : 3) && t.count === v.count, name + ' 关键帧不匹配');
        tracks.push({ node: c.target.node, path, step: interp === 'STEP', times: t.data, values: v.data });
      }
      clips[name] = { name, length: tracks.length ? Math.max(...tracks.map(t => t.times[t.times.length - 1])) : 0, tracks };
    });

    const first = skins[0] || null;
    return {
      nodes, nodeByName, order, parent, world, skins,
      joints: first ? first.joints : [], inverse: first ? first.inverse : null,
      images, parts, partByName, meshes, clips
    };
  }

  function mix(a, b, u) {
    const out = new Array(a.length);
    let sign = 1;
    if (a.length === 4) sign = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
    for (let i = 0; i < a.length; i++) out[i] = a[i] + (b[i] * sign - a[i]) * u;
    if (a.length === 4) {
      const l = Math.hypot(out[0], out[1], out[2], out[3]);
      if (l > 0) for (let i = 0; i < 4; i++) out[i] /= l;
    }
    return out;
  }

  function sample(model, clipOrName, time) {
    const clip = typeof clipOrName === 'string' ? model.clips[clipOrName] : clipOrName;
    req(clip && Array.isArray(clip.tracks), '动画片段不存在');
    const pose = restPose(model);
    for (const { node, path, step, times, values } of clip.tracks) {
      const n = path === 'rotation' ? 4 : 3;
      if (times.length < 2) { pose[node][path] = Array.from(values.subarray(0, n)); continue; }
      let i = 0;
      while (i < times.length - 2 && times[i + 1] < time) i++;
      const span = times[i + 1] - times[i];
      const u = span > 0 ? Math.max(0, Math.min(1, (time - times[i]) / span)) : (time >= times[i + 1] ? 1 : 0);
      pose[node][path] = mix(values.subarray(i * n, i * n + n), values.subarray((i + 1) * n, (i + 2) * n), step ? Math.floor(u) : u);
    }
    return pose;
  }

  function blend(a, b, u) {
    return a.map((p, i) => ({
      translation: mix(p.translation, b[i].translation, u),
      rotation: mix(p.rotation, b[i].rotation, u),
      scale: mix(p.scale, b[i].scale, u)
    }));
  }

  function skeleton(model, pose, out, skinIndex) {
    const world = worldMatrices(model, pose);
    const skin = model.skins && model.skins[skinIndex || 0];
    if (skin && out) {
      for (let k = 0; k < skin.joints.length; k++) {
        multiply(world[skin.joints[k]], skin.inverse.subarray(k * 16, k * 16 + 16), out.subarray(k * 16, k * 16 + 16));
      }
    }
    return world;
  }

  return { parse, restPose, sample, blend, worldMatrices, skeleton, multiply, compose };
}());
if (typeof module !== 'undefined') module.exports = ChefGlb;
