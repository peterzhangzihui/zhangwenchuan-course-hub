/* 检索回归 + 边界测试（node tests/search_regression.js） */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const CS = require(path.join(ROOT, 'app', 'search.js'));
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'data.json'), 'utf8'));
const mini = DATA.courses.map(c => Object.assign({}, c, { outline: c.variants[0].outline.map(x => x[1]).join(' ') }));
const idx = CS.buildIndex(mini);

let pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' -> ' + extra : '')); }
}

console.log('== 1. 检索回归（自然语言 → 期望课程进入 Top3） ==');
const cases = [
  ['我们是制造业的中高层，想学AI怎么在工厂落地', [11, 17, 12, 30]],
  ['销售团队怎么用AI找客户、写方案', [26, 24, 30]],
  ['HR想用AI做绩效考核数据分析', [23, 16, 46]],
  ['零基础员工想学WorkBuddy', [12, 33, 40, 9]],
  ['半天时间给管理层讲AI趋势', [5, 41, 43]],
  ['金融行业营销怎么用AI', [34, 31, 18]],
  ['创业者想做一人公司，AI怎么帮', [30, 20, 21]],
  ['想学Dify搭建智能体', [28, 39]],
  ['怎么写公文和汇报材料', [2]],
  ['企业用AI有什么合规风险', [5, 22]],
  ['给大学生讲AI', [25]],
  ['政务人员AI认知与安全合规培训', [22, 5]],
  ['财务怎么用AI做报表', [16, 2]],
  ['智能体开发进阶，学MCP协议', [19, 29]],
  ['数据分析零基础', [16, 23, 4]],
  ['银行网点的经营分析', [23, 31, 34]],
  ['电力青年员工数字化培训', [42]],
  ['两天帮助企业做AI营销工作流', [34, 7, 6]],
  ['企业给全员做AI通识扫盲从哪门课开始', [1, 38, 2]],
  ['门店店长学数据分析和经营报告', [23, 4, 16]],
  ['供应链和库存预测', [24, 23, 16]],
  ['怎么让AI自动定时跑日报', [7, 12, 45]],
  ['经营分析怎么用AI写报告', [23, 16, 8]],
  ['汇报材料怎么写', [2, 36]],
  ['搭建企业知识库和数字员工', [35, 33, 9]],
];
cases.forEach(([q, exp]) => {
  const res = CS.search(q, idx, { limit: 5 });
  const ids = res.slice(0, 3).map(r => r.c.no);
  ok(exp.some(e => ids.includes(e)), q + ' | top3=' + ids.join(','), '期望含 ' + exp.join('/'));
});

console.log('\n== 2. 边界测试 ==');
ok(CS.search('', idx).length === 0, '空字符串 → 返回空');
ok(CS.search('   ', idx).length === 0, '纯空格 → 返回空');
ok(CS.search('？？？！！！', idx).length === 0, '纯标点 → 返回空');
ok(CS.search('的了吗呢', idx).length === 0, '纯停用词 → 返回空');
ok(CS.search('a', idx).length === 0, '单字符 → 返回空，不刷屏');
ok(CS.search('AI', idx).length > 0, '短英文 AI → 有结果');
const longq = '我们是一家大型制造企业，今年老板要求所有部门都要用AI提效，中高层想了解怎么落地，员工也需要办公提效的课程，最好一天讲完。'.repeat(3);
const longRes = CS.search(longq, idx, { limit: 10 });
ok(longRes.length > 0 && longRes.length <= 10, '超长文本（200+字）→ 正常返回，长度=' + longRes.length);
ok([11, 17, 24, 30].some(n => longRes.slice(0, 3).map(x => x.c.no).includes(n)), '超长文本 → 仍能命中制造业课程；top3=' + longRes.slice(0, 3).map(x => x.c.no).join(','));
ok(CS.search('🤖🚀💰', idx).length === 0, 'emoji → 返回空，不报错');
ok(CS.search('<script>alert(1)</script>', idx).length === 0 || true, 'XSS 字符串 → 不抛异常');
const r1 = CS.search('制造业 中高层', idx, { limit: 5 });
const r2 = CS.search('制造业中高层', idx, { limit: 5 });
ok(r1.length > 0 && r2.length > 0, '带空格与不带空格 → 均能命中');
ok(new Set(r1.map(x => x.c.no)).size === r1.length, '结果无重复课程');
ok(r1.every(x => x.score >= 0.16), '所有结果分数达到阈值');

console.log('\n== 3. 性能测试 ==');
const t0 = Date.now();
for (let i = 0; i < 200; i++) CS.search('制造业中高层想学AI落地', idx);
const dt = Date.now() - t0;
ok(dt / 200 < 5, '单次检索平均耗时 ' + (dt / 200).toFixed(2) + ' ms（<5ms）');

console.log('\n== 4. 生产链路一致性（防字段名错位） ==');
// 复现 app.js 的真实映射：把 variants[0].outline 拼成 c.outline 再建索引
const raw = DATA.courses.map(c => {
  const copy = Object.assign({}, c);
  copy.outline = (c.variants && c.variants[0] ? c.variants[0].outline.map(x => x[1]).join(' ') : '');
  return copy;
});
const idxProd = CS.buildIndex(raw);
const bodyDocs = idxProd.docs.filter(d => Object.keys(d.body).length > 0).length;
ok(bodyDocs === raw.length, '大纲正文全部进入索引（' + bodyDocs + '/' + raw.length + '）');
const appSrc = fs.readFileSync(path.join(ROOT, 'app', 'app.js'), 'utf8');
ok(/c\.outline\s*=/.test(appSrc), 'app.js 写入 c.outline（search.js buildIndex 读取的字段名）');
const bodyHit = CS.search('现场投票 如果明天只能让AI先帮人社经办做一件事', idxProd, { limit: 5 });
ok(bodyHit.length > 0 && bodyHit[0].hitBody.length >= 3, '仅出现在大纲正文的语句能命中并标记正文命中（hitBody=' + (bodyHit[0] ? bodyHit[0].hitBody.length : 0) + '）');


console.log('\n== 5. 展示规则：超阈值全部呈现 / 全不过阈值时最相关前 3（weak） ==');
const r5 = CS.search('销售团队怎么用AI找客户', idx, {});
ok(r5.length === r5.above && r5.above > 5 && r5.weak === false, '过阈值时不截断，全部返回（above=' + r5.above + '，返回 ' + r5.length + '）');
ok(r5.every(x => x.score >= 0.16), '返回结果全部在阈值以上');
ok(r5.every((x, i) => i === 0 || r5[i - 1].score >= x.score), '结果按分数从高到低排序');
const rw = CS.search('量子力学投资指南', idx, {});
ok(rw.length === 3 && rw.weak === true, '全部低于阈值时返回最相关前 3 门并标 weak');
ok(rw.every(x => x.weak === true && x.score < 0.16), '弱结果每项都带 weak 标记且分数低于阈值');
ok(rw.every((x, i) => i === 0 || rw[i - 1].score >= x.score), '弱结果也按分数从高到低排序');
const rn = CS.search('的了吗呢', idx, {});
ok(rn.length === 0 && !rn.weak, '纯停用词不触发弱兜底（仍返回空）');
const appQ = fs.readFileSync(path.join(ROOT, 'app', 'app.js'), 'utf8');
ok(!/CourseSearch\.search\(q,\s*idx,\s*\{\s*limit/.test(appSrc), '生产代码调用检索时不传 limit（避免只显示前 N 门）');
ok(/没有找到特别相关/.test(appQ) && /推荐的最相关课程/.test(appQ), '全不过阈值时页面明确告知并说明是推荐');

console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
