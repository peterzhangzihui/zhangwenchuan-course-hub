# -*- coding: utf-8 -*-
import re
p = r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/tests/search_regression.js"
s = open(p, encoding='utf-8').read()

def mp(m):
    body = m.group(1)
    def f(mm):
        n = int(mm.group(0))
        return str(n if n <= 20 else n + 2)
    return '[' + re.sub(r'\d+', f, body) + ']'

# 只改 cases 区块里的期望数组
start = s.index('const cases = [')
end = s.index('];', start)
block = s[start:end]
block2 = re.sub(r'\[([\d,\s]+)\]', mp, block)
s = s[:start] + block2 + s[end:]
s = s.replace('const ids = res.slice(0, 3).map(r => r.c.no);', 'const ids = res.slice(0, 3).map(r => r.c.no);')
s = s.replace('ok([19, 22, 33, 50].some', 'ok([19, 24, 35, 52].some')
open(p, 'w', encoding='utf-8').write(s)
print('updated')
