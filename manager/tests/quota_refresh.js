// No credentials, message contents, or model calls. One coordinator per environment.
function quotaInfo(p){
 const d=p.usageLimits;
 if(!p.enabled||!p.installed||!p.instanceId||!["codex","antigravity"].includes(p.driver)||
    p.auth?.status==="unauthenticated"||d?.needsUsageAccess||d?.unavailable?.reason==="unsupported"||
    (p.driver==="antigravity"&&["agent-platform","gemini-api-key"].includes(p.auth?.type)))return null;
 const windows=(d?.windows||[]).filter(w=>["session","weekly"].includes(w.kind)&&Number.isFinite(w.usedPercent)&&w.usedPercent>=0&&w.usedPercent<=100&&
  (p.driver==="codex"?w.id!=="individual":!/^3p-/i.test(w.id||"")&&(/^gemini-/i.test(w.id||"")||/^(gemini\b|session$|weekly$)/i.test(w.label?.trim()||""))));
 return {id:p.instanceId,driver:p.driver,stamp:Date.parse(d?.checkedAt)||0,valid:!d?.unavailable&&windows.length>0,
  failed:!!d?.unavailable,resets:windows.map(w=>[w.kind,Date.parse(w.resetsAt)]).filter(x=>Number.isFinite(x[1]))};
}
function quotaRunChanges(state,runs){
 const result=new Set(),first=!state.size;
 for(const r of runs||[]){
  if(!r?.id||r.remoteChild)continue;
  const prior=state.get(r.id);
  if(!first&&prior&&prior!==r.status&&r.startedAt!=null&&r.providerInstanceId&&
   ["completed","failed","cancelled","interrupted"].includes(r.status)&&
   ["running","starting","preparing","waiting","queued","pending"].includes(prior))result.add(r.providerInstanceId);
  state.set(r.id,r.status);
 }
 while(state.size>512)state.delete(state.keys().next().value);
 return result;
}
function createQuotaSync({now=Date.now,visible,request,notify=()=>{}}){
 const entries=new Map(),budget=[],limitedUntil=new Map();
 let opts={},batch=null,flash="",until=0,gap=0,settle=0,manualAfter=0;
 const pending=()=>[...entries.values()].filter(x=>x.flight||x.manual);
 function tell(text){flash=text;until=now()+4500}
 function finish(s,ok,delay=0){
  const f=s.flight;
  s.flight=null;s.manual=false;
  if(f)f.cancelled=true;
  f?.release?.();
  if(ok){s.failures=0;s.retry=0;s.error=""}
  else{
   s.retry=now()+Math.max(delay,[60000,180000,600000,900000][Math.min(s.failures++,3)]);
   if(delay>0&&Number.isFinite(delay))limitedUntil.set(s.id,s.retry);
   s.error=delay?"稍后重试":"暂未收到新数据";
  }
  if(batch?.left.delete(s.id)){
   if(ok)batch.ok++;
   if(!batch.left.size){
    tell(batch.ok===batch.total?"已更新 "+batch.ok+" 个账号":"已更新 "+batch.ok+" 个 · "+(batch.total-batch.ok)+" 个待同步");
    batch=null;
   }
  }
 }
 function discard(s){
  if(s.flight||s.manual)finish(s,false);
  entries.delete(s.id);
 }
 function update(list,options){
  if(opts.active!==options.active||!opts.online)settle=now()+500;
  opts={active:options.active,open:options.open,online:options.online};
  const seen=new Set();
  if(opts.online)for(const p of list){
   const info=quotaInfo(p);if(!info)continue;
   const {id,stamp,valid}=info;seen.add(id);
   let s=entries.get(id);
   if(s&&s.driver!==info.driver){discard(s);s=null}
   if(!s){
    s={id,driver:info.driver,stamp:0,last:0,retry:0,failures:0,reset:new Map(),end:0,error:""};
    entries.set(id,s);
   }
   if(stamp<s.stamp&&stamp!==0)continue;
   if(valid&&stamp&&stamp===s.stamp&&!s.good)s.good=stamp;
   if(stamp>s.stamp){
    s.stamp=stamp;
    if(valid){s.good=stamp;s.end=0;s.retry=0;s.failures=0;s.error=""}
    if(s.flight&&stamp>s.flight.baseline&&(valid||info.failed))finish(s,valid);
    else if(s.manual&&!s.flight&&valid)finish(s,true);
   }
   if(!valid&&!stamp&&s.stamp){
    // A missing timestamp is not a new identity. Keep the old high-water
    // mark and cooldown even if a probe replaces the entire limits object.
    if(s.flight||s.manual)finish(s,false);
   }
   if(valid&&stamp)s.snapshot={checkedAt:p.usageLimits.checkedAt,windows:p.usageLimits.windows.map(w=>({...w}))};
   else s.snapshot=null;
   s.valid=valid;
   const resets=new Map();
   for(const [kind,at] of info.resets){
    const k=kind+":"+at;resets.set(k,s.reset.get(k)||{at,next:at+3000,n:0});
   }
   s.reset=resets;
  }
  for(const s of entries.values())if(!seen.has(s.id))discard(s);
  if(!opts.online){batch=null;flash="";until=0}
  pump();
 }
 function reason(s,t){
  if(s.flight||t<s.retry||t<limitedUntil.get(s.id))return 9;
  if(s.manual)return 0;
  if(t<settle||t-s.last<30000)return 9;
  if(s.end&&t>=s.end||[...s.reset.values()].some(r=>t>=r.next))return 1;
  if(s.end)return 9;
  if([...s.reset.values()].some(r=>r.n>0&&r.n<3))return 9;
  const active=s.id===opts.active;
  if(!s.valid||!s.good||t-s.good>=(active?60000:opts.open?180000:360000))return active?2:3;
  return 9;
 }
 function pump(){
  const t=now();
  for(const [id,until] of limitedUntil)if(t>=until)limitedUntil.delete(id);
  for(const s of entries.values())if(s.flight&&t>=s.flight.deadline)finish(s,false);
  if(!visible()){
   if(batch&&t>=batch.expires)for(const s of entries.values())if(s.manual&&!s.flight)finish(s,false);
   return;
  }
  if(!opts.online||t<gap||pending().filter(x=>x.flight).length>=2)return;
  while(budget.length&&budget[0]<=t-60000)budget.shift();
  let s,rank=9;
  for(const item of entries.values()){
   const r=reason(item,t);
   if(r<rank||r===rank&&s&&((item.id===opts.active&&rank===0)||(rank>0&&item.last<s.last))){s=item;rank=r}
  }
  if(!s||rank>0&&budget.length>=6)return;
  gap=t+500;
  if(rank)budget.push(t);
  s.last=t;s.end=0;
  for(const r of s.reset.values())if(t>=r.next){
   r.n++;r.next=r.n===1?t+30000:r.n===2?t+90000:Infinity;
  }
  const f=s.flight={baseline:s.stamp,deadline:t+35000,ack:false};
  const cb=(ok,delay=0)=>{
   if(s.flight!==f)return;
   if(!ok)finish(s,false,delay);
   else {f.ack=true;f.deadline=Math.min(f.deadline,now()+15000)}
   notify();
  };
  try{request(s.id,cb,f,rank===0)}catch{cb(false)}
  notify();
 }
 function manual(){
  if(!opts.online||batch||!visible()||now()<manualAfter)return;
  const targets=[...entries.values()].filter(s=>now()>=Math.max(s.retry,limitedUntil.get(s.id)||0)&&(!s.last||now()-s.last>=8000||s.flight));
  if(!targets.length){tell("暂无可刷新账号 · 请稍后重试");notify();return}
  batch={expires:now()+35000,total:targets.length,ok:0,left:new Set(targets.map(s=>s.id))};
  for(const s of targets)s.manual=true;
  manualAfter=now()+8000;pump();notify();
 }
 function status(){
  const jobs=pending(),busy=jobs.length>0;
  const message=batch?"正在刷新额度 · "+(batch.total-batch.left.size)+"/"+batch.total:
   now()<until?flash:busy?(jobs.some(s=>s.flight?.ack)?"正在同步":"正在刷新"):"";
  return {busy,message,count:entries.size,manualBusy:!!batch,errors:new Map([...entries].filter(([,s])=>s.error).map(([id,s])=>[id,s.error]))};
 }
 // Render a regressed valid snapshot using the last confirmed quota only, never reuse auth fields.
 function display(list){
  return list.map(p=>{
   if(p.auth?.status==="unauthenticated"&&["codex","antigravity"].includes(p.driver))
    return {...p,usageLimits:{needsUsageAccess:true,windows:[]}};
   const s=entries.get(p.instanceId),info=quotaInfo(p);
   if(info?.valid&&info.stamp>0&&s?.snapshot&&s.driver===info.driver&&info.stamp<s.stamp){
    return {...p,usageLimits:s.snapshot};
   }
   return p;
  });
 }
 return {update,pump,manual,status,display,ended(id){const s=entries.get(id);if(s)s.end=now()+5000},
  dispose(){for(const s of entries.values())discard(s);opts={}}};
}

