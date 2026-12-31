# -*- coding: utf-8 -*-
p = r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/build_data.py"
s = open(p, encoding='utf-8').read()
s = s.replace("return {'d': d, 'audience': audience, 'time_text': time_text, 'outline_txt': outline_txt}",
              "return {'d': d, 'audience': audience, 'time_text': time_text, 'outline_txt': outline_txt, 'time_info': from_info('时间') or from_info('时长'), 'method_info': from_info('方式')}")
s = s.replace("time_text = one(['课程时间','课程时长','授课时长']) or from_info('时间') or from_info('时长')",
              "time_text = one(['课程时间','课程时长','授课时长'])")
s = s.replace("method = (d.get('课程方式') or d.get('授课方式') or [''])[0] or from_info('方式')",
              "method = (d.get('课程方式') or d.get('授课方式') or [''])[0] or head['method_info']")
s = s.replace("'audience': head['audience'], 'time_text': head['time_text'], 'method': method,",
              "'audience': head['audience'], 'time_text': head['time_text'] or head['time_info'], 'method': method,")
open(p,'w',encoding='utf-8').write(s)
print('patched2')
