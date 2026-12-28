// Written, shipped and float for the open month. Used by rep.html and index.html.
//   Written = orders written this month (Jeff's daily sheet). Shipped = net sales in the page data (Colin's sheet).
//   Float   = written minus shipped.
// reps  = each rep's written for the month, to the penny, through the date below.
// board = the sales board's running written total (whole dollars) at that same moment. Whatever the live board has
//         gained since then is added on, so written keeps up every day without anyone reloading this file.
// goals = Froggy's goal for the combined months in goal_months. It counts SHIPPED, the same as the sales board's % GOAL.
//         A goal changed on the live board shows here too.
// tools/rep_audit.py checks this block. A new month needs a new block.
const WI_WRITTEN={"month":12,"through":"2026-12-21","end":"2026-12-31","board_month":"2026-11","day":11,"days":17,"holidays":["2026-12-24","2026-12-25"],"total":238174.77,
"goal_months":[11,12],"goal_label":"Nov + Dec Goal","goals":{"W603":100000,"W762":40000,"W784":100000,"W839":100000,"W849":70000,"W909":40000,"W930":100000,"W934":15000,"W938":15000,"W962":40000,"W968":20000,"W969":20000,"W973":60000,"W983":80000},
"reps":{"W603":18882.22,"W762":0,"W784":69643.6,"W839":30812.78,"W849":17612.43,"W909":50729.2,"W930":14752.67,"W938":2576.46,"W962":11487.17,"W968":4814.46,"W973":3277.87,"W983":13585.9},
"board":{"W603":70164,"W762":2068,"W784":111943,"W839":99292,"W849":28097,"W909":73493,"W930":70730,"W934":0,"W938":4770,"W962":34127,"W968":10883,"W969":0,"W973":23867,"W983":53509}};
const wiLive={add:{},goals:{},through:WI_WRITTEN.through};
const wiIso=d=>d.toISOString().slice(0,10),wiDay=s=>new Date(s+'T12:00:00Z');
function wiStep(s,n){const d=wiDay(s);do{d.setUTCDate(d.getUTCDate()+n);}while(d.getUTCDay()%6===0||WI_WRITTEN.holidays.includes(wiIso(d)));return wiIso(d);}
function wiLoad(){
  const KEY='sb_publishable_WeQ8Xw3xKkTr1KqRyRt_Iw_IT1_qph4';
  return fetch('https://ylotwhvkrlobrpdmngul.supabase.co/rest/v1/app_data?user_id=eq.e1f5af34-415d-4fa8-8c01-87225ea4909d&data_key=eq.boardData&select=data_value',{headers:{apikey:KEY,Authorization:'Bearer '+KEY},cache:'no-store'})
    .then(r=>{if(!r.ok)throw new Error(r.status);return r.json();}).then(rows=>wiApply(rows[0].data_value));
}
// Returns true when the board has something newer than this file.
function wiApply(b){
  if(!b||!b.reps||b.fiscal_month!==WI_WRITTEN.board_month)return false; /* the board has moved on to another month */
  const DAYS=['mon','tue','wed','thu','fri'],add={};let last=-1,newGoal=false;
  Object.keys(b.reps).filter(id=>id!=='MISC').forEach(id=>{ /* the retired MISC line: Michael Gerald's sales are on W968 */
    const r=b.reps[id],wk=r.week||{};if(r.goal>0&&r.goal!==WI_WRITTEN.goals[id]){wiLive.goals[id]=r.goal;newGoal=true;}DAYS.forEach((k,i)=>{if(wk[k])last=Math.max(last,i);});
    const now=(r.mtd_prev||0)+DAYS.reduce((a,k)=>a+(+wk[k]||0),0),d=Math.round((now-(WI_WRITTEN.board[id]||0))*100)/100;
    if(Math.abs(d)>=2)add[id]=d; /* a dollar either way is only the board's rounding */
  });
  if(!Object.keys(add).length)return newGoal;
  let t=wiStep(b.week_start,-1);if(last>=0){const d=wiDay(b.week_start);d.setUTCDate(d.getUTCDate()+last);t=wiIso(d);}
  wiLive.add=add;wiLive.through=t>WI_WRITTEN.end?WI_WRITTEN.end:t>WI_WRITTEN.through?t:WI_WRITTEN.through;return true;
}
// One rep's three numbers, or the whole office when id is null. null = written is not loaded for that month, or not all of it once the month is closed.
function wiNumbers(D,id){
  const m=Math.max(...D.months);if(m!==WI_WRITTEN.month)return null;
  if(monthFinal(D,m,WI_WRITTEN.end)&&wiLive.through<wiStep(WI_WRITTEN.end,-1))return null; /* closed month needs the whole month's written, or float would be wrong */
  const r2=n=>Math.round((n+Number.EPSILON)*100)/100,sum=a=>r2(a.reduce((x,y)=>x+y,0));
  const ids=[...new Set([...Object.keys(WI_WRITTEN.reps),...Object.keys(wiLive.add)])];
  const written=sum(ids.filter(x=>id===null||x===id).map(x=>(WI_WRITTEN.reps[x]||0)+(wiLive.add[x]||0)));
  const shipped=sum(D.monthly.filter(r=>r.month===m&&(id===null||r.rep_id===id)).map(r=>r.net_sales||0));
  let day=WI_WRITTEN.day;for(let s=WI_WRITTEN.through;s<wiLive.through;){s=wiStep(s,1);if(s<=wiLive.through)day++;}
  return {written,shipped,float:r2(written-shipped),day,days:WI_WRITTEN.days,pace:r2(written/day*WI_WRITTEN.days),
    writtenThrough:wiShort(wiLive.through),shippedThrough:(/([A-Z][a-z]+ \d+), \d{4}/.exec(D.generated||'')||[])[1]||''};
}
// Shipped against the goal for one rep, or the office when id is null. null = no goal set, or it is not this period's.
function wiGoal(D,id){
  if(!WI_WRITTEN.goal_months.includes(Math.max(...D.months)))return null;
  const r2=n=>Math.round((n+Number.EPSILON)*100)/100,all={...WI_WRITTEN.goals,...wiLive.goals};
  const goal=id===null?Object.values(all).reduce((a,b)=>a+b,0):all[id]||0;if(!goal)return null;
  const shipped=r2(D.monthly.filter(r=>WI_WRITTEN.goal_months.includes(r.month)&&(id===null||r.rep_id===id)).reduce((a,r)=>a+(r.net_sales||0),0));
  return {label:WI_WRITTEN.goal_label,goal,shipped,left:r2(goal-shipped),pct:Math.round(shipped/goal*100)};
}
function wiGoalNote(g){return wiMoney(g.shipped)+' shipped ('+g.pct+'%) · '+(g.left>0?wiMoney(g.left)+' to go':'GOAL HIT 🎉');}
function wiShort(s){return wiDay(s).toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'});}
const wiMoney=n=>(n<=-0.005?'-$':'$')+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
function wiFloatNote(n){return n.float<0?'More shipped than written: earlier orders went out':'Written minus shipped';}
// The three boxes.
function wiCards(n){
  const box=(k,l,v,c,s)=>`<div data-wi="${k}" style="${k==='float'?'grid-column:1/-1;':''}background:#1a2535;border-radius:8px;padding:12px;text-align:center"><div style="color:#c3cad6;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px">${l}</div><div class="wi-v" style="color:${c};font-size:22px;font-weight:900">${wiMoney(v)}</div><div style="color:#8892a4;font-size:11px;margin-top:3px">${s}</div></div>`;
  return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">${box('written','Written',n.written,'#f5a623','Through '+n.writtenThrough)}${box('shipped','Shipped',n.shipped,'#4caf7d','Through '+n.shippedThrough+', after returns')}${box('float','Float',n.float,n.float<0?'#e05555':'#4a9eff',wiFloatNote(n))}</div>`;
}
