# -*- coding: utf-8 -*-
"""课程大纲库 · 管理员工具（仅本机使用，零第三方依赖）

用法（在本目录下执行）：
  python add_course.py list
  python add_course.py add "D:\\path\\新课纲-对外.docx" [--domain 办公提效] [--industry 制造] [--roles 中高层管理] [--tag 国企版]
  python add_course.py remove 59

说明：
  - 仅读写 ../app/data.json 与 ../app/data.js，不改动 Word 原文件
  - 学员端是纯静态页，没有任何写入入口；增删课只在本机由管理员执行
  - 增删完成后，重新发布 app 目录即可（或直接把 app 文件夹发给别人离线打开）
"""
import sys, io, os, re, json, zipfile, argparse
import xml.etree.ElementTree as ET

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.normpath(os.path.join(HERE, '..', 'app'))
DATA_JSON = os.path.join(APP, 'data.json')
DATA_JS = os.path.join(APP, 'data.js')
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'

LABELS = ['课程背景', '课程收益', '课程时间', '课程对象', '课程方式', '课程工具', '课程模型', '课程大纲', '课程信息',
          '培训对象', '课程时长', '授课对象', '授课时长', '适合对象', '课程目标', '培训目标', '课程特色', '学员收益',
          '课程定位', '需求确认', '基础信息', '课程亮点']
LAB = '|'.join(sorted(LABELS, key=len, reverse=True))
LABEL_RE = re.compile(r'^(?:[一二三四五六七八九十]+[、.．]\s*)?[【\[]?(' + LAB + r')[】\]]?\s*[:：]?')
BULLET = re.compile(r'^[\s•●·\-\u2022\u25cf]+')


def read_docx(path):
    """纯标准库解析 docx，返回段落文本列表"""
    with zipfile.ZipFile(path) as z:
        xml = z.read('word/document.xml')
    root = ET.fromstring(xml)
    out = []
    for p in root.iter(W + 'p'):
        s = ''.join(t.text or '' for t in p.iter(W + 't')).strip()
        s = re.sub(r'\s+', ' ', s)
        if s:
            out.append(s)
    return out


def parse_docx(path):
    paras = read_docx(path)
    roles, cur, buf = [], 'head', []
    for p in paras:
        m = LABEL_RE.match(p)
        if m and len(p) < 24:
            roles.append((cur, buf)); cur = m.group(1); buf = []
            rest = p[m.end():].strip()
            if rest:
                buf.append(rest)
        elif m and len(p) >= 24 and m.group(1) not in ('课程信息',):
            roles.append((cur, buf)); cur = m.group(1); buf = [p[m.end():].strip()]
        else:
            buf.append(p)
    roles.append((cur, buf))
    d = {}
    for r, b in roles:
        d.setdefault(r, []).extend(b)
    d['需求确认'] = []

    def J(keys):
        for k in keys:
            if d.get(k):
                return [x for x in d[k] if x.strip()]
        return []

    info = [BULLET.sub('', x).strip() for x in (d.get('课程信息', []) + d.get('基础信息', []))]

    def from_info(kw):
        for x in info:
            m = re.search(kw + r'\s*[:：]\s*(.+)', x)
            if m:
                return m.group(1).strip()
        return ''

    audience = (J(['课程对象', '培训对象', '授课对象', '适合对象']) or [''])[0] or from_info('对象')
    time_text = (J(['课程时间', '课程时长', '授课时长']) or [''])[0] or from_info('时间') or from_info('时长')
    method = (J(['课程方式', '授课方式']) or [''])[0] or from_info('方式')
    benefits = [BULLET.sub('', x) for x in (J(['课程收益', '学员收益', '培训目标', '课程目标'])) if x.strip()]
    background = [BULLET.sub('', x) for x in J(['课程背景']) if x.strip()]
    outline_txt = J(['课程大纲'])
    if not outline_txt:
        for i, p in enumerate(paras):
            if re.match(r'^(第[一二三四五六七八九十\d]+[讲章部分篇]|模块[一二三四五六七八九十\d]|第一部分|Day\s*\d|第一天)', p):
                outline_txt = paras[i:]
                break
    outline_txt = [p for p in outline_txt if not (LABEL_RE.match(p) and len(p) < 12)]

    def lvl(p):
        if re.match(r'^(导入篇|开篇|导入|结语|收尾|收束|结课|尾声|总结篇|课程总结|结尾篇)', p):
            return 0
        if re.match(r'^(第[一二三四五六七八九十\d]+\s*[讲章部分篇]|模块[一二三四五六七八九十\d]|第[一二三四五六七八九十\d]+天|第一[部分天]|Day\s*\d)', p):
            return 0
        if re.match(r'^[一二三四五六七八九十]+[、.．]\s*\S', p):
            return 1
        if re.match(r'^[（(][一二三四五六七八九十]+[）)]', p):
            return 2
        if re.match(r'^\d+[.、．]\s*\S', p):
            return 2
        if re.match(r'^\d+[）)]\s*\S', p):
            return 3
        if re.match(r'^[（(]\d+[）)]', p):
            return 3
        return 4

    outline = [[lvl(x), x] for x in outline_txt]
    return {'audience': audience, 'time_text': time_text, 'method': method, 'benefits': benefits,
            'background': background, 'outline': outline}


