# -*- coding: utf-8 -*-
import json, re, sys, io, collections
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
clean = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/clean58.json", encoding='utf-8'))
pat = re.compile(r'[\u4e00-\u9fa5]{2,6}(?:有限公司|集团|银行|电信|移动|联通|烟草|中烟|设计院|研究院|供电局|供电所|人社局|市政府|科技|股份)')
cnt = collections.Counter(); where = collections.defaultdict(set)
for c in clean:
    for v in c['variants']:
        for p in v['paras']:
            for m in pat.findall(p):
                cnt[m]+=1; where[m].add(c['inner'][:18])
for m,n in cnt.most_common(60):
    if n>=1: print(n, m, '|', ';'.join(list(where[m])[:2]))
