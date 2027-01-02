const test=require('node:test')
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const fs=require('node:fs'), path=require('node:path'), os=require('node:os')
const {JSDOM}=require('jsdom')
test('offline ledger viewer rewinds a completed handoff',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ledger-'))
  const target=path.join(root,'synthetic')
  try {
    execFileSync(process.platform==='win32'?'python':'python3',['-B','runtime/replay.py',target])
    const page=fs.readFileSync(path.join(target,'index.html'),'utf8')
    const dom=new JSDOM(page,{runScripts:'dangerously'})
    try {
      const d=dom.window.document
      assert.match(d.querySelector('tbody').textContent,/delivered/)
      const policy=d.querySelector('#policy select')
      policy.value='greedy';policy.onchange()
      assert.match(d.querySelector('#policy p').textContent,/1 of 2/)
      policy.value='weighted';policy.onchange()
      assert.match(d.querySelector('#policy p').textContent,/2 of 2/)
      assert.ok(d.querySelectorAll('#lanes i').length>=2)
      const slider=d.querySelector('input')
      slider.value=1
      slider.oninput()
      assert.equal(d.querySelectorAll('tbody tr').length,1)
    } finally {dom.window.close()}
  } finally {fs.rmSync(root,{recursive:true,force:true})}
})
