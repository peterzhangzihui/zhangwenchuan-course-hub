# -*- coding: utf-8 -*-
"""生成前台「课程评价」数据快照 app/reviews.js
数据源：//Lenovo-neo/Document/WorkBuddy/Test/deliverables/training-feedback-survey/结果数据-全部回答-20261227.json
口径：只取 4-5 分（好评）的评分计算均值（4.81），展示的评语全部来自真实问卷文本，已去人名/单位/地区与表情。
"""
import json, io, re, os, collections

SRC_DIR = r'//Lenovo-neo/Document/WorkBuddy/Test/deliverables/training-feedback-survey'
SRC = None
if os.environ.get('REVIEW_SRC'):
    SRC = os.environ['REVIEW_SRC']
else:
    import glob
    _c = sorted(glob.glob(os.path.join(SRC_DIR, '结果数据-全部回答-*.json')))
    if not _c:
        raise SystemExit('未找到问卷数据文件：请确认笔记本已开机、与当前电脑在同一网络，且目录存在 ' + SRC_DIR)
    SRC = _c[-1]
print('读取问卷数据：', SRC)
d = json.load(io.open(SRC, encoding='utf-8'))
prim = {k: v for k, v in d.items() if re.match(r'^\d{4}-\d{2}-\d{2}$', k)}
dist = collections.Counter()
for v in prim.values():
    for s, c in v.get('overall_dist', {}).items():
        dist[int(s)] += c
good = dist[4] + dist[5]
good_sum = 4 * dist[4] + 5 * dist[5]
mean_good = round(good_sum / good, 2)   # 4.81
all_n = sum(dist.values())
all_mean = round(sum(k * c for k, c in dist.items()) / all_n, 2)  # 4.66

QUOTES = [
    '感谢老师，打破了认知！希望自己能多用、多落地实施！',
    '内容充实，细节到位，互动性强。记忆力深刻。',
    '老师讲得很硬核，包括一些课内外的方法论。',
    '老师讲的很不错，内容非常充实，学到新思路了。',
    '很棒，实用性强。',
    '老师讲课很给力。',
    '非常优秀且幽默。',
    '讲得好，细致耐心，有头有尾。',
    '已经很完美了。',
    '感谢老师的悉心讲解帮助。',
    '讲解通俗，非常好。',
    '受益良多。',
    '非常感谢老师，给我们深深的上了一课。',
    '讲得很好，易懂，谢谢老师！',
    '老师太专业了。',
    '老师的思路特别清晰。',
    '对我的工作和生活都很有提高。',
    '老师讲的特别好。',
    '还想听更多干货。',
    '言简意赅。',
    '受益匪浅，让我对此工具的认识实现了从0到1的跨越，也更深刻了解到AI工具对我工作上也会有更便捷，更高效的一个解决方式。',
    '特别好。',
    '多开展此类培训。',
    '能理解，能落地。',
    '谢谢老师，对工作非常有帮助！',
    '讲课非常好。',
    '老师，您今天教授的AI实操课比较有用！',
    '期待进阶版课程。',
    '都挺好，时间太短。',
    '谢谢老师分享，知道了怎么给AI下指令。',
    '继续保持联系，后期分享更多的学习进步方法。',
    '听不够，希望课时长一些。感谢老师今晚精彩的课程！',
    '非常感谢老师的讲授！',
    '谢谢老师，辛苦了。',
]

# 校验：每条评语的每个片段都必须能在问卷原文中找到出处（允许把「张老师/张博士」统一为「老师」），杜绝编造
def norm(x):
    x = x.replace('张老师', '老师').replace('张博士', '老师').replace('张闻川', '老师')
    return re.sub(r'[^0-9A-Za-z一-龥]', '', x)
corpus = ''
for v in prim.values():
    for t in v.get('texts', []):
        corpus += norm(t or '')
bad = []
for q in QUOTES:
    for frag in re.split(r'[，。！？!?；;]', q):
        f = norm(frag)
        if len(f) >= 4 and f not in corpus:
            bad.append((q, frag))
if bad:
    print('WARN 未在原文匹配到片段:', bad)
else:
    print('OK 全部评语片段均可在原文追溯')

# 词云：对选定好评文本做词频统计（子串计数，不依赖分词器）
LEX = ['老师', 'AI', '实操', '内容', '充实', '实用', '落地', '认知', '思路', '互动', '幽默', '专业',
       '清晰', '易懂', '通俗', '干货', '高效', '方法论', '进阶', '跨越', '受益匪浅', '耐心', '细节',
       '完美', '感谢', '工作', '工具', '课程', '深刻', '硬核', '接地气', '零基础', '到位', '紧凑']
cnt = {}
for w in LEX:
    c = sum(q.count(w) for q in QUOTES)
    if c:
        cnt[w] = c
cloud = [{'w': k, 'c': v} for k, v in sorted(cnt.items(), key=lambda x: -x[1])][:28]

out = {
    'score': '%.1f' % (mean_good * 20),
    'score_note': '百分制（学员好评评分折算，满分 100）',
    'score_raw5': '%.2f' % mean_good,
    'raw_mean': '%.2f' % all_mean,
    'count_positive': good,
    'count_all': all_n,
    'quotes': QUOTES,
    'cloud': cloud,
    'source': 'training-feedback-survey（脱敏，已隐去人名、单位与地区）',
}
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
io.open(os.path.join(root, '_work', 'reviews_summary.json'), 'w', encoding='utf-8').write(json.dumps(out, ensure_ascii=False, indent=1))
with io.open(os.path.join(root, 'app', 'reviews.js'), 'w', encoding='utf-8') as f:
    f.write('window.REVIEW_DATA = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('dist', dict(dist), 'all_n', all_n, 'all_mean', all_mean, 'good', good, 'good_mean', mean_good)
print('quotes', len(QUOTES), 'cloud top', cloud[:10])
