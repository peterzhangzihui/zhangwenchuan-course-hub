# -*- coding: utf-8 -*-
"""把 html 里某个资源的缓存版本参数 ?v=N 加 1。

用法：
  python bump_asset.py <html路径> [资源名，默认 app.js]
例：
  python bump_asset.py app/index.html app.js
  python bump_asset.py app/index.html style3.css
  python bump_asset.py app/admin.html admin.js
"""
import re
import sys

__version__ = '1.0.0'

if '--version' in sys.argv:
    print('bump_asset.py v' + __version__)
    sys.exit(0)


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    path = sys.argv[1]
    asset = sys.argv[2] if len(sys.argv) > 2 else 'app.js'
    s = open(path, encoding='utf-8', newline='').read()
    pat = re.compile(r'(' + re.escape(asset) + r'\?v=)(\d+)')
    ms = pat.findall(s)
    if not ms:
        print('FAIL: 没找到 %s?v=N' % asset)
        sys.exit(1)
    old = int(ms[0][1])
    new = old + 1
    s2 = pat.sub(lambda m: m.group(1) + str(new), s)
    open(path, 'w', encoding='utf-8', newline='').write(s2)
    print('%s: %s?v=%d -> v=%d' % (path, asset, old, new))


if __name__ == '__main__':
    main()
