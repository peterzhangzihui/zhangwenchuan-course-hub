# -*- coding: utf-8 -*-
import json, re, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
clean = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/clean58.json", encoding='utf-8'))
for c in clean:
    txt = [p for v in c['variants'] for p in v['paras']]
    hits = [p for p in txt if ('贵司' in p or '专为' in p or '定制' in p) and len(p) < 160]
    if hits:
        print('##', c['inner'][:40])
        for h in hits[:4]: print('   >', h[:150])