DOMAIN_RULES = [
    (['合规', '红线', '风控'], '安全合规'),
    (['销售', '营销', '获客', '成交'], '营销销售'),
    (['数据', '报表', 'Excel', '经营分析', '可视化'], '数据分析'),
    (['工作流', '自动化', '定时'], '工作流自动化'),
    (['智能体', 'Agent', 'Skill', 'MCP', 'Dify', '扣子', 'Coze', '数字员工'], '智能体开发'),
    (['创业', 'OPC', '一人公司', '变现'], '创业'),
    (['战略', '管理者', '团队', '领导力', '组织'], '管理战略'),
    (['大学生', '学习', '简历', '求职'], '学习成长'),
    (['人才', '紫领'], '人才培养'),
    (['产品', '竞品', '自研'], '产品创新'),
    (['趋势', '认知', '通识', '第一课', '智能化', '素养'], '趋势认知'),
]
IND_WORDS = ['制造', '金融', '政务', '教育', '医疗', '大健康', '电力', '运营商', '电信', '交通', '门店', '图书', '大学生', '国企']
ROLE_WORDS = ['高管', '决策层', '中高层', '中层', '管理者', '基层', '骨干', '全员', '销售', '营销', '财务', '人力', '考核',
              '行政', '公文', '创业者', '创始人', '政务人员', '工会干部', '技术开发', '产品研发', '市场战略', '在校大学生']


def guess_fields(title, subtitle, text, filename, benefits):
    head = (title + ' ' + subtitle).lower()
    dom = None
    for kws, d in DOMAIN_RULES:
        if any(k.lower() in head for k in kws):
            dom = d
            break
    if not dom:
        for kws, d in DOMAIN_RULES:
            if any(k.lower() in text.lower() for k in kws):
                dom = d
                break
    dom = dom or '办公提效'
    inds = [w for w in IND_WORDS if w in (title + text[:600] + filename)]
    inds = inds[:3] or ['通用']
    inds = ['通用' if w == '国企' else w for w in inds]
    roles = [w for w in ROLE_WORDS if w in (title + text[:1200] + filename)][:4]
    if not roles:
        roles = ['全员']
    kws = []

    def add(w):
        w = (w or '').strip(' ——-、，。')
        if w and 2 <= len(w) <= 14 and w not in kws:
            kws.append(w)

    if title and len(title) <= 16:
        add(title)
    if subtitle and len(subtitle) <= 16:
        add(subtitle)
    for b in benefits[:5]:
        seg = re.split(r'[：:，。；]', b)[0].strip()
        if 3 <= len(seg) <= 10:
            add(seg)
    for r in roles[:2]:
        add(r)
    for i in inds[:1]:
        add(i)
    kws = kws[:8]
    return dom, inds, roles, kws


def load_data():
    return json.load(open(DATA_JSON, encoding='utf-8'))


def save_data(data):
    json.dump(data, open(DATA_JSON, 'w', encoding='utf-8'), ensure_ascii=False)
    with open(DATA_JS, 'w', encoding='utf-8') as f:
        f.write('window.COURSE_DATA = ')
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')


def cmd_list(data, args):
    print(f"共 {len(data['courses'])} 门课程：")
    for c in data['courses']:
        print(f"  No.{c['no']:<3} {c['title'][:34]:<36} | {'/'.join(c['durs']):<10} | {c.get('tag', '') or '-':<8} | {c['domain']}")


