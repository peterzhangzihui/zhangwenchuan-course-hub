# -*- coding: utf-8 -*-
import json, re, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
clean = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/clean58.json", encoding='utf-8'))
for c in clean:
    if 'AI办公产品自研策略课' in c['inner']:
        for p in c['variants'][0]['paras']:
            if '移动' in p: print('M>', p[:130])
    if '四阶跃迁' in c['inner']:
        ps = c['variants'][0]['paras']
        for i,p in enumerate(ps[:24]): print('F', i, p[:90])
