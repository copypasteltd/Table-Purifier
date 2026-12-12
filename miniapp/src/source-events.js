// One review belongs to one displayed task version. Never persist the selection or source body.
const protocol='P07-SOURCE-EVENT-1';
const kind='INDEPENDENT_EVENT';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const active=source=>source.role==='SOURCE'&&source.status==='RECEIVED'&&uuid.test(source.source_id)&&/^[0-9a-f]{64}$/.test(source.sha256);
export function eventRows(sources,correction){
 const number=new Map(sources.filter(s=>s.role==='SOURCE').map((s,i)=>[s.source_id,i+1]));
 return sources.map(s=>{
  const parent=s.duplicate_relation?.original_source_id;
  const role=s.role==='TEMPLATE'?'规范文件':'资料 '+number.get(s.source_id);
  return {...s,sourceLabel:role+' · '+(s.status==='RECEIVED'?'已接收':'原件已清理')+' · '+s.bytes+' 字节',
   eventLabel:parent?(number.has(parent)?'与资料 '+number.get(parent)+' 内容相同，按另一次业务处理':'原项已移除，本次业务仍保留'):'',
   canRepeat:!correction&&active(s)&&number.size<10};
 });
}
export function eventReview(state,displayed,id){
 const task=state.task,session=state.session,original=task?.sources?.find(s=>s.source_id===id);
 if(!original||!active(original)||state.correction||!['INPUT_RECEIVED','WAITING_CONFIRMATION','QUOTABLE'].includes(session?.status)||
   task.agent_session_id!==session.session_id||displayed?.task_id!==task.task_id||displayed.version!==task.version||
   !displayed.sources?.some(s=>s.source_id===id&&s.sha256===original.sha256&&active(s)))throw new Error('资料或会话已变化，请刷新清单后再选择。');
 const count=task.sources.filter(s=>s.role==='SOURCE').length;
 if(count>=10)throw new Error('资料已达到 10 份上限。');
 return {owner:state.accountId,sessionId:session.session_id,taskId:task.task_id,version:task.version,setVersion:task.source_set_version,
  sourceId:id,sha256:original.sha256,count,next:count+1};
}
export function eventBody(review,current){
 if(!review||!current||Object.keys(current).some(k=>review[k]!==current[k]))throw new Error('原确认已失效，请重新选择资料。');
 return {role:'SOURCE',source_id:review.sourceId,expected_task_version:review.version,
  duplicate_relation:{protocol,kind,original_source_id:review.sourceId,expected_sha256:review.sha256,confirm:true}};
}
export function checkEventReceipt(review,response){
 const source=response?.received_source,relation=source?.duplicate_relation;
 if(!source||!active(source)||source.source_id===review.sourceId||source.sha256!==review.sha256||response.reused_existing===true||
  relation?.protocol!==protocol||relation.kind!==kind||relation.original_source_id!==review.sourceId||
  response.task_version!==review.version+1||response.source_set_version!==review.setVersion+1)
  throw new Error('未核实另计结果，请刷新清单，不要重复提交。');
}
