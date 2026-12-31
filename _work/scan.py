# -*- coding: utf-8 -*-
"""扫描源目录 → scan_fdw.json
口径：只读 *-课件-* 顶层目录里文件名含「对外」的 Word；排除 宣传资料/需求收集/其他老师，忽略 ~$ 临时文件。
（宣传资料 是张博士对外发资料的归拢目录，不作为课纲库来源）
"""
import os, json, hashlib, re
ROOT = r"D:/Users/Neo/AI创业OPC/华师"
EXCLUDE_TOP = ('宣传资料', '需求收集', '其他老师')
COURSE_DIR = re.compile(r'^\d+-课件-')
out = []
for dp, dn, fn in os.walk(ROOT):
    rel = os.path.relpath(dp, ROOT)
    top = rel.split(os.sep)[0] if rel != '.' else ''
    if rel != '.' and (top in EXCLUDE_TOP or not COURSE_DIR.match(top)):
        dn[:] = []
        continue
    # skip temp/lock dirs
    dn[:] = [d for d in dn if not d.startswith('~$') and d not in ('.git',)]
    for f in fn:
        if f.startswith('~$'):
            continue
        low = f.lower()
        if '对外' in f and (low.endswith('.docx') or low.endswith('.doc')):
            p = os.path.join(dp, f)
            try:
                sz = os.path.getsize(p)
                mt = os.path.getmtime(p)
                h = hashlib.md5(open(p,'rb').read()).hexdigest()[:12]
            except Exception as e:
                sz, mt, h = -1, 0, str(e)
            out.append({'name': f, 'path': p, 'rel': os.path.relpath(p, ROOT), 'size': sz, 'mtime': mt, 'md5': h})
out.sort(key=lambda x: x['rel'])
json.dump(out, open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/scan_fdw.json",'w',encoding='utf-8'), ensure_ascii=False, indent=1)
print('count', len(out))
from collections import defaultdict
g = defaultdict(list)
for x in out: g[x['md5']].append(x['rel'])
print('unique md5', len(g))
for x in out:
    print(x['size'], x['md5'], x['rel'])
