const fs = require('fs');
const CS = require('D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/app/search.js');
const mini = JSON.parse(fs.readFileSync('D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/_work/mini.json', 'utf8'));
const idx = CS.buildIndex(mini);
const tests = [
  ['我们是制造业的中高层，想学AI怎么在工厂落地', [19, 22, 50, 33]],
  ['销售团队怎么用AI找客户、写方案', [34, 45, 30]],
  ['HR想用AI做绩效考核数据分析', [57, 29, 21]],
  ['零基础员工想学WorkBuddy', [20, 43, 52, 15]],
  ['半天时间给管理层讲AI趋势', [8, 53, 55, 16]],
  ['金融行业营销怎么用AI', [44, 41, 23]],
  ['创业者想做一人公司，AI怎么帮', [39, 25, 26]],
  ['想学Dify搭建智能体', [37, 51]],
  ['怎么写公文和汇报材料', [5, 3, 32]],
  ['企业用AI有什么合规风险', [8, 28, 5]],
  ['给大学生讲AI', [31]],
  ['国企数字化转型', [5, 13, 16, 50]],
  ['财务怎么用AI做报表', [35, 21, 3]],
  ['智能体开发进阶，学MCP协议', [24, 38]],
  ['数据分析零基础', [21, 29, 6]],
  ['银行网点的经营分析', [29, 57, 41, 44]],
  ['电力青年员工数字化培训', [54, 16]],
  ['两天帮助企业做AI营销工作流', [44, 10, 9]],
];
let hit3 = 0, total = 0;
for (const [q, exp] of tests) {
  const res = CS.search(q, idx, { limit: 5 });
  const ids = res.map(r => r.c.no);
  const ok = exp.some(e => ids.slice(0, 3).includes(e));
  if (ok) hit3++;
  total++;
  console.log((ok ? 'OK ' : 'XX ') + q + '   期望:' + exp.join(',') );
  console.log('    ' + res.map(r => `#${r.c.no}(${r.score.toFixed(2)})`).join(' '));
}
console.log(`\nTop3 命中 ${hit3}/${total}`);
