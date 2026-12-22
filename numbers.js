// One set of math for rep.html and index.html, run every time a page opens.
// The daily sync loads sales, COGS and net sales; everything that can be worked out from those is worked out here,
// so a sync that skips returns or leaves an old total behind can't put a wrong number on a page.
// tools/rep_audit.py does the same steps (derive) before it checks the numbers. Change both together.
function tieOut(D){
  const r2=n=>Math.round((n+Number.EPSILON)*100)/100, KEYS=['sales','cogs','returns','collections','net_sales'];
  D.monthly.forEach(r=>{
    KEYS.forEach(k=>r[k]=r[k]||0);
    const gap=r2(r.sales-r.returns-r.collections-r.net_sales);
    if(Math.abs(gap)>.005&&r2(r.returns+gap)>=0)r.returns=r2(r.returns+gap);
    r.mu=r.cogs>0?r.sales/r.cogs:0;
  });
  [...new Set([...Object.keys(D.ytd),...D.monthly.map(r=>r.rep_id)])].forEach(id=>{
    const rows=D.monthly.filter(r=>r.rep_id===id),y=D.ytd[id]=D.ytd[id]||{};
    KEYS.forEach(k=>y[k]=r2(rows.reduce((a,r)=>a+r[k],0)));
    y.gross_profit=r2(y.sales-y.cogs);y.mu=y.cogs>0?y.sales/y.cogs:0;
  });
  D.comm_ytd={};D.payroll.forEach(p=>D.comm_ytd[p.rep_id]=r2((D.comm_ytd[p.rep_id]||0)+(p.grand_total||0)));
  D.ranked.sort((a,b)=>((D.ytd[b]||{}).net_sales||0)-((D.ytd[a]||{}).net_sales||0));
}
// A month is final only when its last day has passed AND the sales loaded run through that day, or a later month is in.
// end is the month's last day, YYYY-MM-DD. "Data through December 18, 2026" comes from D.generated.
function monthFinal(D,m,end){
  const day=s=>{const [y,mo,d]=s.split('-').map(Number);return new Date(y,mo-1,d);},today=new Date();today.setHours(0,0,0,0);
  if(today<=day(end))return false;
  if(Math.max(...D.months)>m)return true;
  const t=/([A-Z][a-z]+ \d{1,2}, \d{4})/.exec(D.generated||''),thru=t?new Date(t[1]):null;
  return !thru||isNaN(thru)||thru>=day(end);
}
