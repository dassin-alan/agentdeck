"""Produce one self-contained replay in a new output directory."""
import argparse
import json
from pathlib import Path
from ledger import replay


def render(data):
    return """<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AgentDeck | Execution ledger</title>
<style>
body{font:16px system-ui;background:#101927;color:#e3edf6;margin:5vw;max-width:900px}
h1{font-size:clamp(24px,4vw,42px)}small{letter-spacing:.1em;color:#65d5cc}
table{width:100%;border-collapse:collapse}td,th{text-align:left;border-bottom:1px solid #354257;padding:.75em .25em}
input{width:100%;accent-color:#65d5cc}output{color:#65d5cc;font-size:1.2em}li{margin:.4em 0}
</style><small>AGENTDECK / LOCAL SIMULATION</small><h1>Who still needs a receipt?</h1>
<label>Event <output></output><input type="range" min="1" step="1"></label>
<table><thead><tr><th>Task</th><th>Worker</th><th>Attempt</th><th>Last event</th></tr></thead><tbody></tbody></table>
<h2>Event history</h2><ol></ol>
<script>
const events=DATA, range=document.querySelector("input");
range.max=range.value=events.length;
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
 const body=document.querySelector("tbody");body.replaceChildren();
 for(const e of rows.values()){
   const r=body.insertRow();
   for(const x of [e.task,e.worker||"—",e.attempt,e.action])r.insertCell().textContent=x
 }
}
range.oninput=draw;draw()
</script></html>""".replace("DATA", json.dumps(data["events"]).replace("<", "\\u003c"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="A new folder for the synthetic ledger")
    folder = parser.parse_args().output
    data = replay(folder)
    (folder / "events.json").write_text(json.dumps(data, indent=2), encoding="utf8")
    (folder / "index.html").write_text(render(data), encoding="utf8")
    print({r["id"]: r["state"] for r in data["tasks"]})
