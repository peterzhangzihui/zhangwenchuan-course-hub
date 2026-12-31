# -*- coding: utf-8 -*-
"""按「只读 *-课件-* 目录下含对外的 docx」口径，把库重建为 46 门。
- 保留现有 45 门（来源文件名匹配）
- 新增 1 门：工作坊 -2天(分拆)-对外.docx（沿用同系列 2天 版的画像）
- 统一重写 source_rel / md5 / _search，清理 _auto，重新编号
"""
import os, re, sys, io, json, hashlib, shutil
APP_ROOT = r'D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用'
SRC_ROOT = r'D:/Users/Neo/AI创业OPC/华师'
sys.path.insert(0, os.path.join(APP_ROOT, 'admin'))
import add_course as AC

EXCLUDE_TOP = ('宣传资料', '需求收集', '其他老师')
COURSE_DIR = re.compile(r'^\d+-课件-')

def md5_of(path):
    h = hashlib.md5()
    with open(path, 'rb') as f:
        for c in iter(lambda: f.read(1 << 20), b''):
            h.update(c)
    return h.hexdigest()

def scan():
    out = {}
    for dp, dn, fn in os.walk(SRC_ROOT):
        rel = os.path.relpath(dp, SRC_ROOT)
        top = rel.split(os.sep)[0] if rel != '.' else ''
        if rel != '.':
            if top in EXCLUDE_TOP or not COURSE_DIR.match(top):
                dn[:] = []
                continue
        dn[:] = [d for d in dn if not d.startswith('~$')]
        for f in fn:
            if f.startswith('~$'):
                continue
            if '对外' in f and f.lower().endswith('.docx'):
                p = os.path.join(dp, f)
                out[f] = {'rel': os.path.relpath(p, SRC_ROOT), 'path': p, 'md5': md5_of(p), 'size': os.path.getsize(p)}
    return out

def dur_label(d):
    return d.replace('H', '小时') if d.endswith('H') else d

def make_search(c):
    v = c['variants'][0]
    return '\n'.join([c['title'], c.get('subtitle', ''), c.get('tag', '') or '', c.get('pitch', ''),
                      ' '.join(c.get('keywords', [])), ' '.join(c.get('queries', [])),
                      ' '.join(c.get('industries', [])), ' '.join(c.get('roles', [])), c.get('domain', ''),
                      v.get('dur_label', ''), c.get('audience', ''),
                      ' '.join(c.get('benefits', [])),
                      ' '.join(x[1] for x in v.get('outline', [])[:120])])

def main():
    files = scan()
    print('扫描到「对外」docx：', len(files))
    data = AC.load_data()
    pool = {c['variants'][0]['source']: c for c in data['courses']}

    # 备份
    bk = os.path.join(APP_ROOT, '_work', 'backup61_data.json')
    if not os.path.exists(bk):
        shutil.copyfile(os.path.join(APP_ROOT, 'app', 'data.json'), bk)
        shutil.copyfile(os.path.join(APP_ROOT, 'app', 'data.js'), os.path.join(APP_ROOT, '_work', 'backup61_data.js'))
        print('已备份 61 门版 → _work/backup61_data.json / .js')

    kept = [c for c in data['courses'] if c['variants'][0]['source'] in files]
    print('匹配现有：', len(kept), ' 磁盘未匹配：', len(set(files) - set(pool)))

    new_courses = []
    for name in sorted(set(files) - set(pool)):
        f = files[name]
        m = re.search(r'《(.+?)》', name)
        inner = m.group(1) if m else os.path.splitext(name)[0]
        main_t, _, sub_t = inner.partition('——')
        dm = re.search(r'-(\d+(?:\.\d+)?(?:天|H))', name)
        dur = dm.group(1) if dm else '1天'
        # 同系列兄弟课：同名 + 同时长
        sib = next((c for c in data['courses'] if c['title'] == main_t.strip() and c['durs'][0] == dur), None)
        assert sib is not None, ('找不到同系列兄弟课：' + name)
        pd = AC.parse_docx(f['path'])
        benefits = pd['benefits'][:9] or sib['benefits']
        course = {
            'title': main_t.strip(), 'subtitle': sub_t.strip(), 'tag': '分拆',
            'domain': sib['domain'], 'industries': list(sib['industries']), 'roles': list(sib['roles']),
            'pitch': sib['pitch'], 'keywords': list(sib['keywords']) + (['2天分拆'] if '2天分拆' not in sib['keywords'] else []),
            'queries': list(sib['queries']),
            'audience': pd['audience'] or sib['audience'], 'time_text': pd['time_text'] or sib['time_text'],
            'method': pd['method'] or sib['method'],
            'background': pd['background'][:6] or sib['background'], 'benefits': benefits,
            'variants': [{'dur': dur, 'dur_label': dur_label(dur), 'source': name,
                          'outline': pd['outline'], 'chars': sum(len(x[1]) for x in pd['outline']),
                          'md5': f['md5'], 'source_rel': f['rel']}],
            'durs': [dur],
        }
        new_courses.append(course)
        print('新增：', name[:70], '| 大纲', len(pd['outline']), '行 | 收益', len(benefits), '条 | 参考', sib['no'])

    # 组装顺序：原顺序保留，新增项插到兄弟课之后
    ordered = []
    for c in kept:
        ordered.append(c)
        for nc in new_courses:
            if not nc.get('_placed') and c['title'] == nc['title'] and c['durs'][0] == nc['durs'][0]:
                ordered.append(nc); nc['_placed'] = True
    for nc in new_courses:
        if not nc.get('_placed'):
            ordered.append(nc)
    assert len(ordered) == len(files), (len(ordered), len(files))

    mapping = {}
    for i, c in enumerate(ordered, 1):
        old = c.get('no')
        if old:
            mapping[old] = i
        v = c['variants'][0]
        f = files[v['source']]
        v['source_rel'] = f['rel']
        v['md5'] = f['md5']
        v['dur_label'] = dur_label(v['dur'])
        for k in ('_auto', '_placed'):
            c.pop(k, None)
        c['no'] = i
        c['id'] = 'c%02d' % i
        c['_search'] = make_search(c)
        # 字段顺序统一
        base_keys = ['id', 'no', 'title', 'subtitle', 'tag', 'domain', 'industries', 'roles', 'pitch',
                     'keywords', 'queries', 'audience', 'time_text', 'method', 'background', 'benefits',
                     'variants', 'durs', '_search']
        for k in base_keys:
            assert k in c, (c.get('no'), k)
        ordered[i - 1] = {k: c[k] for k in base_keys}
        ordered[i - 1]['variants'] = [{k: v[k] for k in ('dur', 'dur_label', 'source', 'outline', 'chars', 'md5', 'source_rel')}]

    data['courses'] = ordered
    data['meta']['total'] = len(ordered)
    data['meta']['version'] = '1.2'
    data['meta']['source_files'] = len(files)
    data['meta']['source_note'] = '来源：D:/Users/Neo/AI创业OPC/华师 下 *-课件-* 顶层目录中文件名含「对外」的 Word 课纲，共 %d 份；每份独立成课，不合并多时长。' % len(files)
    data['meta']['generated'] = '2026-12-31'

    AC.save_data(data)
    json.dump(mapping, open(os.path.join(APP_ROOT, '_work', 'remap61_to_46.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('\n新库课程数：', len(ordered))
    print('旧号→新号（仅保留的）：', json.dumps(mapping, ensure_ascii=False))
    # 缺失检查
    miss = [(c['no'], c['title']) for c in ordered if not c['benefits'] or not c['audience']]
    print('字段缺失：', miss)

if __name__ == '__main__':
    main()
