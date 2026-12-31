# -*- coding: utf-8 -*-
import os, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
root = r'D:/Users/Neo/AI创业OPC/华师/宣传资料/张闻川老师的全部课纲（截止2026-11-15）'
for f in os.listdir(root):
    if '销售' in f and '对外' in f: print(repr(f), os.path.exists(os.path.join(root,f)))
