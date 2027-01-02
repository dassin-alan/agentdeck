"""Produce one self-contained replay in a new output directory."""
import argparse
import json
from pathlib import Path
if __package__:
    from .ledger import replay
else:
    from ledger import replay


def render(data, cases=None):
    if __package__:
        from .matching import match, POLICIES
        from .ledger import Worker
    else:
        from matching import match, POLICIES
        from ledger import Worker
    pool = [Worker("A", ("read", "review")), Worker("B", ("read",))]
    tasks = [dict(id=k, skill=k) for k in ("read", "review")]
    policies = {k: match(tasks, pool, k) for k in POLICIES}
    return """<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AgentDeck | Execution ledger</title>
<style>
body{font:16px system-ui;background:#101927;color:#e3edf6;margin:5vw;max-width:900px}
h1{font-size:clamp(24px,4vw,42px)}small{letter-spacing:.1em;color:#65d5cc}
table{width:100%;border-collapse:collapse}td,th{text-align:left;border-bottom:1px solid #354257;padding:.75em .25em}
input{width:100%;accent-color:#65d5cc}output{color:#65d5cc;font-size:1.2em}li{margin:.4em 0}
select,button{padding:.7em 1em;background:#193145;color:#ebf9ff;border:1px solid #3c6773;border-radius:6px;max-width:100%}
#metrics{color:#7ee2c2;font-variant-numeric:tabular-nums}#graph{line-height:1.8}
#lanes div{height:.8em;background:#1d354a;margin:.6em 0}
#lanes i{display:block;background:#62dac5;height:100%}body{margin:4vw auto;padding:0 16px}
@media(max-width:520px){td,th{font-size:13px;padding:.38em;overflow-wrap:anywhere}h1{font-size:26px}}
</style><small>AGENTDECK / LOCAL SIMULATION</small><h1>Who still needs a receipt?</h1>
<div id="chooser"></div>
<p id="outcome"></p><p id="metrics"></p><p id="times"></p>
<h2>Dependencies</h2><p id="graph"></p><div id="blocked"></div>
<p id="chain"></p>
<label>Event <output></output><input type="range" min="1" step="1"></label>
<details><summary>Open a local events.json</summary>
<input id="load" type="file" accept="application/json,.json"><p id="notice" role="status"></p>
<p>Local preview only. An imported file cannot approve a task. Reload to restore the example.</p></details>
<table><thead><tr><th>Task</th><th>Worker</th><th>Attempt</th><th>Last event</th></tr></thead><tbody></tbody></table>
<h2>Execution by tick</h2><section id="lanes"></section><div id="policy"></div>
<h2>Event history</h2><ol></ol>
<script>
const cases=DATA, range=document.querySelector("input[type=range]");
let events,active;
function preview(record){
 if(!record||!Array.isArray(record.tasks)||!record.tasks.length||record.tasks.length>500||
    !Array.isArray(record.events)||!record.events.length||record.events.length>5000)throw Error("Invalid record size")
 const ids=new Set(), label=x=>typeof x==="string"&&x.length>0&&x.length<=160
 for(const t of record.tasks){
   if(!label(t.id)||ids.has(t.id)||!label(t.skill)||typeof t.deps!=="string")throw Error("Invalid task")
   ids.add(t.id)
 }
 const deps=new Map(record.tasks.map(t=>[t.id,JSON.parse(t.deps)]))
 const done=new Set(), visiting=new Set()
 function visit(id){
   if(done.has(id))return
   if(!ids.has(id)||visiting.has(id)||!Array.isArray(deps.get(id)))throw Error("Invalid dependency graph")
   visiting.add(id);deps.get(id).forEach(visit);visiting.delete(id);done.add(id)
 }
 ids.forEach(visit)
 let tick=0
 for(const e of record.events){
   if(!ids.has(e.task)||!Number.isSafeInteger(e.tick)||e.tick<tick||!Number.isSafeInteger(e.attempt)||
      e.attempt<0||!label(e.action)||(e.worker!=null&&!label(e.worker))||(e.evidence!=null&&!label(e.evidence)))
      throw Error("Invalid events")
   tick=e.tick
 }
 return record
}
const file=document.getElementById("load"),notice=document.getElementById("notice")
file.onchange=async()=>{
 const selected=file.files[0]
 if(!selected)return
 try{
   if(selected.size>2**21)throw Error("File exceeds 2 MiB")
   const record=preview(JSON.parse(await selected.text()))
   if(selected!==file.files[0])return
   select(record,true)
   notice.textContent="Unverified local preview"
 }catch{notice.textContent="Cannot open this event record. The previous trace is retained."}
}
function details(current, rows){
 const now=current.at(-1).tick
 const ready=new Map(), running=new Map(), workers=new Set(), elapsed=new Map()
 let waits=0,starts=0,busy=0
 function account(e,end){
   const duration=end-e.tick
   busy+=duration
   elapsed.set(e.task,(elapsed.get(e.task)||0)+duration)
 }
 for(const e of current){
   if(e.action==="ready"||e.action==="approved")ready.set(e.task,e.tick)
   if(e.action==="started"){
     waits+=e.tick-(ready.get(e.task)??e.tick);starts++;workers.add(e.worker);running.set(e.task,e)
   }
   if(["failed","delivered","expired","cancelled"].includes(e.action)&&running.has(e.task)){
     account(running.get(e.task),e.tick);running.delete(e.task)
     ready.set(e.task,e.tick)
   }
 }
 for(const e of running.values())account(e,now)
 const span=(now-current[0].tick)*workers.size
 document.querySelector("#times").textContent=running.size+" active attempts · "+
   (starts?(waits/starts).toFixed(2):"—")+" ticks to start on average · "+
   (span?(100*busy/span).toFixed(1)+"%":"—")+" busy across observed workers"
 const blocked=document.querySelector("#blocked")
 blocked.replaceChildren()
 const paths=new Map(),pending=new Map(active.tasks.map(t=>[t.id,JSON.parse(t.deps)]))
 for(const [id,deps] of pending){
   const missing=deps.filter(key=>rows.get(key)?.action!=="accepted")
   if(missing.length){
     const line=document.createElement("div")
     line.textContent=id+" awaits "+missing.join(", ")
     blocked.append(line)
   }
 }
 // Longest weighted path uses observed execution time, including unsuccessful attempts.
 while(pending.size){
   const size=pending.size
   for(const [id,deps] of pending){
     if(deps.some(k=>!paths.has(k)))continue
     const best=deps.map(k=>paths.get(k)).sort((a,b)=>b.cost-a.cost)[0]||{cost:0,ids:[]}
     paths.set(id,{ids:[...best.ids,id],cost:best.cost+(elapsed.get(id)||0)})
     pending.delete(id)
   }
   if(pending.size===size)break
 }
 const top=[...paths.values()].sort((a,b)=>b.cost-a.cost)[0]
 document.querySelector("#chain").textContent=top?.cost?"Longest observed work path · "+top.ids.join(" → ")+" ("+top.cost+" ticks)":"No timed work yet"
}

function select(record,imported=false){
 active=record
 document.querySelector("#outcome").textContent=imported?"Local file · unverified":
   record.expected?"Task x · expected "+record.expected+" · observed "+record.tasks[0].state:"Built-in replay"
 document.querySelector("#chooser").hidden=imported
 events=record.events
 range.max=range.value=events.length
 document.querySelector("#graph").textContent=record.tasks.map(t=>
  t.id+" ("+t.skill+") "+(JSON.parse(t.deps).length?"after "+JSON.parse(t.deps).join(", "):"")).join("  ·  ")
 draw()
}
if(cases.length>1){
 const box=document.createElement("select")
 box.setAttribute("aria-label","Fault example")
 cases.forEach((r,i)=>box.add(new Option((i+1)+" / "+r.case,String(i))))
 box.onchange=()=>select(cases[+box.value])
 document.querySelector("#chooser").append(box)
}
function draw(){
 const current=events.slice(0,+range.value), rows=new Map(), list=document.querySelector("ol");
 list.replaceChildren();
 for(const e of current){
   rows.set(e.task,e);
   const li=document.createElement("li");
   li.textContent="t+"+e.tick+" · "+e.task+" · "+e.action+(e.evidence?" · "+e.evidence.slice(0,12):"");
   list.append(li)
 }
 document.querySelector("output").textContent=range.value+" / "+events.length;
 document.querySelector("#metrics").textContent=rows.size+" tasks  /  "+
  current.filter(e=>e.action==="started").length+" starts  /  "+
  [...rows.values()].filter(e=>["delivered","reviewing"].includes(e.action)).length+" awaiting receipt"
 details(current,rows)
 const lanes=document.querySelector("#lanes")
 lanes.replaceChildren()
 const end=Math.max(1,events.at(-1).tick+1)
 current.forEach((e,i)=>{
  if(!["started","ready","waiting","delivered"].includes(e.action))return
  const stop=current.slice(i+1).find(x=>x.task===e.task&&(e.action!=="started"||x.attempt===e.attempt&&
   ["failed","delivered","cancelled","expired"].includes(x.action)))
  const row=document.createElement("div"), bar=document.createElement("i")
  bar.style.marginLeft=100*e.tick/end+"%"
  bar.style.width=100*((stop??current.at(-1)).tick+1-e.tick)/end+"%"
  if(stop&&stop.action!=="delivered")bar.style.background="#f2a06e"
  if(e.action!=="started")bar.style.background=e.action==="waiting"?"#d8a4dc":"#8fa4bd"
  lanes.append(e.task+" · "+e.action+" · "+(e.worker||"queue")+" / "+e.attempt,row);row.append(bar)
 })
 const body=document.querySelector("tbody");body.replaceChildren();
 for(const e of rows.values()){
   const r=body.insertRow();
   for(const x of [e.task,e.worker||"—",e.attempt,e.action])r.insertCell().textContent=x
 }
}
const selector=document.createElement("select"), summary=document.createElement("p")
selector.setAttribute("aria-label","Scheduling policy")
const policies=POLICYMAP
for(const key of Object.keys(policies))selector.add(new Option(key,key))
function compare(){
 const allocation=policies[selector.value]
 summary.textContent="Two ready tasks · A reads and reviews, B only reads. "+
 Object.entries(allocation).map(([id,w])=>id+" → "+w).join(" / ")+
 " · "+Object.keys(allocation).length+" of 2 assigned"+
 (allocation.review?" · A covers the constrained job.":" · Only A reviews and it is already busy.")
}
const policy=document.querySelector("#policy")
policy.append(Object.assign(document.createElement("h2"),{textContent:"Capability conflict"}),selector,summary)
selector.onchange=compare;compare()
range.oninput=draw;select(cases[0])
</script></html>""".replace("POLICYMAP", json.dumps(policies)).replace("DATA", json.dumps(cases or [data]).replace("<", "\\u003c"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="A new folder for the synthetic ledger")
    folder = parser.parse_args().output
    data = replay(folder)
    (folder / "events.json").write_text(json.dumps(data, indent=2), encoding="utf8")
    (folder / "index.html").write_text(render(data), encoding="utf8")
    print({r["id"]: r["state"] for r in data["tasks"]})
