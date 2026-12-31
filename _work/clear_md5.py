# -*- coding: utf-8 -*-
import json
p = r'D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/app/data.json'
d = json.load(open(p, encoding='utf-8'))
for c in d['courses']:
    for v in c['variants']:
        v.pop('md5', None)
        v.pop('source_rel', None)
json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False)
print('cleared md5')
