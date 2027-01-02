const {test} = require("node:test")
const assert = require("node:assert/strict")
const {JSDOM} = require("jsdom")
const {execFileSync} = require("node:child_process")
const {mkdtempSync,readFileSync,rmSync} = require("node:fs")
const {tmpdir} = require("node:os")
const {join} = require("node:path")

test("event file preview, dependency wait and rejected replacement", async () => {
  const root = mkdtempSync(join(tmpdir(),"ad-preview-"))
  const target = join(root,"test")
  let dom
  try {
    execFileSync(process.platform==="win32"?"python":"python3",["-B","runtime/replay.py",target])
    const html = readFileSync(join(target,"index.html"),"utf8")
    dom = new JSDOM(html,{runScripts:"dangerously"})
    const el = id => dom.window.document.getElementById(id)
    assert.match(el("times").textContent,/busy/)
    const range = dom.window.document.querySelector("input[type=range]")
    range.value="2";range.oninput()
    assert.match(el("blocked").textContent,/review awaits study/)
    const data = JSON.parse(readFileSync(join(target,"events.json"),"utf8"))
    data.tasks[0].skill="<em>label</em>"
    const input = el("load")
    Object.defineProperty(input,"files",{value:[{size:512,text:async()=>JSON.stringify(data)}]})
    await input.onchange()
    assert.match(el("notice").textContent,/Unverified/)
    assert.equal(el("graph").querySelector("em"),null)
    assert.match(el("chain").textContent,/study → review/)
    const before=el("graph").textContent
    data.tasks[0].deps='["study"]'
    await input.onchange()
    assert.match(el("notice").textContent,/retained/)
    assert.equal(el("graph").textContent,before)
  } finally {
    dom?.window.close()
    rmSync(root,{recursive:true,force:true})
  }
})
