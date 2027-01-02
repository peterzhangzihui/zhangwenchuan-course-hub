import os, shutil
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
app = os.path.join(root, 'app')
out = os.path.join(root, '_work', os.environ.get('QA_OUT', 'frontqa2'))
GAL = 'false' if os.environ.get('QA_NOGALLERY') == '1' else 'true'
if os.path.isdir(out):
    shutil.rmtree(out)
shutil.copytree(app, out)

stub = r'''<script>
(function(){
  window.WorkBuddyCloud = { createWorkBuddyCloud: function () {
    var q = { logged_in: true, unlimited: true, limit: 0, used: 0, remaining: 0, banned: false, bonus: 0, day: '2027-01-01' };
    function tbl(rows){ var o={ select:function(){return o;}, order:function(){return o;}, limit:function(){return o;}, eq:function(k,v){ rows=(rows||[]).filter(function(r){return r[k]===v;}); return o; }, delete:function(){return o;}, upsert:function(){return o;}, then:function(res,rej){ return Promise.resolve({data:rows}).then(res,rej); } }; return o; }
    return {
      auth: {
        getSession: function(){ return Promise.resolve({data:{user:{email:'peter1982.10@163.com',name:'Neo'}}}); },
        signOut: function(){ return Promise.resolve(); },
        handleWechatWebCallback: function(){ return Promise.resolve(); }
      },
      database: {
        rpc: function(name){
          if (name === 'get_quota') return Promise.resolve({data: q});
          if (name === 'consume_search') return Promise.resolve({data: {allowed: true, unlimited: true, limit: 0, used: 0, remaining: 0}});
          if (name === 'is_admin') return Promise.resolve({data: true});
          if (name === 'touch_profile') return Promise.resolve({data: {ok: true}});
          return Promise.resolve({data: null});
        },
        from: function(t){
          if (t === 'feature_flags') return tbl([
            {key:'services',visible:true},{key:'demand_form',visible:true},{key:'favorites',visible:true},
            {key:'quota_panel',visible:true},{key:'lead_cta',visible:true},
            {key:'authwall_reviews',visible:true},{key:'authwall_contact',visible:true},{key:'authwall_demand',visible:true},
            {key:'field_gallery',visible:GAL}
          ]);
          if (t === 'course_overrides') return tbl([]);
          if (t === 'app_config') return tbl([{key:'search_quota',value:{limit:10}},{key:'profile_intro',value:{name:'张闻川 博士',title:'企业AI智能提升实战专家',pitch:'只讲你用得上的 AI',bio:'专注 AI 应用培训与场景落地。课程从真实的工作场景出发，用案例拆解、现场演示和动手实操，讲清楚怎么用、怎么落地。',record:'',photo:'img/lecturer-1.jpg',public:true}}]);
          return tbl([]);
        }
      }
    };
  } };
})();
</script>
'''
auto = r'''<script>
setTimeout(function () {
  var h = location.hash || '';
  if (h === '#contact') {
    var d = document.querySelectorAll('.card'); if (d[0]) d[0].click();
    setTimeout(function(){ var b = document.getElementById('askBtn3'); if (b) b.click(); else { var a = document.getElementById('askBtn'); if (a) a.click(); } }, 200);
  } else if (h === '#acct') {
    var b = document.getElementById('accountBtn'); if (b) b.click();
  }
}, 700);
</script>
</body>'''

h = open(os.path.join(app, 'index.html'), encoding='utf-8').read()
stub = stub.replace('visible:GAL', 'visible:' + GAL)
sdk_tag = '<script src="https://cdn.jsdelivr.net/npm/@tencent-ai/workbuddy-cloud-sdk@dev/lib/index.global.js"></script>'
assert sdk_tag in h
h = h.replace(sdk_tag, stub).replace('</body>', auto)
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(h)
print('frontqa build ok')
