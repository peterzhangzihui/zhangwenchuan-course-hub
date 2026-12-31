# -*- coding: utf-8 -*-
"""课程大纲库 · 自动同步脚本

用法（在 admin 目录执行）：
  python sync.py                 # 只体检：扫描源目录，报告新增 / 变更 / 缺失 / 重复
  python sync.py --apply         # 体检 + 把确认是新课的文件自动入库（规则画像），重写 data.json / data.js
  python sync.py --root "D:\\其他目录"   # 指定源目录

它做的事：
  1. 只扫描 <root> 下 *-课件-* 顶层目录里文件名含「对外」的 .docx（排除 宣传资料/需求收集/其他老师，忽略 ~$ 临时文件）
  2. 与 app/data.json 已有课程比对（按来源文件名 + 内容 MD5）
  3. 报告：新增候选、内容已变更（同名文件 MD5 变了）、源文件缺失、重复文件
  4. --apply 时：把「新且不与现有课程高度相似」的文件自动入库（编号追加到末尾）
  5. 每次都写出 admin/audit_data.js（供 admin/audit.html 核对页使用）
"""
import os, sys, io, re, json, hashlib, difflib, datetime, argparse

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..'))
APP = os.path.join(ROOT, 'app')
sys.path.insert(0, HERE)
import add_course as AC

DEFAULT_ROOT = r'D:\Users\Neo\AI创业OPC\华师'
EXCLUDE_TOP = ('宣传资料', '需求收集', '其他老师')
COURSE_DIR_RE = re.compile(r'^\d+-课件-')
DATA_JSON = os.path.join(APP, 'data.json')
DATA_JS = os.path.join(APP, 'data.js')
AUDIT_JS = os.path.join(HERE, 'audit_data.js')
EXCLUDE_FILE = os.path.join(HERE, 'exclude.txt')


def load_exclude():
    if not os.path.exists(EXCLUDE_FILE):
        return []
    out = []
    for line in open(EXCLUDE_FILE, encoding='utf-8'):
        line = line.strip()
        if line and not line.startswith('#'):
            out.append(line)
    return out


def md5_of(path):
    h = hashlib.md5()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def scan(root):
    """只扫 *-课件-* 顶层目录里的「对外」docx；排除 宣传资料 / 需求收集 / 其他老师，忽略 ~$ 临时文件。
    （宣传资料 只在人工做其他任务时参考，不作为课纲库来源）"""
    out = []
    for dp, dn, fn in os.walk(root):
        rel = os.path.relpath(dp, root)
        top = rel.split(os.sep)[0] if rel != '.' else ''
        if rel != '.' and (top in EXCLUDE_TOP or not COURSE_DIR_RE.match(top)):
            dn[:] = []
            continue
        dn[:] = [d for d in dn if not d.startswith('~$')]
        for f in fn:
            low = f.lower()
            if f.startswith('~$'):
                continue
            if '对外' in f and low.endswith('.docx'):
                p = os.path.join(dp, f)
                try:
                    out.append({'path': p, 'rel': os.path.relpath(p, root), 'name': f,
                                'size': os.path.getsize(p), 'mtime': os.path.getmtime(p),
                                'md5': md5_of(p)})
                except Exception as e:
                    print('读取失败', p, e)
    out.sort(key=lambda x: x['rel'])
    return out


def norm(text):
    return re.sub(r'\s+', '', text or '')


def similar(a, b):
    if not a or not b:
        return 0.0
    if abs(len(a) - len(b)) / max(len(a), len(b), 1) > 0.5:
        return 0.0
    return difflib.SequenceMatcher(None, a[:4000], b[:4000]).ratio()


def course_text(c):
    """已有课程的可比文本：标题 + 大纲"""
    parts = [c.get('title', ''), c.get('subtitle', '')]
    for v in c.get('variants', []):
        parts += [x[1] for x in v.get('outline', [])[:80]]
    return norm(' '.join(parts))


PROFILE_PROMPT = """你是课程顾问，请为下面这门对外课程生成检索画像。只输出一个 JSON 对象，不要解释。
字段要求：
- domain：从这些主题领域里选一个最贴切的：趋势认知、办公提效、产品创新、经营分析、安全合规、工作流自动化、管理战略、智能体开发、数据分析、创业、学习成长、营销销售、人才培养
- industries：适用行业数组，从：通用、制造、政务、金融、通信运营商、互联网/科技、零售门店、交通运输、医疗健康、能源电力、文化出版、教育、大学生 中选 1-3 个（不确定就填 ["通用"]）
- roles：目标学员角色数组，从：业务骨干、基层员工、中高层管理、全员、高管/决策层、技术开发、产品研发、营销、中层管理、创业者、政务人员、行政公文、门店运营、销售、人力资源、采购、财务、青年员工、考核管理、校长/创始人、在校大学生 中选 2-4 个
- pitch：一句话定位（25-40 字，说清「谁 + 解决什么问题 + 达到什么效果」，不要照抄标题）
- keywords：6-8 个检索关键词（名词短语，含主题词、工具名、场景词、方法词）
- queries：3-4 条学员可能说的自然语言检索问句（口语化，带行业/岗位/场景，每条 15-30 字）
课程名：{title}
副标题：{sub}
时长：{dur}
课程背景：{bg}
课程收益：{ben}
课程大纲节选：{outline}
"""


