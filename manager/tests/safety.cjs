const assert=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path')
const text=n=>fs.readFileSync(p.join(__dirname,'../src',n+'.js'),'utf8')
const {plan,kind}=Function(text('safety')+';return {plan:r8Recovery,kind:r8Failure}')()
const r={id:'a',providerInstanceId:'codex_team_3',status:'failed',modelSelection:{instanceId:'codex_team_3',model:'m'}}
const f={thread:{providerInstanceId:r.providerInstanceId,modelSelection:r.modelSelection},runs:[r],runtimeRequests:[]}
assert.equal(plan(f,r),null)
for(const status of ['queued','starting','running','preparing'])assert.ok(plan({...f,runs:[r,{status,id:'b'}]},r))
assert.ok(plan({...f,runtimeRequests:[{status:'pending'}]},r))
assert.ok(plan({...f,thread:{...f.thread,providerInstanceId:'codex'}},r))
assert.ok(plan({...f,thread:{...f.thread,modelSelection:{...r.modelSelection,model:'different'}}},r))
assert.ok(plan({...f,runs:[r,{usageLimitContinuationOfRunId:'a',id:'b'}]},r))
assert.equal(plan(f,{...r,providerInstanceId:'opencode'}),null)
for (const [code,status,expected] of [['usageLimitExceeded',429,'usage_limit'],['rateLimitExceeded',429,'provider_error'],[null,429,'provider_error'],['httpConnectionFailed',401,'provider_error'],['other',403,'provider_error'],['other',503,'transport_error'],['responseStreamDisconnected',null,'transport_error'],['other',null,null]])assert.equal(kind(code,status),expected)
console.log('PASS 18 recovery, replay, permission and transport assertions')