const t3QuotaHubs=new Map();
function useT3QuotaRuns(env,thread,runs,children){
 const seen=Q.useRef(null);
 Q.useEffect(()=>{
  if(!env||!thread||!Array.isArray(runs))return;
  if(seen.current?.thread!==thread||seen.current.env!==env)seen.current={env,thread,map:new Map(),children:new Map()};
  const done=quotaRunChanges(seen.current.map,runs.slice(-512));
  if(Array.isArray(children))for(const id of quotaRunChanges(seen.current.children,children.slice(-512)))done.add(id);
  for(const id of done)t3QuotaHubs.get(env)?.sync.ended(id);
 },[env,thread,runs,children]);
}
function quotaAge(at,now){
 if(!Number.isFinite(at))return "待同步";
 const sec=Math.max(0,Math.floor((now-at)/1000));
 return sec<15?"刚刚更新":sec<60?sec+" 秒前更新":sec<3600?Math.floor(sec/60)+" 分钟前更新":Math.floor(sec/3600)+" 小时前更新";
}
function makeQuotaHub(env){
 const views=new Map();
 let view,timer,bus,garbage;
 const visible=()=>!!view&&document.visibilityState==="visible"&&document.hasFocus()&&navigator.onLine!==false;
 const changed=()=>{for(const v of views.values())v.update(Date.now())};
 const peerTimes=new Map();
 try{
  bus=new BroadcastChannel("t3.quota.v29");
  bus.onmessage=({data})=>{
   if(data?.env===env&&typeof data.id==="string"&&Number.isFinite(data.at))peerTimes.set(data.id,data.at);
  };
 }catch{}
 function request(id,cb,f,manual){
  const send=async()=>{
   if(f.cancelled||!visible()||!view)return cb(false);
   const t=Date.now();
   if(t-(peerTimes.get(id)||0)<(manual?8000:30000))return cb(true);
   try{
    bus?.postMessage({env,id,at:t});
    const result=await view.refresh({environmentId:env,input:{instanceId:id,limitsOnly:true,fresh:true}});
    cb(result?._tag!=="Failure",Number(result?.retryAfterMs)||0);
   }catch(err){cb(false,Number(err?.retryAfterMs)||0)}
  };
  if(!navigator.locks?.request)return void send();
  navigator.locks.request("t3.quota.v29:"+JSON.stringify([env,id]),{ifAvailable:true},lock=>{
   if(f.cancelled)return;
   if(!lock)return cb(true);
   return new Promise(resolve=>{f.release=resolve;void send()});
  }).catch(()=>cb(false));
 }
 const sync=createQuotaSync({request,visible,notify:changed});
 let lastMessage="";
 function pulse(){
  clearTimeout(timer);
  if(!view)return;

  sync.pump();
  const next=sync.status();
  if(lastMessage!==next.message){lastMessage=next.message;changed()}
  if(visible())timer=setTimeout(pulse,500);
  else if(next.busy)timer=setTimeout(pulse,2000);
 }
 function wake(){pulse();changed()}
 const events=[[window,"focus"],[window,"online"],[window,"blur"],[window,"offline"],[document,"visibilitychange"]];
 function attach(key){
  clearTimeout(garbage);
  if(!views.size)for(const [target,event] of events)target.addEventListener(event,wake);
  return ()=>{
   views.delete(key);view=Array.from(views.values()).at(-1);
   if(view){sync.update(view.providers,view);return}
   clearTimeout(timer);
   for(const [target,event] of events)target.removeEventListener(event,wake);
   garbage=setTimeout(()=>{sync.dispose();bus?.close();t3QuotaHubs.delete(env)},36000);
  };
 }
 return {sync,attach,set(key,v){
  view=v;views.set(key,v);sync.update(v.providers,v);pulse();
 }};
}
function useQuotaSync(env,providers,online,active,open,refresh,update){
 const key=Q.useRef({});
 const [,redraw]=Q.useState(0);
 Q.useEffect(()=>{
  if(!env||!refresh)return;
  const hub=t3QuotaHubs.get(env)||makeQuotaHub(env);
  t3QuotaHubs.set(env,hub);
  const detach=hub.attach(key.current);
  redraw(x=>x+1);
  return detach;
 },[env,!!refresh]);
 Q.useEffect(()=>{
  if(!refresh)return;
  const hub=t3QuotaHubs.get(env);
  if(!hub)return;
  hub.set(key.current,{providers:providers||[],online,active,open,refresh,update});
  redraw(x=>x+1);
 },[env,providers,online,active,open,refresh,update]);
 const sync=refresh&&t3QuotaHubs.get(env)?.sync;
 return {...sync?.status(),display:online&&sync?.display,manual:()=>sync?.manual()};
}
