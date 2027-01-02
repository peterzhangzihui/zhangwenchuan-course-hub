# -*- coding: utf-8 -*-
"""无头截图（Edge headless）。Edge 会立即返回、PNG 异步落盘，所以这里轮询等待文件出现。

用法：
  python shot.py <name> <url> <w> <h> [--out 目录]
输出：<out>/<name>.png（默认 out = 当前目录）
"""
import os
import subprocess
import sys
import time

MS = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def main():
    args = sys.argv[1:]
    out = os.getcwd()
    if '--out' in args:
        i = args.index('--out')
        out = args[i + 1]
        args = args[:i] + args[i + 2:]
    if len(args) != 4:
        print(__doc__)
        sys.exit(2)
    name, url, w, h = args
    prof = os.path.join(out, 'prof_' + name)
    png = os.path.join(out, name + '.png')
    if os.path.exists(png):
        os.remove(png)
    subprocess.run([
        MS, '--headless=new', '--disable-gpu', '--hide-scrollbars',
        '--window-size=%s,%s' % (w, h), '--user-data-dir=' + prof,
        '--virtual-time-budget=8000', '--screenshot=' + png, url
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
    ok = False
    for _ in range(30):
        if os.path.exists(png) and os.path.getsize(png) > 0:
            ok = True
            break
        time.sleep(1)
    print(name, ok, os.path.getsize(png) if os.path.exists(png) else 0)
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