def cmd_add(data, args):
    path = args.docx
    if not os.path.isfile(path):
        print('找不到文件：', path); return
    name = os.path.basename(path)
    m = re.search(r'《(.+?)》', name)
    inner = m.group(1) if m else os.path.splitext(name)[0]
    main, _, sub = inner.partition('——')
    dur = re.search(r'-(\d+(?:\.\d+)?(?:天|H))', name)
    dur = dur.group(1) if dur else (args.dur or '1天')
    tag = args.tag
    if not tag:
        mm = re.search(r'》\s*[\(（]([^\)）]+)[\)）]\s*-', name)
        tag = mm.group(1) if mm else ''
    pd = parse_docx(path)
    text = '\n'.join(pd['background']) + '\n' + '\n'.join(pd['benefits']) + '\n' + '\n'.join(x[1] for x in pd['outline'][:80])
    dom, inds, roles, kws = guess_fields(main, sub, text, name, pd['benefits'])
    if args.domain: dom = args.domain
    if args.industry: inds = [x.strip() for x in args.industry.replace('，', ',').split(',') if x.strip()]
    if args.roles: roles = [x.strip() for x in args.roles.replace('，', ',').split(',') if x.strip()]
    if args.keywords: kws = [x.strip() for x in args.keywords.replace('，', ',').split(',') if x.strip()]
    pitch = args.pitch or (pd['benefits'][0][:26] if pd['benefits'] else (sub or main)[:24])
    no = max([c['no'] for c in data['courses']] + [0]) + 1
    course = {
        'id': f'c{no:02d}', 'no': no, 'title': main.strip(), 'subtitle': sub.strip(), 'tag': tag,
        'domain': dom, 'industries': inds, 'roles': roles, 'pitch': pitch, 'keywords': kws,
        'queries': [f'{inds[0]}的{roles[0]}想了解{main.strip()}', f'想上{main.strip()}这门课'],
        'audience': pd['audience'] or ('；'.join(roles)), 'time_text': pd['time_text'], 'method': pd['method'],
        'background': pd['background'][:6], 'benefits': pd['benefits'][:9],
        'variants': [{'dur': dur, 'dur_label': dur.replace('H', '小时'), 'source': name,
                      'outline': pd['outline'], 'chars': sum(len(x[1]) for x in pd['outline'])}],
        'durs': [dur],
    }
    data['courses'].append(course)
    data['meta']['total'] = len(data['courses'])
    save_data(data)
    print(f"\n已添加 No.{no}《{course['title']}》")
    print(f"  时长 {dur} | 领域 {dom} | 行业 {'/'.join(inds)} | 角色 {'/'.join(roles)}")
    print(f"  大纲 {len(pd['outline'])} 行 | 收益 {len(pd['benefits'])} 条 | 关键词 {'、'.join(kws)}")
    print("  自动生成的画像较粗：如需更准的关键词/典型问法，可在 app/data.json 里改该课程，或让 AI 助手补全后重新生成 data.js。")


def cmd_remove(data, args):
    no = int(args.no)
    before = len(data['courses'])
    data['courses'] = [c for c in data['courses'] if c['no'] != no]
    if len(data['courses']) == before:
        print('未找到 No.', no); return
    data['meta']['total'] = len(data['courses'])
    save_data(data)
    print(f'已删除 No.{no}，剩余 {len(data["courses"])} 门')


def main():
    ap = argparse.ArgumentParser(description='课程大纲库 · 管理员工具')
    sub = ap.add_subparsers(dest='cmd')
    a = sub.add_parser('list'); a.set_defaults(func=cmd_list)
    b = sub.add_parser('add'); b.add_argument('docx'); b.add_argument('--domain'); b.add_argument('--industry')
    b.add_argument('--roles'); b.add_argument('--keywords'); b.add_argument('--tag'); b.add_argument('--pitch')
    b.add_argument('--dur'); b.set_defaults(func=cmd_add)
    c = sub.add_parser('remove'); c.add_argument('no'); c.set_defaults(func=cmd_remove)
    args = ap.parse_args()
    if not args.cmd:
        ap.print_help(); return
    data = load_data()
    args.func(data, args)
    print('\n下一步：本地直接打开 app/index.html 预览；要上线则重新发布 app 目录（在 WorkBuddy 里说“重新发布课程大纲库”）。')


if __name__ == '__main__':
    main()
