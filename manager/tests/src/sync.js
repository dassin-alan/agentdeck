let r11SyncQueue=Promise.resolve()
function r11Sync(c,notify){
 if(!c.sync||!c.project||!c.env)return
 const capture=()=>{
  const prior=JSON.parse(c.currentPolicy()||'{"projects":{},"pins":[]}')
  const projects=Object.assign(Object.create(null),prior.projects)
  const cfg=JSON.parse(localStorage.getItem("t3.r8.project."+JSON.stringify([c.env,c.project]))||"null")
  if(cfg?.enabled&&cfg.allowed?.length)projects[c.project]={enabled:true,allowed:cfg.allowed,scope:cfg.scope,grants:cfg.grants}
  else delete projects[c.project]
  const pins=new Set(prior.pins)
  if(c.thread&&c.key){
   const lock=localStorage.getItem("t3.r8.pin."+JSON.stringify([c.env,c.key]))==="true"
   if(lock||r8Seen.get(c.key)==="manual")pins.add(c.thread)
   else pins.delete(c.thread)
  }
  return Object.keys(projects).length?JSON.stringify({...prior,projects,pins:[...pins].sort()}):""
 }
 const apply=async()=>{
  const next=capture()
  if((c.currentPolicy()||"")===next)return
  const res=await c.sync({environmentId:c.env,input:{patch:{r11Policy:next}}})
  if(res?._tag!=="Success")throw Error()
 }
 r11SyncQueue=r11SyncQueue.then(()=>navigator.locks?.request?navigator.locks.request("r111-policy-"+c.env,apply):apply()).catch(()=>notify("后台授权同步失败，请暂停 Auto 并核对权限"))
}
