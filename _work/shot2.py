# -*- coding: utf-8 -*-
"""通用无头截图：python shot2.py <name> <url> <w> <h>"""
import subprocess, os, sys, time

MS = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
OUT = os.path.dirname(os.path.abspath(__file__))

name, url, w, h = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
PROF = os.path.join(OUT, "prof_" + name)
png = os.path.join(OUT, name + ".png")
if os.path.exists(png):
    os.remove(png)
subprocess.run([
    MS, "--headless=new", "--disable-gpu", "--hide-scrollbars",
    "--window-size=%s,%s" % (w, h), "--user-data-dir=" + PROF,
    "--virtual-time-budget=8000", "--screenshot=" + png, url
], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
# Edge 会立即返回、异步写出 PNG：轮询等待文件落盘
for _ in range(30):
    if os.path.exists(png) and os.path.getsize(png) > 0:
        break
    time.sleep(1)
print(name, os.path.exists(png), os.path.getsize(png) if os.path.exists(png) else 0)
