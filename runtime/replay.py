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
<div id="chooser"></div><p id="metrics"></p><p id="graph"></p>
<label>Event <output></output><input type="range" min="1" step="1"></label>
<table><thead><tr><th>Task</th><th>Worker</th><th>Attempt</th><th>Last event</th></tr></thead><tbody></tbody></table>
<h2>Execution by tick</h2><section id="lanes"></section><div id="policy"></div>
<h2>Event history</h2><ol></ol>
<script>
const cases=DATA, range=document.querySelector("input");
let events;
function select(record){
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
 const lanes=document.querySelector("#lanes")
 lanes.replaceChildren()
 const end=Math.max(1,events.at(-1).tick+1)
 current.forEach((e,i)=>{
  if(e.action!=="started")return
  const stop=current.slice(i+1).find(x=>x.task===e.task&&x.attempt===e.attempt&&
   ["failed","delivered","cancelled","expired"].includes(x.action))
  const row=document.createElement("div"), bar=document.createElement("i")
  bar.style.marginLeft=100*e.tick/end+"%"
  bar.style.width=100*((stop??current.at(-1)).tick+1-e.tick)/end+"%"
  if(stop&&stop.action!=="delivered")bar.style.background="#f2a06e"
  lanes.append(e.task+" · "+e.worker+" / "+e.attempt,row);row.append(bar)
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
 " · "+Object.keys(allocation).length+" of 2 assigned"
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
