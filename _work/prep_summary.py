# -*- coding: utf-8 -*-
"""规则抽取 + 生成给大模型做画像的压缩摘要"""
import json, re, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
clean = json.load(open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/clean58.json", encoding='utf-8'))
# 手动剔除：旧版 WorkBuddy数字员工实战（已被上市公司版替代）
clean = [c for c in clean if c['inner'] != 'WorkBuddy数字员工实战——从五步上岗到组织资产']
print('courses', len(clean))

LABEL_RE = re.compile(r'^[【\[]?(课程背景|课程收益|课程时间|课程对象|课程方式|课程工具|课程模型|课程大纲|课程信息|培训对象|课程时长|授课对象|授课时长|适合对象|课程目标|培训目标|课程特色|学员收益|课程定位|课程亮点|课程时长|授课讲师|讲师介绍|课程对象|课程收益)[】\]]?[:：]?')
def strip_bullet(s): return re.sub(r'^[\s•●·\-\u2022\u25cf]+', '', s).strip()

def parts_of(paras):
    roles = []
    cur = 'head'; buf = []
    for p in paras:
        m = LABEL_RE.match(p)
        if m:
            roles.append((cur, buf)); cur = m.group(1); buf = []
            rest = p[m.end():].strip()
            if rest: buf.append(rest)
        else:
            buf.append(p)
    roles.append((cur, buf))
    d = {}
    for r, b in roles:
        if r in d: d[r] = d[r] + b
        else: d[r] = b
    return d

out = []
for i, c in enumerate(clean, 1):
    v = c['variants'][0]
    paras = v['paras']
    d = parts_of(paras)
    def join(k, n=None, clean_b=True):
        b = d.get(k, [])
        if not b: return ''
        s = ' / '.join(p.strip() for p in b if p.strip())
        if n: s = s[:n]
        return s
    obj = join('课程对象') or join('培训对象') or join('授课对象') or join('适合对象') or ''
    ben = join('课程收益') or join('学员收益') or join('培训目标') or join('课程目标') or ''
    # 大纲一级标题：找 "第X讲/模块/单元" 之类
    outline = []
    for p in paras:
        t = p.strip()
        if re.match(r'^(第[一二三四五六七八九十\d]+[讲章部分篇天]|模块[一二三四五六七八九十\d]|单元[一二三四五六七八九十\d]|Part\s*\d|Day\s*\d|第[一二三四五六七八九十\d]+天)', t) and len(t) < 60:
            outline.append(t)
    out.append({'i': i, 'title': c['inner'], 'tag': c['tag'], 'durs': [x['dur'] for x in c['variants']],
                'obj': obj[:150], 'ben': ben[:600], 'outline': outline[:10],
                'has_obj': bool(obj), 'has_ben': bool(ben), 'bg': join('课程背景')[:200]})
json.dump(out, open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/summary.json",'w',encoding='utf-8'), ensure_ascii=False, indent=1)
print('no_obj', sum(1 for x in out if not x['has_obj']), 'no_ben', sum(1 for x in out if not x['has_ben']))
with open(r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/summary.txt",'w',encoding='utf-8') as f:
    for x in out:
        f.write(f"#{x['i']:02d} {x['title']} | 标签:{x['tag'] or '-'} | 时长:{','.join(x['durs'])}\n")
        f.write(f"  对象: {x['obj'][:100] or '（无）'}\n")
        f.write(f"  收益: {x['ben'][:260] or '（无）'}\n")
        f.write(f"  模块: {' ; '.join(x['outline'][:8]) or '（无）'}\n")
print('total chars', sum(len(x['title'])+len(x['obj'])+len(x['ben'])+len(''.join(x['outline'])) for x in out))
