/* Codes for the rep pages and the GSM page. Spiff pay and past years' sales are never in this repo or on this site: they
   come from the office database, which gives out one rep's numbers for that rep's code (GSM code: every rep). A right code
   gets this phone its own saved key, so the code is typed once. 10 wrong codes in a day locks new sign-ins for that rep.
   Nothing shows until the page is unlocked. That keeps people out of the page, but this year's sales and commission data
   is still in rep.html and index.html, which are public files. */
(function(){
const URL_='https://ylotwhvkrlobrpdmngul.supabase.co/rest/v1/rpc/',KEY='sb_publishable_WeQ8Xw3xKkTr1KqRyRt_Iw_IT1_qph4';
const call=(fn,body)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);
  return fetch(URL_+fn,{method:'POST',signal:c.signal,headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)}).then(r=>{if(!r.ok)throw new Error('http '+r.status);return r.json();}).finally(()=>clearTimeout(t));};
const k=who=>'dbw_code_'+who;
const store={get(w){try{return localStorage.getItem(k(w));}catch(e){return null;}},set(w,v){try{localStorage.setItem(k(w),v);}catch(e){}},del(w){try{localStorage.removeItem(k(w));}catch(e){}}};
const S='background:#0f1825;border:2px solid #4caf7d66;border-radius:10px;padding:22px 18px;text-align:center;max-width:420px;margin:0 auto';
const BTN='display:block;margin:12px auto 0;min-width:150px;padding:12px 18px;font-size:16px;font-weight:800;border:0;border-radius:8px;background:#4caf7d;color:#06120b;cursor:pointer';
const mine=(who,rep,d)=>who==='GSM'&&rep!=='GSM'?{year:d.year,through:d.through,months:(d.reps||{})[rep]||{},history:{office:{},reps:{[rep]:((d.history||{}).reps||{})[rep]||{}}}}:d;
/* Ask for a code. On a rep page the 6-digit GSM code works too. */
function ask(rep,box,title,btn,done,msg){
  const n=rep==='GSM'?6:4;
  box.innerHTML=`<form style="${S}"><div style="font-size:18px;font-weight:800;color:#fff">🔒 ${title}</div>
    <div style="color:#aab4c6;font-size:14px;margin:6px 0 12px">Enter your ${n}-digit code. You only do this once on this phone.</div>
    <input name="code" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" aria-label="Your code" style="width:170px;font-size:26px;letter-spacing:6px;text-align:center;padding:10px;border-radius:8px;border:1px solid #4caf7d;background:#141820;color:#fff">
    <button style="${BTN}">${btn}</button>
    <div role="status" style="color:#e0b84c;font-size:14px;min-height:20px;margin-top:10px"></div></form>`;
  const f=box.firstChild,i=f.elements.code,b=f.querySelector('button'),m=f.querySelector('[role=status]');m.textContent=msg||'';
  f.onsubmit=async e=>{e.preventDefault();const c=i.value.replace(/\D/g,'');if(c.length!==n&&c.length!==6){m.textContent='The code is '+n+' digits.';return;}
    const who=c.length===6?'GSM':rep;b.disabled=true;m.textContent='Checking...';
    try{const r=await call('spiff_unlock',{p_rep:who,p_code:c});
      if(r.ok){store.set(who,r.key);box.innerHTML='';done(mine(who,rep,r.data));return;}
      i.value='';m.textContent=r.why==='locked'?'Too many wrong codes. Try again tomorrow or ask Froggy.':'That code is not right. Try again.';
    }catch(x){m.textContent='Could not connect. Check your signal and try again.';}
    b.disabled=false;};
}
/* Use a key already saved on this phone: the rep's own, then the GSM's. Resolves to the numbers, null when there is no good key. Rejects when offline. */
async function saved(rep){
  for(const who of rep==='GSM'?['GSM']:[rep,'GSM']){const key=store.get(who);if(!key)continue;
    const r=await call('spiff_read',{p_rep:who,p_key:key});if(r.ok)return mine(who,rep,r.data);store.del(who);}
  return null;
}
const hasKey=rep=>!!(store.get(rep)||store.get('GSM'));
/* Offline with a saved key: say so and let them try the spiffs again. */
function retry(box,go,what){box.innerHTML=`<div style="${S};color:#e0b84c">${what||'Could not load your spiffs right now.'}<br><button style="${BTN}">Try again</button></div>`;box.querySelector('button').onclick=go;}
/* open() draws the page and returns the function that adds the spiff numbers. Past years are needed to draw (the lifetime
   total uses them), so a copy stays on this phone for when the database can't be reached; with no copy, nothing opens. */
window.repLock=function(rep,name,open){
  const box=document.getElementById('lock'),hk='dbw_past_'+rep,past=()=>{try{return JSON.parse(localStorage.getItem(hk));}catch(e){return null;}},
    start=d=>{const h=d?d.history:past();window.WI_HISTORY=h;if(d)try{localStorage.setItem(hk,JSON.stringify(h));}catch(e){}
    document.body.classList.remove('locked');const add=open();if(d)add(d);return add;};
  const askNow=()=>ask(rep,box,rep==='GSM'?name:name+"'s page",'Open my page',start);
  if(!hasKey(rep))return askNow();
  box.innerHTML='<div style="color:#aab4c6;text-align:center;padding:40px">Opening your page...</div>';
  saved(rep).then(d=>{box.innerHTML='';d?start(d):askNow();}).catch(()=>{if(!past())return retry(box,()=>repLock(rep,name,open),'Could not open your page right now.');box.innerHTML='';const add=start(null),sb=document.getElementById('spiff-box');
    const go=()=>{sb.innerHTML=`<div style="${S};color:#aab4c6">Loading spiffs...</div>`;saved(rep).then(d=>{if(d){sb.innerHTML='';add(d);}else location.reload();}).catch(()=>retry(sb,go));};retry(sb,go);});
};
})();
