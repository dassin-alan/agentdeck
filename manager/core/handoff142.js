// Shared by the quota panel and the scheduler. Preserve invalid dates as NaN.
function r142Time(value){
 const ms=typeof value==="string"?Date.parse(value):value instanceof Date?value.getTime():
  typeof value==="number"?value:value?.epochMilliseconds
 return Number.isFinite(ms)&&Math.abs(ms)<=8640000000000000?ms:NaN
}
function r142Uncertain(item){
 // Inspect outcome metadata, not arbitrary command logs or model text.
 const unknown=/^(?:unknown|uncertain|indeterminate|unconfirmed|pending|in[_ -]?progress|timed?[_ -]?out|etimedout|econnreset|deadline[_ -]?exceeded|connection[_ -]?lost|结果未知)$/i
 const lost=/(?:\b(?:timed?[\s_-]?out|etimedout|econnreset|outcome unknown|unknown outcome|connection (?:lost|reset))\b|超时|结果未知)/i
 const direct=/^(?:(?:error|failed|failure|request|operation|tool(?: call)?|connection|network|transport|api|rpc|mcp)[\s:._-]+){0,4}(?:timed?[\s_-]?out\b|etimedout\b|econnreset\b|connection (?:lost|reset)\b|outcome unknown\b|unknown outcome\b|(?:操作|请求|执行)?超时|结果未知)/i
 function inspect(v,depth){
  if(v==null||depth>4)return false
  if(typeof v==="string"){
   const text=v.trim()
   if(unknown.test(text))return true
   if(text.startsWith("{")||text.startsWith("[")){
    try{return inspect(JSON.parse(text),depth+1)}catch{}
   }
   // A command with a confirmed exit can print a guide. Do not treat a
   // precaution in a Markdown list as its result. Check actual diagnostics
   // and structured failures independently, including after the guide.
   if(depth===1&&v===item.output&&item.type==="command_execution"&&item.status==="failed"&&
      Number.isInteger(item.exitCode)&&/^#{1,6}\s/.test(text)){
    // Keep the normal diagnostic window. Only remove attributive or
    // preventive references, never an actual "operation outcome unknown".
    const header=text.slice(0,512).replace(/结果未知(?=的)/g,"")
     .replace(/\b(?:do not|never)\s+(?:retry|replay|repeat)\s+(?:an?\s+)?unknown outcome\b/gi,"")
    if(lost.test(header))return true
    for(const line of text.split(/\r?\n/)){
     const value=line.trim()
     if(!value)continue
     if(unknown.test(value)||direct.test(value))return true
     if(value.startsWith("{")||value.startsWith("[")){
      try{if(inspect(JSON.parse(value),depth+1))return true}catch{}
     }
     if(lost.test(value)&&/^(?:error|warning|exception|failed|failure|fatal|错误|异常|警告|失败)[\s:：]/i.test(value))return true
    }
    return false
   }
   return item.status==="failed"?lost.test(text.slice(0,512)):direct.test(text)
  }
  if(typeof v!=="object")return false
  if(Array.isArray(v))return v.some(x=>inspect(x,depth+1))
  if(v.timedOut===true||v.outcomeUnknown===true||v.unknownOutcome===true||v.confirmed===false)return true
  for(const field of [v.outcome,v.status,v.code,v.errorCode,v.error_code,v.state,v.executionStatus]){
   if(typeof field==="string"&&unknown.test(field.trim()))return true
  }
  for(const note of [v.message,v.reason,v.errorMessage]){
   if(typeof note==="string"&&(item.status==="failed"||v.isError?lost:direct).test(note))return true
  }
  return [v.error,v.failure,v.cause,v.details,v.output,v.result,v.structuredContent,v.data,v.content,v.text].some(x=>inspect(x,depth+1))
 }
 return inspect(item,0)
}
function r142BlockedTool(item){
 if(!["command_execution","dynamic_tool","mcp_tool_call","file_change","subagent","web_search","image_generation"].includes(item.type))return false
 if(item.status!=="completed"&&!(item.status==="failed"&&Number.isFinite(r142Time(item.completedAt))))return true
 if(r142Uncertain(item))return true
 if(item.status==="failed"&&["dynamic_tool","mcp_tool_call","command_execution","file_change"].includes(item.type)){
  if(item.toolNonExecutionKind==="declined"||item.type==="command_execution"&&Number.isInteger(item.exitCode))return false
  // A finish timestamp alone is not a receipt. Require an explicit terminal response.
  let result=item.output??item.result
  if(typeof result==="string"){try{result=JSON.parse(result)}catch{}}
  const outcome=item.outcome??result?.outcome??result?.status
  return !/^(?:rejected|denied|not[_ -]?(?:started|executed)|failed|cancelled|canceled|aborted|completed|success)$/i.test(outcome??"")
 }
 return false
}
