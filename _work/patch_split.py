# -*- coding: utf-8 -*-
p = r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/build_data.py"
s = open(p, encoding='utf-8').read()
start = s.index("out = []\nfor idx, c in enumerate(clean, 1):")
end = s.index("data = {'meta': {")
new = '''out = []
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
        st = '\\n'.join([main, sub, c['tag'], p['pitch'], ' '.join(p['keywords']), ' '.join(p['queries']),
                        ' '.join(p['industry']), ' '.join(p['roles']), p['domain'], dlabel,
                        head['audience'], ' '.join(benefits),
                        ' '.join([x[1] for x in outline][:120])])
        course['_search'] = st
        out.append(course)

'''
s = s[:start] + new + s[end:]
s = s.replace("'total': len(out),", "'total': len(out), 'version': '1.1',")
s = s.replace("'contact': {'name': '张闻川 博士', 'title': '企业AI智能实战提升专家', 'wechat': '', 'phone': '', 'email': ''}",
              "'contact': {'name': '张闻川 博士', 'title': '企业AI智能实战提升专家', 'wechat': '', 'phone': '17773100423', 'email': 'Peter1982.10@163.com'}")
open(p, 'w', encoding='utf-8').write(s)
print('patched build_data.py')
