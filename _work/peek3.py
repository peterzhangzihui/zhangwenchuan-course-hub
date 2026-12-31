# -*- coding: utf-8 -*-
import json, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
d = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/app/data.json", encoding='utf-8'))
raw = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/raw72.json", encoding='utf-8'))
for n in (17, 40, 50):
    c = d['courses'][n-1]
    print('=====', n, c['title'], c['durs'])
    # 找 raw 对应
    for o in raw:
        if o['inner'].startswith(c['title']):
            for p in o['paras'][:26]: print('  ', p[:120])
            break
