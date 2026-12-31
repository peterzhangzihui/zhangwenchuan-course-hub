# -*- coding: utf-8 -*-
import json, re, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
raw = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/raw72.json", encoding='utf-8'))
LABELS = ['课程背景','课程收益','课程时间','课程对象','课程方式','课程工具','课程模型','培训目标','课程目标','适合对象','授课对象','课程时长','授课时长','课程大纲','讲师介绍','课程特色','课程亮点']
import collections
cnt = collections.Counter()
noobj=[]
for o in raw:
    hit = set()
    for p in o['paras'][:60]:
        for L in LABELS:
            if p.startswith(L) or p.startswith(L+'：') or p.startswith(L+':'):
                hit.add(L)
    for h in hit: cnt[h]+=1
    if not (hit & {'课程对象','适合对象','授课对象','培训目标','课程目标'}):
        noobj.append((o['inner'][:40], o['paras'][:14]))
print(cnt)
print('no audience/target:', len(noobj))
for x in noobj[:12]:
    print('---', x[0]); print('   ', ' | '.join(x[1]))
