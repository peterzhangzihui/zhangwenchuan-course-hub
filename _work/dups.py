# -*- coding: utf-8 -*-
import json, re, io, sys
from collections import defaultdict
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
items = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/scan_fdw.json", encoding='utf-8'))
def norm(s):
    s = s.replace('《','').replace('》','')
    s = re.sub(r'[\s•·]', '', s)
    s = s.replace('（','(').replace('）',')')
    return s
def key(it):
    f = it['name']
    m = re.search(r'《(.+?)》', f)
    inner = m.group(1) if m else f
    inner = re.sub(r'张闻川老师?的?全部课纲.*','',inner)
    # split main title
    main = re.split(r'——|—|--', inner)[0]
    rest = inner[len(main):]
    dur = re.search(r'(\d+(?:\.\d+)?(?:天|H|小时)|[0-9.]+天)(?:\(分拆\))?', f)
    return norm(main), norm(rest), (dur.group(1) if dur else '')
g = defaultdict(list)
for it in items:
    k = key(it)
    g[(k[0], k[2])].append(it)
print('groups by main+dur:', len(g))
for (main,dur), lst in sorted(g.items(), key=lambda x:-len(x[1])):
    md5s = sorted(set(x['md5'] for x in lst))
    if len(lst) > 1 or len(md5s)>1:
        print(f"\n## {main} | {dur} | files={len(lst)} md5s={len(md5s)}")
        for x in lst:
            print('   ', x['md5'], x['size'], x['rel'][:95])
