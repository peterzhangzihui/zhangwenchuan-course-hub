# -*- coding: utf-8 -*-
import json, re, sys, io, collections
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
clean = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/clean58.json", encoding='utf-8'))
kw = ['贵司','定制','内部资料','机密','保密','报价','课酬','微信','电话','联系人']
cnt = collections.Counter(); which = collections.defaultdict(set)
for c in clean:
    txt = '\n'.join('\n'.join(v['paras']) for v in c['variants'])
    for k in kw:
        n = txt.count(k)
        if n:
            cnt[k]+=n; which[k].add(c['inner'][:26])
for k in kw:
    print(k, cnt[k], len(which[k]), '|', '; '.join(list(which[k])[:6]))
