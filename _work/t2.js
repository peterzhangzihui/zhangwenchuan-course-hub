const fs=require('fs');const CS=require('D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/app/search.js');
const DATA=JSON.parse(fs.readFileSync('D:/Users/Neo/WorkBuddy/AI课件/课纲检索应用/app/data.json','utf8'));
const mini=DATA.courses.map(c=>Object.assign({},c,{outline:c.variants[0].outline.map(x=>x[1]).join(' ')}));
const idx=CS.buildIndex(mini);
let r=CS.search('a',idx);console.log('a ->',r.length,r.map(x=>x.c.no+':'+x.score.toFixed(2)).join(' '));
let lq='我们是一家大型制造企业，今年老板要求所有部门都要用AI提效，中高层想了解怎么落地，员工也需要办公提效的课程，最好一天讲完。'.repeat(3);
r=CS.search(lq,idx,{limit:6});console.log('long ->',r.map(x=>x.c.no+':'+x.score.toFixed(2)).join(' '));
console.log('long tokens',CS.tokens(CS.stripStop(lq)).length);
r=CS.search('制造业',idx,{limit:5});console.log('制造 ->',r.map(x=>x.c.no+':'+x.score.toFixed(2)).join(' '));
