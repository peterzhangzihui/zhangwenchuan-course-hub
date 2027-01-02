# -*- coding: utf-8 -*-
"""线上核验：首页 200 → 带 sharecode 会话 → 自动发现 ?v= 资源并逐个拉取 → 关键字命中。

不带 sharecode 会话时，静态资源会返回 403「链接不完整」，这是最容易误判成「发布失败」的坑。

用法：
  python verify_online.py --host zhangwenchuan-course-hub.app.workbuddy.host --sharecode CY2IHVJ6FJ \
      --expect field_gallery --expect 往期培训现场 [--path /img/field/field-01.jpg ...]
退出码：0 全部通过；1 有失败项。
"""
import http.cookiejar
import re
import sys
import urllib.error
import urllib.request

__version__ = '1.0.0'


def fetch(opener, url, timeout=20):
    req = urllib.request.Request(url, headers={
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141 Safari/537.36'
    })
    try:
        r = opener.open(req, timeout=timeout)
        return r.getcode(), r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except Exception as e:
        return 0, str(e).encode('utf-8', 'ignore')


def main():
    args = sys.argv[1:]
    host = sharecode = ''
    expects = []
    paths = []
    i = 0
    while i < len(args):
        a = args[i]
        if a == '--host':
            host = args[i + 1]; i += 2
        elif a == '--sharecode':
            sharecode = args[i + 1]; i += 2
        elif a == '--expect':
            expects.append(args[i + 1]); i += 2
        elif a == '--path':
            paths.append(args[i + 1]); i += 2
        else:
            i += 1
    if not host:
        print(__doc__)
        sys.exit(2)

    base = 'https://' + host
    jar = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    code, html = fetch(op, base + '/' + ('?sharecode=' + sharecode if sharecode else ''))
    print('index          %s  %d bytes' % (code, len(html)))
    if code != 200:
        print('FAIL: 首页不是 200')
        sys.exit(1)
    # 会话建立后再拉一次首页，确保拿到的是正常页面
    code2, html2 = fetch(op, base + '/')
    if code2 == 200 and len(html2) > len(html):
        html = html2
    html_text = html.decode('utf-8', 'ignore')

    assets = sorted(set(re.findall(r'([A-Za-z0-9_\-]+\.(?:js|css))\?v=(\d+)', html_text)))
    print('发现资源       %s' % ', '.join('%s?v=%s' % a for a in assets))

    corpus = html_text
    bad = 0
    for name, ver in assets:
        c, body = fetch(op, base + '/' + name + '?v=' + ver)
        print('  %-14s v=%-3s %s  %d bytes' % (name, ver, c, len(body)))
        if c != 200:
            bad += 1
        corpus += body.decode('utf-8', 'ignore')

    for p in paths:
        c, body = fetch(op, base + ('/' + p.lstrip('/')))
        print('  %-28s %s  %d bytes' % (p, c, len(body)))
        if c != 200:
            bad += 1

    print('关键字检查     %s' % (', '.join(expects) if expects else '(未指定)'))
    for e in expects:
        hit = e in corpus
        print('  %-24s %s' % (e, 'OK' if hit else 'MISS'))
        if not hit:
            bad += 1

    print('结果           %s' % ('PASS' if bad == 0 else 'FAIL (%d 项)' % bad))
    sys.exit(0 if bad == 0 else 1)


if __name__ == '__main__':
    main()
