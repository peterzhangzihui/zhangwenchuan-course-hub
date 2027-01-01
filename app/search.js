/* 课程语义检索引擎（前端纯 JS，无依赖）
 * 构建期：每门课程由大模型生成画像（关键词、典型问法、行业、角色、定位）
 * 运行期：查询展开（同义词/时长/行业/角色）+ TF-IDF bigram 匹配 + 字段加权
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.CourseSearch = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- 同义词 / 口语映射 ----------
  var SYN = {
    '人工智能': ['ai', '大模型', '人工智能'],
    'ai': ['人工智能', '大模型', '智能体'],
    '大模型': ['ai', '人工智能', '模型'],
    '智能体': ['agent', '数字员工', 'skill', '智能体'],
    'agent': ['智能体', '数字员工'],
    '数字员工': ['智能体', 'agent', 'skill', '数字同事'],
    '半天': ['0.5天'],
    '一天': ['1天'],
    '两天': ['2天'],
    '三天': ['3天'],
    '四天': ['4天'],
    '管理层': ['中高层', '高管', '管理者', '决策层'],
    '高管': ['中高层', '决策层', '管理者', '老板'],
    '领导': ['中高层', '高管', '管理者', '决策层'],
    '老板': ['高管', '创业者', '创始人', '决策层'],
    '创始人': ['创业者', '高管', '校长'],
    '员工': ['全员', '基层'],
    '人事': ['人力资源', '考核', '绩效', '人才'],
    'hr': ['人力资源', '考核', '绩效', '人才'],
    '人力资源': ['考核', '绩效', '人才', '人事'],
    '财务': ['财务', '会计', '报表', '预算', 'excel'],
    '会计': ['财务', '报表'],
    '销售': ['销售', '客户', '获客', '成交', '营销'],
    '营销': ['营销', '销售', '获客', '内容', '品牌'],
    '汇报': ['汇报', 'ppt', '演示', '材料'],
    'ppt': ['汇报', '演示', '材料'],
    '公文': ['公文', '写作', '材料', '报告'],
    '写作': ['写作', '公文', '材料', '文档'],
    'excel': ['excel', '表格', '数据', '分析'],
    '表格': ['表格', '数据', 'excel'],
    '数据': ['数据分析', '报表', '数据'],
    '合规': ['合规', '安全', '风险', '红线'],
    '安全': ['安全', '合规', '风险'],
    '风险': ['风险', '合规', '安全'],
    '工作流': ['工作流', '自动化', '编排'],
    '自动化': ['自动化', '工作流', '定时'],
    '趋势': ['趋势', '认知', '前沿'],
    '认知': ['认知', '思维', '通识'],
    '创业': ['创业', 'opc', '一人公司', '创始人'],
    '一人公司': ['opc', '创业', '轻资产'],
    'opc': ['一人公司', '创业', '轻资产'],
    '转型': ['转型', '落地', '战略'],
    '银行': ['金融'],
    '保险': ['金融'],
    '证券': ['金融', '证券', '考核'],
    '运营商': ['运营商', '通信', '电信', '移动', '联通'],
    '电信': ['运营商', '通信', '电信'],
    '电力': ['电力', '供电', '电网'],
    '供电': ['电力', '供电'],
    '医药': ['医药', '医疗', '药企', '大健康'],
    '医疗': ['医药', '医疗', '大健康'],
    '大健康': ['大健康', '医药', '康养'],
    '教培': ['教培', '教育', '机构', '校长'],
    '教育': ['教育', '教培', '学员', '学校'],
    '学校': ['教育', '教培', '大学生'],
    '大学': ['大学生', '校园'],
    '制造': ['制造业', '制造', '工厂', '生产'],
    '工厂': ['制造业', '生产', '制造'],
    '生产': ['制造', '生产', '制造业'],
    '门店': ['门店', '零售'],
    '零售': ['零售', '门店'],
    '图书': ['图书', '出版', '书'],
    '政府': ['政务', '政府'],
    '政务': ['政务', '政府'],
    '国企': ['国企', '央企', '集团'],
    '入门': ['入门', '零基础', '通识', '第一课'],
    '零基础': ['零基础', '入门', '新手', '通识'],
    '新手': ['入门', '零基础'],
    '落地': ['落地', '推进', '实施', '路径'],
    '战略': ['战略', '规划', '顶层'],
    '简历': ['简历', '面试', '求职'],
    '面试': ['简历', '面试', '求职'],
    '基层': ['基层', '骨干', '员工'],
    '骨干': ['骨干', '业务骨干'],
    '中层': ['中层', '中高层', '基层'],
    '管理者': ['管理者', '中高层', '管理'],
    '思维': ['思维', '认知', '方法'],
    '办公': ['办公', '办公提效', '文档', 'workbuddy'],
    'workbuddy': ['workbuddy', '数字员工', '智能体'],
    '提效': ['提效', '效率', '效率提升'],
    '效率': ['效率', '提效', '效率提升'],
    '汇报材料': ['汇报', 'ppt', '材料'],
    '复盘': ['复盘', '总结', '沉淀']
  };

  // 停用词（从查询中剔除，避免噪音 bigram）
  var STOP = ['我们', '你们', '他们', '公司', '企业', '部门', '团队', '想要', '希望', '需要', '请问', '有没有', '推荐', '适合', '比较', '最好', '应该', '选择', '了解', '看看', '一下', '方面', '相关', '哪些', '什么', '怎么', '如何', '一个', '可以', '能够', '以及', '对于', '关于', '通过', '进行', '老师', '讲师', '张闻川', '张博士', '课程', '培训', '课纲', '大纲', '内容', '安排', '学习', '或者', '还是', '如果', '因为', '所以', '但是', '而且', '然后', '这个', '那个', '这门', '哪门', '哪种', '讲什么', '讲', '上课', '参加', '报名', '咨询', '机构', '学员', '人员', '岗位', '职位', '想学', '学', '想听', '听', '想要', '要', '想', '找', '找找', '的', '了', '和', '与', '或', '在', '是', '有', '对', '把', '被', '给', '帮', '让', '这', '那', '个', '门', '种', '类', '吗', '呢', '吧', '啊', '上', '能', '会', '做', '用', '很', '都', '也', '就', '还', '我', '你', '他', '她', '它', '们', '多', '少', '大', '小', '这些', '那些', '这种', '那种', '这类', '那类', '一些', '之一', '些'];

  var ENGINE_WORDS = { 'ai': 1, 'agent': 1, 'workbuddy': 1, 'dify': 1, 'coze': 1, 'ppt': 1, 'excel': 1, 'word': 1, 'opc': 1, 'hr': 1, 'fde': 1, 'skill': 1, 'mcp': 1, 'dsh': 1 };

  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[\uFF01-\uFF5E]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); })
      .replace(/[\s\u3000]+/g, ' ')
      .trim();
  }

  function stripStop(q) {
    var s = q;
    STOP.sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < STOP.length; i++) {
      s = s.split(STOP[i]).join(' ');
    }
    return s.replace(/\s+/g, ' ').trim();
  }

  // 分词：中文 bigram + 英文/数字词
  function tokens(s) {
    var out = [];
    var re = /[\u4e00-\u9fa5]+|[a-z][a-z0-9+#.]*|\d+(?:\.\d+)?[a-z]*/g, m;
    while ((m = re.exec(s))) {
      var t = m[0];
      if (/^[\u4e00-\u9fa5]+$/.test(t)) {
        if (t.length === 1) out.push(t);
        else {
          for (var i = 0; i < t.length - 1; i++) out.push(t.substr(i, 2));
          if (t.length <= 4) out.push(t);
        }
      } else {
        out.push(t);
      }
    }
    return out;
  }

  function uniq(a) { var s = {}, o = []; for (var i = 0; i < a.length; i++) if (!s[a[i]]) { s[a[i]] = 1; o.push(a[i]); } return o; }

  // 从查询里提取提示：时长、行业、角色
  function hintsOf(q) {
    var h = { dur: null, industries: [], roles: [], admin: false };
    if (/半\s*天|0\.5\s*天/.test(q)) h.dur = '0.5天';
    else if (/1\s*天|一\s*天|整\s*天/.test(q)) h.dur = '1天';
    else if (/2\s*天|两\s*天/.test(q)) h.dur = '2天';
    else if (/3\s*天|三\s*天/.test(q)) h.dur = '3天';
    else if (/4\s*天|四\s*天/.test(q)) h.dur = '4天';
    else if (/小时/.test(q)) h.dur = '1.5H';
    return h;
  }

  // ---------- 索引 ----------
  function buildIndex(courses) {
    var docs = [], df = {};
    courses.forEach(function (c) {
      var durs = c.durs || [];
      var kw = (c.keywords || []).join(' ');
      var qs = (c.queries || []).join(' ');
      var coreStr = norm([c.title, c.subtitle, c.tag, c.pitch, kw, qs, c.domain].join(' '));
      var metaStr = norm([(c.industries || []).join(' '), (c.roles || []).join(' '), c.audience || '', (c.benefits || []).join(' ')].join(' '));
      var bodyStr = norm((c.outline || ''));
      var core = uniq(tokens(coreStr)), meta = uniq(tokens(metaStr)), body = uniq(tokens(bodyStr));
      var all = uniq(core.concat(meta, body));
      all.forEach(function (t) { df[t] = (df[t] || 0) + 1; });
      docs.push({ c: c, core: toSet(core), meta: toSet(meta), body: toSet(body), all: toSet(all), coreStr: coreStr, metaStr: metaStr, bodyStr: bodyStr });
    });
    return { docs: docs, df: df, N: docs.length };
  }

  function toSet(arr) { var s = {}; arr.forEach(function (x) { s[x] = 1; }); return s; }

  function idfOf(t, idx) {
    var df = idx.df[t] || 0;
    return Math.log((idx.N + 1) / (df + 1)) + 0.2;
  }

  var METHOD_LABEL = { 'core': '主题/关键词', 'meta': '受众/目标', 'body': '课程大纲' };

  function search(query, idx, opt) {
    opt = opt || {};
    var q0 = norm(query);
    if (!q0) return [];
    if (q0.replace(/[^a-z0-9\u4e00-\u9fa5]/g, '').length < 2) return []; // 单字符不检索
    var qClean = stripStop(q0);
    if (!qClean) return [];   // 全是停用词（的/了吗/呢 等）→ 不检索，避免弱兜底给出噪声结果
    var baseToks = tokens(qClean);
    if (!baseToks.length) baseToks = tokens(q0);

    // 同义扩展
    var ext = [];
    for (var key in SYN) {
      if (ENGINE_WORDS[key]) {
        var re = new RegExp('(^|[^a-z0-9])' + key + '([^a-z0-9]|$)');
        if (re.test(q0)) ext = ext.concat(SYN[key]);
      } else if (q0.indexOf(key) >= 0) {
        ext = ext.concat(SYN[key]);
      }
    }
    var extToks = [];
    uniq(ext).forEach(function (w) { extToks = extToks.concat(tokens(stripStop(w).replace(/\s+/g, ' ') || w)); });
    extToks = uniq(extToks).filter(function (t) { return baseToks.indexOf(t) < 0; });

    var hint = hintsOf(q0);
    var raw = idx.docs.map(function (d) {
      var s = 0, maxS = 0, hits = [], hitCore = [], hitMeta = [], hitBody = [];
      var seen = {};
      baseToks.forEach(function (t) {
        if (seen[t]) return; seen[t] = 1;
        var w = idfOf(t, idx), best = 0, where = '';
        if (d.core[t]) { best = 1.0; where = 'core'; }
        if (d.meta[t] && best < 0.62) { best = 0.62; where = 'meta'; }
        if (d.body[t] && best < 0.28) { best = 0.28; where = 'body'; }
        s += w * best; maxS += w;
        if (where === 'core') hitCore.push(t); else if (where === 'meta') hitMeta.push(t); else if (where === 'body') hitBody.push(t);
      });
      extToks.forEach(function (t) {
        var w = idfOf(t, idx), best = 0;
        if (d.core[t]) best = 1.0; else if (d.meta[t]) best = 0.62; else if (d.body[t]) best = 0.28;
        if (best > 0) { s += w * best * 0.55; maxS += w * 0.55; }
        else maxS += w * 0.55 * 0.0;
      });
      var base = maxS > 0 ? s / maxS : 0;
      // 提示加分
      var bonus = 0, notes = [];
      if (hint.dur) {
        if ((d.c.durs || []).some(function (x) { return x === hint.dur || (hint.dur === '0.5天' && x === '0.5天'); })) { bonus += 0.1; notes.push('时长匹配(' + hint.dur + ')'); }
        else { bonus -= 0.05; }
      }
      var indHit = (d.c.industries || []).filter(function (x) { return q0.indexOf(x) >= 0; });
      if (indHit.length) { bonus += Math.min(0.16, 0.08 * indHit.length); notes.push('行业匹配：' + indHit.join('、')); }
      var roleHit = (d.c.roles || []).filter(function (x) { return q0.indexOf(x) >= 0; });
      if (roleHit.length) { bonus += Math.min(0.14, 0.07 * roleHit.length); notes.push('角色匹配：' + roleHit.join('、')); }
      // 关键词直接命中
      var kwHit = (d.c.keywords || []).filter(function (k) { return q0.indexOf(String(k).toLowerCase()) >= 0; });
      if (kwHit.length) { bonus += Math.min(0.15, 0.05 * kwHit.length); notes.push('关键词：' + kwHit.slice(0, 3).join('、')); }

      var total = base + bonus;
      return { c: d.c, score: total, base: base, bonus: bonus, notes: notes, hitCore: hitCore, hitMeta: hitMeta, hitBody: hitBody, q: { core: d.coreStr, meta: d.metaStr } };
    });
    raw.sort(function (a, b) { return b.score - a.score; });
    var thr = (opt.threshold != null ? opt.threshold : 0.16);
    var list = raw.filter(function (x) { return x.score >= thr; });
    var above = list.length, weak = false;
    if (!list.length && opt.fallback !== false) {
      // 没有任何课程达到阈值：给最相关的前 3 门（按分数从高到低），并逐项标 weak 供页面区分「参考结果」
      list = raw.filter(function (x) { return x.score > 0; }).slice(0, 3);
      for (var wi = 0; wi < list.length; wi++) list[wi].weak = true;
      weak = list.length > 0;
    }
    if (!list.length) return [];
    if (opt.limit) list = list.slice(0, opt.limit);
    list.above = above;   // 达到阈值的课程总数（未截断前）
    list.weak = weak;     // true = 全部低于阈值，列表是「仅供参考」的弱结果
    return list;
  }

  return { buildIndex: buildIndex, search: search, tokens: tokens, stripStop: stripStop, SYN: SYN, hintsOf: hintsOf };
});
