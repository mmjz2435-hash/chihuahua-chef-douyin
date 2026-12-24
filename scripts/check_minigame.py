#!/usr/bin/env python3
"""Read-only V0.1 check. Run: python -B scripts/check_minigame.py [--strict-assets]."""
import argparse
from collections import Counter
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import struct
import sys
import zlib

ROOT = Path(__file__).resolve().parent.parent
JS_FILES = ('game.js', 'src/game.js', 'src/core.js', 'src/layout.js', 'src/config.js', 'src/particles.js', 'src/assets.js', 'src/audio.js', 'src/glb.js')
KB = 1024
MB = KB * KB
MAIN_LIMIT = 4 * MB
ART_LIMIT = 17 * MB // 10
MANIFEST = 'docs/ASSET_MANIFEST.md'
# V0.1 ASSET_MANIFEST §三: upper bounds per image, in KiB.
BUDGETS = {'bg_kitchen': 350, 'chef': 180, 'wok_empty': 90, 'dish': 90, 'guest': 90}


class Report:
    def __init__(self):
        self.counts = Counter()

    def log(self, level, message):
        self.counts[level] += 1
        print(f'[{level}] {message}')

    def finish(self):
        state = 'FAIL' if self.counts['FAIL'] else 'WARN' if self.counts['WARN'] else 'PASS'
        print('\nRESULT:', state, '|', ' '.join(f'{k}={self.counts[k]}' for k in ('PASS', 'WARN', 'FAIL')))
        return int(state == 'FAIL')


def read_text(path):
    data = path.read_text(encoding='utf-8-sig')
    if not data.strip():
        raise ValueError('空文件')
    return data


def invalid_constant(token):
    raise ValueError('非法 JSON 常量 ' + token)


def read_configs(root, report):
    game = {}
    for name in ('game.json', 'project.config.json'):
        try:
            obj = json.loads(read_text(root / name), parse_constant=invalid_constant)
            if not isinstance(obj, dict):
                raise ValueError('顶层必须是 JSON 对象')
        except (OSError, ValueError, RecursionError) as exc:
            report.log('FAIL', f'{name}: {exc}')
            continue
        report.log('PASS', f'{name}: JSON 合法')
        if name == 'game.json':
            game = obj
            if obj.get('deviceOrientation') != 'portrait':
                report.log('WARN', 'game.json: 本作应显式设置 deviceOrientation=portrait')
        elif not obj.get('appid') or obj['appid'] == 'touristappid':
            report.log('WARN', 'project.config.json: AppID 缺失或占位，不能认作真实项目授权')
    return game


# Mask comments and string literals without changing line/column offsets. This is
# a narrow portability lint, not a JS parser; keep ${...} expressions visible.
NONCODE = re.compile(r'''//[^\r\n]*|/\*[\s\S]*?\*/|'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|`(?:\\[\s\S]|[^`\\])*`''')
RULES = {
    'document.': r'document\s*\??\.',
    'window.localStorage': r'window\s*\??\.\s*localStorage\b',
    'new AudioContext': r'new\s+(?:window\s*\.\s*)?AudioContext\b',
    'fetch(': r'fetch\s*(?:\?\.\s*)?\(',
}
RULES = {key: re.compile(r'(?<![\w$])' + pattern) for key, pattern in RULES.items()}


def mask_literal(match):
    token = match.group()
    blank = re.sub(r'[^\r\n]', ' ', token)
    if token.startswith('`'):
        for expr in re.finditer(r'\$\{([^{}]*)\}', token):
            blank = blank[:expr.start(1)] + NONCODE.sub(mask_literal, expr[1]) + blank[expr.end(1):]
    return blank


def check_js(root, report):
    for name in JS_FILES:
        try:
            source = NONCODE.sub(mask_literal, read_text(root / name))
            if not source.strip():
                raise ValueError('没有可检查的 JS 语句')
        except (OSError, ValueError) as exc:
            report.log('FAIL', f'{name}: {exc}')
            continue
        hits = 0
        for label, regex in RULES.items():
            for match in regex.finditer(source):
                line = source.count('\n', 0, match.start()) + 1
                report.log('FAIL', f'{name}:{line} 浏览器专用调用 {label}，请经适配层分流')
                hits += 1
        if not hits:
            report.log('PASS', f'{name}: 未匹配四类禁用调用')


def subpackage_roots(game, report):
    specs = game.get('subPackages', [])
    if not isinstance(specs, list):
        report.log('FAIL', 'game.json: subPackages 必须为数组，按全包估算')
        return set()
    roots = set()
    for spec in specs:
        item = spec.get('root') if isinstance(spec, dict) else None
        if isinstance(item, str) and item.strip() and '\\' not in item:
            path = PurePosixPath(item)
            if path.parts and not path.is_absolute() and '..' not in path.parts:
                roots.add(path.as_posix())
                continue
        report.log('FAIL', 'game.json: 无效的 subPackages.root，未扣除该项')
    return roots


