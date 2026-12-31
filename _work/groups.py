# -*- coding: utf-8 -*-
import json, re, sys, io, datetime
from collections import defaultdict
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
items = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/scan_fdw.json", encoding='utf-8'))
def norm(s):
    s = re.sub(r'[\s•·]', '', s).replace('（','(').replace('）',')')
    return s
def parse(it):
    f = it['name']
    m = re.search(r'《(.+?)》', f)
    inner = norm(m.group(1) if m else f)
    dur = re.search(r'-(\d+(?:\.\d+)?(?:天|H))', f)
    suffix = re.search(r'((?:\([^)]*\))?)-[\d.]+(?:天|H)', f)
    # 版型 = 括号内容, (分拆)
    brackets = re.findall(r'\(([^)]*)\)', f.replace('（','(').replace('）',')'))
    return inner, (dur.group(1) if dur else '?'), [b for b in brackets if b not in ('分拆',)]
g = defaultdict(list)
for it in items:
    inner, dur, br = parse(it)
    k = (inner, dur)
    g[k].append(it)
print('groups', len(g))
rows=[]
for (inner,dur), lst in sorted(g.items(), key=lambda x: x[0][0]):
    lst2 = sorted(lst, key=lambda x: (-x['mtime']))
    md5s = {}
    for x in lst2: md5s.setdefault(x['md5'], x)
    top = lst2[0]
    rows.append((inner,dur,len(lst),len(md5s), top['md5'], top['size'], datetime.datetime.fromtimestamp(top['mtime']).strftime('%m-%d %H:%M'), top['rel'][:70]))
for r in rows:
    print(f"{r[0][:46]:<48}| {r[1]:<5}| f{r[2]} m{r[3]} | {r[4]} {r[5]:>7} {r[6]} | {r[7][:60]}")
json.dump([{'inner':k[0],'dur':k[1],'files':v} for k,v in g.items()], open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/groups.json",'w',encoding='utf-8'), ensure_ascii=False, indent=1)
