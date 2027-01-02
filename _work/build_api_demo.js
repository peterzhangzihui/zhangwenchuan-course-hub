// 生成「对外 API 可视化示例」页：全部数据取自真实课程库 + 线上同一套检索引擎实跑
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'app');
const data = JSON.parse(fs.readFileSync(path.join(APP, 'data.json'), 'utf8'));
const S = require(path.join(APP, 'search.js'));
const courses = data.courses;
const idx = S.buildIndex(courses);

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const durs = c => (c.durs && c.durs.length ? c.durs : [c.time_text || '—']);
// API 目录级字段（拟定）
const apiCourse = c => ({
  no: c.no, title: c.title, subtitle: c.subtitle || '', domain: c.domain || '',
  durs: durs(c), industries: c.industries || [], roles: c.roles || [],
  tag: c.tag || '', keywords: (c.keywords || []).slice(0, 6), pitch: c.pitch || ''
});

const sample = courses.slice(0, 6).map(apiCourse);
const Q = '销售团队怎么用AI找客户';
const LIMIT = 10;
const raw = S.search(Q, idx, {});
const hits = raw.slice(0, LIMIT).map((x, i) => ({
  rank: i + 1, no: x.c.no, title: x.c.title, domain: x.c.domain, durs: durs(x.c)
}));
const weakMode = raw.weak === true, aboveCount = raw.above;

const cardsHtml = sample.map(c => `
      <article class="api-card">
        <div class="api-card-top"><span class="chip">${esc(c.durs.join(' / '))}</span>${c.tag ? `<span class="chip tag">${esc(c.tag)}</span>` : ''}<span class="no">No.${c.no}</span></div>
        <h4>${esc(c.title)}</h4>
        <div class="sub">${esc(c.subtitle)}</div>
        <p class="pitch">${esc(c.pitch)}</p>
        <div class="kw">${c.keywords.map(k => `<span>${esc(k)}</span>`).join('')}</div>
        <div class="api-card-foot">${esc(c.industries.join(' / ') || '通用')}　|　${esc(c.roles.join(' / ') || '全员')}　<span class="dom">${esc(c.domain)}</span></div>
      </article>`).join('');

const rowsHtml = hits.map(h => `
        <tr><td class="rk">${h.rank}</td><td>No.${h.no}</td><td class="tt">${esc(h.title)}</td><td>${esc(h.domain)}</td><td>${esc(h.durs.join(' / '))}</td></tr>`).join('');

