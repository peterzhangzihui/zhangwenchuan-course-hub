# -*- coding: utf-8 -*-
import json, os
W = r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用"
d = json.load(open(os.path.join(W, 'app', 'data.json'), encoding='utf-8'))
os.makedirs(os.path.join(W, 'app'), exist_ok=True)
with open(os.path.join(W, 'app', 'data.js'), 'w', encoding='utf-8') as f:
    f.write('window.COURSE_DATA = ')
    json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
    f.write(';\n')
print('data.js bytes', os.path.getsize(os.path.join(W, 'app', 'data.js')))
# 只保留每门课的检索所需字段（精简版供 node 测试）
mini = []
for c in d['courses']:
    mini.append({'id': c['id'], 'no': c['no'], 'title': c['title'], 'subtitle': c['subtitle'], 'tag': c['tag'],
                 'pitch': c['pitch'], 'keywords': c['keywords'], 'queries': c['queries'], 'roles': c['roles'],
                 'industries': c['industries'], 'domain': c['domain'], 'audience': c['audience'], 'durs': c['durs'],
                 'benefits': c['benefits'], 'outline': ' '.join(x[1] for x in c['variants'][0]['outline'][:200])})
json.dump(mini, open(os.path.join(W, '_work', 'mini.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('mini ok', len(mini))
