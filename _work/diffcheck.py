# -*- coding: utf-8 -*-
import json, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
raw = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/raw72.json", encoding='utf-8'))
want = ['AI智能体办公实战工作坊', 'WorkBuddy数字员工']
for o in raw:
    if any(w in o['inner'] for w in want):
        print('=====', o['inner'][:40], '|', o['dur'], '|', o['file']['rel'][-70:], '| paras', len(o['paras']), '| chars', sum(len(p) for p in o['paras']))
        for p in o['paras'][:18]:
            print('   ', p[:100])
