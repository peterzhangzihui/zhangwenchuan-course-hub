# -*- coding: utf-8 -*-
p = r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/build_data.py"
s = open(p, encoding='utf-8').read()
s = s.replace("('长沙', '某'),", "('长沙', '某'), ('与哈密的关联', '与西部算力枢纽的关联'),")
s = s.replace("time_text = one(['课程时间','课程时长','授课时长']) or from_info('时长')",
              "time_text = one(['课程时间','课程时长','授课时长']) or from_info('时间') or from_info('时长')")
s = s.replace("method = (d.get('课程方式') or d.get('授课方式') or [''])[0]",
              "method = (d.get('课程方式') or d.get('授课方式') or [''])[0] or from_info('方式')")
open(p,'w',encoding='utf-8').write(s)
print('patched')