def _ollama_model():
    """探测本机 Ollama 是否有可用模型（用于与首批课程同口径的语义画像）"""
    try:
        import urllib.request as u
        with u.urlopen('http://localhost:11434/api/tags', timeout=2) as r:
            models = [m.get('name', '') for m in json.loads(r.read().decode('utf-8')).get('models', [])]
        for pref in ('qwen3.5:9b', 'qwen3.5:4b', 'deepseek-r1:8b'):
            if pref in models:
                return pref
        return models[0] if models else None
    except Exception:
        return None


def llm_profile(main, sub, pd, dur, model):
    """用本地大模型生成与大模型标注同口径的课程画像；失败返回 None 由规则兜底"""
    try:
        import urllib.request as u
        outline = ' / '.join(x[1] for x in pd.get('outline', [])[:40])[:1800]
        prompt = PROFILE_PROMPT.format(title=main, sub=sub, dur=dur,
                                       bg=' '.join(pd.get('background', [])[:3])[:400],
                                       ben=' '.join(pd.get('benefits', [])[:5])[:500],
                                       outline=outline)
        body = json.dumps({'model': model, 'prompt': prompt, 'stream': False,
                           'format': 'json', 'options': {'temperature': 0.2, 'num_ctx': 4096}}).encode('utf-8')
        req = u.Request('http://localhost:11434/api/generate', data=body, headers={'Content-Type': 'application/json'})
        with u.urlopen(req, timeout=300) as r:
            jd = json.loads(r.read().decode('utf-8'))
        # qwen3.5 等思考型模型会把 JSON 写进 thinking、response 为空 → 两处都取，再做花括号截取
        d = None
        for field in ('response', 'thinking'):
            raw = (jd.get(field) or '').strip()
            if not raw:
                continue
            a, b = raw.find('{'), raw.rfind('}')
            if a >= 0 and b > a:
                try:
                    d = json.loads(raw[a:b + 1]); break
                except Exception:
                    pass
        if not isinstance(d, dict):
            raise ValueError('模型未返回可解析的 JSON')
        dom = d.get('domain', '')
        DOMAINS = ['趋势认知', '办公提效', '产品创新', '经营分析', '安全合规', '工作流自动化', '管理战略', '智能体开发', '数据分析', '创业', '学习成长', '营销销售', '人才培养']
        INDS = ['通用', '制造', '政务', '金融', '通信运营商', '互联网/科技', '零售门店', '交通运输', '医疗健康', '能源电力', '文化出版', '教育', '大学生']
        ROLES = ['业务骨干', '基层员工', '中高层管理', '全员', '高管/决策层', '技术开发', '产品研发', '营销', '中层管理', '创业者', '政务人员', '行政公文', '门店运营', '销售', '人力资源', '采购', '财务', '青年员工', '考核管理', '校长/创始人', '在校大学生']
        dom = dom if dom in DOMAINS else ''
        kws = [str(x).strip() for x in d.get('keywords', []) if str(x).strip()][:8]
        qs = [str(x).strip() for x in d.get('queries', []) if str(x).strip()][:4]
        inds = [str(x).strip() for x in d.get('industries', []) if str(x).strip() in INDS][:3] or ['通用']
        roles = [str(x).strip() for x in d.get('roles', []) if str(x).strip() in ROLES][:4] or ['全员']
        pitch = str(d.get('pitch', '')).strip()
        if not (dom and kws and qs and pitch):
            return None
        return {'domain': dom, 'industries': inds, 'roles': roles, 'pitch': pitch[:60], 'keywords': kws, 'queries': qs}
    except Exception as e:
        print('   LLM 画像失败，改用规则兜底：', e)
        return None


def build_search_text(c):
    """与 build_data.py 同口径的检索文本"""
    v = c['variants'][0]
    return '\n'.join([c.get('title', ''), c.get('subtitle', ''), c.get('tag', '') or '', c.get('pitch', ''),
                      ' '.join(c.get('keywords', [])), ' '.join(c.get('queries', [])),
                      ' '.join(c.get('industries', [])), ' '.join(c.get('roles', [])), c.get('domain', ''),
                      v.get('dur_label', ''), c.get('audience', ''),
                      ' '.join(c.get('benefits', [])),
                      ' '.join(x[1] for x in v.get('outline', [])[:120])])


