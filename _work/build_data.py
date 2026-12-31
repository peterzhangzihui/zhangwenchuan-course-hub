# -*- coding: utf-8 -*-
"""组装最终 data.json：结构化字段 + 脱敏 + 大纲层级 + 检索文本"""
import json, re, sys, io, os
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
W = r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用"
clean = json.load(open(os.path.join(W, '_work', 'clean58.json'), encoding='utf-8'))
profiles = {p['i']: p for p in json.load(open(os.path.join(W, '_work', 'profiles.json'), encoding='utf-8'))}
# 剔除：旧版 WorkBuddy数字员工实战（已被“场景实战·上市公司版”替代）
clean = [c for c in clean if c['inner'] != 'WorkBuddy数字员工实战——从五步上岗到组织资产']
# clean58 顺序需与 summary 编号一致；summary.json 记录了 i -> title
summary = json.load(open(os.path.join(W, '_work', 'summary.json'), encoding='utf-8'))

# ---------- 脱敏 ----------
DESENS = [
    ('本课程专为富邦科技定制', '本课程专为企业定制'), ('富邦科技', '客户方'),
    ('长沙', '某'), ('与哈密的关联', '与西部算力枢纽的关联'), ('广西中烟', '某烟草企业'), ('长沙市人社局', '某市人社局'),
    ('哈密市政府', '某市政府'), ('哈密市', '某市'), ('玉溪电信', '某电信公司'), ('玉溪本地', '本地'), ('玉溪', '当地'),
    ('南京药企', '某医药企业'), ('新能源汽车零部件企业', '某汽车零部件企业'),
    ('对于中国移动这样', '对于大型运营商而言'), ('本课程专为移动的产品与研发团队设计', '本课程专为通信运营商的产品与研发团队设计'),
    ('为中国移动自研AI产品', '为运营商自研AI产品'), ('明确中国移动在生态中的卡位机会', '明确运营商在生态中的卡位机会'),
    ('结合移动自身优势', '结合运营商自身优势'), ('移动内部AI产品现状诊断', '运营商内部AI产品现状诊断'),
    ('选取移动内部某款产品', '选取运营商内部某款产品'), ('结合移动优势', '结合运营商优势'),
    ('利用移动云网优势', '利用运营商云网优势'), ('中国移动自研AI产品的破局之道', '运营商自研AI产品的破局之道'),
    ('中国移动', '某通信运营商'),
]
def desens(s):
    for a, b in DESENS: s = s.replace(a, b)
    return s

LABELS = ['课程背景','课程收益','课程时间','课程对象','课程方式','课程工具','课程模型','课程大纲','课程信息','培训对象','课程时长','授课对象','授课时长','适合对象','课程目标','培训目标','课程特色','学员收益','课程定位','需求确认','基础信息','课程亮点']
LAB = '|'.join(sorted(LABELS, key=len, reverse=True))
LABEL_RE = re.compile(r'^(?:[一二三四五六七八九十]+[、.．]\s*)?[【\[]?(' + LAB + r')[】\]]?\s*[:：]?')
BULLET = re.compile(r'^[\s•●·\-\u2022\u25cf]+')

def parse_variant(paras, inner):
    roles, cur, buf = [], 'head', []
    for p in paras:
        m = LABEL_RE.match(p)
        if m and len(p) < 24:
            roles.append((cur, buf)); cur = m.group(1); buf = []
            rest = p[m.end():].strip()
            if rest: buf.append(rest)
        elif m and len(p) >= 24 and m.group(1) not in ('课程信息',):
            # 形如“课程背景：xxx”的长行
            roles.append((cur, buf)); cur = m.group(1); buf = [p[m.end():].strip()]
        else:
            buf.append(p)
    roles.append((cur, buf))
    d = {}
    for r, b in roles: d.setdefault(r, []).extend(b)
    # 需求确认段（客户定制核对信息）不对外展示
    if '需求确认' in d:
        d['需求确认'] = []
    def J(keys):
        for k in keys:
            if d.get(k): return [x for x in d[k] if x.strip()]
        return []
    def one(keys):
        v = J(keys); return (v[0] if v else '')
    # 课程信息块里的“时长/对象”行
    info = [BULLET.sub('', x).strip() for x in (d.get('课程信息', []) + d.get('基础信息', []))]
    def from_info(keyword):
        for x in info:
            m = re.search(keyword + r'\s*[:：]\s*(.+)', x)
            if m: return m.group(1).strip()
        return ''
    audience = one(['课程对象','培训对象','授课对象','适合对象']) or from_info('对象')
    time_text = one(['课程时间','课程时长','授课时长'])
    # 大纲：优先 课程大纲 段；否则从首个“第X讲/模块/第一部分/Day”段起
    outline_txt = J(['课程大纲'])
    if not outline_txt:
        for i, p in enumerate(paras):
            if re.match(r'^(第[一二三四五六七八九十\d]+[讲章部分篇]|模块[一二三四五六七八九十\d]|第一部分|Day\s*\d|第一天)', p):
                outline_txt = paras[i:]; break
    # 去掉大纲中混入的表尾标签
    outline_txt = [p for p in outline_txt if not (LABEL_RE.match(p) and len(p) < 12)]
    return {'d': d, 'audience': audience, 'time_text': time_text, 'outline_txt': outline_txt, 'time_info': from_info('时间') or from_info('时长'), 'method_info': from_info('方式')}

