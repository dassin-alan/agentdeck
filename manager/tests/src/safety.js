function r8Failure(code,status){
 if(status===401||status===403)return "provider_error"
 if(code==="usageLimitExceeded")return "usage_limit"
 if(status===429||code==="rateLimitExceeded")return "provider_error"
 if([408,502,503,504].includes(status)||status==null&&/^(responseStreamDisconnected|responseStreamConnectionFailed|httpConnectionFailed)$/.test(code))return "transport_error"
 return null
}
function r8Recovery(w,run){
 if(!run||!/^codex(?:_|$)/.test(run.providerInstanceId))return null
 if(w.thread.providerInstanceId!==run.providerInstanceId)return "identity"
 if(w.thread.archivedAt!=null||w.thread.deletedAt!=null||w.thread.settledOverride==="settled")return "stopped"
 if(w.runtimeRequests.some(r=>r.status==="pending"))return "approval"
 if(w.runs.some(r=>r.id!==run.id&&(["queued","starting","running","preparing"].includes(r.status)||
 [r.manualContinuationOfRunId,r.usageLimitContinuationOfRunId,r.restartContinuationOfRunId].includes(run.id))))return "conflict"
 const key=m=>JSON.stringify([m?.instanceId,m?.model,(m?.options||[]).map(x=>[x.id,x.value]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))])
 if(!run.modelSelection||key(run.modelSelection)!==key(w.thread.modelSelection))return "selection"
 return null
}
function r8RecoveryNote(run){
 if(!/^codex(?:_|$)/.test(run?.providerInstanceId))return ""
 if(!(run.manualContinuationOfRunId||run.usageLimitContinuationOfRunId||run.restartContinuationOfRunId))return ""
 return "本次为原任务续接。先核对最新用户指令、工作区、上次进度、命令状态、子任务与工具回执。已完成的跳过，在途任务保持，原审批保持。禁止重复派发或重放效果未知的写入、生成、提交、发布等操作。无法核实则停在该步骤并说明。"
}