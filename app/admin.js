/* 管理后台：登录 → 管理员验证 → 访问概览 / 需求线索 / 课程管理 / 入口开关 / 目录核对 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var CFG = window.APP_CLOUD || {};
  var cloud = null;
  if (window.WorkBuddyCloud && CFG.publishableKey) {
    cloud = window.WorkBuddyCloud.createWorkBuddyCloud({ endpoint: CFG.endpoint, oauthRelayBaseUrl: CFG.oauthRelayBaseUrl, publishableKey: CFG.publishableKey });
  }
  var isAdmin = false, user = null;
  var events = [], leads = [], flags = [], overrides = {}, cfg = {}, ratings = [], courses = (window.COURSE_DATA ? window.COURSE_DATA.courses : []);
  var usersInfo = { ok: false, users: [], user_total: 0, limit: 10, error: '' };
  var courseByNo = {}; courses.forEach(function (c) { courseByNo[c.no] = c; });

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d.getTime())) return String(iso);
    function p(n) { return ('0' + n).slice(-2); }
    return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function todayStr() {
    var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2200); }
  function showGateMsg(m) { var e = $('gateMsg'); e.textContent = m; e.classList.remove('hidden'); e.hidden = false; }
  function hideGateMsg() { var e = $('gateMsg'); e.classList.add('hidden'); e.textContent = ''; }

  /* ---------- 登录 ---------- */
  function gateWechat() {
    var back = new URL(location.href); back.pathname = '/admin.html';
    ['code', 'state', 'provider', 'error'].forEach(function (k) { back.searchParams.delete(k); });
    cloud.auth.signInWithOAuth({ provider: 'wechat', redirectTo: back.toString() }).then(function (r) {
      if (r.error) { showGateMsg('微信登录失败：' + (r.error.message || '') + '（可改用邮箱验证码）'); return; }
      if (r.data && r.data.url) location.assign(r.data.url);
    });
  }
  var pendingOtp = null;
  function gateSendCode() {
    var email = ($('gateEmail').value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showGateMsg('请输入正确邮箱'); return; }
    cloud.auth.sendOtp({ email: email }).then(function (r) {
      if (r.error) { showGateMsg('发送失败：' + (r.error.message || '')); return; }
      pendingOtp = { email: email, verificationId: r.data.verificationId, isExistingUser: r.data.isExistingUser };
      hideGateMsg(); toast('验证码已发送');
    });
  }
  function gateEmailLogin() {
    var email = ($('gateEmail').value || '').trim(), code = ($('gateCode').value || '').trim();
    if (!pendingOtp || pendingOtp.email !== email) { showGateMsg('请先获取验证码'); return; }
    cloud.auth.verifyOtp({ email: email, verificationId: pendingOtp.verificationId, isExistingUser: pendingOtp.isExistingUser, token: code }).then(function (r) {
      if (r.error) { showGateMsg('登录失败：' + (r.error.message || '')); return; }
      pendingOtp = null; hideGateMsg(); boot();
    });
  }
  function gateClaim() {
    var inp = $('gatePass'), btn = $('gateClaim');
    if (btn.disabled) return;
    var pass = (inp.value || '').replace(/\s+/g, '');
    if (!pass) { showGateMsg('请输入管理员验证码'); inp.focus(); return; }
    btn.disabled = true; var oldTxt = btn.textContent; btn.textContent = '验证中…';
    function done() { btn.disabled = false; btn.textContent = oldTxt; }
    cloud.database.rpc('claim_admin', { p_code: pass }).then(function (r) {
      done();
      if (r && r.error) { showGateMsg('验证失败：' + (r.error.message || '请稍后重试')); return; }
      var d = r && r.data;
      if (d === true || (d && d.ok)) { hideGateMsg(); showApp(); return; }
      if (d && d.error === 'bad_code') { showGateMsg('管理员验证码不正确（已输入 ' + pass.length + ' 位），请核对后重试'); inp.select(); return; }
      showGateMsg('验证失败，请重试');
    }, function () { done(); showGateMsg('网络异常，请稍后重试'); });
  }
  function logout() {
    cloud.auth.signOut().then(function () { location.reload(); });
  }

  /* ---------- 启动 ---------- */
  function handleCallback() {
    var u = new URL(location.href);
    if (!u.searchParams.has('code') && !u.searchParams.has('error')) return Promise.resolve();
    if (u.searchParams.get('provider') !== 'wechat') return Promise.resolve();
    if (typeof cloud.auth.handleWechatWebCallback !== 'function') return Promise.resolve();
    return cloud.auth.handleWechatWebCallback.call(cloud.auth).then(function (res) {
      if (res && res.error) showGateMsg('微信登录失败：' + (res.error.message || ''));
      if (res && res.data) {
        ['code', 'state', 'provider'].forEach(function (k) { u.searchParams.delete(k); });
        history.replaceState(null, '', u.pathname + u.search + u.hash);
      }
    });
  }
  function boot() {
    return cloud.auth.getSession().then(function (r) {
      if (r.error || !r.data || !r.data.user) { $('gateStep1').classList.remove('hidden'); $('gateStep2').classList.add('hidden'); return; }
      user = r.data.user; $('who').textContent = user.email || user.phone || user.name || '已登录';
      return cloud.database.rpc('is_admin').then(function (a) {
        if (a.error) { showGateMsg('检查权限失败：' + (a.error.message || '')); return; }
        if (a.data === true) { isAdmin = true; showApp(); }
        else { $('gateStep1').classList.add('hidden'); $('gateStep2').classList.remove('hidden'); $('gate').classList.remove('hidden'); }
      });
    });
  }
  function activateTab(tab) {
    var valid = ['overview', 'heat', 'leads', 'users', 'courses', 'flags', 'audit', 'profile'];
    if (valid.indexOf(tab) < 0) tab = 'overview';
    Array.prototype.forEach.call($('tabs').querySelectorAll('button'), function (x) {
      x.classList.toggle('active', x.getAttribute('data-tab') === tab);
    });
    valid.forEach(function (t) { $('tab-' + t).classList.toggle('hidden', t !== tab); });
    try { history.replaceState(null, '', (function () { var u = new URL(location.href); u.searchParams.set('tab', tab); return u.pathname + u.search; })()); } catch (e) { }
  }
  function showApp() {
    $('gate').classList.add('hidden');
    $('app').classList.remove('hidden');
    $('logoutBtn').classList.remove('hidden');
    var initTab = new URL(location.href).searchParams.get('tab');
    activateTab(initTab || 'overview');
    loadData().then(renderAll);
  }
  function loadData() {
    var q = [
      cloud.database.from('events').select('id,owner_id,kind,payload,path,created_at').order('id', { ascending: false }).limit(3000),
      cloud.database.from('leads').select('*').order('id', { ascending: false }),
      cloud.database.from('feature_flags').select('*').order('key'),
      cloud.database.from('course_overrides').select('*'),
      cloud.database.from('app_config').select('*'),
      cloud.database.rpc('admin_user_list'),
      cloud.database.from('course_ratings').select('course_no,stars,comment,created_at').order('created_at', { ascending: false }).limit(2000)
    ];
    return Promise.all(q).then(function (r) {
      events = (r[0].data || []); leads = (r[1].data || []); flags = (r[2].data || []);
      overrides = {}; (r[3].data || []).forEach(function (o) { overrides[o.course_no] = o; });
      cfg = {}; (r[4].data || []).forEach(function (c) { cfg[c.key] = c.value; });
      ratings = (r[6].data || []);
      usersInfo = { ok: false, users: [], user_total: 0, limit: 10, error: '' };
      var ur = r[5] || {};
      if (ur.error) usersInfo.error = ur.error.message || '加载失败';
      else if (ur.data && ur.data.ok) usersInfo = ur.data;
      else usersInfo.error = (ur.data && ur.data.error) || '无权限';
    });
  }

  /* ---------- 概览 ---------- */
  function renderOverview() {
    var views = events.filter(function (e) { return e.kind === 'view'; });
    var searches = events.filter(function (e) { return e.kind === 'search'; });
    var courseViews = events.filter(function (e) { return e.kind === 'course_view'; });
    var today = todayStr();
    var visitors = {};
    events.forEach(function (e) { if (e.owner_id) visitors[e.owner_id] = 1; else if (e.payload && e.payload.sid) visitors['sid:' + e.payload.sid] = 1; });
    var todayViews = views.filter(function (e) { return fmtTime(e.created_at).indexOf('') === 0 && e.created_at && new Date(e.created_at).toDateString() === new Date().toDateString(); });
    var metrics = [
      ['访问次数', views.length], ['独立访客', Object.keys(visitors).length], ['今日访问', todayViews.length],
      ['登录用户', Object.keys(visitors).filter(function (k) { return k.indexOf('sid:') !== 0; }).length],
      ['检索次数', searches.length], ['课程查看', courseViews.length], ['需求线索', leads.length], ['未处理线索', leads.filter(function (l) { return l.status === 'new'; }).length]
    ];
    $('metrics').innerHTML = metrics.map(function (m) { return '<div class="metric"><b>' + m[1] + '</b><span>' + m[0] + '</span></div>'; }).join('');

    var sq = {};
    searches.forEach(function (e) { var t = (e.payload && e.payload.q || '').trim(); if (t) sq[t] = (sq[t] || 0) + 1; });
    var sqList = Object.keys(sq).map(function (k) { return [k, sq[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 20);
    $('topSearches').innerHTML = sqList.length
      ? '<table><thead><tr><th>搜索词</th><th>次数</th></tr></thead><tbody>' + sqList.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td>' + x[1] + '</td></tr>'; }).join('') + '</tbody></table>'
      : '<p class="muted">暂无搜索记录</p>';

    var cv = {};
    courseViews.forEach(function (e) { var no = e.payload && e.payload.no; if (no) cv[no] = (cv[no] || 0) + 1; });
    var cvList = Object.keys(cv).map(function (k) { return [k, cv[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 15);
    $('topCourses').innerHTML = cvList.length
      ? '<table><thead><tr><th>课程</th><th>查看次数</th></tr></thead><tbody>' + cvList.map(function (x) {
          var c = courseByNo[x[0]];
          return '<tr><td>No.' + x[0] + ' ' + esc(c ? c.title : '—') + '</td><td>' + x[1] + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="muted">暂无课程查看记录</p>';

    var kindLabel = { view: '访问页面', search: '搜索', course_view: '查看课程', click: '点击', lead_submit: '提交需求' };
    $('recentEvents').innerHTML = '<table><thead><tr><th>时间</th><th>用户</th><th>行为</th><th>详情</th></tr></thead><tbody>' +
      events.slice(0, 150).map(function (e) {
        var p = e.payload || {}, detail = '';
        if (e.kind === 'search') detail = '「' + esc(p.q || '') + '」';
        else if (e.kind === 'course_view') detail = 'No.' + p.no + ' ' + esc(p.title || '');
        else if (e.kind === 'click') detail = esc(p.target || '') + (p.no ? ' No.' + p.no : '');
        else if (e.kind === 'lead_submit') detail = esc(p.role || '') + ' · ' + esc(p.need || '');
        else if (e.kind === 'view') detail = esc(e.path || '');
        return '<tr><td style="white-space:nowrap">' + fmtTime(e.created_at) + '</td><td>' + (e.owner_id ? esc(e.owner_id.slice(0, 8)) : '游客') + '</td><td>' + esc(kindLabel[e.kind] || e.kind) + '</td><td>' + detail + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* ---------- 需求线索 ---------- */
  function renderLeads() {
    var filter = $('leadFilter').value;
    var list = leads.filter(function (l) { return !filter || l.status === filter; });
    $('leadCount').textContent = '共 ' + list.length + ' 条';
    if (!list.length) { $('leadsTable').innerHTML = '<p class="muted">暂无需求线索</p>'; return; }
    $('leadsTable').innerHTML = '<table><thead><tr><th>时间</th><th>姓名 / 联系方式</th><th>身份</th><th>需求</th><th>单位 / 课程</th><th>描述</th><th>状态</th><th>备注</th></tr></thead><tbody>' +
      list.map(function (l) {
        var st = l.status || 'new';
        var c = l.course_no ? courseByNo[l.course_no] : null;
        return '<tr data-id="' + l.id + '">' +
          '<td style="white-space:nowrap">' + fmtTime(l.created_at) + '</td>' +
          '<td><b>' + esc(l.name || '—') + '</b><br>' + esc(l.contact || '') + '</td>' +
          '<td>' + esc(l.role_type || '') + '</td>' +
          '<td>' + esc(l.need_type || '') + '</td>' +
          '<td>' + esc(l.org || '') + (c ? '<br>No.' + l.course_no + ' ' + esc(c.title) : '') + '</td>' +
          '<td style="max-width:240px">' + esc(l.message || '') + '</td>' +
          '<td><select class="lead-status">' + [['new', '待联系'], ['contacted', '已联系'], ['done', '已完成']].map(function (o) {
            return '<option value="' + o[0] + '"' + (st === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
          }).join('') + '</select></td>' +
          '<td><input class="lead-note" value="' + esc(l.admin_note || '') + '" placeholder="备注" style="width:120px"><button class="btn sm lead-save" type="button">保存</button></td>' +
        '</tr>';
      }).join('') + '</tbody></table>';
    Array.prototype.forEach.call(document.querySelectorAll('.lead-save'), function (b) {
      b.onclick = function () {
        var tr = b.closest('tr'), id = parseInt(tr.getAttribute('data-id'), 10);
        var status = tr.querySelector('.lead-status').value, note = tr.querySelector('.lead-note').value;
        b.disabled = true;
        cloud.database.from('leads').update({ status: status, admin_note: note }).eq('id', id).select().then(function (r) {
          b.disabled = false;
          if (r.error) { toast('保存失败：' + (r.error.message || '')); return; }
          if (!r.data || !r.data.length) { toast('保存失败：无权限'); return; }
          var l = leads.filter(function (x) { return x.id === id; })[0]; if (l) { l.status = status; l.admin_note = note; }
          toast('已保存');
        });
      };
    });
  }

  /* ---------- 用户管理 ---------- */
  function isToday(iso) { if (!iso) return false; var d = new Date(iso); return !isNaN(d.getTime()) && d.toDateString() === new Date().toDateString(); }
  function renderUsers() {
    var L = usersInfo.limit || (cfg.search_quota && cfg.search_quota.limit) || 10;
    var list = (usersInfo.users || []).slice();
    var ev = events || [];
    var searchToday = 0, activeToday = {};
    var dm = {}, todayKey = todayStr();
    ev.forEach(function (e) {
      var isV = !e.owner_id || e.owner_id === 'anon';
      var today = isToday(e.created_at);
      if ((e.kind === 'search' || e.kind === 'search_anon') && today) searchToday++;
      if (!isV) { if (today) activeToday[e.owner_id] = 1; return; }
      var d = new Date(e.created_at); if (isNaN(d.getTime())) return;
      var k = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      var row = dm[k] || (dm[k] = { day: k, pv: 0, sids: {}, searches: 0, courseViews: 0 });
      if (e.kind === 'view') {
        row.pv++;
        var sid = e.payload && e.payload.sid;
        if (sid) row.sids[sid] = 1;
      } else if (e.kind === 'search_anon') row.searches++;
      else if (e.kind === 'course_view') row.courseViews++;
    });
    var dlist = Object.keys(dm).sort().reverse().map(function (k) {
      var r = dm[k];
      return { day: r.day, visitors: Object.keys(r.sids).length, pv: r.pv, searches: r.searches, courseViews: r.courseViews };
    });
    var todayVisitors = dm[todayKey] ? Object.keys(dm[todayKey].sids).length : 0;
    var metrics = [
      ['登录用户', usersInfo.user_total != null ? usersInfo.user_total : list.length],
      ['今日活跃用户', Object.keys(activeToday).length + todayVisitors],
      ['今日检索次数', searchToday],
      ['未登录访客（今日）', todayVisitors]
    ];
    $('userMetrics').innerHTML = metrics.map(function (m) { return '<div class="metric"><b>' + m[1] + '</b><span>' + m[0] + '</span></div>'; }).join('');

    $('userCount').textContent = '共 ' + list.length + ' 人';
    if (usersInfo.error) $('userTable').innerHTML = '<p class="muted">加载用户列表失败：' + esc(usersInfo.error) + '</p>';
    else if (!list.length) $('userTable').innerHTML = '<p class="muted">暂无登录用户（用户首次登录后自动建档）</p>';
    else $('userTable').innerHTML = '<table><thead><tr><th>用户</th><th>今日额度</th><th>剩余</th><th>登录次数</th><th>最近登录</th><th>最近活跃</th><th>收藏</th><th>角色</th><th>操作</th></tr></thead><tbody>' +
      list.map(function (u) {
        var name = u.label || u.email || u.phone || u.name || '—';
        var sub = '';
        if (u.name && u.name !== name) sub = '昵称：' + u.name;
        else if (u.email && u.email !== name) sub = u.email;
        var id = u.owner_id || '';
        var unl = !!u.unlimited;
        return '<tr><td><b>' + esc(name) + '</b>' + (sub ? '<br><span class="muted">' + esc(sub) + '</span>' : '') + (u.banned ? ' <span class="pill hide">已封禁</span>' : '') + (unl ? ' <span class="pill">不限次数</span>' : '') + '</td>' +
          '<td>' + (unl ? '<span class="muted">不限</span>' : (u.used_today || 0) + ' / ' + (u.limit != null ? u.limit : L) + (u.bonus_today ? '<br><span class="muted">含今日临时 +' + u.bonus_today + '</span>' : '') + (u.quota_limit != null && u.quota_limit > 0 ? '<br><span class="muted">每日额度自定义 ' + u.quota_limit + ' 次</span>' : '')) + '</td>' +
          '<td>' + (unl ? '<span class="muted">不限</span>' : (u.remaining != null ? u.remaining : Math.max((u.limit != null ? u.limit : L) - (u.used_today || 0), 0))) + '</td>' +
          '<td>' + (u.login_count || 0) + '</td>' +
          '<td style="white-space:nowrap">' + (fmtTime(u.last_login_at) || '—') + '</td>' +
          '<td style="white-space:nowrap">' + (fmtTime(u.last_seen_at) || '—') + '</td>' +
          '<td>' + (u.favorites || 0) + '</td>' +
          '<td>' + (u.is_admin ? '<span class="pill contacted">管理员</span>' : '<span class="pill done">普通用户</span>') + '</td>' +
          '<td><div class="row-actions">' +
            (unl ? '' : '<button class="btn sm" data-uact="reset" data-u="' + esc(id) + '">重置今日</button>' +
              '<button class="btn sm" data-uact="grant" data-u="' + esc(id) + '">加今日额度</button>') +
            '<button class="btn sm" data-uact="set_limit" data-u="' + esc(id) + '">设每日额度</button>' +
            '<button class="btn sm ' + (u.banned ? '' : 'danger') + '" data-uact="' + (u.banned ? 'unban' : 'ban') + '" data-u="' + esc(id) + '">' + (u.banned ? '解封' : '封禁') + '</button>' +
          '</div></td></tr>';
      }).join('') + '</tbody></table>';
    Array.prototype.forEach.call($('userTable').querySelectorAll('button[data-uact]'), function (b) {
      b.onclick = function () { userAction(b.getAttribute('data-uact'), b.getAttribute('data-u')); };
    });

    $('visitorCount').textContent = '最近 30 天 · 共 ' + dlist.length + ' 天有记录 · 今日 ' + todayVisitors + ' 位';
    if (!dlist.length) $('visitorTable').innerHTML = '<p class="muted">暂无未登录访客记录</p>';
    else $('visitorTable').innerHTML = '<table><thead><tr><th>日期</th><th>未登录访客数（按代号去重）</th><th>页面访问次数</th><th>体验检索次数</th><th>查看课程次数</th></tr></thead><tbody>' +
      dlist.slice(0, 30).map(function (r) {
        return '<tr><td style="white-space:nowrap">' + esc(r.day) + (r.day === todayKey ? ' <span class="pill done">今天</span>' : '') + '</td><td>' + r.visitors + '</td><td>' + r.pv + '</td><td>' + r.searches + '</td><td>' + r.courseViews + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  function userAction(act, owner) {
    if (!owner) return;
    var value = 0;
    if (act === 'reset') {
      if (!confirm('把该用户「今天」的已用检索次数清零？只清今天记录，不改每日上限。')) return;
    } else if (act === 'grant') {
      var inp = prompt('给该用户「今天」额外增加几次检索额度（0–200，明天自动失效）？', '10');
      if (inp === null) return;
      value = parseInt(inp, 10);
      if (isNaN(value) || value < 0 || value > 200) { toast('请输入 0–200 的整数'); return; }
    } else if (act === 'set_limit') {
      var cur = null;
      (usersInfo.users || []).forEach(function (x) { if (x.owner_id === owner) cur = x.quota_limit; });
      var inp2 = prompt('设置该用户每日检索额度：\n  0 = 不限次数\n  1–500 = 每天固定次数\n  -1 = 恢复默认（全局上限）', cur == null ? '-1' : String(cur));
      if (inp2 === null) return;
      value = parseInt(inp2, 10);
      if (isNaN(value) || value < -1 || value > 500) { toast('请输入 -1 到 500 的整数'); return; }
    } else if (act === 'ban') {
      if (!confirm('封禁该账号？封禁后该用户无法检索（剩余额度显示为 0，界面提示已受限），可随时解封。')) return;
    } else if (act === 'unban') {
      if (!confirm('解除该账号的封禁？')) return;
    }
    cloud.database.rpc('admin_user_action', { p_action: act, p_owner: owner, p_value: value }).then(function (r) {
      if (r.error) { toast('操作失败：' + (r.error.message || '请稍后重试')); return; }
      var d = r.data || {};
      if (!d.ok) { toast(d.error === 'not_admin' ? '无管理员权限' : '操作失败：' + (d.error || '')); return; }
      toast(act === 'reset' ? '已重置该用户今日用量' : act === 'grant' ? ('今日额外额度已设为 ' + value + ' 次') : act === 'set_limit' ? ('每日额度已更新：' + (value < 0 ? '恢复默认' : value === 0 ? '不限次数' : '每天 ' + value + ' 次')) : act === 'ban' ? '已封禁' : '已解封');
      loadData().then(renderUsers);
    }, function () { toast('网络异常，请重试'); });
  }
  function exportUsers() {
    var list = usersInfo.users || [];
    if (!list.length) { toast('暂无登录用户可导出'); return; }
    var head = ['用户账号', '邮箱', '手机', '昵称', '今日已用', '今日上限', '今日临时加额', '今日剩余', '登录次数', '最近登录', '最近活跃', '收藏数', '角色', '状态'];
    function cell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
    function t(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d.getTime()) ? String(iso) : d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
    var rows = [head.map(cell).join(',')];
    list.forEach(function (u) {
      rows.push([u.label || u.email || u.phone || u.name || '', u.email || '', u.phone || '', u.name || '', u.unlimited ? '不限' : (u.used_today || 0), u.unlimited ? '不限' : (u.limit != null ? u.limit : (usersInfo.limit || 0)), u.unlimited ? '' : (u.bonus_today || 0), u.unlimited ? '不限' : (u.remaining != null ? u.remaining : ''), u.login_count || 0, t(u.last_login_at), t(u.last_seen_at), u.favorites || 0, u.is_admin ? '管理员' : '普通用户', u.banned ? '已封禁' : '正常'].map(cell).join(','));
    });
    var blob = new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '课程库用户名单_' + todayStr().replace(/-/g, '') + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); document.body.removeChild(a); }, 800);
    toast('已导出 ' + list.length + ' 位登录用户');
  }

  /* ---------- 课程管理 ---------- */
  function mergedCourse(c) {
    var o = overrides[c.no];
    if (!o || !o.patch) return c;
    var copy = {}; for (var k in c) copy[k] = c[k];
    Object.keys(o.patch).forEach(function (k) { copy[k] = o.patch[k]; });
    return copy;
  }
  function renderCourses() {
    var kw = ($('courseSearch').value || '').trim().toLowerCase();
    var list = courses.filter(function (c) {
      if (!kw) return true;
      var m = mergedCourse(c);
      return (m.title + ' ' + (m.subtitle || '') + ' ' + (m.domain || '') + ' ' + (m.industries || []).join(' ') + ' ' + (m.roles || []).join(' ')).toLowerCase().indexOf(kw) >= 0;
    });
    $('courseCount').textContent = '共 ' + list.length + ' / ' + courses.length + ' 门 · 已隐藏 ' + Object.keys(overrides).filter(function (k) { return overrides[k].hidden; }).length + ' 门';
    $('courseTable').innerHTML = '<table><thead><tr><th>No.</th><th>课程名称</th><th>时长</th><th>领域</th><th>行业</th><th>对象</th><th>状态</th><th>操作</th></tr></thead><tbody>' +
      list.map(function (c) {
        var o = overrides[c.no] || {}; var m = mergedCourse(c);
        var tag = o.hidden ? '<span class="pill hide">已隐藏</span>' : (o.patch && Object.keys(o.patch).length ? '<span class="pill contacted">已编辑</span>' : '<span class="pill done">正常</span>');
        return '<tr><td>' + c.no + '</td><td><b>' + esc(m.title) + '</b><br><span class="muted">' + esc(m.subtitle || '') + '</span></td>' +
          '<td>' + esc((m.durs || []).join('/')) + '</td><td>' + esc(m.domain) + '</td><td>' + esc((m.industries || []).join('·')) + '</td><td>' + esc((m.roles || []).slice(0, 3).join('·')) + '</td>' +
          '<td>' + tag + '</td><td><div class="row-actions">' +
          '<button class="btn sm" data-act="edit" data-no="' + c.no + '">编辑</button>' +
          '<button class="btn sm ' + (o.hidden ? '' : 'danger') + '" data-act="' + (o.hidden ? 'show' : 'hide') + '" data-no="' + c.no + '">' + (o.hidden ? '取消隐藏' : '隐藏') + '</button>' +
          '<button class="btn sm" data-act="reset" data-no="' + c.no + '">恢复默认</button></div></td></tr>';
      }).join('') + '</tbody></table>';
    Array.prototype.forEach.call($('courseTable').querySelectorAll('button[data-act]'), function (b) {
      b.onclick = function () { courseAction(b.getAttribute('data-act'), parseInt(b.getAttribute('data-no'), 10)); };
    });
  }
  function saveOverride(no, patch, hidden) {
    var existing = overrides[no] || {};
    var row = { course_no: no, hidden: hidden != null ? hidden : !!existing.hidden, patch: patch != null ? patch : (existing.patch || {}) };
    return cloud.database.from('course_overrides').upsert(row).select().then(function (r) {
      if (r.error) { toast('保存失败：' + (r.error.message || '')); return false; }
      if (!r.data || !r.data.length) { toast('保存失败：无管理员权限'); return false; }
      overrides[no] = { course_no: no, hidden: row.hidden, patch: row.patch };
      return true;
    });
  }
  function courseAction(act, no) {
    if (act === 'hide') {
      if (!confirm('隐藏 No.' + no + '？隐藏后前台列表与搜索结果不再显示该课程，原始数据不删除，可随时「取消隐藏」。')) return;
      saveOverride(no, null, true).then(function (ok) { if (ok) { toast('已隐藏'); renderCourses(); } });
    } else if (act === 'show') {
      saveOverride(no, null, false).then(function (ok) { if (ok) { toast('已取消隐藏'); renderCourses(); } });
    } else if (act === 'reset') {
      if (!confirm('恢复默认：清除 No.' + no + ' 的全部编辑内容并取消隐藏，前台恢复为课程库原始内容？')) return;
      cloud.database.from('course_overrides').delete().eq('course_no', no).then(function (r) {
        if (r.error) { toast('操作失败'); return; }
        delete overrides[no]; toast('已恢复默认'); renderCourses();
      });
    } else if (act === 'edit') {
      openEdit(no);
    }
  }
  var editNo = null;
  function openEdit(no) {
    editNo = no;
    var m = mergedCourse(courseByNo[no]);
    $('editTitle').textContent = '编辑 No.' + no + '（' + m.title + '）';
    var F = [
      ['title', '课程名称', 'text'], ['subtitle', '副标题', 'text'], ['domain', '主题领域', 'text'],
      ['durs', '培训时长（多个用逗号分隔）', 'text'], ['industries', '所属行业（多个用逗号分隔）', 'text'],
      ['roles', '培训对象/角色（多个用逗号分隔）', 'text'], ['audience', '课程对象（原文）', 'text'], ['pitch', '一句话定位', 'text']
    ];
    $('editFields').innerHTML = F.map(function (f) {
      var v = m[f[0]]; if (Array.isArray(v)) v = v.join('，');
      return '<label class="f">' + f[1] + '<input data-k="' + f[0] + '" value="' + esc(v || '') + '"></label>';
    }).join('');
    $('editMsg').hidden = true;
    $('editModal').hidden = false;
  }
  function saveEdit() {
    var patch = {};
    Array.prototype.forEach.call($('editFields').querySelectorAll('input[data-k]'), function (inp) {
      var k = inp.getAttribute('data-k'), v = inp.value.trim();
      if (['durs', 'industries', 'roles'].indexOf(k) >= 0) patch[k] = v.split(/[,，、|]/).map(function (s) { return s.trim(); }).filter(Boolean);
      else patch[k] = v;
    });
    var btn = $('editSave'); btn.disabled = true;
    saveOverride(editNo, patch, null).then(function (ok) {
      btn.disabled = false;
      if (!ok) { $('editMsg').textContent = '保存失败'; $('editMsg').hidden = false; return; }
      $('editModal').hidden = true; toast('已保存，前台已生效'); renderCourses();
    });
  }

  /* ---------- 入口开关 / 额度 ---------- */
  function renderFlags() {
    $('flagList').innerHTML = flags.map(function (f) {
      return '<label style="display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid #eef2f7">' +
        '<input type="checkbox" data-key="' + esc(f.key) + '"' + (f.visible ? ' checked' : '') + '>' +
        '<span><b>' + esc(f.label || f.key) + '</b> <span class="muted">(' + esc(f.key) + ')</span></span></label>';
    }).join('');
    Array.prototype.forEach.call($('flagList').querySelectorAll('input[data-key]'), function (cb) {
      cb.onchange = function () {
        var key = cb.getAttribute('data-key');
        cloud.database.from('feature_flags').update({ visible: cb.checked, updated_at: new Date().toISOString() }).eq('key', key).select().then(function (r) {
          if (r.error || !r.data || !r.data.length) { cb.checked = !cb.checked; toast('保存失败'); return; }
          flags.forEach(function (f) { if (f.key === key) f.visible = cb.checked; });
          toast('已保存，前台刷新后生效');
        });
      };
    });
    var lim = (cfg.search_quota && cfg.search_quota.limit) || 10;
    $('quotaLimit').value = lim;
  }
  function saveQuota() {
    var v = parseInt($('quotaLimit').value, 10);
    if (!v || v < 1 || v > 100) { toast('请输入 1–100 之间的整数'); return; }
    cloud.database.from('app_config').upsert({ key: 'search_quota', value: { limit: v }, updated_at: new Date().toISOString() }).select().then(function (r) {
      if (r.error || !r.data || !r.data.length) { toast('保存失败'); return; }
      cfg.search_quota = { limit: v };
      var m = $('quotaMsg'); m.textContent = '已保存：每位登录用户每天可检索 ' + v + ' 次'; m.classList.remove('hidden'); m.hidden = false;
    });
  }

  function savePasscode() {
    var o = ($('pwOld').value || '').trim(), n = ($('pwNew').value || '').trim(), n2 = ($('pwNew2').value || '').trim();
    var m = $('pwMsg'); m.className = 'msg err'; m.hidden = false;
    if (!o) { m.textContent = '请输入当前验证码'; return; }
    if (n.length < 6 || n.length > 32) { m.textContent = '新验证码需 6–32 位'; return; }
    if (n !== n2) { m.textContent = '两次输入的新验证码不一致'; return; }
    cloud.database.rpc('set_admin_passcode', { p_old: o, p_new: n }).then(function (r) {
      if (r.error) { m.textContent = '修改失败：' + (r.error.message || '请稍后重试'); return; }
      var d = r.data || {};
      if (!d.ok) {
        m.textContent = d.error === 'bad_code' ? '当前验证码不正确' : d.error === 'bad_length' ? '新验证码长度需 6–32 位' : d.error === 'not_admin' ? '仅管理员可修改' : '修改失败';
        return;
      }
      m.className = 'msg ok'; m.textContent = '管理员验证码已更新，下次认领请使用新验证码';
      $('pwOld').value = ''; $('pwNew').value = ''; $('pwNew2').value = '';
    }, function () { m.textContent = '网络异常，请稍后重试'; });
  }

  /* ---------- 目录核对 ---------- */
  function renderAudit() {
    var A = window.AUDIT_DATA;
    if (!A) { $('auditBox').innerHTML = '<div class="panel"><p class="muted">未找到核对数据（audit_data.js）</p></div>'; return; }
    var extra = A.extra || {};
    var html = '<div class="cards">' +
      '<div class="metric"><b>' + A.scanned + '</b><span>源目录「对外」Word 总数</span></div>' +
      '<div class="metric"><b>' + A.total + '</b><span>已入库课程数</span></div>' +
      '<div class="metric"><b>' + (A.unused || []).length + '</b><span>未入库（重复/旧版稿）</span></div>' +
      '<div class="metric"><b>' + (A.missing || []).length + '</b><span>缺失（库内有、源目录无）</span></div>' +
      '<div class="metric"><b>' + (A.dups || []).length + '</b><span>内容完全相同的重复组</span></div>' +
      '<div class="metric"><b>' + (A.generated || '') + '</b><span>核对生成时间</span></div>' +
    '</div>';
    html += '<div class="panel"><h3>入库课程与源文件对照（' + A.courses.length + ' 门）</h3><div style="max-height:460px;overflow:auto"><table><thead><tr><th>No.</th><th>课程</th><th>时长</th><th>大纲行数</th><th>源文件</th></tr></thead><tbody>' +
      A.courses.map(function (c) {
        return '<tr><td>' + c.no + '</td><td><b>' + esc(c.title) + '</b><br><span class="muted">' + esc(c.subtitle || '') + '</span></td><td>' + esc(c.dur) + '</td><td>' + c.rows + '</td><td class="muted" style="word-break:break-all">' + esc(c.source) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
    html += '<div class="panel"><h3>未入库文件（' + (A.unused || []).length + '，均为重复稿或已下线旧版）</h3><div style="max-height:300px;overflow:auto"><table><thead><tr><th>文件名</th><th>大小</th><th>修改时间</th></tr></thead><tbody>' +
      (A.unused || []).map(function (u) { return '<tr><td style="word-break:break-all">' + esc(u.rel || u.name) + '</td><td>' + Math.round((u.size || 0) / 1024) + ' KB</td><td>' + fmtTime(new Date((u.mtime || 0) * 1000).toISOString()) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    html += '<p class="muted">核对数据由本机 admin/sync.py 生成并随页面发布（更新后需重新发布）。</p>';
    $('auditBox').innerHTML = html;
  }

  /* ---------- 个人介绍（二期，仅管理员） ---------- */
  function renderProfile() {
    var p = cfg.profile_intro || {};
    $('pfName').value = p.name || ''; $('pfTitle').value = p.title || '';
    $('pfPitch').value = p.pitch || ''; $('pfBio').value = p.bio || '';
    $('pfSkills').value = p.skills || ''; $('pfRecord').value = p.record || '';
    $('pfPhoto').value = p.photo || '';
    $('pfPublic').checked = !!p.public;
    $('pfMsg').classList.add('hidden');
  }
  function saveProfile() {
    var val = {
      name: $('pfName').value.trim(), title: $('pfTitle').value.trim(),
      pitch: $('pfPitch').value.trim(), bio: $('pfBio').value.trim(),
      skills: $('pfSkills').value.trim(), record: $('pfRecord').value.trim(),
      photo: $('pfPhoto').value,
      public: $('pfPublic').checked, updated_at: new Date().toISOString()
    };
    cloud.database.from('app_config').upsert({ key: 'profile_intro', value: val, updated_at: new Date().toISOString() }).select().then(function (r) {
      if (r.error) { toast('保存失败：' + (r.error.message || '')); return; }
      cfg.profile_intro = val; $('pfMsg').classList.remove('hidden'); toast('已保存');
    });
  }
  function renderAll() { renderOverview(); renderHeat(); renderLeads(); renderUsers(); renderCourses(); renderFlags(); renderAudit(); renderProfile(); }

  /* ---------- 课程热度（仅后台内部看，不做人为加权） ---------- */
  function renderHeat() {
    var byNo = {}; courses.forEach(function (c) { byNo[c.no] = c; });
    var map = {};
    function S(no) { return map[no] || (map[no] = { no: no, hit: 0, view: 0, ask: 0, demand: 0, fav: 0, rn: 0, rs: 0, dl: 0 }); }
    (events || []).forEach(function (e) {
      var p = e.payload || {};
      if (e.kind === 'search_result' && p.hits && p.hits.length) { p.hits.forEach(function (no) { S(no).hit++; }); }
      else if (e.kind === 'course_view' && p.no) { S(p.no).view++; }
      else if (e.kind === 'click') {
        if (p.target === 'contact_course' && p.course_no) S(p.course_no).ask++;
        if (p.target === 'fav' && p.no) S(p.no).fav++;
        if (p.target === 'outline_download' && p.no) S(p.no).dl++;
      }
    });
    (leads || []).forEach(function (l) { if (l.course_no) S(l.course_no).demand++; });
    (ratings || []).forEach(function (r) { var x = S(r.course_no); x.rn++; x.rs += r.stars; });
    var rows = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      return (b.view - a.view) || (b.hit - a.hit) || (b.rn - a.rn) || (a.no - b.no);
    });
    var html = '';
    if (!rows.length) html = '<p class="muted">暂无热度数据。</p>';
    else {
      html = '<div style="overflow:auto"><table><thead><tr><th>课程</th><th>搜索命中</th><th>查看大纲</th><th>咨询</th><th>提需求</th><th>收藏</th><th>下载大纲</th><th>评分数（人数）</th><th>平均星级</th></tr></thead><tbody>' +
        rows.map(function (x) {
          var c = byNo[x.no] || {};
          return '<tr><td>No.' + x.no + ' ' + esc(c.title || '') + '</td><td>' + x.hit + '</td><td>' + x.view + '</td><td>' + x.ask + '</td><td>' + x.demand + '</td><td>' + x.fav + '</td><td>' + x.dl + '</td><td>' + x.rn + '</td><td>' + (x.rn ? (x.rs / x.rn).toFixed(2) : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      html += '<p class="muted" style="margin:8px 0 0">共 ' + rows.length + ' 门有记录（按「查看大纲」降序）。搜索命中自 2027-01-02 起记录；样本少于 10 份的评分不对外展示。</p>';
    }
    $('heatBox').innerHTML = html;

    var rlist = (ratings || []).slice(0, 200);
    var rhtml = '';
    if (!rlist.length) rhtml = '<p class="muted">暂无评分。</p>';
    else {
      rhtml = '<div style="overflow:auto"><table><thead><tr><th>时间</th><th>课程</th><th>星级</th><th>评语</th></tr></thead><tbody>' +
        rlist.map(function (r) {
          var c = byNo[r.course_no] || {};
          var st = ''; for (var i = 0; i < r.stars; i++) st += '★';
          return '<tr><td style="white-space:nowrap">' + fmtTime(r.created_at) + '</td><td>No.' + r.course_no + ' ' + esc(c.title || '') + '</td><td>' + st + '</td><td>' + esc(r.comment || '') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    $('ratingBox').innerHTML = rhtml;
  }

  /* ---------- 事件 ---------- */
  $('gateWechat').onclick = gateWechat;
  $('gateSendCode').onclick = gateSendCode;
  $('gateEmailLogin').onclick = gateEmailLogin;
  $('gateClaim').onclick = gateClaim;
  $('gatePass').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); gateClaim(); } });
  $('gatePass').addEventListener('input', hideGateMsg);
  $('logoutBtn').onclick = logout;
  Array.prototype.forEach.call($('tabs').querySelectorAll('button'), function (b) {
    b.onclick = function () { activateTab(b.getAttribute('data-tab')); };
  });
  $('leadFilter').onchange = renderLeads;
  $('leadReload').onclick = function () { loadData().then(function () { renderAll(); toast('已刷新'); }); };
  if ($('userReload')) $('userReload').onclick = function () { loadData().then(function () { renderUsers(); toast('已刷新'); }); };
  if ($('userExport')) $('userExport').onclick = exportUsers;
  $('courseSearch').oninput = renderCourses;
  $('editCancel').onclick = function () { $('editModal').hidden = true; };
  $('editSave').onclick = saveEdit;
  $('quotaSave').onclick = saveQuota;
  $('pwSave').onclick = savePasscode;
  $('pfSave').onclick = saveProfile;

  /* ---------- init ---------- */
  // 多标签页同步：其它窗口退出登录后，本页自动回到门禁
  window.addEventListener('storage', function (e) {
    if (e && e.key && e.key.indexOf('workbuddy-cloud.session.') === 0 && !e.newValue) location.reload();
  });
  if (!cloud) { showGateMsg('云服务组件未加载，请联网后刷新'); }
  else {
    handleCallback().then(boot).then(function () {
      // 若是从公众号/中转返回后已登录且是管理员，boot 里已处理
    });
  }
})();
