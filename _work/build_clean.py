# -*- coding: utf-8 -*-
"""清理 72 组 → 最终课程系列（含时长变体）"""
import json, re, sys, io, difflib
from collections import defaultdict
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
raw = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/raw72.json", encoding='utf-8'))

# 1) 识别旧版重复（同一课不同标题）：相似度高 & 保留 mtime 较新
n = len(raw)
texts = ['\n'.join(o['paras']) for o in raw]
drop = {}
for i in range(n):
    for j in range(i+1, n):
        a, b = texts[i], texts[j]
        if abs(len(a)-len(b))/max(len(a),len(b),1) > 0.45: continue
        if difflib.SequenceMatcher(None, a[:6000], b[:6000]).quick_ratio() < 0.8: continue
        r = difflib.SequenceMatcher(None, a[:6000], b[:6000]).ratio()
        if r > 0.97:
            # 同系列（同名同版型）不同时长 → 变体，不丢弃
            if raw[i]['inner'] == raw[j]['inner']:
                continue
            older = i if raw[i]['file']['mtime'] < raw[j]['file']['mtime'] else j
            newer = j if older == i else i
            drop[older] = (round(r,3), raw[newer]['inner'][:36], raw[newer]['dur'])
print('DROPPED', len(drop))
for k,v in drop.items():
    print('  -', raw[k]['inner'][:44], raw[k]['dur'], '=>', v)

keep = [o for idx, o in enumerate(raw) if idx not in drop]
# 2) 系列合并：同 inner + 同名版型（括号）
def tag_of(o):
    f = o['file']['name']
    bags = re.findall(r'[\(（]([^\)）]*)[\)）]', f)
    bags = [b for b in bags if b != '分拆' and '版' in b or b in ('决策层','中高层','企业高管','业务骨干','ToB销售','开发版','有开发基础','非技术员工','有AI基础')]
    # 只取出现在 时长 之前的括号（版本/对象标签）
    m = re.search(r'》([^\-]*)-\d', f)
    mid = m.group(1) if m else ''
    t = []
    for b in re.findall(r'[\(（]([^\)）]*)[\)）]', mid):
        if b != '分拆': t.append(b)
    return '|'.join(t)

series = defaultdict(list)
for o in keep:
    series[(o['inner'], tag_of(o))].append(o)
print('\nSERIES', len(series))
for k, v in series.items():
    if len(v) > 1:
        print('  MULTI', k[0][:36], '| tag=', k[1], '|', [(x['dur'], x['file']['name'][-40:]) for x in v])

out = []
for k, v in series.items():
    # 主变体 = 最长时长（内容最全）
    def dval(d):
        m = re.match(r'([\d.]+)(天|H)', d)
        return float(m.group(1)) * (6 if m.group(2)=='天' else 1)
    v2 = sorted(v, key=lambda x: -dval(x['dur']))
    out.append({'inner': k[0], 'tag': k[1], 'variants': v2})
out.sort(key=lambda x: x['inner'])
print('FINAL COURSES', len(out))
json.dump(out, open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/clean58.json",'w',encoding='utf-8'), ensure_ascii=False)
