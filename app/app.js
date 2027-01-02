/* 张闻川博士 · 课程大纲库 —— 前端交互（接云端：登录 / 额度 / 收藏 / 行为日志 / 需求登记） */
(function () {
  'use strict';
  var DATA = window.COURSE_DATA;
  if (!DATA) { document.body.innerHTML = '<p style="padding:40px">数据未加载，请刷新页面。</p>'; return; }

  var CFG = window.APP_CLOUD || {};
  var cloud = null, sdkReady = false;
  if (window.WorkBuddyCloud && CFG.publishableKey) {
    try {
      cloud = window.WorkBuddyCloud.createWorkBuddyCloud({
        endpoint: CFG.endpoint,
        oauthRelayBaseUrl: CFG.oauthRelayBaseUrl,
        publishableKey: CFG.publishableKey
      });
      sdkReady = true;
    } catch (e) { console.warn('cloud init failed', e); }
  }

  var PAGE_SIZE = 10;
  var ANON_LIMIT = 3;
  var ANON_KEY = 'zbc_anon_v1';
  var ANON_COOKIE = 'zbc_a1';
  var baseCourses = DATA.courses.map(function (c) {
    var outlineText = (c.variants && c.variants[0] ? c.variants[0].outline.map(function (x) { return x[1]; }).join(' ') : '');
    c.outline = outlineText;   // search.js 的 buildIndex 读 c.outline（正文层索引）
    c._outline = outlineText;
    return c;
  });
  var courses = baseCourses.slice();
  var idx = CourseSearch.buildIndex(courses);
  var byId = {}, byNo = {};
  function rebuildIndex() {
    byId = {}; byNo = {};
    courses.forEach(function (c) { byId[c.id] = c; byNo[c.no] = c; });
    idx = CourseSearch.buildIndex(courses);
  }
  rebuildIndex();

  var $ = function (id) { return document.getElementById(id); };
  var state = { q: '', domain: '', aud: '', ind: '', dur: '', view: 'card', favOnly: false, page: 1 };
  var current = null;
  var lastRes = null;
  var lastMap = {};
  var currentUser = null;
  var myRatings = {}, rateSel = 0;
  var profileCfg = null;
  var isAdmin = false;
  var favSet = {};
  var quota = { limit: 10, used: 0, remaining: 10, logged_in: false };
  var flags = {};
  var overrides = {};

  var AUD_GROUPS = [
    { k: '管理层', test: function (r) { return /高管|决策层|中高层|中层|管理者/.test(r); } },
    { k: '全员 / 骨干', test: function (r) { return /全员|基层|业务骨干/.test(r); } },
    { k: '职能条线', test: function (r) { return /销售|营销|财务|人力资源|考核|行政公文|采购|门店运营|市场战略|产品研发|技术开发|党务/.test(r); } },
    { k: '创业者', test: function (r) { return /创业者|校长/.test(r); } },
    { k: '政务 / 公共', test: function (r) { return /政务人员|工会干部/.test(r); } },
    { k: '大学生', test: function (r) { return /在校大学生/.test(r); } }
  ];
  var VIEW_KEY = 'zbc_view_v1';
  var LOCAL_QUOTA_KEY = 'zbc_quota_v1';

  function readJSON(k, def) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function joinDurs(c) { return (c.durs || []).join(' / '); }
  function fullTitle(c) { return c.title + (c.subtitle ? '——' + c.subtitle : ''); }
  function durLine(c) {
    var d = joinDurs(c), t = (c.time_text || '').replace(/\s+/g, '');
    if (!t) return d;
    if (t.indexOf(String((c.durs || [''])[0])) >= 0) return c.time_text;
    return d + '（' + c.time_text + '）';
  }

  /* ================= 行为日志（批量上报） ================= */
  function getSid() {
    var s = '';
    try { s = localStorage.getItem('zbc_sid') || ''; } catch (e) { }
    if (!s) { s = 's' + Math.random().toString(36).slice(2, 10); try { localStorage.setItem('zbc_sid', s); } catch (e) { } }
    return s;
  }
  var SID = getSid();
  var evQueue = [], evTimer = null;
  function logEvent(kind, payload) {
    if (!sdkReady) return;
    evQueue.push({ kind: kind, payload: payload || {}, path: (location.pathname + location.search).slice(0, 180) });
    if (evQueue.length >= 20) flushEvents();
    else if (!evTimer) evTimer = setTimeout(flushEvents, 3000);
  }
  function flushEvents() {
    if (evTimer) { clearTimeout(evTimer); evTimer = null; }
    if (!sdkReady || !evQueue.length) return;
    var batch = evQueue.slice(0, 50); evQueue = evQueue.slice(50);
    if (evQueue.length && !evTimer) evTimer = setTimeout(flushEvents, 1500);
    try {
      cloud.database.from('events').insert(batch).then(function (r) {
        if (r && r.error) console.warn('event log failed', r.error.message);
      }, function (e) { console.warn('event log failed', e); });
    } catch (e) { }
  }
  window.addEventListener('pagehide', flushEvents);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushEvents(); });

  /* ================= 登录 / 会话 ================= */
  function userLabel(u) {
    if (!u) return '';
    return u.email || u.phone || u.name || '已登录用户';
  }
  function renderAuth() {
    var box = $('authArea');
    if (!sdkReady) { box.innerHTML = '<span class="auth-tip">离线模式</span>'; applyGates(); return; }
    if (currentUser) {
      var name = userLabel(currentUser);
      box.innerHTML = '<button class="user-chip" id="accountBtn" type="button" title="个人中心">' + esc(name.length > 14 ? name.slice(0, 12) + '…' : name) + ' ▾</button>';
      var ab = $('accountBtn');
      if (ab) ab.onclick = openAccount;
    } else {
      box.innerHTML = '<button class="btn-outline small" id="loginBtn" type="button">登录</button>';
      var b = $('loginBtn');
      if (b) b.onclick = function () { openLogin(''); };
    }
    applyGates();
  }

  /* ================= 登录墙：评价 / 联系方式 / 提需求 仅登录后可见 ================= */
  function gateEnabled(k) { return flags[k] !== false; }
  function applyGates() {
    var needLogin = sdkReady && !currentUser;
    var rvLocked = needLogin && gateEnabled('authwall_reviews');
    if ($('reviewsLock')) $('reviewsLock').hidden = !rvLocked;
    if ($('reviewsBody')) $('reviewsBody').hidden = rvLocked;
    if (!rvLocked) renderReviews();
    var ctLocked = needLogin && gateEnabled('authwall_contact');
    if ($('footerContact')) $('footerContact').hidden = ctLocked;
    if ($('footerLock')) $('footerLock').hidden = !ctLocked;
  }

  /* ================= 课程评价（翻页自动轮播 + 词云） ================= */
  var RV = window.REVIEW_DATA || null;
  var RV_PER = 6, rvPage = 0, rvTimer = null, rvPause = false, rvBuilt = false;
  function rvPages() { return RV ? Math.max(1, Math.ceil(RV.quotes.length / RV_PER)) : 1; }
  function renderReviews() {
    if (!RV || !$('reviewsBody')) return;
    if (!rvBuilt) {
      $('rvScore').textContent = String(Math.round(parseFloat(RV.score)));
      var max = RV.cloud.reduce(function (m, x) { return Math.max(m, x.c); }, 1);
      $('rvCloud').innerHTML = RV.cloud.map(function (x) {
        var r = x.c / max, sz = Math.round(12 + 10 * r);
        return '<i class="' + (r >= .75 ? 'c1' : r >= .45 ? 'c2' : r >= .25 ? 'c3' : 'c4') + '" style="font-size:' + sz + 'px">' + esc(x.w) + '</i>';
      }).join('');
      rvBuilt = true;
    }
    rvShow(0);
    if (!rvTimer) rvTimer = setInterval(function () {
      if (rvPause || document.hidden || !$('reviewsBody') || $('reviewsBody').hidden) return;
      rvShow(rvPage + 1);
    }, 6000);
  }
  function rvShow(p) {
    if (!RV) return;
    var pages = rvPages();
    rvPage = ((p % pages) + pages) % pages;
    var list = RV.quotes.slice(rvPage * RV_PER, rvPage * RV_PER + RV_PER);
    $('rvQuotes').innerHTML = list.map(function (q, i) {
      return '<figure class="rv-q in" style="animation-delay:' + (i * 45) + 'ms"><blockquote>' + esc(q) + '</blockquote></figure>';
    }).join('');
    var dots = '';
    for (var i = 0; i < pages; i++) dots += '<button type="button" class="rv-dot' + (i === rvPage ? ' active' : '') + '" data-i="' + i + '" aria-label="第 ' + (i + 1) + ' 批评价"></button>';
    $('rvDots').innerHTML = dots;
    Array.prototype.forEach.call($('rvDots').querySelectorAll('.rv-dot'), function (b) {
      b.onclick = function () { rvShow(parseInt(b.getAttribute('data-i'), 10)); };
    });
  }
  function openLogin(hint) {
    if (!sdkReady) { toast('当前为离线页面，联网后可登录'); return; }
    $('loginHint').textContent = hint || '登录后每天可检索 10 次，并收藏课程。只用于记录额度与收藏，不收费、不发消息。';
    $('loginMsg').hidden = true;
    $('paneEmail').hidden = true; $('paneWechat').hidden = false;
    $('emailToggle').textContent = '使用邮箱验证码登录';
    $('loginModal').hidden = false;
    logEvent('click', { target: 'open_login' });
  }
  function closeLogin() { $('loginModal').hidden = true; }
  function showLoginMsg(msg, ok) {
    var m = $('loginMsg'); m.textContent = msg; m.hidden = false; m.className = 'login-msg' + (ok ? ' ok' : '');
  }
  function loginWechat() {
    if (!cloud) return;
    var back = new URL(location.href);
    back.pathname = '/';
    ['code', 'state', 'provider', 'error'].forEach(function (k) { back.searchParams.delete(k); });
    cloud.auth.signInWithOAuth({ provider: 'wechat', redirectTo: back.toString() }).then(function (r) {
      if (r.error) { showLoginMsg('微信登录失败：' + (r.error.message || '未知错误') + '（可改用邮箱验证码登录）'); return; }
      if (r.data && r.data.url) { location.assign(r.data.url); return; }
      closeLogin(); afterLoginRefresh();
    }, function (e) { showLoginMsg('微信登录失败，请稍后重试'); });
  }
  var pendingOtp = null;
  function sendEmailCode() {
    var email = ($('loginEmail').value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showLoginMsg('请输入正确的邮箱地址'); return; }
    var btn = $('sendCodeBtn'); btn.disabled = true;
    cloud.auth.sendOtp({ email: email }).then(function (r) {
      btn.disabled = false;
      if (r.error) { showLoginMsg('发送失败：' + (r.error.message || '')); return; }
      pendingOtp = { email: email, verificationId: r.data.verificationId, isExistingUser: r.data.isExistingUser };
      showLoginMsg('验证码已发送到邮箱，10 分钟内有效', true);
      var n = 60; btn.disabled = true;
      var t = setInterval(function () { n--; btn.textContent = n + 's 后重发'; if (n <= 0) { clearInterval(t); btn.disabled = false; btn.textContent = '获取验证码'; } }, 1000);
    }, function () { btn.disabled = false; showLoginMsg('发送失败，请检查网络'); });
  }
  function submitEmailLogin() {
    var email = ($('loginEmail').value || '').trim();
    var code = ($('loginCode').value || '').trim();
    if (!pendingOtp || pendingOtp.email !== email) { showLoginMsg('请先获取该邮箱的验证码'); return; }
    if (!code) { showLoginMsg('请输入验证码'); return; }
    var btn = $('emailLoginBtn'); btn.disabled = true;
    cloud.auth.verifyOtp({ email: pendingOtp.email, verificationId: pendingOtp.verificationId, isExistingUser: pendingOtp.isExistingUser, token: code }).then(function (r) {
      btn.disabled = false;
      if (r.error) { showLoginMsg('验证失败：' + (r.error.message || '验证码错误或已过期')); return; }
      pendingOtp = null;
      closeLogin();
      afterLoginRefresh(true);
    }, function () { btn.disabled = false; showLoginMsg('登录失败，请稍后重试'); });
  }
  function doLogout() {
    if (!cloud) return;
    if (!window.confirm('确定退出登录？退出后下次打开需要重新扫码或输验证码。')) return;
    cloud.auth.signOut().then(function () {
      currentUser = null; isAdmin = false; favSet = {}; myRatings = {}; lastRes = null;
      quota = { limit: 10, used: 0, remaining: 10, logged_in: false };
      $('accountModal').hidden = true;
      renderAuth(); renderFavCount(); renderQuota(); render();
      toast('已退出登录');
    });
  }
  // 多标签页登录态同步：其它窗口登录 / 退出 / 刷新令牌时，本页同步更新，不需要重新登录
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key.indexOf('workbuddy-cloud.session.') !== 0) return;
    var was = !!currentUser, u = null;
    if (e.newValue) { try { u = (JSON.parse(e.newValue) || {}).user || null; } catch (err) { u = null; } }
    if (u) {
      var same = currentUser && currentUser.id && currentUser.id === u.id;
      currentUser = u;
      if (same) return;
      refreshUserState().then(function () {
        renderAuth(); renderFavCount(); renderQuota(); render();
        if (!$('accountModal').hidden) renderAccount();
      });
    } else {
      if (!was) return;
      currentUser = null; isAdmin = false; favSet = {}; myRatings = {}; lastRes = null;
      quota = { limit: 10, used: 0, remaining: 10, logged_in: false };
      $('accountModal').hidden = true;
      renderAuth(); renderFavCount(); renderQuota(); render();
      toast('已在其他窗口退出登录');
    }
  });
  function afterLoginRefresh(fromLogin) {
    if (fromLogin) profileLoginPending = true;
    restoreSession().then(function () {
      if (currentUser) { logEvent('click', { target: 'login_success' }); }
      return refreshUserState();
    }).then(function () {
      return touchProfile();
    }).then(function () {
      renderAuth(); renderFavCount(); renderQuota(); render();
      if (!$('accountModal').hidden) renderAccount();
      if (fromLogin && currentUser) toast('登录成功');
    });
  }
  /* 登录用户档案：记录名字 / 首次·最近登录 / 累计登录次数 / 最近活跃（存 user_profiles，仅管理员后台可见） */
  var profileLoginPending = false;
  function touchProfile() {
    if (!sdkReady || !currentUser || currentUser.isAnonymous) return Promise.resolve();
    var isLogin = profileLoginPending; profileLoginPending = false;
    var u = currentUser;
    var label = u.email || u.phone || u.name || '';
    return cloud.database.rpc('touch_profile', {
      p_label: label || null, p_email: u.email || null, p_phone: u.phone || null, p_name: u.name || null, p_login: !!isLogin
    }).then(function (r) {
      if (r && r.error) console.warn('touch_profile failed', r.error.message);
    }, function (e) { console.warn('touch_profile failed', e); });
  }
  function restoreSession() {
    if (!sdkReady) return Promise.resolve();
    return cloud.auth.getSession().then(function (r) {
      if (r.error || !r.data) { currentUser = null; return; }
      currentUser = r.data.user || null;
    }, function () { currentUser = null; });
  }
  function refreshUserState() {
    if (!sdkReady || !currentUser) return Promise.resolve();
    var jobs = [];
    jobs.push(cloud.database.rpc('get_quota').then(function (r) {
      if (!r.error && r.data) { quota = r.data; quota.logged_in = true; }
    }, function () { }));
    jobs.push(cloud.database.rpc('is_admin').then(function (r) {
      isAdmin = !r.error && r.data === true;
    }, function () { }));
    jobs.push(cloud.database.from('favorites').select('course_no').then(function (r) {
      favSet = {};
      if (!r.error && r.data) r.data.forEach(function (row) { favSet[row.course_no] = true; });
    }, function () { }));
    jobs.push(cloud.database.from('course_ratings').select('course_no,stars,comment').eq('owner_id', currentUser.id).then(function (r) {
      myRatings = {};
      if (!r.error && r.data) r.data.forEach(function (row) { myRatings[row.course_no] = { stars: row.stars, comment: row.comment || '' }; });
    }, function () { }));
    return Promise.all(jobs);
  }

  /* ================= 远程配置（课程覆盖 + 功能开关） ================= */
  function loadRemoteConfig() {
    if (!sdkReady) return Promise.resolve();
    var p1 = cloud.database.from('feature_flags').select('key,visible,label').then(function (r) {
      if (!r.error && r.data) r.data.forEach(function (row) { flags[row.key] = row.visible; });
    }, function () { });
    var p2 = cloud.database.from('course_overrides').select('course_no,hidden,patch').then(function (r) {
      if (!r.error && r.data) r.data.forEach(function (row) { overrides[row.course_no] = row; });
      applyOverrides();
    }, function () { });
    var p3 = cloud.database.from('app_config').select('value').eq('key', 'profile_intro').then(function (r) {
      if (!r.error && r.data && r.data[0]) profileCfg = r.data[0].value || null;
      renderProfileBlock();
    }, function () { });
    return Promise.all([p1, p2, p3]);
  }
  function applyOverrides() {
    var nos = Object.keys(overrides);
    if (!nos.length) return;
    courses = baseCourses.filter(function (c) {
      var o = overrides[c.no];
      return !(o && o.hidden);
    }).map(function (c) {
      var o = overrides[c.no];
      if (o && o.patch) {
        var keys = Object.keys(o.patch);
        var copy = {};
        // 重新应用覆盖到基础数据（避免多次调用累加）
        for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) copy[k] = c[k];
        keys.forEach(function (k) { copy[k] = o.patch[k]; });
        if (typeof copy.industries === 'string') copy.industries = copy.industries.split(/[,，、|/]/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (typeof copy.roles === 'string') copy.roles = copy.roles.split(/[,，、|/]/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (typeof copy.keywords === 'string') copy.keywords = copy.keywords.split(/[,，、|/]/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (typeof copy.durs === 'string') copy.durs = copy.durs.split(/[,，、|/]/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (!Array.isArray(copy.industries)) copy.industries = [];
        if (!Array.isArray(copy.roles)) copy.roles = [];
        if (!Array.isArray(copy.durs)) copy.durs = [];
        return copy;
      }
      return c;
    });
    rebuildIndex();
  }
  function applyFlags() {
    var svcOn = flags.services !== false;
    $('services').style.display = svcOn ? '' : 'none';
    $('navServices').style.display = svcOn ? '' : 'none';
    var demandOn = flags.demand_form !== false;
    ['demandBtn', 'floatDemand', 'footerDemandBtn'].forEach(function (id) { var el = $(id); if (el) el.style.display = demandOn ? '' : 'none'; });
    if ($('demandBand')) $('demandBand').style.display = demandOn ? '' : 'none';
    if (flags.favorites === false) { $('favBtn').style.display = 'none'; $('favDetailBtn').style.display = 'none'; }
    if (flags.quota_panel === false) { $('quotaBar').style.display = 'none'; $('quotaTip').style.display = 'none'; }
    if (flags.lead_cta === false) { $('askBtn').style.display = 'none'; }
    if ($('dlOutlineBtn')) $('dlOutlineBtn').hidden = flags.outline_download !== true;
    renderGallery();
  }

  /* ================= 检索额度（未登录可体验 3 次；登录后 10 次/天） ================= */
  function cookieGet(k) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  }
  function todayKey() {
    var t = new Date(); return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
  }
  function anonUsed() {
    var d = todayKey(), s = readJSON(ANON_KEY, null);
    var u1 = (s && s.date === d) ? (s.used || 0) : 0;
    var u2 = 0, c = cookieGet(ANON_COOKIE); if (c && c.slice(0, 10) === d) u2 = parseInt(c.slice(11), 10) || 0;
    return Math.max(u1, u2);
  }
  function anonLeft() { return Math.max(0, ANON_LIMIT - anonUsed()); }
  function anonConsume() {
    var d = todayKey(), u = anonUsed();
    if (u >= ANON_LIMIT) return false;
    u += 1;
    writeJSON(ANON_KEY, { date: d, used: u });
    try { document.cookie = ANON_COOKIE + '=' + encodeURIComponent(d + ':' + u) + '; path=/; max-age=86400; SameSite=Lax'; } catch (e) { }
    return true;
  }
  function localQuotaLeft() {
    var t = new Date(); var d = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
    var s = readJSON(LOCAL_QUOTA_KEY, null);
    if (!s || s.date !== d) s = { date: d, used: 0 };
    return Math.max(0, quota.limit - s.used);
  }
  function consumeLocalQuota() {
    var t = new Date(); var d = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
    var s = readJSON(LOCAL_QUOTA_KEY, null);
    if (!s || s.date !== d) s = { date: d, used: 0 };
    if (s.used >= quota.limit) return false;
    s.used += 1; writeJSON(LOCAL_QUOTA_KEY, s); return true;
  }
  function renderQuota() {
    var b = $('quotaBar'); if (!b) return;
    if (flags.quota_panel === false) return;
    var tip = $('quotaTip');
    var unl = !!(currentUser && quota.unlimited);
    b.style.display = unl ? 'none' : '';
    if (tip) tip.style.display = unl ? 'none' : '';
    if (unl) return;
    if (!sdkReady) {
      var left = localQuotaLeft();
      b.className = 'quota' + (left <= 0 ? ' out' : (left <= 3 ? ' low' : ''));
      b.innerHTML = left > 0 ? '离线模式 · 今日剩余 <b>' + left + '</b> / ' + quota.limit + ' 次' : '离线模式 · 今日次数已用完';
      return;
    }
    if (!currentUser) {
      var left = anonLeft();
      b.className = 'quota' + (left <= 0 ? ' out' : (left <= 1 ? ' low' : ''));
      b.innerHTML = left > 0
        ? '今日可体验 <b>' + left + '</b> / ' + ANON_LIMIT + ' 次 · 登录后每天 ' + quota.limit + ' 次'
        : '今日体验次数已用完 · <b>登录后每天 ' + quota.limit + ' 次</b>';
      return;
    }
    var rem = Math.max(0, quota.remaining);
    if (quota.banned) {
      b.className = 'quota out';
      b.innerHTML = '账号检索权限已受限 · 请联系讲师';
    } else if (rem <= 0) {
      b.className = 'quota out';
      b.innerHTML = '今日检索余额 <b>0</b> / ' + quota.limit + ' 次 · 明天 0 点恢复';
    } else {
      b.className = 'quota' + (rem <= 3 ? ' low' : '');
      b.innerHTML = '今日检索余额 <b>' + rem + '</b> / ' + quota.limit + ' 次';
    }
  }
  function openQuotaBlocked() {
    $('quotaModal').hidden = false;
    logEvent('click', { target: 'quota_blocked' });
  }
  function closeQuotaBlocked() { $('quotaModal').hidden = true; }
  function updateQuota(d) {
    if (!d) return;
    if (d.unlimited != null) quota.unlimited = !!d.unlimited;
    if (d.limit != null) quota.limit = d.limit;
    if (d.used != null) quota.used = d.used;
    if (d.remaining != null) quota.remaining = d.remaining;
    renderQuota();
  }

  /* ================= 个人中心 ================= */
  function openAccount() {
    renderAccount();
    $('accountModal').hidden = false;
    logEvent('click', { target: 'open_account' });
  }
  function closeAccount() { $('accountModal').hidden = true; }
  function adminUrl(tab) {
    var u = new URL(location.href);
    u.pathname = u.pathname.replace(/[^\/]*$/, 'admin.html');
    ['code', 'state', 'provider', 'error'].forEach(function (k) { u.searchParams.delete(k); });
    if (tab) u.searchParams.set('tab', tab); else u.searchParams.delete('tab');
    return u.pathname + u.search;
  }
  function renderAccount() {
    if (!currentUser) return;
    var name = userLabel(currentUser);
    $('acName').textContent = name;
    $('acSub').textContent = isAdmin ? '管理员账号' : '已登录 · 微信 / 邮箱账号';
    $('acAvatar').textContent = (name.replace(/[\s@].*$/, '') || '我').slice(0, 1).toUpperCase();
    if (quota.unlimited) {
      $('acQuotaLbl').textContent = '检索限制';
      $('acQuota').textContent = '不限次数';
    } else {
      $('acQuotaLbl').textContent = '今日检索余额';
      $('acQuota').textContent = '剩余 ' + Math.max(0, quota.remaining) + ' / ' + quota.limit + ' 次';
    }
    var nos = Object.keys(favSet).map(function (k) { return parseInt(k, 10); }).filter(function (n) { return !!byNo[n]; });
    $('acFavN').textContent = nos.length + ' 门';
    if ($('acAdminSec')) $('acAdminSec').hidden = !isAdmin;
    if ($('acAdminGate')) $('acAdminGate').hidden = isAdmin;
    if (!nos.length) {
      $('acFavs').innerHTML = '<div class="ac-empty">还没有收藏课程。在课程详情里点「收藏」即可保存。</div>';
      return;
    }
    $('acFavs').innerHTML = nos.map(function (n) {
      var c = byNo[n];
      return '<button type="button" class="ac-fav" data-no="' + n + '"><span>No.' + n + ' ' + esc(c.title) + '</span><i>' + esc(joinDurs(c)) + ' ›</i></button>';
    }).join('');
    Array.prototype.forEach.call($('acFavs').querySelectorAll('.ac-fav'), function (b) {
      b.onclick = function () { closeAccount(); openCourse(parseInt(b.getAttribute('data-no'), 10)); };
    });
  }

  /* ================= 收藏 ================= */
  function isFav(no) { return !!favSet[no]; }
  function renderFavCount() {
    var n = Object.keys(favSet).length;
    $('favCount').textContent = n;
  }
  function toggleFav(no) {
    if (!sdkReady) { toast('离线模式暂不支持收藏'); return false; }
    if (!currentUser) { openLogin('登录后可收藏课程，换设备也不丢'); return false; }
    var was = isFav(no);
    if (was) {
      delete favSet[no];
      cloud.database.from('favorites').delete().eq('course_no', no).then(function (r) {
        if (r.error) { favSet[no] = true; renderFavCount(); toast('取消收藏失败，请重试'); }
      });
    } else {
      favSet[no] = true;
      cloud.database.from('favorites').insert({ course_no: no }).then(function (r) {
        if (r.error) { delete favSet[no]; renderFavCount(); toast('收藏失败：' + (r.error.message || '')); }
      });
    }
    logEvent('click', { target: was ? 'unfav' : 'fav', no: no });
    renderFavCount(); if (current) renderFavDetail(); render();
    if (!$('accountModal').hidden) renderAccount();
    return !was;
  }

  /* ================= 筛选 chips ================= */
  function chipRow(el, items, active, onPick) {
    el.innerHTML = '';
    ['全部'].concat(items).forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + ((v === '全部' && !active) || active === v ? ' active' : '');
      b.textContent = v;
      b.onclick = function () { onPick(v === '全部' ? '' : v); };
      el.appendChild(b);
    });
  }
  function renderChips() {
    var domains = [], inds = [], durs = [];
    courses.forEach(function (c) {
      if (c.domain && domains.indexOf(c.domain) < 0) domains.push(c.domain);
      (c.industries || []).forEach(function (x) { if (x && inds.indexOf(x) < 0) inds.push(x); });
      (c.durs || []).forEach(function (x) { if (x && durs.indexOf(x) < 0) durs.push(x); });
    });
    var durOrder = ['0.5天', '1天', '1.5H', '2天', '3天', '4天'];
    durs.sort(function (a, b) { var ia = durOrder.indexOf(a), ib = durOrder.indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); });
    inds.sort(function (a, b) { return a === '通用' ? 1 : (b === '通用' ? -1 : 0); });
    chipRow($('domainChips'), domains, state.domain, function (v) { state.domain = v; state.page = 1; renderChips(); render(); });
    chipRow($('audChips'), AUD_GROUPS.map(function (g) { return g.k; }), state.aud, function (v) { state.aud = v; state.page = 1; renderChips(); render(); });
    chipRow($('indChips'), inds, state.ind, function (v) { state.ind = v; state.page = 1; renderChips(); render(); });
    chipRow($('durChips'), durs, state.dur, function (v) { state.dur = v; state.page = 1; renderChips(); render(); });
  }
  function filterCourse(c) {
    if (state.domain && c.domain !== state.domain) return false;
    if (state.aud) {
      var g = AUD_GROUPS.filter(function (x) { return x.k === state.aud; })[0];
      if (g && !g.test((c.roles || []).join('|'))) return false;
    }
    if (state.ind && (c.industries || []).indexOf(state.ind) < 0) return false;
    if (state.dur && (c.durs || []).indexOf(state.dur) < 0) return false;
    if (state.favOnly && !isFav(c.no)) return false;
    return true;
  }

  /* ================= 搜索 ================= */
  function runSearch(raw) {
    var q = String(raw == null ? '' : raw).trim();
    if (!q) { state.q = ''; lastRes = null; state.page = 1; render(); return; }
    if (q === state.q && lastRes) { render(); return; }
    if (!sdkReady) {
      if (!consumeLocalQuota()) { renderQuota(); openQuotaBlocked(); return; }
      doSearch(q); return;
    }
    if (!currentUser) {
      // 未登录：浏览完全开放，语义检索先给 3 次体验；用完再引导登录（登录后每天 10 次）
      if (anonConsume()) {
        logEvent('search_anon', { q: q.slice(0, 60) });
        renderQuota();
        doSearch(q);
        if (anonLeft() === 0) toast('今日 ' + ANON_LIMIT + ' 次体验已用完，登录后每天可检索 ' + quota.limit + ' 次');
        return;
      }
      renderQuota();
      openLogin('今日 ' + ANON_LIMIT + ' 次体验已用完。登录后每天可检索 ' + quota.limit + ' 次，并收藏课程。');
      return;
    }
    cloud.database.rpc('consume_search', { p_query: q }).then(function (r) {
      if (r.error) { toast('检索服务暂不可用：' + (r.error.message || '请稍后重试')); return; }
      var d = r.data || {};
      if (!d.allowed) {
        updateQuota(d);
        if (d.error === 'login_required') { currentUser = null; renderAuth(); openLogin('请先登录'); return; }
        if (d.error === 'banned') { quota.banned = true; quota.remaining = 0; renderQuota(); toast('账号检索权限已被限制，请联系讲师'); return; }
        openQuotaBlocked(); return;
      }
      updateQuota(d);
      doSearch(q);
    }, function () { toast('网络异常，请稍后重试'); });
  }
  function doSearch(q) {
    state.q = q; state.page = 1;
    $('q').value = q;
    // 规则：超过阈值的全部呈现（不截断）；全都没过阈值时 search() 返回最相关的前 3 门并标 weak
    var res = CourseSearch.search(q, idx, {});
    lastMap = {};
    lastRes = {
      q: q,
      list: res.map(function (r) { lastMap[r.c.no] = r; return byId[r.c.id]; }).filter(Boolean),
      weak: !!res.weak,
      above: res.above || 0
    };
    // 搜索命中课程号仅用于后台「课程热度」统计，不在前台展示
    logEvent('search_result', { q: q.slice(0, 60), hits: res.map(function (r) { return r.c.no; }).slice(0, 24), weak: !!res.weak });
    render();
  }

  /* ================= 渲染列表 + 分页 ================= */
  function currentList() {
    var raw = (state.q && lastRes) ? lastRes.list.slice() : courses.slice();
    return raw.filter(filterCourse);
  }
  function render() {
    var q = state.q.trim();
    var list = currentList();
    var total = list.length;
    var hasFilter = !!(state.domain || state.aud || state.ind || state.dur);
    var weak = !!(lastRes && lastRes.weak);          // 全部低于阈值，列表是「仅供参考」的弱结果
    var title = $('resultsTitle'), sub = $('resultsSub');
    if (q) {
      if (total && weak) {
        title.innerHTML = '为「' + esc(q) + '」没有找到特别相关的课程';
        sub.textContent = '以下 ' + total + ' 门是为你推荐的最相关课程，仅供参考 · 建议换个说法，或补充行业、培训对象';
      } else if (total) {
        title.innerHTML = '为「' + esc(q) + '」找到 <b>' + total + '</b> 门相关课程';
        sub.textContent = '按匹配度从高到低排序' + (hasFilter ? ' · 已按所选条件筛选' : '');
      } else {
        title.innerHTML = '为「' + esc(q) + '」找到 <b>0</b> 门相关课程';
        sub.textContent = '';
      }
    } else if (state.favOnly) {
      title.innerHTML = '我的收藏：<b>' + list.length + '</b> 门';
      sub.textContent = currentUser ? '已与账号同步，换设备登录也能看到' : '登录后收藏可跨设备同步';
    } else if (hasFilter) {
      title.innerHTML = '筛选结果：<b>' + list.length + '</b> 门';
      sub.textContent = '主题领域 / 培训对象 / 所属行业 / 培训时长筛选';
    } else {
      title.innerHTML = '全部课程：<b>' + list.length + '</b> 门';
      sub.textContent = '共 ' + DATA.meta.total + ' 门对外课程 · 更新于 ' + DATA.meta.generated;
    }

    var pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > pages) state.page = pages;
    if (state.page < 1) state.page = 1;
    var start = (state.page - 1) * PAGE_SIZE;
    var pageList = list.slice(start, start + PAGE_SIZE);

    var box = $('cards'), tbody = $('tbody');
    box.innerHTML = ''; tbody.innerHTML = '';
    $('empty').hidden = total > 0;
    $('cards').hidden = (state.view !== 'card');
    $('tableWrap').hidden = (state.view !== 'table');
    $('pager').hidden = total <= PAGE_SIZE;

    if (!total) return;
    pageList.forEach(function (c) {
      if (state.view === 'card') box.appendChild(cardEl(c, lastMap[c.no] || null));
      else tbody.appendChild(rowEl(c, lastMap[c.no] || null));
    });
    renderPager(pages, total);
  }
  function renderPager(pages, total) {
    var p = $('pager');
    if (total <= PAGE_SIZE) { p.innerHTML = ''; return; }
    var html = '<div class="pager-info">共 ' + total + ' 门 · 第 ' + state.page + ' / ' + pages + ' 页 · 每页 ' + PAGE_SIZE + ' 门</div><div class="pager-btns">';
    html += '<button type="button" class="pg-btn" data-p="' + (state.page - 1) + '"' + (state.page <= 1 ? ' disabled' : '') + '>上一页</button>';
    var nums = [];
    if (pages <= 7) { for (var i = 1; i <= pages; i++) nums.push(i); }
    else {
      nums.push(1);
      var s = Math.max(2, state.page - 1), e = Math.min(pages - 1, state.page + 1);
      if (s > 2) nums.push('…');
      for (var j = s; j <= e; j++) nums.push(j);
      if (e < pages - 1) nums.push('…');
      nums.push(pages);
    }
    nums.forEach(function (n) {
      if (n === '…') { html += '<span class="pg-gap">…</span>'; return; }
      html += '<button type="button" class="pg-btn pg-num' + (n === state.page ? ' active' : '') + '" data-p="' + n + '">' + n + '</button>';
    });
    html += '<button type="button" class="pg-btn" data-p="' + (state.page + 1) + '"' + (state.page >= pages ? ' disabled' : '') + '>下一页</button></div>';
    p.innerHTML = html;
    Array.prototype.forEach.call(p.querySelectorAll('button[data-p]'), function (b) {
      b.onclick = function () {
        var np = parseInt(b.getAttribute('data-p'), 10);
        if (!np || np < 1 || np > pages || np === state.page) return;
        state.page = np; render();
        var hd = $('siteHeader') ? $('siteHeader').offsetHeight : 120;
        var top = $('results').getBoundingClientRect().top + window.pageYOffset - hd - 14;
        window.scrollTo({ top: top, behavior: 'smooth' });
      };
    });
  }

  /* ===== 匹配依据的可读化 ===== */
  // 命中词是 bigram（制造/造业/中高/高层…），按查询原文把相邻命中的 bigram 合并回完整词（制造业、中高层）
  var WHY_NOISE = { '行业': 1, '时间': 1, '内容': 1, '问题': 1, '方法': 1, '工作': 1, '业务': 1, '方面': 1, '相关': 1, '多少': 1 };
  function mergeHits(toks, q) {
    var out = [];
    if (!toks || !toks.length) return out;
    var qn = String(q || '').toLowerCase();
    var re = /[\u4e00-\u9fa5]+|[a-z][a-z0-9+#.]*|\d+(?:\.\d+)?/g, m;
    while ((m = re.exec(qn))) {
      var seg = m[0];
      if (!/^[\u4e00-\u9fa5]/.test(seg)) {
        if (toks.indexOf(seg) >= 0) { var w0 = seg === 'ai' ? 'AI' : seg; if (out.indexOf(w0) < 0) out.push(w0); }
        continue;
      }
      if (seg.length === 1) { if (toks.indexOf(seg) >= 0 && out.indexOf(seg) < 0) out.push(seg); continue; }
      var i = 0;
      while (i < seg.length - 1) {
        if (toks.indexOf(seg.substr(i, 2)) < 0) { i++; continue; }
        var j = i + 2;
        while (j < seg.length && toks.indexOf(seg.substr(j - 1, 2)) >= 0) j++;
        var w = seg.slice(i, j);
        if (!WHY_NOISE[w] && out.indexOf(w) < 0) out.push(w);
        i = j;
      }
    }
    return out;
  }
  function whyText(res, q) {
    if (!res) return '';
    var parts = [];
    (res.notes || []).forEach(function (n) {
      if (parts.length < 2 && n.indexOf('关键词：') !== 0) parts.push(n);   // 关键词与主题命中重复，交给主题命中展示
    });
    var core = mergeHits(res.hitCore, q), meta = mergeHits(res.hitMeta, q), body = mergeHits(res.hitBody, q);
    if (core.length) parts.push('主题命中「' + core.slice(0, 3).join('、') + '」');
    if (meta.length) parts.push('对象命中「' + meta.slice(0, 2).join('、') + '」');
    if (body.length) parts.push('大纲提到「' + body.slice(0, 2).join('、') + '」');
    if (!parts.length) parts.push('与课程关键词或大纲内容部分重合');
    return parts.join(' · ');
  }
  function cardEl(c, res) {
    var el = document.createElement('article');
    el.className = 'card'; el.tabIndex = 0;
    var kw = (c.keywords || []).slice(0, 5).map(function (k) { return '<span>' + esc(k) + '</span>'; }).join('');
    var weak = !!(res && res.weak);
    var qNow = lastRes && lastRes.q;
    var matchHtml = res ? '<div class="match' + (weak ? ' weak' : '') + '"><span><b>' + (weak ? '参考依据' : '匹配依据') + '</b>　' + esc(whyText(res, qNow)) + '</span></div>' : '';
    el.innerHTML =
      '<div class="card-top">' +
        (weak ? '<span class="badge weak">仅供参考</span>' : '') +
        '<span class="badge dur">' + esc(joinDurs(c)) + '</span>' +
        (c.tag ? '<span class="badge tag">' + esc(c.tag) + '</span>' : '') +
        '<span class="badge dom">' + esc(c.domain) + '</span>' +
        '<span class="badge no">No.' + c.no + '</span>' +
      '</div>' +
      '<h3>' + esc(c.title) + (isFav(c.no) ? ' <span class="fav-mark" title="已收藏">★</span>' : '') + '</h3>' +
      (c.subtitle ? '<div class="card-sub">' + esc(c.subtitle) + '</div>' : '') +
      '<p class="pitch">' + esc(c.pitch) + '</p>' + matchHtml +
      '<div class="kw">' + kw + '</div>' +
      '<div class="card-foot"><span class="fo">' + esc((c.industries || []).slice(0, 2).join(' · ')) + ' ｜ ' + esc((c.roles || []).slice(0, 3).join(' · ')) + '</span><span class="go">查看课程大纲 →</span></div>';
    el.onclick = function () { openCourse(c.no); };
    el.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCourse(c.no); } };
    return el;
  }
  function rowEl(c, res) {
    var tr = document.createElement('tr');
    if (res && res.weak) tr.className = 'row-weak';
    tr.tabIndex = 0;
    var why = res ? whyText(res, lastRes && lastRes.q) : '';
    tr.innerHTML =
      '<td class="c-no">' + c.no + '</td>' +
      '<td class="c-name"><span class="t-title">' + (res && res.weak ? '<span class="badge weak">仅供参考</span> ' : '') + esc(c.title) + (isFav(c.no) ? ' <span class="fav-mark">★</span>' : '') + '</span>' +
        (c.subtitle ? '<span class="t-sub">' + esc(c.subtitle) + '</span>' : '') + '</td>' +
      '<td class="c-dur"><span class="badge dur">' + esc(joinDurs(c)) + '</span></td>' +
      '<td class="c-dom">' + esc(c.domain) + '</td>' +
      '<td class="c-ind">' + esc((c.industries || []).slice(0, 2).join(' · ')) + '</td>' +
      '<td class="c-aud">' + esc((c.roles || []).slice(0, 3).join(' · ')) + '</td>' +
      '<td class="c-tag">' + (c.tag ? '<span class="badge tag">' + esc(c.tag) + '</span>' : '<span class="t-none">—</span>') + '</td>' +
      '<td class="c-why">' + (why ? '<span class="why-txt" title="' + esc(why) + '">' + esc(why) + '</span>' : '<span class="t-none">—</span>') + '</td>';
    tr.onclick = function () { openCourse(c.no); };
    tr.onkeydown = function (e) { if (e.key === 'Enter') openCourse(c.no); };
    return tr;
  }

  /* ================= 详情抽屉 ================= */
  function openCourse(no) {
    var c = byNo[no];
    if (!c) return;
    current = c;
    $('dTags').innerHTML =
      '<span class="badge dur">' + esc(joinDurs(c)) + '</span>' +
      (c.tag ? '<span class="badge tag">' + esc(c.tag) + '</span>' : '') +
      '<span class="badge dom">' + esc(c.domain) + '</span>' +
      '<span class="badge no" style="margin-left:0">No.' + c.no + '</span>';
    $('dTitle').textContent = fullTitle(c);
    rateSel = 0;
    renderFavDetail(); renderDetail();
    $('drawer').classList.add('open');
    $('drawer').setAttribute('aria-hidden', 'false');
    $('overlay').hidden = false;
    requestAnimationFrame(function () { $('overlay').classList.add('show'); });
    document.body.style.overflow = 'hidden';
    if (history.replaceState) history.replaceState(null, '', '#c' + c.no);
    $('drawerBody').scrollTop = 0;
    logEvent('course_view', { no: c.no, title: c.title });
  }
  function renderFavDetail() {
    var b = $('favDetailBtn'); if (!b || !current) return;
    var f = isFav(current.no);
    b.textContent = f ? '★ 已收藏' : '☆ 收藏';
    b.classList.toggle('fav-on', f);
  }
  function renderDetail() {
    var c = current, html = '';
    html += '<div class="d-pitch">' + esc(c.pitch) + '</div>';
    html += '<div class="d-sec"><h4>课程快览</h4><dl class="kv">';
    html += '<dt>授课时长</dt><dd>' + esc(durLine(c)) + '</dd>';
    html += '<dt>课程对象</dt><dd>' + esc(c.audience) + '</dd>';
    if (c.method) html += '<dt>授课方式</dt><dd>' + esc(c.method) + '</dd>';
    html += '<dt>主题领域</dt><dd>' + esc(c.domain) + '</dd>';
    html += '<dt>适用行业</dt><dd><span class="dots">' + (c.industries || []).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</span></dd>';
    html += '<dt>适合角色</dt><dd><span class="dots">' + (c.roles || []).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</span></dd>';
    html += '<dt>关键词</dt><dd><span class="dots">' + (c.keywords || []).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</span></dd>';
    html += '</dl></div>';
    if (c.benefits && c.benefits.length) {
      html += '<div class="d-sec"><h4>培训目标与收益</h4><ul class="goals">' + c.benefits.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
    }
    if (c.background && c.background.length) {
      html += '<div class="d-sec"><h4>课程背景</h4><div class="d-bg">' + c.background.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div></div>';
    }
    if (flags.outline_view !== false && c.variants && c.variants.length) {
      var v = c.variants[0];
      html += '<div class="d-sec"><h4>完整课程大纲</h4><div class="outline">' + v.outline.map(function (row) {
        var lv = Math.min(row[0], 4);
        var mark = lv === 1 ? '▍' : '';
        return '<div class="ol-row ol-lv' + lv + '"><span class="lv-mark">' + mark + '</span><span>' + esc(row[1]) + '</span></div>';
      }).join('') + '</div></div>';
    }
    html += '<div class="d-sec" id="rateSec"><h4>评价这门课</h4><div id="rateBox">' + ratingHtml(c) + '</div></div>';
    $('drawerBody').innerHTML = html;
    bindRate();
  }

  /* ================= 单课评分（登录用户，每人每课一次，5 星） ================= */
  function starStr(n) { var o = ''; for (var i = 1; i <= 5; i++) o += i <= n ? '★' : '☆'; return o; }
  function ratingHtml(c) {
    var mine = myRatings[c.no];
    if (!sdkReady) return '<div class="rate-note">联网后可为本课程评分。</div>';
    if (!currentUser) return '<div class="rate-note">登录后可为本课程打 5 星评分（每人每课一次）。</div><button type="button" class="btn-outline small" id="rateLoginBtn">登录后评价</button>';
    if (mine) return '<div class="rate-done"><span class="rate-stars">' + starStr(mine.stars) + '</span> 已评分 ' + mine.stars + ' 星' + (mine.comment ? '　「' + esc(mine.comment) + '」' : '') + '</div><div class="rate-note">每人每课只能评一次，感谢你的反馈。</div>';
    return '<div class="rate-pick" id="ratePick">' + [1, 2, 3, 4, 5].map(function (i) { return '<button type="button" class="rate-star" data-star="' + i + '" aria-label="' + i + ' 星">☆</button>'; }).join('') + '<span class="rate-txt" id="rateTxt">点击星星打分</span></div>' +
      '<input type="text" id="rateComment" class="rate-input" maxlength="200" placeholder="还有什么想说的（选填）">' +
      '<button type="button" class="btn-primary small" id="rateSubmit">提交评分</button>' +
      '<div class="rate-note">登录用户每人每课只能评一次；评分结果仅讲师后台可见。</div>';
  }
  function paintRate(hover) {
    var pick = $('ratePick'); if (!pick) return;
    var v = rateSel || hover || 0;
    Array.prototype.forEach.call(pick.querySelectorAll('.rate-star'), function (b) {
      var n = parseInt(b.getAttribute('data-star'), 10);
      b.textContent = n <= v ? '★' : '☆';
      b.classList.toggle('on', n <= v);
    });
    if ($('rateTxt')) $('rateTxt').textContent = rateSel ? ('已选 ' + rateSel + ' 星') : '点击星星打分';
  }
  function bindRate() {
    var lb = $('rateLoginBtn'); if (lb) lb.onclick = function () { openLogin('登录后评价这门课'); };
    var pick = $('ratePick'); if (pick) {
      Array.prototype.forEach.call(pick.querySelectorAll('.rate-star'), function (b) {
        b.onclick = function () { rateSel = parseInt(b.getAttribute('data-star'), 10); paintRate(); };
        b.onmouseenter = function () { if (!rateSel) paintRate(parseInt(b.getAttribute('data-star'), 10)); };
        b.onmouseleave = function () { if (!rateSel) paintRate(); };
      });
    }
    var sb = $('rateSubmit'); if (sb) sb.onclick = function () { submitRating(current); };
  }
  function rerenderRate() { var box = $('rateBox'); if (!box || !current) return; box.innerHTML = ratingHtml(current); rateSel = 0; bindRate(); }
  function submitRating(c) {
    if (!c) return;
    if (!currentUser) { openLogin('登录后评价这门课'); return; }
    if (!rateSel) { toast('请先点击星星选择 1–5 星'); return; }
    var cm = (($('rateComment') && $('rateComment').value) || '').trim();
    var btn = $('rateSubmit'); if (btn) { btn.disabled = true; btn.textContent = '提交中…'; }
    cloud.database.rpc('submit_rating', { p_course_no: c.no, p_stars: rateSel, p_comment: cm }).then(function (r) {
      if (btn) { btn.disabled = false; btn.textContent = '提交评分'; }
      if (r.error) { toast('提交失败：' + (r.error.message || '请稍后重试')); return; }
      var d = r.data || {};
      if (!d.ok) {
        if (d.error === 'already_rated') { toast('你已经评价过这门课了'); refreshMyRatings(); return; }
        if (d.error === 'login_required') { currentUser = null; renderAuth(); openLogin('请先登录'); return; }
        toast('提交失败，请稍后重试'); return;
      }
      myRatings[c.no] = { stars: rateSel, comment: cm };
      toast('评分已提交，谢谢反馈'); rerenderRate();
    }, function () { if (btn) { btn.disabled = false; btn.textContent = '提交评分'; } toast('网络异常，请稍后重试'); });
  }
  function refreshMyRatings() {
    if (!sdkReady || !currentUser) return Promise.resolve();
    return cloud.database.from('course_ratings').select('course_no,stars,comment').eq('owner_id', currentUser.id).then(function (r) {
      myRatings = {};
      if (!r.error && r.data) r.data.forEach(function (row) { myRatings[row.course_no] = { stars: row.stars, comment: row.comment || '' }; });
      if (current) rerenderRate();
    }, function () { });
  }

  /* ================= 讲师介绍（首页嵌入，读取 app_config.profile_intro） ================= */
  /* ================= 课堂实拍（独立区块 · 公开可见 · 受后台 field_gallery 开关控制） ================= */
  var GALLERY = [
    { src: 'img/field/field-01.jpg', cap: '课堂讲解：用真实业务案例把方法讲透' },
    { src: 'img/field/field-02.jpg', cap: '小班授课：白板推演 + 现场答疑' },
    { src: 'img/field/field-03.jpg', cap: '全场满座，学员带着自己的业务问题来' },
    { src: 'img/field/field-04.jpg', cap: '机房实操：边讲边练，讲师逐台指导' },
    { src: 'img/field/field-05.jpg', cap: '创业训练营：一天课程的全景课堂' },
    { src: 'img/field/field-06.jpg', cap: '学员现场拍照记录，回去照着做' },
    { src: 'img/field/field-07.jpg', cap: '分组围桌：现场动手，把方法用起来' }
  ];
  function renderGallery() {
    var strip = $('rvGStrip'), sec = $('gallerySec');
    if (!strip || !sec) return;
    // 默认显示（公开可见，不跟评价区的登录墙走）；后台「功能入口可见性」取消勾选 field_gallery 即隐藏
    if (flags.field_gallery === false || !GALLERY.length) { sec.hidden = true; return; }
    sec.hidden = false;
    strip.innerHTML = GALLERY.map(function (g, i) {
      return '<button type="button" class="rv-g-item" data-gi="' + i + '" aria-label="查看大图：' + esc(g.cap) + '"><img src="' + esc(g.src) + '" alt="' + esc(g.cap) + '" loading="lazy"></button>';
    }).join('');
    strip.onclick = function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-gi]') : null;
      if (!t) return;
      var g = GALLERY[parseInt(t.getAttribute('data-gi'), 10)];
      if (!g) return;
      $('photoBig').src = g.src; $('photoBig').alt = g.cap; $('photoCap').textContent = g.cap;
      $('photoModal').hidden = false;
    };
  }

  /* ================= 讲师介绍（首页嵌入，读 app_config.profile_intro） ================= */
  function renderProfileBlock() {
    var el = $('profileIntro'); if (!el) return;
    var p = profileCfg || {};
    var show = p.public !== false && !!(p.name || p.bio || p.pitch);
    if (!show) { el.hidden = true; if ($('navProfile')) $('navProfile').style.display = 'none'; return; }
    el.hidden = false; if ($('navProfile')) $('navProfile').style.display = '';
    var skills = String(p.skills || '').split(/[,，、]/).map(function (x) { return x.trim(); }).filter(Boolean);
    var photo = p.photo ? String(p.photo) : '';
    var html = '<div class="pi-head"><h2>讲师介绍</h2></div>' +
      '<div class="pi-card' + (photo ? ' has-photo' : '') + '">' +
        (photo ? '<div class="pi-photo"><img src="' + esc(photo) + '" alt="' + esc(p.name || '张闻川 博士') + '" loading="lazy"></div>' : '') +
        '<div class="pi-main">' +
          '<div class="pi-name">' + esc(p.name || '张闻川 博士') + '</div>' +
          (p.title ? '<div class="pi-title">' + esc(p.title) + '</div>' : '') +
          (p.pitch ? '<p class="pi-pitch">' + esc(p.pitch) + '</p>' : '') +
          (p.bio ? '<p class="pi-bio">' + esc(p.bio) + '</p>' : '') +
          (p.record ? '<div class="pi-record">' + esc(p.record) + '</div>' : '') +
          '<div class="pi-actions"><button type="button" class="btn-primary small" id="piContactBtn">联系讲师 / 要课纲</button></div>' +
        '</div>' +
      '</div>';
    el.innerHTML = html;
    var b = $('piContactBtn'); if (b) b.onclick = function () { openContact(); };
  }

  /* ================= 下载课程大纲（Word） ================= */
  function buildOutlineDoc(c) {
    var v = (c.variants && c.variants[0]) ? c.variants[0] : null;
    var rows = v ? v.outline.map(function (row) {
      var lv = Math.min(row[0] || 1, 4);
      return '<p style="margin:0 0 4pt ' + (lv - 1) * 12 + 'pt;font-size:' + (lv === 1 ? 13 : 11) + 'pt;' + (lv === 1 ? 'font-weight:bold;' : '') + '">' + esc(row[1]) + '</p>';
    }).join('') : '';
    var ben = (c.benefits || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
    var bg = (c.background || []).map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('');
    return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>' + esc(c.title) + '</title></head><body style="font-family:Microsoft YaHei,sans-serif;font-size:11pt;line-height:1.6">' +
      '<h1 style="font-size:18pt;text-align:center;margin:0 0 4pt">' + esc(c.title) + '</h1>' +
      (c.subtitle ? '<p style="text-align:center;color:#555;margin:0 0 12pt">' + esc(c.subtitle) + '</p>' : '') +
      '<p><b>课程时长：</b>' + esc(joinDurs(c)) + '　<b>课程对象：</b>' + esc(c.audience || '') + '</p>' +
      (c.method ? '<p><b>授课方式：</b>' + esc(c.method) + '</p>' : '') +
      '<p><b>主题领域：</b>' + esc(c.domain || '') + '　<b>适用行业：</b>' + esc((c.industries || []).join('、')) + '</p>' +
      (ben ? '<h2 style="font-size:14pt">培训目标与收益</h2><ul>' + ben + '</ul>' : '') +
      (bg ? '<h2 style="font-size:14pt">课程背景</h2>' + bg : '') +
      (rows ? '<h2 style="font-size:14pt">课程大纲</h2>' + rows : '') +
      '<p style="color:#888;font-size:9pt;margin-top:16pt">张闻川 博士 · 企业AI智能实战提升专家　17773100423　peter1982.10@163.com</p>' +
      '</body></html>';
  }
  function downloadOutline() {
    if (!current) return;
    var c = current;
    var blob = new Blob(['\ufeff' + buildOutlineDoc(c)], { type: 'application/msword;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '张闻川《' + c.title + '》课程大纲.doc';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    logEvent('click', { target: 'outline_download', no: c.no });
  }
  function closeDrawer() {
    $('drawer').classList.remove('open');
    $('drawer').setAttribute('aria-hidden', 'true');
    $('overlay').classList.remove('show');
    setTimeout(function () { if (!$('drawer').classList.contains('open')) $('overlay').hidden = true; }, 220);
    document.body.style.overflow = '';
    if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
    current = null;
  }

  /* ================= 联系弹窗 ================= */
  function openContact(svc) {
    if (sdkReady && !currentUser && gateEnabled('authwall_contact')) { openLogin('登录后查看联系方式，获取完整课纲'); return; }
    var C = (DATA.meta.contact || {});
    var rows = [];
    if (C.phone) rows.push('<div class="cline"><span class="ck">手机 / 微信</span><span>' + esc(C.phone) + '</span></div>');
    if (C.email) rows.push('<div class="cline"><span class="ck">邮箱</span><span>' + esc(C.email) + '</span></div>');
    $('contactBox').innerHTML = rows.join('');
    if (svc) {
      $('contactKicker').hidden = false;
      $('contactKicker').textContent = '合作咨询';
      $('contactTitle').textContent = '「' + svc + '」咨询';
      $('contactDesc').textContent = '说说你的行业、对象和时间，我来出方案。';
    } else {
      $('contactKicker').hidden = true;
      $('contactTitle').textContent = current ? ('《' + current.title + '》完整版课纲') : '联系讲师，获取课纲与方案';
      $('contactDesc').textContent = '含逐页内容、案例、工具模板与报价。';
    }
    $('contactModal').hidden = false;
    logEvent('click', { target: svc ? 'contact_svc' : 'contact_course', course_no: current ? current.no : null });
  }
  function closeContact() { $('contactModal').hidden = true; }

  /* ================= 需求登记 ================= */
  var demandState = { role: '', need: '', courseNo: null };
  function pickChip(boxId, val) {
    Array.prototype.forEach.call($(boxId).querySelectorAll('.opt-chip'), function (c) {
      c.classList.toggle('active', c.getAttribute('data-v') === val);
    });
  }
  function openDemand(opts) {
    if (sdkReady && !currentUser && gateEnabled('authwall_demand')) { openLogin('登录后提交需求，我来帮你匹配课程或定制方案'); return; }
    opts = opts || {};
    demandState.role = opts.role || '';
    demandState.need = opts.need || (current ? '获取完整课纲' : '');
    demandState.courseNo = opts.courseNo || null;
    if (opts.need && opts.need.indexOf('获取完整课纲') === 0) demandState.need = '获取完整课纲';
    pickChip('roleChips', demandState.role);
    pickChip('needChips', demandState.need);
    $('demandMsg').hidden = true;
    $('demandOk').hidden = true;
    $('demandForm').hidden = false;
    if (opts.courseNo) {
      $('demandKicker').textContent = '获取完整课纲';
      $('demandTitle').textContent = '《' + (byNo[opts.courseNo] ? byNo[opts.courseNo].title : '课程') + '》—— 留下需求';
    } else if (opts.svc) {
      $('demandKicker').textContent = '合作咨询';
      $('demandTitle').textContent = '「' + opts.svc + '」—— 留下需求';
    } else {
      $('demandKicker').textContent = '提需求';
      $('demandTitle').textContent = '留下需求，我来联系你';
    }
    $('demandModal').hidden = false;
    logEvent('click', { target: 'open_demand', course_no: opts.courseNo || null });
  }
  function closeDemand() { $('demandModal').hidden = true; }
  function submitDemand(e) {
    if (e) e.preventDefault();
    if (sdkReady && !currentUser) { showDemandMsg('请先登录后再提交需求'); return; }
    var contact = ($('dmContact').value || '').trim();
    if (contact.length < 2) { showDemandMsg('请留下联系方式（微信号 / 手机号 / 邮箱）'); return; }
    if (!demandState.role) { showDemandMsg('请选择你的身份（销售 / 中介机构 / 其他）'); return; }
    if (!demandState.need) { showDemandMsg('请选择想咨询的内容'); return; }
    if ($('dmAgree') && !$('dmAgree').checked) { showDemandMsg('请先勾选同意《隐私说明》'); return; }
    var payload = {
      p_name: ($('dmName').value || '').trim(),
      p_contact: contact,
      p_org: ($('dmOrg').value || '').trim(),
      p_role_type: demandState.role,
      p_need_type: demandState.need,
      p_course_no: demandState.courseNo || null,
      p_message: ($('dmMessage').value || '').trim(),
      p_source: (location.pathname + location.search + location.hash).slice(0, 80)
    };
    if (!sdkReady) { showDemandMsg('当前离线，联网后才能提交；请直接加微信 17773100423'); return; }
    var btn = $('demandSubmit'); btn.disabled = true;
    cloud.database.rpc('submit_lead', payload).then(function (r) {
      btn.disabled = false;
      if (r.error) { showDemandMsg('提交失败：' + (r.error.message || '请稍后重试')); return; }
      if (r.data && r.data.ok === false) { showDemandMsg('提交失败：' + (r.data.error || '')); return; }
      $('demandForm').hidden = true;
      $('demandOk').hidden = false;
      logEvent('lead_submit', { role: demandState.role, need: demandState.need });
      $('demandForm').reset();
    }, function () { btn.disabled = false; showDemandMsg('网络异常，请稍后重试'); });
  }
  function showDemandMsg(msg) {
    var el = $('demandMsg'); el.textContent = msg; el.hidden = false;
  }

  /* ================= 通用 ================= */
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2200);
  }
  function copyCurrentLink(suffix) {
    var url = location.href.split('#')[0] + (suffix || '');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { toast('链接已复制'); }, function () { fallbackCopy(url); });
    } else fallbackCopy(url);
  }
  function fallbackCopy(url) {
    var ta = document.createElement('textarea');
    ta.value = url; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('链接已复制'); } catch (e) { toast('复制失败，请手动复制地址栏链接'); }
    document.body.removeChild(ta);
  }
  function goHome() {
    state.q = ''; state.domain = ''; state.aud = ''; state.ind = ''; state.dur = ''; state.favOnly = false; state.page = 1;
    lastRes = null; lastMap = {};
    $('q').value = '';
    $('favBtn').classList.remove('active');
    renderChips(); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ================= 事件绑定 ================= */
  $('q').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); runSearch(e.target.value); } });
  $('searchBtn').onclick = function () { logEvent('click', { target: 'search_btn' }); runSearch($('q').value); };
  Array.prototype.forEach.call(document.querySelectorAll('#examples button'), function (b) {
    b.onclick = function () { runSearch(b.getAttribute('data-q')); };
  });
  $('homeBtn').onclick = goHome;
  $('brandLink').onclick = function (e) { e.preventDefault(); goHome(); };
  $('resetBtn').onclick = goHome;
  $('favBtn').onclick = function () {
    if (sdkReady && !currentUser) { openLogin('登录后可查看你的收藏'); return; }
    state.favOnly = !state.favOnly;
    $('favBtn').classList.toggle('active', state.favOnly);
    state.q = ''; $('q').value = ''; lastRes = null; state.page = 1;
    if (state.favOnly) { state.domain = ''; state.aud = ''; state.ind = ''; state.dur = ''; renderChips(); }
    render();
  };
  Array.prototype.forEach.call(document.querySelectorAll('#viewToggle button'), function (b) {
    b.onclick = function () {
      state.view = b.getAttribute('data-view'); state.page = 1;
      writeJSON(VIEW_KEY, state.view);
      Array.prototype.forEach.call(document.querySelectorAll('#viewToggle button'), function (x) {
        var on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      logEvent('click', { target: 'view_' + state.view });
      render();
    };
  });
  $('drawerClose').onclick = closeDrawer;
  $('overlay').onclick = closeDrawer;
  $('askBtn').onclick = function () { openContact(); };
  $('askBtn2').onclick = function () { openDemand({ need: '找课程 / 课程匹配' }); };
  $('askBtn3').onclick = function () { openContact(); };
  if ($('dlOutlineBtn')) $('dlOutlineBtn').onclick = downloadOutline;
  function openPrivacy() { if ($('privacyModal')) $('privacyModal').hidden = false; }
  function closePrivacy() { if ($('privacyModal')) $('privacyModal').hidden = true; }
  if ($('privacyClose')) $('privacyClose').onclick = closePrivacy;
  if ($('photoClose')) $('photoClose').onclick = function () { $('photoModal').hidden = true; };
  if ($('photoModal')) $('photoModal').addEventListener('click', function (e) { if (e.target === $('photoModal')) $('photoModal').hidden = true; });
  renderGallery();
  if ($('privacyOk')) $('privacyOk').onclick = closePrivacy;
  if ($('privacyModal')) $('privacyModal').addEventListener('click', function (e) { if (e.target === $('privacyModal')) closePrivacy(); });
  document.addEventListener('click', function (e) { var t = e.target && e.target.closest ? e.target.closest('[data-privacy]') : null; if (t) { e.preventDefault(); openPrivacy(); } });
  $('favDetailBtn').onclick = function () {
    if (!current) return;
    var added = toggleFav(current.no);
    if (currentUser || !sdkReady) toast(added ? '已加入收藏' : '已取消收藏');
  };
  Array.prototype.forEach.call(document.querySelectorAll('[data-svc]'), function (b) {
    b.onclick = function () {
      var svc = b.getAttribute('data-svc');
      openDemand({ need: svc === '企业内训' ? '企业内训定制' : svc, svc: svc });
    };
  });
  $('contactClose').onclick = closeContact;
  $('contactModal').addEventListener('click', function (e) { if (e.target === $('contactModal')) closeContact(); });
  $('contactDemandBtn').onclick = function () { closeContact(); openDemand({ need: '获取完整课纲', courseNo: current ? current.no : null }); };
  $('copyLinkBtn').onclick = function () { copyCurrentLink(current ? '#c' + current.no : ''); };
  $('copyLinkBtn2').onclick = function () { copyCurrentLink(current ? '#c' + current.no : ''); };

  // 登录弹窗
  $('loginClose').onclick = closeLogin;
  $('loginModal').addEventListener('click', function (e) { if (e.target === $('loginModal')) closeLogin(); });
  $('emailToggle').onclick = function () {
    var showEmail = $('paneEmail').hidden;
    $('paneEmail').hidden = !showEmail;
    $('paneWechat').hidden = showEmail;
    $('emailToggle').textContent = showEmail ? '使用微信扫码登录' : '使用邮箱验证码登录';
    $('loginMsg').hidden = true;
  };
  // 个人中心
  Array.prototype.forEach.call(document.querySelectorAll('.ac-admin-btn'), function (b) {
    b.onclick = function () { location.href = adminUrl(b.getAttribute('data-tab')); };
  });
  if ($('acAdminGate')) $('acAdminGate').onclick = function () { location.href = adminUrl('overview'); };
  $('accountClose').onclick = closeAccount;
  $('accountModal').addEventListener('click', function (e) { if (e.target === $('accountModal')) closeAccount(); });
  $('acLogoutBtn').onclick = doLogout;
  $('wechatLoginBtn').onclick = loginWechat;
  if ($('reviewsLoginBtn')) $('reviewsLoginBtn').onclick = function () { openLogin('登录后查看课程评价'); };
  if ($('footerLoginBtn')) $('footerLoginBtn').onclick = function () { openLogin('登录后查看联系方式'); };
  if ($('rvPrev')) $('rvPrev').onclick = function () { rvShow(rvPage - 1); };
  if ($('rvNext')) $('rvNext').onclick = function () { rvShow(rvPage + 1); };
  if ($('reviewsBody')) {
    $('reviewsBody').addEventListener('mouseenter', function () { rvPause = true; });
    $('reviewsBody').addEventListener('mouseleave', function () { rvPause = false; });
  }
  $('sendCodeBtn').onclick = sendEmailCode;
  $('emailLoginBtn').onclick = submitEmailLogin;

  // 需求弹窗
  $('demandBtn').onclick = function () { openDemand({}); };
  if ($('footerDemandBtn')) $('footerDemandBtn').onclick = function () { openDemand({}); };
  $('floatDemand').onclick = function () { openDemand({}); };
  Array.prototype.forEach.call(document.querySelectorAll('.demand-card'), function (b) {
    b.onclick = function () { openDemand({ role: b.getAttribute('data-role'), need: b.getAttribute('data-need') || '找课程 / 课程匹配' }); };
  });
  Array.prototype.forEach.call($('roleChips').querySelectorAll('.opt-chip'), function (c) {
    c.onclick = function () { demandState.role = c.getAttribute('data-v'); pickChip('roleChips', demandState.role); };
  });
  Array.prototype.forEach.call($('needChips').querySelectorAll('.opt-chip'), function (c) {
    c.onclick = function () { demandState.need = c.getAttribute('data-v'); pickChip('needChips', demandState.need); };
  });
  $('demandForm').addEventListener('submit', submitDemand);
  $('demandClose').onclick = closeDemand;
  $('demandCancel').onclick = closeDemand;
  $('demandDone').onclick = function () { closeDemand(); if (current) openCourse(current.no); };
  $('demandModal').addEventListener('click', function (e) { if (e.target === $('demandModal')) closeDemand(); });

  // 额度弹窗
  $('quotaClose').onclick = closeQuotaBlocked;
  $('quotaModal').addEventListener('click', function (e) { if (e.target === $('quotaModal')) closeQuotaBlocked(); });
  $('quotaDemandBtn').onclick = function () { closeQuotaBlocked(); openDemand({ need: '找课程 / 课程匹配' }); };

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!$('quotaModal').hidden) closeQuotaBlocked();
      else if (!$('accountModal').hidden) closeAccount();
      else if (!$('demandModal').hidden) closeDemand();
      else if (!$('loginModal').hidden) closeLogin();
      else if (!$('contactModal').hidden) closeContact();
      else if (current) closeDrawer();
    }
    if (e.key === '/' && document.activeElement !== $('q')) { e.preventDefault(); $('q').focus(); }
  });

  /* ================= 启动 ================= */
  var savedView = readJSON(VIEW_KEY, 'card');
  var urlView = new URLSearchParams(location.search).get('view');
  if (urlView === 'table' || urlView === 'card') savedView = urlView;
  if (savedView === 'table') {
    state.view = 'table';
    Array.prototype.forEach.call(document.querySelectorAll('#viewToggle button'), function (x) {
      var on = x.getAttribute('data-view') === 'table';
      x.classList.toggle('active', on); x.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  $('heroTotal').textContent = DATA.meta.total;
  $('footerNote').textContent = '公开大纲 · 共 ' + DATA.meta.total + ' 门 · 更新 ' + DATA.meta.generated;

  // 吸顶头部：下滚收紧折叠（搜索栏始终可见可用）
  var hdEl = $('siteHeader');
  function onScroll() {
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    hdEl.classList.toggle('compact', y > 110);
    hdEl.classList.toggle('has-shadow', y > 6);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  function handleOAuthCallback() {
    var u = new URL(location.href);
    if (!u.searchParams.has('code') && !u.searchParams.has('error')) return Promise.resolve();
    var provider = u.searchParams.get('provider');
    if (provider !== 'wechat') { return Promise.resolve(); }
    if (typeof cloud.auth.handleWechatWebCallback !== 'function') { toast('登录组件版本过旧，请刷新页面'); return Promise.resolve(); }
    return cloud.auth.handleWechatWebCallback.call(cloud.auth).then(function (res) {
      if (res && res.error) { toast('微信登录失败：' + (res.error.message || '请重试')); return; }
      if (res && res.data) {
        profileLoginPending = true;
        ['code', 'state', 'provider'].forEach(function (k) { u.searchParams.delete(k); });
        if (history.replaceState) history.replaceState(null, '', u.pathname + u.search + u.hash);
      }
    }, function () { toast('微信登录失败，请重试'); });
  }

  handleOAuthCallback().then(function () {
    return restoreSession();
  }).then(function () {
    return loadRemoteConfig();
  }).then(function () {
    applyFlags();
    renderAuth();
    renderChips();
    renderQuota();
    renderFavCount();
    render();
    logEvent('view', { ref: (document.referrer || '').slice(0, 100), view: state.view, sid: SID });
    if (currentUser) return refreshUserState().then(function () { renderAuth(); renderFavCount(); renderQuota(); render(); }).then(function () { return touchProfile(); });
  }).then(function () {
    var qp = new URLSearchParams(location.search).get('q');
    if (qp) runSearch(qp);
    var m = /^#c(\d+)$/.exec(location.hash || '');
    if (m && byNo[parseInt(m[1], 10)]) openCourse(parseInt(m[1], 10));
  });
})();
