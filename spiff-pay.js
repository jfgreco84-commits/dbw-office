/* Spiff pay for the rep pages and the GSM page. The numbers are never in this repo or on this site: they come from
   the office database, which gives out one rep's pay for that rep's code (GSM: every rep). A right code gets this
   phone its own saved key, so the code is typed once. 10 wrong codes in a day locks new sign-ins for that rep. */
(function(){
const URL_='https://ylotwhvkrlobrpdmngul.supabase.co/rest/v1/rpc/',KEY='sb_publishable_WeQ8Xw3xKkTr1KqRyRt_Iw_IT1_qph4';
const call=(fn,body)=>fetch(URL_+fn,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)}).then(r=>{if(!r.ok)throw new Error('http '+r.status);return r.json();});
const store={get(k){try{return localStorage.getItem(k);}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,v);}catch(e){}},del(k){try{localStorage.removeItem(k);}catch(e){}}};
/* who: rep id or 'GSM'. box: where the code box goes. show(data): draws the numbers. */
window.spiffPay=function(who,box,show){
  const k='dbw_spiff_'+who,n=who==='GSM'?6:4;
  const S='background:#0f1825;border:2px solid #4caf7d66;border-radius:10px;padding:18px;text-align:center';
  function ask(msg){
    box.innerHTML=`<form style="${S}"><div style="font-size:17px;font-weight:800;color:#fff">🔒 Enter your ${n}-digit spiff code</div>
      <div style="color:#aab4c6;font-size:13px;margin:6px 0 12px">You only do this once on this phone.</div>
      <input name="code" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="${n}" autocomplete="off" aria-label="Spiff code" style="width:150px;font-size:26px;letter-spacing:6px;text-align:center;padding:10px;border-radius:8px;border:1px solid #4caf7d;background:#141820;color:#fff">
      <button style="display:block;margin:12px auto 0;min-width:150px;padding:12px 18px;font-size:16px;font-weight:800;border:0;border-radius:8px;background:#4caf7d;color:#06120b;cursor:pointer">Show my spiffs</button>
      <div role="status" style="color:#e0b84c;font-size:14px;min-height:20px;margin-top:10px"></div></form>`;
    const f=box.firstChild,i=f.code,b=f.querySelector('button'),m=f.querySelector('[role=status]');m.textContent=msg||'';
    f.onsubmit=async e=>{e.preventDefault();const c=i.value.replace(/\D/g,'');if(c.length!==n){m.textContent='The code is '+n+' digits.';return;}
      b.disabled=true;m.textContent='Checking...';
      try{const r=await call('spiff_unlock',{p_rep:who,p_code:c});
        if(r.ok){store.set(k,r.key);box.innerHTML='';show(r.data);return;}
        i.value='';m.textContent=r.why==='locked'?'Too many wrong codes. Try again tomorrow or ask Froggy.':'That code is not right. Try again.';
      }catch(x){m.textContent='Could not connect. Check your signal and try again.';}
      b.disabled=false;};
  }
  function load(){
    const key=store.get(k);if(!key)return ask();
    box.innerHTML=`<div style="${S};color:#aab4c6">Loading your spiffs...</div>`;
    call('spiff_read',{p_rep:who,p_key:key}).then(r=>{if(r.ok){box.innerHTML='';show(r.data);}else{store.del(k);ask();}})
      .catch(()=>{box.innerHTML=`<div style="${S};color:#e0b84c">Could not load your spiffs right now.<br><button style="margin-top:10px;padding:10px 18px;border:0;border-radius:8px;background:#4caf7d;font-weight:800;cursor:pointer">Try again</button></div>`;box.querySelector('button').onclick=load;});
  }
  load();
};
})();