def check_package(root, game, report):
    # All other regular files count, even unused files. Do not follow directory links.
    excluded = {'.git', 'docs', 'scripts', 'preview.html', 'README.md'} | subpackage_roots(game, report)
    errors = []
    size = count = 0
    for base, dirs, files in os.walk(root, onerror=errors.append):
        for name in dirs[:] + files:
            path = Path(base) / name
            relative = path.relative_to(root).as_posix()
            skip = relative in excluded
            if not skip:
                try:
                    info = path.lstat()
                    if stat.S_ISLNK(info.st_mode) or getattr(info, 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
                        raise ValueError(f'{relative}: 链接/重解析点无法可靠计包')
                    if stat.S_ISREG(info.st_mode):
                        size += info.st_size
                        count += 1
                except (OSError, ValueError) as exc:
                    errors.append(exc)
                    skip = True
            if skip and name in dirs:
                dirs.remove(name)
    for error in errors:
        report.log('FAIL', f'计包异常: {error}')
    level = 'FAIL' if errors or size > MAIN_LIMIT else 'WARN' if size * 10 >= 9 * MAIN_LIMIT else 'PASS'
    delta = MAIN_LIMIT - size
    margin = f'剩余 {delta} B' if delta >= 0 else f'超标 {-delta} B'
    if errors:
        margin = '统计不完整，禁止据此判定达标'
    report.log(level, f'主包估算 {count} 文件，{size} B / {MAIN_LIMIT} B (4 MB)，{margin}；以 IDE 为准')


def load_manifest(root):
    rows = {}
    for line in read_text(root / MANIFEST).splitlines():
        cells = [s.strip().strip('`').strip() for s in line.strip().strip('|').split('|')]
        if not cells[0].isdigit() or len(cells) < 4:
            continue
        name = cells[1]
        dim = re.fullmatch(r'([1-9]\d*)\s*[xX×]\s*([1-9]\d*)', cells[3])
        if not re.fullmatch(r'[a-z0-9_]+\.png', name) or not dim or name in rows:
            raise ValueError(f'第 {cells[0]} 行文件名、尺寸异常或重复')
        stem = name[:-4]
        group = stem if stem in BUDGETS else stem.split('_')[0]
        if group not in BUDGETS:
            raise ValueError(f'{name}: 未定义单图预算')
        rows[name] = (tuple(map(int, dim.groups())), BUDGETS[group] * KB)
    if len(rows) != 12:
        raise ValueError(f'解析到 {len(rows)} 项，应为 12 项，请核对表格')
    return rows


def png_dimensions(path):
    with path.open('rb') as stream:
        header = stream.read(33)
    if len(header) != 33 or header[:16] != b'\x89PNG\r\n\x1a\n\0\0\0\rIHDR':
        raise ValueError('不是 PNG 或 IHDR 缺失/截断')
    if zlib.crc32(header[12:29]) != struct.unpack_from('>I', header, 29)[0]:
        raise ValueError('IHDR 校验码错误')
    width, height = struct.unpack_from('>II', header, 16)
    if not (0 < width < 2**31 and 0 < height < 2**31):
        raise ValueError('IHDR 宽高非法')
    return width, height


def check_assets(root, report, strict):
    try:
        rows = load_manifest(root)
    except (OSError, ValueError) as exc:
        report.log('FAIL', f'{MANIFEST}: {exc}')
        return
    folder = root / 'assets' / 'img'
    try:
        # Compare actual directory entries: Windows otherwise hides case mismatches.
        actual = {p.name for p in folder.iterdir() if p.suffix.lower() == '.png'}
    except FileNotFoundError:
        actual = set()
    except OSError as exc:
        report.log('FAIL', f'{folder}: {exc}')
        return
    soft = 'FAIL' if strict else 'WARN'
    total = missing = invalid = mismatch = over = 0
    for name, (expected, budget) in rows.items():
        target = f'{expected[0]}x{expected[1]}，≤{budget // KB} KB'
        if name not in actual:
            missing += 1
            report.log(soft, f'{name}: 缺失（目标 {target}）')
            continue
        path = folder / name
        issues = []
        details = []
        try:
            size = path.stat().st_size
            total += size
            details.append(f'{size} B')
            if size > budget:
                over += 1
                issues.append(f'体积超标 {size - budget} B')
            dims = png_dimensions(path)
            details.append(f'{dims[0]}x{dims[1]}')
            if dims != expected:
                mismatch += 1
                issues.append('尺寸不符')
            level = soft if issues else 'PASS'
        except (OSError, ValueError) as exc:
            invalid += 1
            issues.append(str(exc))
            level = 'FAIL'
        report.log(level, f'{name}: ' + '，'.join(details + [f'目标 {target}'] + issues))
    for name in sorted(actual - rows.keys()):
        report.log('WARN', f'{name}: 清单外 PNG，不计入 12 图小计，仍计入包体')
    level = 'FAIL' if invalid else soft if missing or mismatch or over or total > ART_LIMIT else 'PASS'
    delta = f'，总量超标 {total - ART_LIMIT} B' if total > ART_LIMIT else ''
    report.log(level, f'清单图 {len(rows)-missing}/12 在位，缺失 {missing}，异常 {invalid}，'
               f'尺寸不符 {mismatch}，单图超标 {over}；{total} B / {ART_LIMIT} B (1.7 MB){delta}')


def main():
    parser = argparse.ArgumentParser(description='吉娃娃大厨 | 抖音原生小游戏只读体检')
    parser.add_argument('--strict-assets', action='store_true', help='正式美术检查：缺图、尺寸或预算偏差也判 FAIL')
    args = parser.parse_args()
    report = Report()
    print(f'工程: {ROOT}\n[1/4] 配置')
    game = read_configs(ROOT, report)
    print('[2/4] JS 入口与跨端静态检查（不代替编译）')
    check_js(ROOT, report)
    print('[3/4] 主包原始字节（90% 预警，超过 4 MB 失败）')
    check_package(ROOT, game, report)
    print('[4/4] PNG 清单 / IHDR |', '正式素材' if args.strict_assets else '预览允许缺图')
    check_assets(ROOT, report, args.strict_assets)
    return report.finish()


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(errors='backslashreplace')
    sys.exit(main())