def new_course_from_file(path):
    """把一个新 docx 解析成课程条目：优先本地大模型语义画像（与首批 60 门口径一致），失败才用规则兜底"""
    name = os.path.basename(path)
    m = re.search(r'《(.+?)》', name)
    inner = m.group(1) if m else os.path.splitext(name)[0]
    main, _, sub = inner.partition('——')
    dm = re.search(r'-(\d+(?:\.\d+)?(?:天|H))', name)
    dur = dm.group(1) if dm else '1天'
    tm = re.search(r'》\s*[\(（]([^\)）]+)[\)）]\s*-', name)
    tag = tm.group(1) if tm and tm.group(1) != '分拆' else ''
    pd = AC.parse_docx(path)
    text = '\n'.join(pd['background']) + '\n' + '\n'.join(pd['benefits']) + '\n' + '\n'.join(x[1] for x in pd['outline'][:80])
    dom, inds, roles, kws = AC.guess_fields(main.strip(), sub.strip(), text, name, pd['benefits'])
    pitch = (pd['benefits'][0][:26] if pd['benefits'] else (sub or main)[:24])
    queries = [f'{inds[0]}的{roles[0]}想了解{main.strip()}', f'想上{main.strip()}这门课']
    model = _ollama_model()
    if model:
        lp = llm_profile(main.strip(), sub.strip(), pd, dur, model)
        if lp:
            dom, inds, roles, kws, pitch, queries = lp['domain'], lp['industries'], lp['roles'], lp['keywords'], lp['pitch'], lp['queries']
    return {
        'title': main.strip(), 'subtitle': sub.strip(), 'tag': tag, 'domain': dom,
        'industries': inds, 'roles': roles, 'pitch': pitch, 'keywords': kws,
        'queries': queries,
        'audience': pd['audience'] or '；'.join(roles), 'time_text': pd['time_text'],
        'method': pd['method'], 'background': pd['background'][:6], 'benefits': pd['benefits'][:9],
        'variants': [{'dur': dur, 'dur_label': dur.replace('H', '小时'), 'source': name,
                      'outline': pd['outline'], 'chars': sum(len(x[1]) for x in pd['outline']), 'md5': md5_of(path)}],
        'durs': [dur],
        '_auto': True,
    }


