# -*- coding: utf-8 -*-
"""数据完整性 / 内容质量 / 隐私脱敏 测试：python tests/test_data.py"""
import os, sys, io, json, re
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
DATA = json.load(open(os.path.join(ROOT, 'app', 'data.json'), encoding='utf-8'))
courses = DATA['courses']
P = F = 0

def ok(cond, name, extra=''):
    global P, F
    if cond: P += 1; print('  PASS ' + name)
    else: F += 1; print('  FAIL ' + name + (' -> ' + str(extra) if extra else ''))

print('== 1. 结构完整性 ==')
ok(len(courses) == 46, '课程总数 = 46（只读 *-课件-* 目录；每份对外课纲独立成课，多时长不合并）', len(courses))
ok(len(set(c['id'] for c in courses)) == 46, 'id 唯一')
ok([c['no'] for c in courses] == list(range(1, 47)), 'no 连续 1..46')
ok(all(c['title'] and c['pitch'] and c['domain'] for c in courses), '标题/定位/领域非空')
ok(all(len(c['keywords']) >= 4 for c in courses), '关键词 >= 4', [c['no'] for c in courses if len(c['keywords']) < 4])
ok(all(len(c['queries']) >= 2 for c in courses), '典型问法 >= 2')
ok(all(c['audience'] for c in courses), '课程对象非空', [c['no'] for c in courses if not c['audience']])
ok(all(len(c['benefits']) >= 2 for c in courses), '培训目标/收益 >= 2', [c['no'] for c in courses if len(c['benefits']) < 2])
ok(all(c['industries'] and c['roles'] for c in courses), '行业/角色非空')
ok(all(len(c['variants']) >= 1 and len(c['variants'][0]['outline']) >= 4 for c in courses), '大纲 >= 4 行', [c['no'] for c in courses if len(c['variants'][0]['outline']) < 4])
ok(all(c.get('durs') == [v['dur'] for v in c['variants']] for c in courses), 'durs 与 variants 一致')
ok(all(len(c['variants']) == 1 for c in courses), '每门课仅一个时长版本（不合并）')
ok(DATA['meta']['total'] == len(courses), 'meta.total 与实际条数一致')
ok(all(c['variants'][0].get('source_rel', '').split('\\')[0].startswith(tuple(str(i) for i in range(10))) and '-课件-' in c['variants'][0].get('source_rel', '').split('\\')[0] for c in courses), '来源路径全部位于 *-课件-* 目录')
ok(all('宣传资料' not in c['variants'][0].get('source_rel', '') for c in courses), '无任何课程来自 宣传资料 目录')
ok(all(not c['variants'][0]['source'].startswith('~$') for c in courses), '无 ~$ 临时锁文件')
ok(len(set((c['variants'][0]['source'], c['variants'][0].get('md5')) for c in courses)) == 46, '来源文件名+MD5 无重复')
ok(all(len(c.get('_search', '')) > 200 for c in courses), '_search 检索文本齐全')
ok(all('_auto' not in c for c in courses), '无 _auto 残留字段')
ok(DATA['meta'].get('source_files') == 46, 'meta.source_files = 46')

ok(bool(DATA['meta'].get('contact', {}).get('phone')) and bool(DATA['meta'].get('contact', {}).get('email')), '联系方式已填写')
ok(all(set(c['durs']) <= {'0.5天', '1天', '2天', '3天', '4天', '1.5H'} for c in courses), '时长取值合法')
print('  多时长课程：', [(c['no'], '/'.join(c['durs'])) for c in courses if len(c['variants']) > 1])

print('\n== 2. 去重校验 ==')
keys = set((c['title'], c['tag'], c['durs'][0]) for c in courses)
ok(len(keys) == len(courses), '标题+版型+时长 无重复', len(courses) - len(keys))
titles = {}
for c in courses:
    titles.setdefault(c['title'], []).append(c['tag'])
dup = {k: v for k, v in titles.items() if len(v) > 1}
print('  同名不同版型（合法，按版型区分）：', dup if dup else '无')

print('\n== 3. 隐私与敏感内容脱敏 ==')
banned = ['富邦', '广西中烟', '哈密', '玉溪', '长沙', '中国移动', '南京药企', '新能源汽车零部件企业']
hits = []
raw = json.dumps(courses, ensure_ascii=False)
for b in banned:
    if b in raw: hits.append(b)
ok(not hits, '客户名已脱敏（富邦/广西中烟/哈密/玉溪/长沙/中国移动…）', hits)
ok('需求确认' not in raw, '内部“需求确认”段未外泄')
ok(all('课酬' not in raw and '内部资料' not in raw and '机密' not in raw for _ in [1]), '无“课酬/内部资料/机密”字样')

print('\n== 4. 前端资源一致性 ==')
for f in ['index.html', 'style.css', 'app.js', 'search.js', 'data.js', 'data.json']:
    ok(os.path.exists(os.path.join(ROOT, 'app', f)), '存在 app/' + f)
js = open(os.path.join(ROOT, 'app', 'data.js'), encoding='utf-8').read()
ok(js.startswith('window.COURSE_DATA = ') and len(js) > 300000, 'data.js 格式正确且与 data.json 同步（' + str(len(js)) + ' 字节）')
ok(json.dumps(DATA, ensure_ascii=False, separators=(',', ':')) in js, 'data.js 内容 == data.json')
html = open(os.path.join(ROOT, 'app', 'index.html'), encoding='utf-8').read()
for ref in ['data.js', 'search.js', 'app.js', 'style.css']:
    ok(ref in html, 'index.html 引用了 ' + ref)

print('\n== 5. 覆盖度统计 ==')
print('  领域分布：', dict(sorted({d: sum(1 for c in courses if c['domain'] == d) for d in set(c['domain'] for c in courses)}.items(), key=lambda x: -x[1])))
print('  行业分布：', dict(sorted({d: sum(1 for c in courses if d in c['industries']) for d in set(x for c in courses for x in c['industries'])}.items(), key=lambda x: -x[1])))
print('  总大纲行数：', sum(len(v['outline']) for c in courses for v in c['variants']))
print('  总字数（大纲）：', sum(len(x[1]) for c in courses for v in c['variants'] for x in v['outline']))

print('\n结果：%d 通过 / %d 失败' % (P, F))
sys.exit(1 if F else 0)