const jsonCourses = {
  ok: true, total: courses.length, limit: 20, offset: 0,
  items: [apiCourse(courses[0])]
};
const jsonSearch = {
  ok: true, q: Q, limit: LIMIT, total: hits.length,
  items: hits.slice(0, 3)
};
const jsonErr = { ok: false, error: 'rate_limited', retry_after: 12 };

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>对外 API · 合作方能看到什么（可视化示例）</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f3f6fb;color:#17212f;font-family:"PingFang SC","Microsoft YaHei","Noto Sans SC",-apple-system,"Segoe UI",sans-serif;font-size:15px;line-height:1.65}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px 56px}
header.top{background:linear-gradient(135deg,#0f3fa6,#1554d1 55%,#1a6ce0);color:#fff;padding:34px 0 30px;margin-bottom:28px}
header.top .wrap{padding-bottom:0}
.eyebrow{display:inline-block;font-size:12px;letter-spacing:.12em;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.28);padding:3px 10px;border-radius:999px;margin-bottom:12px}
header.top h1{margin:0 0 8px;font-size:27px;line-height:1.3;font-weight:800}
header.top p{margin:0;color:#dbe8ff;font-size:14px;max-width:860px}
.badges{margin-top:14px;display:flex;gap:8px;flex-wrap:wrap}
.badges span{font-size:12px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25);border-radius:8px;padding:4px 10px}
.sec{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:22px 24px;margin-bottom:20px;box-shadow:0 1px 2px rgba(16,24,40,.04),0 6px 18px rgba(16,24,40,.05)}
.sec-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:4px}
.step{font-size:12px;font-weight:700;color:#1554d1;background:#eaf1ff;border-radius:6px;padding:2px 8px}
.sec h2{margin:0;font-size:19px;font-weight:800;color:#0e1a2b}
.sec .lead{margin:6px 0 16px;color:#48566b;font-size:14px}
.endpoint{font-family:Consolas,"SFMono-Regular",Menlo,monospace;font-size:13px;background:#0f172a;color:#e2e8f0;border-radius:8px;padding:8px 12px;display:inline-block;margin:0 0 14px;word-break:break-all}
.endpoint b{color:#7dd3fc;font-weight:600}
.panel{background:#f8fafd;border:1px solid #e5ebf4;border-radius:14px;padding:16px}
.panel-cap{font-size:12px;color:#7c8899;margin:0 0 12px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.api-card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:13px 14px;display:flex;flex-direction:column;min-height:100%}
.api-card-top{display:flex;align-items:center;gap:6px;margin-bottom:6px}
.chip{font-size:11.5px;background:#eaf1ff;color:#1554d1;border-radius:6px;padding:1px 7px;font-weight:600;white-space:nowrap}
.chip.tag{background:#fff4e0;color:#a15c07}
.no{margin-left:auto;font-size:12px;color:#93a1b3}
.api-card h4{margin:0 0 2px;font-size:15.5px;line-height:1.4;color:#0e1a2b}
.api-card .sub{font-size:12.5px;color:#7c8899;margin-bottom:7px}
.api-card .pitch{font-size:13px;color:#334155;margin:0 0 9px;flex:1}
.kw{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px}
.kw span{font-size:11.5px;background:#f1f5f9;color:#475569;border-radius:5px;padding:1px 6px}
.api-card-foot{font-size:12px;color:#64748b;border-top:1px dashed #e2e8f0;padding-top:8px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.api-card-foot .dom{margin-left:auto;color:#1554d1;font-weight:600}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #e8eef6;vertical-align:top}
th{font-size:12.5px;color:#64748b;font-weight:600;background:#f8fafd;white-space:nowrap}
td.rk{font-weight:700;color:#1554d1;width:52px}
td.tt{font-weight:600;color:#0e1a2b}
tr:last-child td{border-bottom:0}
.tbl-wrap{background:#fff;border:1px solid #e5ebf4;border-radius:12px;overflow:hidden}
.note{font-size:12.5px;color:#64748b;margin:10px 0 0}
.note b{color:#334155}
.two{display:grid;grid-template-columns:1fr 1fr;gap:18px}
details{background:#0f172a;border-radius:10px;padding:0;overflow:hidden;margin-top:10px}
details summary{cursor:pointer;color:#cbd5e1;font-size:13px;padding:10px 14px;font-family:Consolas,Menlo,monospace;list-style:none}
details summary::-webkit-details-marker{display:none}
details summary:before{content:"▸ ";color:#7dd3fc}
details[open] summary:before{content:"▾ "}
pre{margin:0;padding:4px 14px 14px;color:#e2e8f0;font-family:Consolas,Menlo,monospace;font-size:12.5px;line-height:1.6;overflow:auto;white-space:pre}
.flow{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:6px}
.flow div{background:#f8fafd;border:1px solid #e5ebf4;border-radius:12px;padding:12px 14px}
.flow b{display:block;font-size:13px;color:#0e1a2b;margin-bottom:4px}
.flow span{font-size:12.5px;color:#5b6b80}
.stop{background:#fff8f1;border:1px solid #f6dcc0;border-radius:14px;padding:14px 16px;margin-top:6px}
.stop p{margin:0;font-size:13px;color:#8a4b08}
.foot{font-size:12.5px;color:#7c8899;text-align:center;margin-top:8px}
@media (max-width:900px){.grid{grid-template-columns:repeat(2,1fr)}.two{grid-template-columns:1fr}.flow{grid-template-columns:1fr 1fr}}
@media (max-width:600px){.grid{grid-template-columns:1fr}}
</style>
</head>
<body>
<header class="top">
  <div class="wrap">
    <span class="eyebrow">对外 API · 可视化样张</span>
    <h1>合作方调用接口后，能看到的就是这些</h1>
    <p>按《运营与增长规划》里拟定的接口字段，用真实课程库（${courses.length} 门）裁剪出返回内容；检索排序由线上同一套检索引擎实跑得出，不是编造的示例数据。</p>
    <div class="badges"><span>GET /courses</span><span>GET /search</span><span>只读 · 需 API Key</span><span>接口尚未开放，本页为规划样张</span></div>
  </div>
</header>
<div class="wrap">

  <div class="stop"><p>【先看这一条】接口目前<b>还没有对外开放</b>，本页是给合作方看的「拿到之后是什么样」的样张，用来定字段边界。确认后再开发网关。</p></div>

  <section class="sec">
    <div class="sec-head"><span class="step">一</span><h2>合作方系统里渲染出来的界面（目录接口）</h2></div>
    <p class="lead">合作方只能拿到目录级字段，所以他们的页面最多长成这样——够用来浏览、检索、把客户引到你这儿；看不到大纲正文、培训目标、评分和联系方式。</p>
    <code class="endpoint">GET <b>/courses</b>?limit=6&amp;offset=0</code>
    <div class="panel">
      <p class="panel-cap"><span>合作方自己的系统（示意） · 课程卡片全部由接口字段拼出</span><span>共 ${courses.length} 门 · 本页示例取前 6 门</span></p>
      <div class="grid">${cardsHtml}
      </div>
    </div>
    <p class="note"><b>每个字段在页面上的落点：</b>no → 编号；title → 标题；subtitle → 副标题；domain → 领域角标；durs → 时长标签；tag → 版本标签（如「人社版」）；pitch → 一句话说明；keywords → 关键词标签；industries / roles → 底栏「行业 | 对象」。</p>
  </section>

  <section class="sec">
    <div class="sec-head"><span class="step">二</span><h2>搜索接口的返回（真实跑出来的排序）</h2></div>
    <p class="lead">合作方传入一句自然语言需求，拿回的是<b>已经排好序的课程列表</b>，只给编号、名称、领域、时长——不给分数，也不给匹配依据。</p>
    <code class="endpoint">GET <b>/search</b>?q=${esc(Q)}&amp;limit=${LIMIT}</code>
    <div class="tbl-wrap">
      <table>
        <thead><tr><th>rank</th><th>no</th><th>title</th><th>domain</th><th>durs</th></tr></thead>
        <tbody>${rowsHtml}
        </tbody>
      </table>
    </div>
    <p class="note"><b>规则与前台一致：</b>达到阈值（0.16）的课程按相关度从高到低返回，最多 ${LIMIT} 条${weakMode ? '（本次查询为弱结果模式）' : `；本次实跑 ${aboveCount} 门过阈值，${aboveCount <= LIMIT ? '全部返回' : '取前 ' + LIMIT + ' 条'}`}。若没有任何课程过阈值，最多返回 3 条最接近的，并带 <code>"weak": true</code>，合作方须自行标「仅供参考」。</p>
  </section>

  <section class="sec">
    <div class="sec-head"><span class="step">三</span><h2>字段对照：接口给什么、前台哪一块用</h2></div>
    <div class="two">
      <div class="tbl-wrap"><table>
        <thead><tr><th>字段</th><th>含义</th><th>示例（No.1）</th></tr></thead>
        <tbody>
          <tr><td><code>no</code></td><td>课程编号（稳定，可用作跳转参数）</td><td>1</td></tr>
          <tr><td><code>title</code></td><td>课程名称</td><td>${esc(courses[0].title)}</td></tr>
          <tr><td><code>subtitle</code></td><td>副标题</td><td>${esc(courses[0].subtitle)}</td></tr>
          <tr><td><code>domain</code></td><td>主题领域</td><td>${esc(courses[0].domain)}</td></tr>
          <tr><td><code>durs</code></td><td>可选时长（数组，可多值）</td><td>${esc(durs(courses[0]).join(' / '))}</td></tr>
          <tr><td><code>industries</code></td><td>适用行业（数组）</td><td>${esc((courses[0].industries || []).join(' / '))}</td></tr>
          <tr><td><code>roles</code></td><td>培训对象（数组）</td><td>${esc((courses[0].roles || []).join(' / '))}</td></tr>
          <tr><td><code>tag</code></td><td>版本标记，可空</td><td>${esc(courses[0].tag || '（空）')}</td></tr>
          <tr><td><code>keywords</code></td><td>关键词（最多 6 个）</td><td>${esc((courses[0].keywords || []).slice(0, 3).join(' / '))}…</td></tr>
          <tr><td><code>pitch</code></td><td>一句话卖点</td><td>${esc(courses[0].pitch)}</td></tr>
        </tbody>
      </table></div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>不返回的内容</th><th>为什么</th></tr></thead>
        <tbody>
          <tr><td>完整大纲正文</td><td>核心资产；前台详情页可看，接口只到目录级，防批量搬运</td></tr>
          <tr><td>培训目标 / 课程背景</td><td>同上，属正文层</td></tr>
          <tr><td>评分、评语</td><td>与评价区一致：仅登录用户可见，只作后台统计</td></tr>
          <tr><td>热度、搜索词统计</td><td>内部经营数据，仅后台可见</td></tr>
          <tr><td>讲师手机 / 微信 / 邮箱</td><td>联系方式是转化入口，不交给第三方；合作方需把客户引回本页</td></tr>
          <tr><td>收藏、需求单、账号</td><td>涉及用户个人信息，不出库</td></tr>
        </tbody>
      </table></div>
    </div>
  </section>

  <section class="sec">
    <div class="sec-head"><span class="step">四</span><h2>真实返回长什么样（展开看原始 JSON）</h2></div>
    <p class="lead">这一段是给合作方的技术人员看的：拿到 Key 后，第一次调用应该看到这样的结构。</p>
    <details><summary>GET /courses 的单条返回（课程 No.1）</summary><pre>${esc(JSON.stringify(jsonCourses, null, 2))}</pre></details>
    <details><summary>GET /search 的前 3 条返回</summary><pre>${esc(JSON.stringify(jsonSearch, null, 2))}</pre></details>
    <details><summary>出错时（限流 / 鉴权失败 / 参数错误）</summary><pre>${esc(JSON.stringify(jsonErr, null, 2))}

HTTP 429  retry_after = 还需等待的秒数
HTTP 401  { "ok": false, "error": "invalid_key" }
HTTP 400  { "ok": false, "error": "bad_request", "field": "limit" }</pre></details>
  </section>

  <section class="sec">
    <div class="sec-head"><span class="step">五</span><h2>Key 从哪来、谁拿得到</h2></div>
    <p class="lead">不是任何人都能拿到：<b>Key 由张博士本人发给合作方</b>，不开放自助注册、不在页面展示。</p>
    <div class="flow">
      <div><b>1. 先合作、后发 Key</b><span>只发给已经合作、打过交道的机构（培训机构 / 顾问 / 渠道），先谈清楚用途再发</span></div>
      <div><b>2. 一客一 Key</b><span>每个合作方单独一个 Key，后台可单独调额、单独停用，互不影响</span></div>
      <div><b>3. 限额</b><span>默认 5 次/分钟（突发 10 次），单日 1000 次；超了返回 429 并在后台能看到</span></div>
      <div><b>4. 随时收回</b><span>停止合作即停用 Key，不影响对方已拿到的目录数据以外的任何信息</span></div>
    </div>
    <p class="note">当前状态：<b>Key 机制与接口都尚未开发</b>，属于「合作熟客」阶段的规划。后台的「每个 Key 每日调用量」已列为下一轮开发项。</p>
  </section>

  <p class="foot">数据来源：课纲检索应用 · 课程库 ${courses.length} 门（更新 ${esc((data.meta && data.meta.generated) || '')}）　|　检索排序：app/search.js 实跑「${esc(Q)}」</p>
</div>
</body>
</html>`;

const out = path.join(__dirname, '..', 'API返回示例-可视化.html');
fs.writeFileSync(out, html, 'utf8');
console.log('written', out, html.length, 'bytes');
console.log('hits', hits.map(h => h.rank + '. No.' + h.no + ' ' + h.title).join(' | '));
