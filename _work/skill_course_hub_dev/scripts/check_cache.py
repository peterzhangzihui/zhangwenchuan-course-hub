# -*- coding: utf-8 -*-
"""比对技能面板缓存与磁盘上的 description / version 是否一致。

用法：python scripts/check_cache.py
通过时输出：★面板已同步到 vX.Y.Z
"""
import json
import os
import re
import sys

__version__ = '1.0.0'
NAME = 'course-hub-dev'

if '--version' in sys.argv:
    print('check_cache.py v' + __version__)
    sys.exit(0)

sys.stdout.reconfigure(encoding='utf-8')

S = os.path.expanduser('~/.workbuddy/skills/' + NAME)
txt = open(os.path.join(S, 'SKILL.md'), encoding='utf-8', newline='').read().replace('\r\n', '\n')
m = re.match(r'^---\n(.*?)\n---\n', txt, re.S)
fm = m.group(1)

lines = fm.split('\n')
desc, in_desc = [], False
for ln in lines:
    if ln.startswith('description:'):
        desc.append(ln[len('description:'):].strip())
        in_desc = True
    elif in_desc and re.match(r'^[a-zA-Z_-]+:', ln):
        in_desc = False
    elif in_desc:
        desc.append(ln.strip())
disk = ' '.join(x for x in desc if x).strip()

m2 = re.search(r'^version:[ \t]*(\S+)', fm, re.M)
dver = m2.group(1).strip().strip('"\'') if m2 else ''

cache_path = os.path.expanduser('~/.workbuddy/.skill-list-cache.json')
try:
    cache = json.load(open(cache_path, encoding='utf-8'))
    hits = [x for x in cache.get('results', []) if x.get('name') == NAME]
except Exception as e:
    print('读缓存失败:', e)
    sys.exit(1)

if not hits:
    print('面板缓存里还没有 %s —— 等几秒让客户端扫描，或确认 SKILL.md 已落盘' % NAME)
    sys.exit(1)

r = hits[0]
cver = str(r.get('version', '')).strip()
print('磁盘 version :', dver or '(未声明)')
print('缓存 version :', cver or '(未声明)')
print('磁盘 description 长度:', len(disk), ' 缓存:', len(r.get('description', '')))
dok = disk == r.get('description', '')
vok = bool(dver) and dver == cver
if dok and vok:
    print('判定: ★面板已同步到 v%s' % cver)
    sys.exit(0)
print('判定: ★未同步（description %s / version %s）' % ('一致' if dok else '不一致', '一致' if vok else '不一致'))
print('      → 等几秒让客户端重新扫描 SKILL.md，再跑一次')
if not dok:
    print('      → description 以磁盘为准：直接复制 SKILL.md 的 description 到缓存不必，客户端会重扫')
sys.exit(1)
