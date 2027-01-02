# -*- coding: utf-8 -*-
"""course-hub-dev 技能自检：文件齐全、脚本语法、版本声明、面板同步。

用法：python selfcheck.py          # 完整自检
      python selfcheck.py --version
"""
import os
import py_compile
import re
import sys

__version__ = '1.0.0'
HERE = os.path.dirname(os.path.abspath(__file__))

if '--version' in sys.argv:
    print('course-hub-dev v' + __version__)
    sys.exit(0)

sys.stdout.reconfigure(encoding='utf-8')
ok = True


def chk(cond, label):
    global ok
    print('  %-46s %s' % (label, 'OK' if cond else 'FAIL'))
    if not cond:
        ok = False


print('=' * 56)
print('course-hub-dev 技能自检  v%s' % __version__)
print('=' * 56)

must = [
    'SKILL.md', 'CHANGELOG.md',
    'references/course-hub-facts.md', 'references/delivery-template.md',
    'scripts/shot.py', 'scripts/verify_online.py', 'scripts/bump_asset.py',
    'scripts/check_cache.py', 'selfcheck.py',
]
print('文件:')
for f in must:
    chk(os.path.isfile(os.path.join(HERE, f)), f)

print('脚本语法:')
for f in [x for x in must if x.endswith('.py')]:
    try:
        py_compile.compile(os.path.join(HERE, f), doraise=True)
        chk(True, f)
    except Exception as e:
        chk(False, f + ' ' + str(e)[:40])

print('版本声明:')
txt = open(os.path.join(HERE, 'SKILL.md'), encoding='utf-8', newline='').read().replace('\r\n', '\n')
m = re.search(r'^version:[ \t]*(\S+)', txt, re.M)
dver = m.group(1).strip() if m else ''
chk(bool(dver), 'SKILL.md frontmatter version = %s' % (dver or '(缺)'))
chk(dver == __version__, 'selfcheck 版本与 SKILL.md 一致')

print()
print('面板同步请再跑: python scripts/check_cache.py')
print('总判定:', 'PASS' if ok else 'FAIL')
sys.exit(0 if ok else 1)
