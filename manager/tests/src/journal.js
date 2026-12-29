let r111Db
function r111Journal(){
 if(r111Db)return r111Db
 const path=process.getBuiltinModule("node:path"),fs=process.getBuiltinModule("node:fs")
 const args=process.argv,idx=args.indexOf("--base-dir")
 const root=idx>=0?args[idx+1]:process.env.T3CODE_HOME||path.join(process.getBuiltinModule("node:os").homedir(),".t3")
 const folder=path.join(root,"userdata","r11-recovery")
 fs.mkdirSync(folder,{recursive:true})
 const db=new (process.getBuiltinModule("node:sqlite").DatabaseSync)(path.join(folder,"handoffs.sqlite"))
 db.exec("PRAGMA busy_timeout=1500; CREATE TABLE IF NOT EXISTS handoff(id TEXT PRIMARY KEY,phase TEXT,at INTEGER,target TEXT,workers TEXT); DELETE FROM handoff WHERE at < (unixepoch()-14*86400)*1000")
 return r111Db=db
}
function r111Mark(id,phase,target=null,workers=[],w,r){
 if(w&&r){
  const db=r111Journal()
  db.exec("CREATE TABLE IF NOT EXISTS r112_checkpoint(id TEXT PRIMARY KEY,at INTEGER,details TEXT);DELETE FROM r112_checkpoint WHERE at < (unixepoch()-14*86400)*1000")
  const details={thread:w.thread.id,project:w.thread.projectId,source:r.providerInstanceId,target,ordinal:r.ordinal,model:r.modelSelection.model,level:r.modelSelection.options?.find(x=>x.id==="reasoningEffort")?.value,checkpoint:r.checkpointId,
   items:w.turnItems.filter(x=>x.runId===id).map(x=>[x.id,x.type,x.status]),workers:workers.filter(x=>x.runId===id).map(x=>[x.id,x.childThreadId,x.status,x.completionDelivery?.state])}
  db.prepare("INSERT OR REPLACE INTO r112_checkpoint VALUES(?,?,?)").run(id,Date.now(),JSON.stringify(details))
 }
 const refs=workers.filter(x=>x.runId===id).map(x=>x.id)
 r111Journal().prepare("INSERT INTO handoff VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET phase=excluded.phase,at=excluded.at,target=coalesce(excluded.target,target),workers=CASE WHEN excluded.workers='[]' THEN workers ELSE excluded.workers END").run(id,phase,Date.now(),target,JSON.stringify(refs))
}
function r111Stop(id){
 r11Stops.add(id)
 if(r11Cut.has(id))r111Mark(id,"stopped")
}
function r111Hydrate(pending,sent){
 for(const row of r111Journal().prepare("SELECT * FROM handoff WHERE at>?").all(Date.now()-86400000)){
  if(row.phase==="rejected")continue
  r11Cut.set(row.id,row.at)
  if(row.phase==="cut")pending.set(row.id,{at:row.at,refs:JSON.parse(row.workers)})
  else if(row.phase==="stopped")r11Stops.add(row.id)
  else if(row.phase==="requested"||row.phase==="sent")sent.add(row.id)
 }
}