def make_audit(data, files, root, extra):
    sources = {}
    for c in data['courses']:
        for v in c['variants']:
            sources.setdefault(v.get('source', ''), []).append(c['no'])
    file_names = {f['name'] for f in files}
    used = []
    for c in data['courses']:
        v = c['variants'][0]
        used.append({'no': c['no'], 'title': c['title'], 'subtitle': c.get('subtitle', ''),
                     'dur': v['dur'], 'source': v.get('source', ''),
                     'rows': len(v.get('outline', [])), 'benefits': len(c.get('benefits', [])),
                     'chars': sum(len(x[1]) for x in v.get('outline', [])),
                     'in_disk': v.get('source', '') in file_names})
    unused = []
    for f in files:
        if f['name'] not in sources:
            unused.append({'rel': f['rel'], 'name': f['name'], 'size': f['size'],
                           'md5': f['md5'][:10], 'mtime': datetime.datetime.fromtimestamp(f['mtime']).strftime('%Y-%m-%d %H:%M')})
    # 同 md5 组
    bym = {}
    for f in files:
        bym.setdefault(f['md5'], []).append(f['rel'])
    dups = [v for v in bym.values() if len(v) > 1]
    payload = {
        'generated': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'),
        'root': root,
        'scanned': len(files),
        'total': len(data['courses']),
        'courses': used,
        'unused': unused,
        'missing': [u for u in used if not u['in_disk']],
        'dups': sorted(dups, key=lambda x: -len(x)),
        'extra': extra,
    }
    with open(AUDIT_JS, 'w', encoding='utf-8') as f:
        f.write('window.AUDIT_DATA = ')
        json.dump(payload, f, ensure_ascii=False)
        f.write(';\n')
    return payload


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--root', default=DEFAULT_ROOT)
    args = ap.parse_args()

    data = AC.load_data()
    files = scan(args.root)
    print(f'源目录：{args.root}')
    print(f'扫描到「对外」docx：{len(files)} 份；库内课程：{len(data["courses"])} 门')

    sources = {}
    for c in data['courses']:
        for v in c['variants']:
            sources[v.get('source', '')] = c

    from collections import defaultdict
    by_name = defaultdict(list)
    for f in files:
        by_name[f['name']].append(f)

    new_files, changed, missing = [], [], []
    excludes = load_exclude()
    for name, group in by_name.items():
        if name in sources:
            f = max(group, key=lambda x: x['mtime'])   # 同名多份 → 取最新那份
            c = sources[name]
            old_md5 = c['variants'][0].get('md5')
            c['variants'][0]['source_rel'] = f['rel']
            if old_md5 and old_md5 != f['md5']:
                changed.append((c['no'], c['title'], f['rel']))
            elif old_md5 is None:
                c['variants'][0]['md5'] = f['md5']
        elif any(x in name for x in excludes):
            print('  (黑名单跳过)', name[:70])
        else:
            new_files.append(max(group, key=lambda x: x['mtime']))  # 同名取最新

    file_names = set(by_name.keys())
    for name, c in sources.items():
        if name not in file_names:
            missing.append((c['no'], c['title'], name))

    print(f'\n[新增候选] {len(new_files)} 个文件不在库内')
    for f in new_files:
        print('  +', f['rel'][:110])

    print(f'\n[内容变更] {len(changed)} 门课程的源文件 MD5 变了')
    for no, t, rel in changed:
        print(f'  ~ No.{no} {t[:30]} <- {rel[-60:]}')

    print(f'\n[源文件缺失] {len(missing)} 门课程找不到对应源文件')
    for no, t, name in missing:
        print(f'  ! No.{no} {t[:30]}  ({name})')

    # 新文件去重判断：用大纲文本比较（结构一致才可比）
    old_outlines = [(c['no'], norm(' '.join(x[1] for x in c['variants'][0]['outline'][:120]))) for c in data['courses']]
    to_add = []
    for f in new_files:
        try:
            pd = AC.parse_docx(f['path'])
            txt = norm(' '.join(x[1] for x in pd['outline'][:120]))
        except Exception as e:
            print('  解析失败', f['name'], e); continue
        best, bestno = 0.0, None
        for no, t in old_outlines:
            s = similar(txt, t)
            if s > best:
                best, bestno = s, no
        # 只有「时长 + 版型标签 + 大纲」三项全一致才算重复；时长不同（0.5天/1天/2天）或版型不同（证券版/通用版）一律独立入库
        dm = re.search(r'-(\d+(?:\.\d+)?(?:天|H))', f['name'])
        fdur = dm.group(1) if dm else ''
        tm = re.search(r'》\s*[\(（]([^\)）]+)[\)）]\s*-', f['name'])
        ftag = tm.group(1) if tm and tm.group(1) != '分拆' else ''
        mc = next((c for c in data['courses'] if c['no'] == bestno), None)
        same_dur = bool(mc and fdur and fdur in mc.get('durs', []))
        same_tag = bool(mc and (ftag or '') == (mc.get('tag') or ''))
        if best >= 0.85 and same_dur and same_tag:
            print(f'  = 跳过（与 No.{bestno} 同时长同版型、大纲相似度 {best:.2f}）：{f["name"][:60]}')
        else:
            if best >= 0.85:
                print(f'  ~ 相似但独立入库（No.{bestno}、相似度 {best:.2f}、时长同={same_dur}、版型同={same_tag}）：{f["name"][:60]}')
            to_add.append((f, best, bestno))

    print(f'\n[可自动入库] {len(to_add)} 个新课程文件')
    for f, best, bestno in to_add:
        print(f'  -> {f["name"][:80]}  (最高相似度 {best:.2f} ← No.{bestno})')

    if args.apply and to_add:
        n = max([c['no'] for c in data['courses']] + [0])
        for f, _, _ in to_add:
            n += 1
            c = new_course_from_file(f['path'])
            c['id'] = f'c{n:02d}'; c['no'] = n
            c['variants'][0]['source_rel'] = f['rel']
            c['_search'] = build_search_text(c)
            data['courses'].append(c)
            print(f'  ✔ 已入库 No.{n} 《{c["title"]}》 {c["durs"][0]}')
        data['meta']['total'] = len(data['courses'])
        data['meta']['generated'] = datetime.date.today().strftime('%Y-%m-%d')
    elif args.apply:
        print('  （无需新增）')

    AC.save_data(data)

    extra = {'new': [f['rel'] for f in new_files], 'changed': changed, 'missing': missing}
    payload = make_audit(data, files, args.root, extra)
    print(f'\n核对数据已写出：admin/audit_data.js（扫描 {payload["scanned"]} / 入库 {payload["total"]} / 未入库文件 {len(payload["unused"])} / 重复组 {len(payload["dups"])}）')
    if args.apply:
        print('\n下一步：重新发布 app 目录（在 WorkBuddy 里说「重新发布课程大纲库」）。')


if __name__ == '__main__':
    main()
