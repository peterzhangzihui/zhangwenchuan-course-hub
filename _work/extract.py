# -*- coding: utf-8 -*-
"""提取 72 组代表课纲的正文与结构字段"""
import json, re, sys, io, difflib
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
import docx
groups = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/groups.json", encoding='utf-8'))
out = []
for gi, g in enumerate(groups):
    files = sorted(g['files'], key=lambda x: -x['mtime'])
    it = files[0]
    if it['name'].lower().endswith('.doc'):
        print('SKIP .doc', it['name']); continue
    try:
        d = docx.Document(it['path'])
    except Exception as e:
        print('ERR', it['rel'], e); continue
    paras = []
    for p in d.paragraphs:
        t = re.sub(r'\s+', ' ', p.text).strip()
        if t: paras.append(t)
    # tables appended as text after body
    tables = []
    for tb in d.tables:
        rows = []
        for r in tb.rows:
            rows.append([re.sub(r'\s+',' ',c.text).strip() for c in r.cells])
        tables.append(rows)
    out.append({'gi': gi, 'inner': g['inner'], 'dur': g['dur'], 'file': it, 'paras': paras, 'tables': tables})
json.dump(out, open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/raw72.json",'w',encoding='utf-8'), ensure_ascii=False)
print('extracted', len(out))
# similarity pairs
texts = ['\n'.join(o['paras']) for o in out]
pairs = []
for i in range(len(out)):
    for j in range(i+1, len(out)):
        a, b = texts[i], texts[j]
        if abs(len(a)-len(b)) / max(len(a),len(b),1) > 0.45: continue
        r = difflib.SequenceMatcher(None, a[:6000], b[:6000]).quick_ratio()
        if r < 0.7: continue
        r2 = difflib.SequenceMatcher(None, a[:6000], b[:6000]).ratio()
        if r2 > 0.55:
            pairs.append((round(r2,3), out[i]['inner'][:40], out[i]['dur'], out[j]['inner'][:40], out[j]['dur'], out[i]['file']['rel'][:50], out[j]['file']['rel'][:50]))
pairs.sort(reverse=True)
print('similar pairs', len(pairs))
for p in pairs: print(p[0], '|', p[1], p[2], '<=>', p[3], p[4])
