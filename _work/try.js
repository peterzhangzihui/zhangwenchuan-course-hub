const fs=require('fs'),path=require('path');
const CS=require(path.join(__dirname,'..','app','search.js'));
const D=JSON.parse(fs.readFileSync(path.join(__dirname,'..','app','data.json'),'utf8'));
const mini=D.courses.map(c=>Object.assign({},c,{outline:c.variants[0].outline.map(x=>x[1]).join(' ')}));
const idx=CS.buildIndex(mini);
for(const q of ['企业给全员做AI通识扫盲从哪门课开始','管理者怎么带团队落地AI','汇报材料怎么写','汇报PPT和材料写作','用AI写工作汇报']){
  const r=CS.search(q,idx,{limit:5});
  console.log(q,'=>',r.map(x=>x.c.no+':'+x.c.title.slice(0,10)+':'+x.score.toFixed(2)).join(' | '));
}
