# -*- coding: utf-8 -*-
"""同步课程评价数据（从共享目录读取最新问卷 → 重生成 app/reviews.js → 自动升级缓存版本号）
用法：python _work/sync_reviews.py
说明：
- 数据源目录：//Lenovo-neo/Document/WorkBuddy/Test/deliverables/training-feedback-survey
- 自动取目录下最新的「结果数据-全部回答-YYYYMMDD.json」；也可用环境变量 REVIEW_SRC 指定某个文件
- 运行前请确保笔记本已开机并处于同一网络；目录不可达时会直接报错退出，不会改动现有数据
- 生成后需重新发布（workbuddy_sites_deploy）才会在线上生效
"""
import io, os, re, runpy, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
runpy.run_path(os.path.join(HERE, 'make_reviews.py'), run_name='__main__')

idx = os.path.join(ROOT, 'app', 'index.html')
s = io.open(idx, encoding='utf-8').read()
m = re.search(r'reviews\.js\?v=(\d+)', s)
if m:
    old = int(m.group(1)); new = old + 1
    s = s.replace('reviews.js?v=%d' % old, 'reviews.js?v=%d' % new, 1)
    io.open(idx, 'w', encoding='utf-8', newline='\n').write(s)
    print('已升级缓存参数：reviews.js?v=%d -> %d（请重新发布上线）' % (old, new))
else:
    print('提示：index.html 未找到 reviews.js?v=，请手动确认缓存参数')
