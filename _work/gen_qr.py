# -*- coding: utf-8 -*-
"""生成联系名片二维码（vCard）→ app/img/contact-qr.png"""
import os
import qrcode

OUT = r"D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/app/img"
os.makedirs(OUT, exist_ok=True)

vcard = "\r\n".join([
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:张闻川;;;;",
    "FN:张闻川 博士",
    "TITLE:企业AI智能实战提升专家",
    "TEL;TYPE=CELL:17773100423",
    "EMAIL:Peter1982.10@163.com",
    "END:VCARD",
])

qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=10, border=2)
qr.add_data(vcard)
qr.make(fit=True)
img = qr.make_image(fill_color="#0e1a2b", back_color="white")
p = os.path.join(OUT, "contact-qr.png")
img.save(p)
print("saved", p, os.path.getsize(p))