def lvl_of(p):
    if re.match(r'^(导入篇|开篇|导入|结语|收尾|收束|结课|尾声|总结篇|课程总结|结尾篇)', p): return 0
    if re.match(r'^(第[一二三四五六七八九十\d]+\s*[讲章部分篇]|模块[一二三四五六七八九十\d]|第[一二三四五六七八九十\d]+天|第一[部分天]|第[一二三四五六七八九十]+模块|Day\s*\d)', p): return 0
    if re.match(r'^[一二三四五六七八九十]+[、.．]\s*\S', p): return 1
    if re.match(r'^[（(][一二三四五六七八九十]+[）)]', p): return 2
    if re.match(r'^\d+[.、．]\s*\S', p): return 2
    if re.match(r'^\d+[）)]\s*\S', p): return 3
    if re.match(r'^[（(]\d+[）)]', p): return 3
    if p.startswith(('•','●','·','-')): return 4
    return 4

def dur_label(d):
    if d.endswith('H'): return d.replace('H','小时')
    return d

out = []
seq = 0
for idx, c in enumerate(clean, 1):
    p = profiles[idx]
    assert summary[idx-1]['title'] == c['inner'], (idx, summary[idx-1]['title'], c['inner'])
    main, _, sub = c['inner'].partition('——')
    # 每个时长版本独立成一门课（不再合并）
    for v in c['variants']:
        paras = [desens(x) for x in v['paras']]
        pv = parse_variant(paras, c['inner'])
        head = pv
        d = head['d']
        benefits = [BULLET.sub('', x) for x in (d.get('课程收益') or d.get('学员收益') or d.get('培训目标') or d.get('课程目标') or []) if x.strip()]
        if not benefits:
            if 'Token经营' in c['inner'] and '落地路径' in c['inner']:
                benefits = ['掌握Token经营的落地路径与场景选择：场景评估矩阵、优先级判断原则与本地重点行业场景',
                            '明确目标设定与考核激励机制', '理清资源投入与组织保障', '了解产品形态演进路径：基础Token供给→行业解决方案→联合运营']
            elif 'Token经济下的政企营销' in c['inner']:
                benefits = ['完成从“卖流量”到“卖Token”的认知升级，理解Token经营的时代背景与创新业务规律',
                            '掌握Token产品设计与第一单破冰方法', '掌握政企客户Token需求挖掘与解决方案设计', '掌握政企客户营销全流程落地与组织保障']
            elif '制造业企业数字化建设' in c['inner']:
                benefits = ['建立AI在制造业的认知地图，理解5个典型场景的价值', '掌握AI落地的三个判断标准',
                            '学会分层识别并推动AI在制造企业落地（约10分钟互动问答与总结）']
        background = [BULLET.sub('', x) for x in (d.get('课程背景') or []) if x.strip()]
        method = (d.get('课程方式') or d.get('授课方式') or [''])[0] or head['method_info']
        if not head['audience']:
            head['audience'] = '；'.join(p['roles']) + '（' + ' / '.join(p['industry']) + '）'
        outline = [[lvl_of(x), x] for x in pv['outline_txt'] if x.strip()]
        dlabel = dur_label(v['dur'])
        variant = {'dur': v['dur'], 'dur_label': dlabel, 'source': v['file']['name'],
                   'outline': outline, 'chars': sum(len(x[1]) for x in outline)}
        seq += 1
        course = {
            'id': f'c{seq:02d}', 'no': seq,
            'title': main.strip(), 'subtitle': sub.strip(), 'tag': c['tag'],
            'domain': p['domain'], 'industries': p['industry'], 'roles': p['roles'],
            'pitch': p['pitch'], 'keywords': p['keywords'], 'queries': p['queries'],
            'audience': head['audience'], 'time_text': head['time_text'] or head['time_info'], 'method': method,
            'background': background[:6], 'benefits': benefits[:9],
            'variants': [variant],
            'durs': [v['dur']],
        }
        st = '\n'.join([main, sub, c['tag'], p['pitch'], ' '.join(p['keywords']), ' '.join(p['queries']),
                        ' '.join(p['industry']), ' '.join(p['roles']), p['domain'], dlabel,
                        head['audience'], ' '.join(benefits),
                        ' '.join([x[1] for x in outline][:120])])
        course['_search'] = st
        out.append(course)

data = {'meta': {
    'name': '张闻川博士 · 课程大纲库',
    'generated': '2026-12-31',
    'total': len(out), 'version': '1.1',
    'source_files': 143,
    'source_groups': 72,
    'source_note': '来源：D:/Users/Neo/AI创业OPC/华师 目录下文件名含「对外」的 Word 课纲，共 143 份；按内容去重、剔除旧版后入库 60 门（每个时长版本独立成课，不合并）',
    'contact': {'name': '张闻川 博士', 'title': '企业AI智能提升实战专家', 'wechat': '', 'phone': '17773100423', 'email': 'peter1982.10@163.com'}
}, 'courses': out}

os.makedirs(os.path.join(W, 'app'), exist_ok=True)
json.dump(data, open(os.path.join(W, 'app', 'data.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('courses', len(out))
tot = sum(len(json.dumps(c, ensure_ascii=False)) for c in out)
print('approx bytes', tot)
miss = [(c['no'], c['title'][:20]) for c in out if not c['benefits']]
print('no benefits', miss)
miss2 = [(c['no'], c['title'][:20]) for c in out if not c['audience']]
print('no audience', miss2)
miss3 = [(c['no'], c['title'][:20], len(c['variants'][0]['outline'])) for c in out if len(c['variants'][0]['outline']) < 5]
print('thin outline', miss3)
# dump 检查样例
for n in (1, 24, 43):
    c = out[n-1]
    print('\n----', c['no'], c['title'], '|', c['tag'], '|', c['durs'])
    print(' audience:', c['audience'][:80]); print(' time:', c['time_text'], '| method:', c['method'][:40])
    print(' benefits:', len(c['benefits']), c['benefits'][:2])
    print(' outline[0:6]:', c['variants'][0]['outline'][:6])
