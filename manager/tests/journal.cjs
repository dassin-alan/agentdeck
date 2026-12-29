const fs=require('node:fs'),assert=require('node:assert/strict'),os=require('node:os'),path=require('node:path')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'r111-journal-'))
const src=fs.readFileSync('src/journal.js','utf8')+'\nconst r11Stops=new Set(),r11Cut=new Map(),pending=new Map(),sent=new Set();r111Hydrate(pending,sent);const assert=require("node:assert/strict");'
for(const code of [
 'r111Mark("x","cut","t",[{id:"a",runId:"x"}]);r111Mark("y","cut");r111Mark("z","sent")',
 'assert.deepEqual(pending.get("x").refs,["a"]);assert(sent.has("z"));r111Stop("y");r111Mark("x","requested")',
 'assert(r11Stops.has("y"));assert(sent.has("x"));assert.equal(pending.size,0)'
])require('node:child_process').execFileSync(process.execPath,['-e',src+code],{env:{...process.env,T3CODE_HOME:root}})
console.log("PASS isolated process restart, request uncertainty and stop")
