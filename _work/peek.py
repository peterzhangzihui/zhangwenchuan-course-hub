# -*- coding: utf-8 -*-
import sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
import docx
p = r"D:/Users/Neo/AI创业OPC/华师/001-课件-AI办公提效/张闻川《AI办公10倍效率提升——从认知到实战、场景落地》-2天-对外.docx"
d = docx.Document(p)
print("PARAS", len(d.paragraphs), "TABLES", len(d.tables), "SECTIONS", len(d.sections))
for i, para in enumerate(d.paragraphs[:80]):
    t = para.text.strip()
    if not t: continue
    st = para.style.name if para.style is not None else ''
    print(f"[{i}][{st}] {t[:110]}")
for ti, tb in enumerate(d.tables[:3]):
    print("TABLE", ti, len(tb.rows), len(tb.columns))
    for r in tb.rows[:6]:
        print("  | " + " | ".join(c.text.strip().replace("\n"," / ")[:30] for c in r.cells))
