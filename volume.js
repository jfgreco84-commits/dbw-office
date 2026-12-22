// Sales & Commission by Year: one section, used by rep.html (one rep) and index.html (every rep).
// 2026 is read from the page's own data. 2016 to 2025 net sales come from the office database after the code is entered (spiff-pay.js).
(function(){
const ENDS=['2026-01-30','2026-02-27','2026-04-03','2026-05-01','2026-06-05','2026-07-03','2026-07-31','2026-09-04','2026-10-02','2026-11-06','2026-12-04','2026-12-31'];
const MON=['January','February','March','April','May','June','July','August','September','October','November','December'],LIVE=2026;
// the fiscal month a payday falls in, 1 to 12
window.payMonth=p=>{const [m,d,y]=String(p).split('-'),iso=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'),i=ENDS.findIndex(e=>iso<=e);return i<0?12:i+1;};
const css=`.vc{background:#121826;border:1px solid #2a3040;border-radius:12px;padding:14px}
.vc-years{display:flex;gap:8px;overflow-x:auto;padding-bottom:10px;-webkit-overflow-scrolling:touch}
.vc-years button,.vc select,.jump a{font:inherit;font-size:16px;font-weight:800;min-height:44px;border-radius:10px;cursor:pointer}
.vc-years button{flex:0 0 auto;padding:0 16px;background:#1e2636;color:#c8d0de;border:1px solid #34405a}
.vc-years button[aria-pressed=true]{background:#f5a623;color:#0f1117;border-color:#f5a623}
.vc select{width:100%;padding:0 12px;margin-bottom:12px;background:#1e2636;color:#fff;border:1px solid #34405a}
.vc-top{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:4px 0 12px}
.vc-top div{background:#1a2535;border-radius:10px;padding:12px 8px;text-align:center;color:#aab4c6;font-size:13px}
.vc-top b{display:block;color:#fff;font-size:21px;margin-top:4px}.vc-top div+div b{color:#4caf7d}
.vc-life{background:#1c2416;border:2px solid #f5a623;border-radius:10px;padding:12px 8px;text-align:center;margin-bottom:12px}.vc-life span{display:block;color:#c8d0de;font-size:13px;line-height:1.5}.vc-life b{display:block;color:#f5a623;font-size:32px;margin:2px 0}
.vc table{width:100%;border-collapse:collapse}.vc th,.vc td{padding:11px 8px;text-align:right;white-space:nowrap;font-size:15px;border-bottom:1px solid #232b3b;background:none}
.vc th{font-size:13px;color:#f5a623;text-transform:none;letter-spacing:0}.vc th:first-child,.vc td:first-child{text-align:left;color:#fff;font-weight:700}
.vc td.c{color:#4caf7d;font-weight:700}.vc td.n{color:#e05555}.vc td.x{color:#8f9bb0}
.vc tr.go{cursor:pointer}.vc tr.go td:first-child{color:#6db3ff}.vc tr.tot td{font-weight:900;border-top:2px solid #f5a623;border-bottom:0}
.vc p{font-size:13px;color:#8f9bb0;margin-top:10px;line-height:1.5}.vc td button{font:inherit;color:inherit;background:none;border:0;padding:0;text-align:left;cursor:pointer}
.jump{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin:0 0 20px}.jump a{display:flex;align-items:center;justify-content:center;text-align:center;padding:6px 10px;background:#1e2636;border:1px solid #34405a;color:#e0e6f0;text-decoration:none;font-size:14px}
.jump a:first-child{grid-column:1/-1;background:#f5a623;border-color:#f5a623;color:#0f1117;font-size:17px;min-height:52px}.jump a[hidden]{display:none}
@media(min-width:700px){.jump{grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}}
@media(max-width:430px){.vc{padding:12px 8px}.vc th,.vc td{padding:11px 4px;font-size:13px}.vc.five td,.vc.five th{font-size:12px;padding:11px 3px}.vc-top b{font-size:18px}}
.vc,.vc *{box-sizing:border-box}[id]{scroll-margin-top:12px}@media(prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}`;
document.head.insertAdjacentHTML('beforeend','<style>'+css+'</style>');
const money=(n,live)=>n==null?'—':(n<=-.005?'-$':'$')+Math.abs(n).toLocaleString('en-US',live?{minimumFractionDigits:2,maximumFractionDigits:2}:{maximumFractionDigits:0});
const sum=a=>a.reduce((x,y)=>x+(y||0),0);
window.salesByYear=function(el,D,repId){
  if(!el)return {spiffs(){}};
  const H=window.WI_HISTORY||{office:{},reps:{}},all=!repId; let rep=repId||'',year=LIVE,spiff=null;
  const name=id=>(D.roster[id]||{}).name||String(id).toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
  const liveNet=(id,m)=>sum(D.monthly.filter(r=>r.month===m&&(!id||r.rep_id===id)).map(r=>r.net_sales));
  const liveComm=(id,m)=>sum(D.payroll.filter(p=>payMonth(p.payday)===m&&(!id||p.rep_id===id)).map(p=>p.grand_total));
  const net=(id,y)=>y===LIVE?D.months.map(m=>liveNet(id,m)):(id?(H.reps[id]||{})[y]:H.office[y])||[];
  const comm=(id,y)=>y===LIVE?D.months.map(m=>liveComm(id,m)):null;
  const years=()=>[LIVE,...Object.keys(rep?H.reps[rep]||{}:H.office).map(Number).sort((a,b)=>b-a)].filter(y=>y!==LIVE||!rep||D.monthly.some(r=>r.rep_id===rep)||D.payroll.some(p=>p.rep_id===rep));
  // lifetime = every closed year on file plus this year so far, so it moves with each daily load
  const yearsOf=id=>[LIVE,...Object.keys(id?H.reps[id]||{}:H.office).map(Number)], life=id=>sum(yearsOf(id).map(y=>sum(net(id,y))));
  const first=id=>Math.min(...yearsOf(id).filter(y=>net(id,y).some(v=>v)),LIVE);
  const cell=(n,live,c)=>`<td class="${n==null?'x':n<-.004?'n':c||''}">${money(n,live)}</td>`;
  function draw(){
    const ys=years(); if(year!=='all'&&!ys.includes(year))year=ys[0];
    const live=year===LIVE; let head,rows,tn,tc,note='';
    if(year==='all'){
      const list=ys.map(y=>[y,sum(net(rep,y)),comm(rep,y)?sum(comm(rep,y)):null]);
      tn=sum(list.map(r=>r[1]));tc=null;
      head='<th>Year</th><th>Net sales</th><th>Running total</th><th>Commission</th>';let run=tn;
      rows=list.map(r=>`<tr class="go" data-y="${r[0]}"><td><button>${r[0]}${r[0]===LIVE?' so far':''}</button></td>${cell(r[1])}${cell((run-=r[1],run+r[1]))}${cell(r[2],false,'c')}</tr>`).join('');
      if(!rep)rows+=`<tr><th style="padding-top:22px">Rep, lifetime</th><th></th><th></th><th></th></tr>`+[...new Set([...D.monthly.map(r=>r.rep_id),...Object.keys(H.reps)])].filter(id=>id!=='TERM').map(id=>[id,life(id)]).sort((a,b)=>b[1]-a[1]).map(r=>`<tr class="go" data-r="${r[0]}"><td><button>${name(r[0])}</button></td><td class="x">since ${first(r[0])}</td>${cell(r[1])}<td></td></tr>`).join('');
      note='Tap a year to see its months. ';
    }else{
      const n=net(rep,year),c=comm(rep,year);tn=sum(n);tc=c?sum(c):null;
      if(!rep&&all){
        const ids=live?[...new Set([...D.monthly.map(r=>r.rep_id),...D.payroll.map(p=>p.rep_id)])]:Object.keys(H.reps).filter(id=>H.reps[id][year]);
        const list=ids.map(id=>[id,sum(net(id,year)),c?sum(comm(id,year)):null]).sort((a,b)=>b[1]-a[1]);
        const gap=Math.round((tn-sum(list.map(r=>r[1])))*100)/100;
        head='<th>Rep</th><th>Net sales</th><th>Commission</th>';
        rows=list.map(r=>`<tr class="go" data-r="${r[0]}"><td><button>${name(r[0])}</button></td>${cell(r[1],live)}${cell(r[2],live,'c')}</tr>`).join('')+(Math.abs(gap)>1?`<tr><td>New hires & retired</td>${cell(gap,live)}<td class="x">—</td></tr>`:'')+`<tr class="tot"><td>Office</td>${cell(tn,live)}${cell(tc,live,'c')}</tr>`;
        note='Tap a rep to see their months. ';
      }else{
        const five=live&&spiff,sp=m=>(spiff[m]||[0])[0];
        head='<th>Month</th><th>Net sales</th><th>Commission</th>'+(five?'<th>Spiffs</th>':'');
        rows=n.map((v,i)=>`<tr><td>${innerWidth<430?MON[i].slice(0,3):MON[i]}</td>${cell(v,live)}${cell(c?c[i]:null,live,'c')}${five?cell(sp(i+1),live,'c'):''}</tr>`).join('')+`<tr class="tot"><td>Year</td>${cell(tn,live)}${cell(tc,live,'c')}${five?cell(sum(D.months.map(sp)),live,'c'):''}</tr>`;
      }
      note+=live?'Commission is listed by payday, so it runs about two weeks behind sales.':'';
    }
    if(!live)note+='Commission is on file from January 2026 on.';
    const reps=[...new Set([...D.ranked,...D.monthly.map(r=>r.rep_id),...Object.keys(H.reps)])].filter(id=>id!=='TERM');
    const opts=reps.map(id=>`<option value="${id}"${id===rep?' selected':''}>${name(id)}</option>`).join('');
    const pos=(el.querySelector('.vc-years')||{}).scrollLeft||0;
    el.innerHTML=`<div class="vc${(live&&spiff&&rep)||year==='all'?' five':''}">${all?`<select aria-label="Pick a rep"><option value="">All reps</option>${opts}</select>`:''}
      <div class="vc-years">${[...ys,...(ys.length>1?['all']:[])].map(y=>`<button data-y="${y}" aria-pressed="${y===year}">${y==='all'?'All years':y}</button>`).join('')}</div>
      <div class="vc-life"><span>${rep?name(rep):'Office'} lifetime sales</span><b>${money(life(rep))}</b><span>on file since ${first(rep)}, counting this year so far</span><span>${money(sum(comm(rep,LIVE)))} commission since Jan 2026</span></div>
      ${year==='all'?'':`<div class="vc-top"><div>${year} net sales<b>${money(tn,live)}</b></div><div>${year} commission<b>${tc==null?'Not on file':money(tc,true)}</b></div></div>`}
      <div style="overflow-x:auto"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div><p>${note}</p></div>`;
    el.querySelector('.vc-years').scrollLeft=pos;
  }
  el.addEventListener('click',e=>{const t=e.target.closest('[data-y],[data-r]');if(!t)return;
    if(t.dataset.r)rep=t.dataset.r;else year=t.dataset.y==='all'?'all':+t.dataset.y;draw();});
  el.addEventListener('change',e=>{if(e.target.matches('select')){rep=e.target.value;draw();}});
  draw();
  return {spiffs(s){spiff=s;draw();}};
};
})();
