#!/usr/bin/env python3
"""Read-only Douyin GLB / package preflight. Python 3.12, standard library only."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
import math
import os
from pathlib import Path
import re
import struct
import sys

MAIN_MAX = 4 * 1024 * 1024
CHAR_MAX = 250 * 1024
CHEF = 'chihuahua_chef.glb'
CLIPS = {'Idle', 'Hop_Turn', 'Cook_Toss', 'Happy_Jump', 'Angry_Shake'}
SKIP = {'.git', 'docs', 'scripts', 'renders', 'proposals'}
# Only the exact, previously inspected browser preview library copies get advisory DOM hits.
VENDOR = {
    'lib/three.min.js': '3a6602548c758cca4e2762d50e802a5400b4c663b6a638d76a9163598467ded4',
    'lib/GLTFLoader.js': '7c5ce2f5cf1e4cbf756bd6e90da538a6fd091a48dd2d2fd50edd7e3294e8af50',
}
# Controlled browser preview fallback in src/platform.js only; network, Blob, URL, and dynamic code still fail.
ADAPTERS = {'src/platform.js'}
ADAPTER_WEB = re.compile(r'^(?:(?:window|document|localStorage)\W|new(?:Image|Audio|AudioContext|webkitAudioContext)$)')
FORMATS = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
FILTERS = {9728: 'NEAREST', 9729: 'LINEAR', 9984: 'NEAREST_MIPMAP_NEAREST',
           9985: 'LINEAR_MIPMAP_NEAREST', 9986: 'NEAREST_MIPMAP_LINEAR',
           9987: 'LINEAR_MIPMAP_LINEAR'}


class Report:
    def __init__(self):
        self.counts = Counter()

    def log(self, level, text):
        self.counts[level] += 1
        print(f'[{level}] {text}')

    def finish(self):
        c = self.counts
        status = 'FAIL' if c['FAIL'] else 'WARN' if c['WARN'] else 'PASS'
        print(f"RESULT: {status} | {c['PASS']} PASS, {c['WARN']} WARN, {c['FAIL']} FAIL")
        return int(bool(c['FAIL']))


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def uint(n, what, low=0):
    require(type(n) is int and n >= low, f'{what}: expected integer >= {low}')
    return n


def at(items, i, what):
    require(isinstance(items, list) and uint(i, what) < len(items), f'{what}[{i}] out of range')
    return items[i]


def invalid_constant(s):
    raise ValueError('non-finite JSON value: ' + s)


def unpack_glb(data):
    require(len(data) >= 12, 'truncated GLB header')
    magic, version, length = struct.unpack_from('<4sII', data)
    require(magic == b'glTF', 'bad GLB magic')
    require(version == 2, 'GLB version must be 2')
    require(length == len(data), 'GLB length mismatch')
    pos = 12
    chunks = []
    while pos < length:
        require(pos + 8 <= length, 'truncated chunk header')
        size, tag = struct.unpack_from('<I4s', data, pos)
        pos += 8
        require(size % 4 == 0 and pos + size <= length, 'unaligned/truncated chunk')
        chunks.append((tag, memoryview(data)[pos:pos + size]))
        pos += size
    require([t for t, _ in chunks[:2]] == [b'JSON', b'BIN\0'], 'need JSON then BIN chunks')
    require(not any(t in (b'JSON', b'BIN\0') for t, _ in chunks[2:]), 'duplicate JSON/BIN chunk')
    doc = json.loads(bytes(chunks[0][1]).decode('utf-8'), parse_constant=invalid_constant)
    require(isinstance(doc, dict) and doc['asset']['version'] == '2.0', 'asset.version must be 2.0')
    bins = doc['buffers']
    require(isinstance(bins, list) and len(bins) == 1 and 'uri' not in bins[0],
            'project requires one internal buffer, no external URI')
    n = uint(bins[0]['byteLength'], 'buffer length', 1)
    raw = chunks[1][1]
    require(0 <= len(raw) - n <= 3 and not any(raw[n:]), 'BIN length/padding mismatch')
    for key in ('bufferViews', 'accessors', 'nodes', 'skins', 'meshes', 'textures',
                'images', 'samplers', 'animations', 'materials'):
        rows = doc.setdefault(key, [])
        require(isinstance(rows, list) and all(isinstance(x, dict) for x in rows), key + ' must be object array')
    return doc, raw[:n]


class Model:
    def __init__(self, data):
        self.d, self.raw = unpack_glb(data)
        self.views = []
        for i, view in enumerate(self.d['bufferViews']):
            require(view['buffer'] == 0, 'non-internal bufferView')
            require('EXT_meshopt_compression' not in view.get('extensions', {}), 'Meshopt not supported')
            offset = uint(view.get('byteOffset', 0), 'view offset')
            end = offset + uint(view['byteLength'], 'view length', 1)
            require(end <= len(self.raw), f'bufferView[{i}] outside BIN')
            if 'byteStride' in view:
                stride = uint(view['byteStride'], 'byteStride', 4)
                require(stride <= 252 and stride % 4 == 0, 'invalid byteStride')
            self.views.append((offset, end, view.get('byteStride')))

    def rows(self, ref, count, kind, width, sparse=False):
        start, end, step = at(self.views, ref['bufferView'], 'bufferView')
        fmt = struct.Struct('<' + FORMATS[kind] * width)
        require(not sparse or step is None, 'sparse buffer must be packed')
        step = step or fmt.size
        off = uint(ref.get('byteOffset', 0), 'accessor offset')
        alignment = fmt.size // width
        require(off % alignment == 0 and (start + off) % alignment == 0, 'misaligned accessor')
        start += off
        require(step >= fmt.size and start + step * (count - 1) + fmt.size <= end,
                'accessor outside bufferView / stride too short')
        return (fmt.unpack_from(self.raw, start + step * j) for j in range(count))

    def access(self, i, shape, kinds, expected=None, weights=False):
        a = at(self.d['accessors'], i, 'accessor')
        kind = a['componentType']
        count = uint(a['count'], 'accessor count', 1)
        require(count <= 5000000, 'accessor exceeds project safety limit')
        require(expected is None or expected == count, f'accessor[{i}] count mismatch')
        require(a['type'] == shape and kind in kinds, f'accessor[{i}] invalid type for {shape}')
        require(a.get('normalized', False) is (weights and kind != 5126), f'accessor[{i}] invalid normalized flag')
        width = WIDTH[shape]
        if 'bufferView' in a:
            base = self.rows(a, count, kind, width)
        else:
            require('sparse' in a and not a.get('byteOffset'), f'accessor[{i}] missing binary data')
            base = ((0,) * width for _ in range(count))
        changes = {}
        if 'sparse' in a:
            sp = a['sparse']
            n = uint(sp['count'], 'sparse count', 1)
            idx = sp['indices']
            t = idx['componentType']
            require(n <= count and t in (5121, 5123, 5125), 'invalid sparse count/type')
            ids = self.rows(idx, n, t, 1, True)
            vals = self.rows(sp['values'], n, kind, width, True)
            last = -1
            for (j,), val in zip(ids, vals):
                require(last < j < count, 'invalid sparse index')
                changes[j] = val
                last = j
        divisor = {5121: 255, 5123: 65535}.get(kind) if weights else None

        def decoded():
            for j, row in enumerate(base):
                row = changes.get(j, row)
                yield tuple(x / divisor for x in row) if divisor else row
        return count, decoded()

    def influences(self, attrs, count, limit, issues):
        groups = defaultdict(dict)
        for key, idx in attrs.items():
            if key.startswith(('JOINTS_', 'WEIGHTS_')):
                m = re.fullmatch(r'(JOINTS|WEIGHTS)_(0|[1-9][0-9]*)', key)
                require(m, f'bad semantic {key}')
                groups[int(m[2])][m[1]] = idx
        if not groups and limit is None:
            return 0
        require(limit is not None, 'joint attributes without bound skin')
        require(groups and sorted(groups) == list(range(len(groups))), 'missing JOINTS_0/WEIGHTS_0 or group gap')
        streams = []
        for k in sorted(groups):
            pair = groups[k]
            require(len(pair) == 2, f'JOINTS_{k}/WEIGHTS_{k} must be paired')
            js = self.access(pair['JOINTS'], 'VEC4', (5121, 5123), count)[1]
            ws = self.access(pair['WEIGHTS'], 'VEC4', (5121, 5123, 5126), count, True)[1]
            streams.append(zip(js, ws))
        peak = 0
        for j, entries in enumerate(zip(*streams)):
            active = set()
            total = 0.0
            for k, (joints, weights) in enumerate(entries):
                for bone, w in zip(joints, weights):
                    require(bone < limit, f'joint index {bone} out of range at vertex {j}')
                    require(math.isfinite(w) and 0 <= w <= 1, f'invalid weight at vertex {j}')
                    if w > 0:
                        require(bone not in active, f'duplicate active joint at vertex {j}')
                        active.add(bone)
                        total += w
                        if k:
                            issues.add('nonzero WEIGHTS_1+ not consumed by r146')
            require(active and abs(total - 1) <= 0.001, f'invalid weight sum at vertex {j}: {total:g}')
            peak = max(peak, len(active))
        return peak

    def geometry(self, issues, notes):
        d = self.d
        all_joints, sizes, bindings = set(), [], defaultdict(list)
        for skin in d['skins']:
            joints = skin['joints']
            require(isinstance(joints, list) and joints and len(joints) == len(set(joints)), 'empty/duplicate skin joints')
            for joint in joints:
                at(d['nodes'], joint, 'joint node')
            all_joints.update(joints)
            sizes.append(len(joints))
            if 'inverseBindMatrices' in skin:
                n, _ = self.access(skin['inverseBindMatrices'], 'MAT4', (5126,))
                require(n >= len(joints), 'too few inverse bind matrices')
        for node in d['nodes']:
            if 'mesh' in node:
                at(d['meshes'], node['mesh'], 'mesh')
            if 'skin' in node:
                bindings[node['mesh']].append(at(sizes, node['skin'], 'skin'))
        require(d['meshes'], 'no meshes')
        triangles = peak = 0
        for i, mesh in enumerate(d['meshes']):
            require(mesh['primitives'], f'mesh[{i}] has no primitives')
            for p in mesh['primitives']:
                require('KHR_draco_mesh_compression' not in p.get('extensions', {}), 'Draco not supported')
                attrs = p['attributes']
                nv, _ = self.access(attrs['POSITION'], 'VEC3', (5126,))
                n = nv
                if 'indices' in p:
                    n, indices = self.access(p['indices'], 'SCALAR', (5121, 5123, 5125))
                    require(all(x < nv for x, in indices), 'triangle index outside POSITION')
                    if d['accessors'][p['indices']]['componentType'] == 5125:
                        notes.add('uint32 indices need WebGL 2 or OES_element_index_uint')
                mode = uint(p.get('mode', 4), 'mode')
                if mode == 4:
                    require(n % 3 == 0, 'TRIANGLES count not divisible by 3')
                    triangles += n // 3
                elif mode in (5, 6):
                    require(n >= 3, 'short strip/fan')
                    triangles += n - 2
                else:
                    require(mode < 4, 'unknown primitive mode')
                    notes.add('points/lines counted as 0 triangles')
                peak = max(peak, self.influences(attrs, nv, min(bindings[i], default=None), issues))
        return triangles, len(all_joints), sizes, peak

    def filters(self, issues):
        d = self.d
        result = []
        for i, texture in enumerate(d['textures']):
            sampler = at(d['samplers'], texture['sampler'], 'sampler') if 'sampler' in texture else {}
            parts = []
            for key in ('magFilter', 'minFilter'):
                v = sampler.get(key)
                if v != 9728:
                    issues.add(f'texture[{i}] {key} must explicitly be 9728')
                parts.append(f'{key}={FILTERS.get(v, "UNSET/UNKNOWN")}({v})')
            result.append(f'texture[{i}] ' + ' '.join(parts))
            img = at(d['images'], texture['source'], 'image')
            if 'uri' in img or 'bufferView' not in img:
                issues.add('external/data URI image not supported by embedded-image bridge')
            else:
                start, end, _ = at(self.views, img['bufferView'], 'image view')
                if img.get('mimeType') == 'image/png':
                    raw = self.raw[start:end]
                    require(len(raw) >= 24 and raw[:8] == b'\x89PNG\r\n\x1a\n' and raw[12:16] == b'IHDR', 'bad PNG header')
                    w, h = struct.unpack_from('>II', raw, 16)
                    result[-1] += f' PNG={w}x{h}'
        return result


def inspect_glb(path, name, report):
    data = path.read_bytes()
    print(f'GLB {name} | bytes={len(data)}')
    model = Model(data)
    d = model.d
    chef = path.name.lower() == CHEF
    character = chef or bool(d['skins']) or path.stem.lower() in {'character', 'chef', 'hero', 'chihuahua'}
    issues, notes = set(), set()
    tri, joints, sizes, peak = model.geometry(issues, notes)
    filters = model.filters(issues)
    clips = [a.get('name') or f'<unnamed:{i}>' for i, a in enumerate(d['animations'])]
    require(all(isinstance(s, str) for s in clips), 'invalid animation name')
    print(f'  triangles={tri} joints={joints} skins={sizes} maxInfluences={peak}')
    print('  ' + ('; '.join(filters) or 'textures=none'))
    print('  animations=' + json.dumps(clips, ensure_ascii=False))
    if joints > 32:
        issues.add('joints > 32')
    if peak > 4:
        issues.add('maxInfluences > 4')
    if character:
        if len(data) > CHAR_MAX:
            issues.add(f'character > {CHAR_MAX} B')
        if not 900 <= tri <= 1400:
            notes.add('character triangles outside 900..1400')
        if not peak:
            issues.add('character has no active skinned mesh')
        if not filters:
            notes.add('no texture to verify NEAREST')
        if not clips:
            notes.add('no animation clips')
    if chef:
        if joints != 18:
            notes.add('chef target is 18 joints')
        if set(clips) != CLIPS or len(clips) != 5:
            notes.add('chef clip names/count differ from contract')
        if not any('PNG=128x128' in f for f in filters):
            notes.add('expected embedded 128x128 PNG')
    for note in sorted(notes):
        report.log('WARN', f'{name}: {note}')
    for error in sorted(issues):
        report.log('FAIL', f'{name}: {error}')
    if not issues and not notes:
        report.log('PASS', f'{name}: GLB 2.0 + asset limits')


# Lexical preflight only. Mask comments and literals but leave ${...} code visible.
TOKEN = re.compile(r'''//[^\n]*|/\*[\s\S]*?(?:\*/|$)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`|[{}]''')
TEMPLATE = re.compile(r'\\[\s\S]|`|\$\{')
JS_RISK = re.compile(r'''(?<![\w$])(?:
    (?:document|window|navigator|localStorage|sessionStorage|indexedDB|location|history)\s*(?:\?\.|\.|\[)
    |(?:self\s*\.\s*)?(?:URL|webkitURL)\s*\.\s*(?:createObjectURL|revokeObjectURL)\s*\(
    |(?:fetch|createImageBitmap|atob|btoa|alert|confirm|prompt|eval)\s*(?:\?\.)?\s*\(
    |new\s+(?:Image|Audio|AudioContext|webkitAudioContext|XMLHttpRequest|Blob|FileReader|URL|WebSocket|OffscreenCanvas|Function)\b
    |(?:HTMLCanvasElement|HTMLImageElement|HTMLElement|DOMParser)\b
)''', re.X)


def mask_js(text):
    chars = list(text)
    pos, tpl, depths = 0, False, []
    while True:
        m = (TEMPLATE if tpl else TOKEN).search(text, pos)
        if m is None:
            if tpl:
                chars[pos:] = re.sub(r'[^\n]', ' ', text[pos:])
            break
        token = m[0]
        if tpl:
            chars[pos:m.end()] = re.sub(r'[^\n]', ' ', text[pos:m.end()])
            if token == '${':
                depths.append(1)
                tpl = False
            elif token == '`':
                tpl = False
        elif token in ('{', '}'):
            if depths:
                depths[-1] += 1 if token == '{' else -1
                if depths[-1] == 0:
                    depths.pop()
                    tpl = True
        else:
            chars[m.start():m.end()] = re.sub(r'[^\n]', ' ', token)
            tpl = token == '`'
        pos = m.end()
    return ''.join(chars)


def inspect_js(path, name, report):
    data = path.read_bytes()
    vendor = name in VENDOR and hashlib.sha256(data).hexdigest() == VENDOR[name]
    code = mask_js(data.decode('utf-8-sig'))
    hits = {}
    for m in JS_RISK.finditer(code):
        token = re.sub(r'\s+', '', m[0])
        if name in ADAPTERS and ADAPTER_WEB.match(token):
            continue
        hits.setdefault(token, m.start())
    if hits:
        found = ', '.join(f'{key}@L{code.count(chr(10), 0, p)+1}' for key, p in hits.items())
        level = 'WARN' if vendor and not any(x.startswith(('eval(', 'newFunction')) for x in hits) else 'FAIL'
        report.log(level, f'{name}: browser/dynamic JS: {found}' + (' (pinned preview lib; verify adapter)' if vendor else ''))


def subpackages(root):
    path = root / 'game.json'
    if not path.is_file():
        return []
    require(not path.is_symlink(), 'game.json symlink')
    cfg = json.loads(path.read_text(encoding='utf-8-sig'))
    entries = cfg.get('subPackages', [])
    require(isinstance(entries, list), 'invalid subPackages')
    result = []
    for sub in entries:
        raw = sub['root'].rstrip('/')
        require(raw and '\\' not in raw and ':' not in raw and not set(raw.split('/')) & {'', '..', '.'},
                'invalid subpackage root')
        result.append(raw)
    return result


def walk(root, report):
    def onerror(e):
        report.log('FAIL', f'incomplete scan: {e}')
    for directory, dirs, names in os.walk(root, onerror=onerror, followlinks=False):
        base = Path(directory)
        dirs[:] = sorted(x for x in dirs if x.lower() not in SKIP)
        for x in dirs[:]:
            p = base / x
            if p.is_symlink() or (hasattr(p, 'is_junction') and p.is_junction()):
                dirs.remove(x)
                report.log('FAIL', f'linked directory not scanned: {p.relative_to(root)}')
        for x in sorted(names):
            lower = x.lower()
            if (lower in ('.git', 'readme.md') or lower.endswith(('.blend', '.preview.js'))
                    or (lower.startswith('preview') and lower.endswith('.html'))):
                continue
            p = base / x
            if p.is_symlink() or not p.is_file():
                report.log('FAIL', f'not a regular file: {p.relative_to(root)}')
                continue
            yield p


ERRORS = (OSError, ValueError, TypeError, KeyError, IndexError, AttributeError, struct.error, OverflowError, RecursionError)


def scan(root, report):
    if root.is_file():
        require(root.suffix.lower() == '.glb', 'expected a GLB or project directory')
        inspect_glb(root, root.name, report)
        return
    require(root.is_dir(), 'project directory does not exist')
    subs = subpackages(root)
    total = files = glbs = js = 0
    for p in walk(root, report):
        name = p.relative_to(root).as_posix()
        try:
            if not any(name == s or name.startswith(s + '/') for s in subs):
                total += p.stat().st_size
                files += 1
            if p.suffix.lower() == '.glb':
                glbs += 1
                inspect_glb(p, name, report)
            elif p.suffix.lower() in ('.js', '.mjs', '.cjs'):
                js += 1
                inspect_js(p, name, report)
        except ERRORS as e:
            report.log('FAIL', f'{name}: {type(e).__name__}: {e}')
    level = 'FAIL' if total > MAIN_MAX else 'WARN' if total >= MAIN_MAX * .9 else 'PASS'
    report.log(level, f'MAIN files={files} bytes={total}/{MAIN_MAX} ({total / MAIN_MAX:.1%}); GLB={glbs} JS={js}')
    if not glbs:
        report.log('WARN', 'no GLB to inspect')
    if not (root / 'game.js').is_file():
        report.log('WARN', 'no game.js: asset-only snapshot, not a runnable package')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('targets', nargs='*', type=Path,
                        help='project root (default: parent of scripts/) or one or more .glb files')
    args = parser.parse_args()
    targets = args.targets or [Path(__file__).resolve().parents[1]]
    report = Report()
    for target in targets:
        try:
            scan(target.resolve(), report)
        except ERRORS as e:
            report.log('FAIL', f'{target.name}: {type(e).__name__}: {e}')
    return report.finish()


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(errors='backslashreplace')
    sys.exit(main())
