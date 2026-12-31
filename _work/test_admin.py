# -*- coding: utf-8 -*-
"""测试管理员工具：list -> add -> remove -> 还原校验"""
import os, sys, io, json, shutil, subprocess
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
BASE = r'D:\Users\Neo\WorkBuddy\AI课件\课纲检索应用'
ADMIN = os.path.join(BASE, 'admin', 'add_course.py')
shutil.copy(os.path.join(BASE, 'app', 'data.json'), os.path.join(BASE, '_work', 'data_backup.json'))
shutil.copy(os.path.join(BASE, 'app', 'data.js'), os.path.join(BASE, '_work', 'data_backup.js'))
DOC = r'D:\Users\Neo\AI创业OPC\华师\宣传资料\张闻川老师的全部课纲（截止2026-11-15）\张闻川《AI销售五步法实战——从找客户到养客户的智能体搭建》(ToB销售)-1天-对外.docx'

def run(*args):
    r = subprocess.run([sys.executable, ADMIN] + list(args), capture_output=True, text=True, encoding='utf-8', errors='replace')
    print(r.stdout.strip())
    if r.stderr.strip(): print('ERR:', r.stderr.strip()[:500])

run('list')
run('add', DOC)
d = json.load(open(os.path.join(BASE, 'app', 'data.json'), encoding='utf-8'))
print('after add:', len(d['courses']), 'last =', d['courses'][-1]['no'], d['courses'][-1]['title'], d['courses'][-1]['durs'], d['courses'][-1]['domain'], d['courses'][-1]['roles'], d['courses'][-1]['keywords'])
print('outline rows:', len(d['courses'][-1]['variants'][0]['outline']), 'benefits:', len(d['courses'][-1]['benefits']))
run('remove', str(d['courses'][-1]['no']))
d2 = json.load(open(os.path.join(BASE, 'app', 'data.json'), encoding='utf-8'))
print('restored:', len(d2['courses']))
