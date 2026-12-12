import { state,api,refreshTask,restore,remember,queryRecords,clearDraft,readPlan,orderContext,resultSchema,prepareRework,businessTransport,deletionReference,rememberDeletion,authenticate,reauthenticate,pendingRecovery,recoveryView,recoverOriginal,acknowledgeRecovery,uploadQueueView,refreshUploads,readUploadReceipt,matchingUpload,transferOriginalUpload,resumeOriginalUpload,finishOriginalUpload,abandonOriginalUpload } from './client.js';
import { environment,navigate,confirm,uuid,chooseImage,chooseOffice,fileBytes,pay,fetchFile,openFile,copyFileLink,provider } from './platform.js';
import { sha256 } from './sha256.js';
import {eventRows,eventReview,eventBody,checkEventReceipt} from './source-events.js';
import config from '../config.generated.json';
import { titles } from './pages.generated.js';
import { clone,fieldTypes,comparators,editorView,schemaPatch,ruleFromForm,calculationModes,calculationOps,valueDependencies,valueRuleFromForm } from './schema-editor.js';
import {issueReviewAction,refreshIssueReview} from './issue-review-actions.js';
import {scopedReviewKind,reviewIssueRows,clearIssueReviewPreview} from './issue-review-view.js';
import {bulkDecisionAction,refreshBulkSession} from './bulk-decision-actions.js';
import {clearBulkPreview} from './bulk-decision-view.js';
import {recordQueryAction,refreshRecordQuery,resetRecordQuery} from './record-query-actions.js';
import {recordQueryView,queryBody,recordDispositions} from './record-query-view.js';
import {privateSchemaAction} from './private-schema-actions.js';
import {appliedPrivateView} from './private-schema-view.js';
import {refundSummaryView} from './refund-summary-view.js';
import {originalOrderRecovery} from './order-recovery-view.js';
import {changeView} from './schema-change-view.js';
import {describeCalculation} from './value-rule-editor.js';
import { sourceView,fieldExamples,tableView,issueView } from './presentation.js';
import { brand } from './brand.js';

const STATUS={INITIALIZING:'正在准备整理会话',READY_FOR_INPUT:'会话已就绪，可以提交资料',INPUT_RECEIVED:'资料已接收，等待分析',ANALYZING:'正在理解全部已提交资料',WAITING_CONFIRMATION:'规范草案已准备好，请确认',QUOTABLE:'方案已确认，可以预估费用',AWAITING_PAYMENT:'等待原平台确认付款',BATCH_QUEUED:'已核实付款，等待整理',BATCH_RUNNING:'正在批量整理',PERSISTING_RESULTS:'正在保存并核验结果',RELEASING_RUNTIME:'结果与任务环境分别处理，正在清理环境',CLOSED:'任务环境已清理，结果继续保留',FAILED:'整理未完成，请查看订单与售后',CANCELED:'整理已停止',INITIALIZATION_FAILED:'会话准备失败，请重试'};
const labels={CONFIRMED:'服务端已核实付款',PENDING:'等待付款确认',UNKNOWN:'状态待核对',NOT_CREATED:'尚未发起支付',DELIVERABLE:'结果可领取',DELIVERED:'已确认取用',NONE:'无退款申请',SUCCEEDED:'已完成',PROCESSING:'处理中',REQUESTED:'已申请',PARTIAL:'部分退款',FULL:'全额退款',NOT_STARTED:'尚未生产',IN_PROGRESS:'正在履约'};
const runEnabled=order=>order?.allowed_actions?.some(a=>a.action==='RUN'&&a.enabled===true)===true;
const checkoutEnabled=order=>order?.allowed_actions?.some(a=>a.action==='CHECKOUT'&&a.enabled===true)===true;
const writable=()=>state.session&&['READY_FOR_INPUT','INPUT_RECEIVED','WAITING_CONFIRMATION','QUOTABLE'].includes(state.session.status);
function values(record,schema){return record.fields.map(f=>({id:f.field_id,label:schema?.fields.find(x=>x.field_id===f.field_id)?.label??f.field_id,value:f.typed_value===null?'—':String(f.typed_value),status:f.status,evidence:f.evidence_ids}));}
function recordView(record,schema){const fields=values(record,schema);return {...record,values:fields,keyValues:fields.slice(0,5),moreFields:fields.length>5};}
export function createPage(page){return {
 data:{page,brand,title:titles[page],loading:false,error:'',notice:'',authRequired:false,recovery:null,conflictVersions:'',canCheckout:false,canRun:false,canRefund:false,refundSummary:null,orderRecovery:null,tradeUnavailable:false,phase:'',ready:false,mode:'DISCOVER',goal:'',text:'',instruction:'',name:'',value:'',note:'',category:'资料整理问题',supportAccess:false,
  scopedIssue:false,reviewRuleOpen:false,reviewContext:null,reviewText:'',reviewPreview:null,reviewAcknowledged:false,bulkOpen:false,bulkOptions:[],bulkOption:null,bulkAction:'',bulkValue:'',bulkPreview:null,bulkAcknowledged:false,queryText:'',queryDisposition:'ALL',querySearchField:null,querySearchLabel:'全部字段',searchFieldsOpen:false,recordSearchFields:[],queryApplied:null,queryReceipt:null,queryDirty:false,recordColumnsOpen:false,recordColumnDraft:[],recordColumnViews:[],recordDispositions,matchedRecords:null,selectedColumns:0,selectedColumnLabels:'',templateHistory:null,historyRows:[],historyCursor:null,historyTemplateId:'',privateVersion:null,privateFieldOpen:'',privateGlobalsOpen:false,privateApplied:false,privateName:'',uploadItems:[],eventChoice:null,sources:[],homeSources:[],sourceCount:0,fields:[],fieldCards:[],previewColumns:[],previewRows:[],records:[],issues:[],files:[],tasks:[],templates:[],orders:[],nextCursor:null,selectedAction:'',selectedEvidence:'',filter:'',policy:null,quote:null,order:null,run:null,task:null,session:null,plan:null,proposal:null,evidence:null,decisionPreview:null,deletion:null,capability:null,
  counts:null,bindingId:null,contractId:null,consentId:null,primaryFiles:[],additionalFiles:[],moreFiles:false,expandedRecord:'',environment:environment(),canChooseOffice:!!config[provider].approvedOfficePicker,
  change:null,changeAcknowledged:false,expandedChange:'',revisionGoal:'',revisionGoalDirty:false,draft:null,ruleViews:[],calculationViews:[],roundingSummary:'',fieldTypes,comparators,calculationModes,calculationOps,calcTarget:'',calcLeft:'',calcRight:'',calcGuard:'',calcMode:'DERIVE',calcOp:'FIELD',calcReason:'',calcConstant:'',calcGuardValue:'',calcMissingText:'',calculationOpen:false,ruleKind:'COMPARE',ruleField:'',ruleTarget:'',ruleComparator:'GE',ruleValue:'',templateEdit:false,reworkReady:false},
 onLoad(query={}){this.route=query;this.scopeOwner=state.accountId;this.pendingKeys={};this.visible=true;this.localFile=null;},
 onShow(){this.visible=true;this.perform(async()=>{if(!state.session&&page!=='MP17'&&page!=='MP18')await restore();await this.refresh();});},
 clearEvent(){this.sourceReview=null;if(this.data.eventChoice)this.setData({eventChoice:null});},
 onHide(){this.clearEvent();this.visible=false;clearTimeout(this.poller);clearIssueReviewPreview(this);clearBulkPreview(this);this.recordQueryEpoch=(this.recordQueryEpoch??0)+1;this.issueRecordEpoch=(this.issueRecordEpoch??0)+1;},
 onUnload(){this.clearEvent();this.visible=false;clearTimeout(this.poller);this.localFile=null;clearIssueReviewPreview(this);clearBulkPreview(this);this.recordQueryEpoch=(this.recordQueryEpoch??0)+1;this.issueRecordEpoch=(this.issueRecordEpoch??0)+1;},
 async perform(fn){if(this.data.loading)return;this.setData({loading:true,error:''});try{await fn();}
   catch(e){if(['ISSUE_REVIEW_SCOPE_STALE','ISSUE_REVIEW_PREVIEW_STALE','REWORK_SESSION_REQUIRED'].includes(e.code))clearIssueReviewPreview(this);if(['DECISION_SCOPE_STALE','DECISION_PREVIEW_STALE','REWORK_SESSION_REQUIRED'].includes(e.code))clearBulkPreview(this);if(['MP08','MP09','MP10'].includes(page)&&[401,403,404,410].includes(e.httpStatus)){this.reviewKey=null;clearIssueReviewPreview(this);this.setData({reviewContext:null,reviewText:''});this.issueKey=null;this.issueRecordEpoch=(this.issueRecordEpoch??0)+1;resetRecordQuery(this);this.setData({issue:null,issues:[],issueFacts:[],issueRecordTitle:'',issueRecordSubtitle:'',issueRecordAvailable:false,excerpts:[],decisionPreview:null});}this.setData({error:e.message??'操作未完成，请重试。',authRequired:!!state.authRequired,conflictVersions:e.currentVersions?Object.entries(e.currentVersions).map(([k,v])=>k+'：'+v).join('；'):this.data.conflictVersions,...(e.requestId?{notice:'请求编号：'+e.requestId}:{})});}

  finally{let uploadItems=this.data.uploadItems;try{uploadItems=uploadQueueView();}catch{uploadItems=[];}this.setData({loading:false,authRequired:!!state.authRequired,recovery:recoveryView(),uploadItems});}},
 key(action){return this.pendingKeys[action]??(this.pendingKeys[action]=uuid());},
 done(action){delete this.pendingKeys[action];},
 async write(action,path,body){const r=await api(path,'POST',body,this.key(action));this.done(action);return r;},
 onInput(e){const field=e.currentTarget.dataset.field;if(field==='reviewText')clearIssueReviewPreview(this);if(field==='queryText'||field==='bulkValue')clearBulkPreview(this);if(field==='queryText')this.setData({queryDirty:true});if(field==='revisionGoal')this.setData({revisionGoalDirty:true});if(field==='goal'&&writable()&&!state.task)state.draftGoal=e.detail.value;this.setData({[field]:e.detail.value});},
 onChoice(e){if(page==='MP10'&&!this.data.reworkReady)return;this.setData({selectedAction:e.currentTarget.dataset.action,selectedEvidence:e.currentTarget.dataset.id??'',decisionPreview:null});},
 onMode(e){if(state.task)return;this.setData({mode:e.currentTarget.dataset.mode});},
 loadEditor(schema,key){if(this.editorKey===key){this.setData(editorView(clone(this.data.draft)));return;}this.editorKey=key;this.setData({expandedField:schema.fields[0]?.field_id??''});this.originalSchema=clone(schema);this.setData(editorView(clone(schema)));},
 onSchemaInput(e){const {id,property}=e.currentTarget.dataset,draft=clone(this.data.draft),field=draft.fields.find(f=>f.field_id===id),value=e.detail.value;
  if(field){if(property==='enum_values')field.enum_values=value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    else if(property==='text_format_pattern'){if(!['TEXT','ENUM'].includes(field.type)){this.setData({error:'文本格式只适用于文本或枚举。'});return;}if(value==='')delete field.text_format;else field.text_format={version:'P07-TEXT-FORMAT-1',pattern:value,max_codepoints:field.text_format?.max_codepoints??64};}
    else if(property==='text_format_limit'){if(!/^[1-9][0-9]{0,3}$/.test(value)||Number(value)>1024){this.setData({error:'文本格式长度请填写 1 至 1024。'});return;}if(!field.text_format){this.setData({error:'请先填写整值格式。'});return;}field.text_format.max_codepoints=Number(value);}
   else if(property==='scale'){if(value!==''&&(!/^\d+$/.test(value)||Number(value)>18)){this.setData({error:'小数位数请填写 0 至 18。'});return;}field.scale=value===''?null:Number(value);}
   else field[property]=property==='unit'&&value===''?null:value;}else draft[property]=value;this.setData(editorView(draft));},
 async ensureTask(){if(!writable())throw new Error('请先新建会话，并等待准备完成。');
  if(!state.task){const goal=state.draftGoal??this.data.goal;state.task=await this.write('create-task','/tasks',{mode:this.data.mode,client_request_id:this.key('task-request'),agent_session_id:state.session.session_id,...(goal?{optional_goal:goal}:{})});state.draftGoal='';remember();}return refreshTask();},
 async readOriginalRecovery(){this.setData({orderRecovery:null,canCheckout:false,canRun:false});if(state.order)this.setData({orderRecovery:originalOrderRecovery(await businessTransport('/orders/'+state.order.order_id+'/recovery'),state.order.order_id)});},
 async refresh(){
   this.clearEvent();
   if(page==='MP16')this.setData({canRefund:false,refundSummary:null,canCheckout:false,canRun:false});
   await authenticate();
   if(this.scopeOwner&&this.scopeOwner!==state.accountId){this.reviewKey=null;this.reviewEpoch=(this.reviewEpoch??0)+1;this.route={};this.pendingKeys={};this.editorKey=null;this.originalSchema=null;this.localFile=null;this.lastDownload=null;this.issueKey=null;this.schemaRun=null;this.recordQueryKey=null;this.recordQueryEpoch=(this.recordQueryEpoch??0)+1;
    const cleared=Object.fromEntries(Object.entries(this.data).map(([key,value])=>[key,Array.isArray(value)?[]:typeof value==='boolean'?false:typeof value==='string'?'':null]));
    this.setData({...cleared,...createPage(page).data,notice:'当前账号已变更，已清空本页草稿；旧账号的待核对动作不会在新账号重放。'});
   }
   this.scopeOwner=state.accountId;this.setData({authRequired:!!state.authRequired,recovery:recoveryView()});
   if(pendingRecovery())return;
  if(this.route.template&&page==='MP07'){const t=await api('/private-templates/'+this.route.template);state.selectedTemplate=t;
   this.setData({templateEdit:true,name:t.name});this.loadEditor(t.schema,'private:'+t.template_id+':'+t.version);return;}
  if(this.route.task&&state.task?.task_id!==this.route.task){state.task=await api('/tasks/'+this.route.task);state.session=await api('/agent-sessions/'+state.task.agent_session_id);state.run=null;state.quote=null;state.confirmation=null;state.proposal=null;state.order=null;}
  if(this.route.run&&state.run?.run_id!==this.route.run)state.run=await api('/runs/'+this.route.run);
  if(this.route.order){state.order=await api('/orders/'+this.route.order);const c=await orderContext(state.order.order_id);
   if(state.task?.task_id!==c.task_id){state.task=await api('/tasks/'+c.task_id);state.session=await api('/agent-sessions/'+c.session_id);state.run=c.run_id?await api('/runs/'+c.run_id):null;state.quote=null;state.confirmation=null;state.proposal=null;}}
  if(state.session){state.session=await api('/agent-sessions/'+state.session.session_id);if(state.session.required_input_mode==='PROVIDED')state.draftMode='PROVIDED';}
  if(state.task)await refreshTask();
   if(state.task&&['MP01','MP02','MP03'].includes(page))this.setData({uploadItems:await refreshUploads()});
  if(state.correction&&!state.task)this.setData({mode:'PROVIDED',notice:'这是原单纠错的新会话。请重传需要核对的原始资料，分析确认后再提交限时售后审核；审核通过前不收取第二次费用。'});
  const env=environment();if(!state.capability||['MP04','MP16'].includes(page))state.capability=await api('/capabilities?'+Object.entries(env).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&'),'GET',null,null,true);
  const sources=eventRows((state.task?.sources??[]).map(sourceView),state.correction),homeSources=sources.filter(s=>s.role!=='TEMPLATE');
  this.setData({session:state.session,task:state.task,sources,homeSources:homeSources.slice(0,3),sourceCount:homeSources.length,goal:state.task?.goal??state.draftGoal??'',ready:!!writable(),mode:state.task?.mode??state.draftMode??this.data.mode,
   phase:STATUS[state.session?.status]??'先新建会话，准备好后再添加资料。',capability:state.capability});
  if(page==='MP03'){
   const standard=state.task?await api('/tasks/'+state.task.task_id+'/standard'):null,applied=appliedPrivateView(standard);state.privateApplied=applied?{task_id:state.task.task_id,version_id:applied.template_version_id}:null;
   if(!state.selectedPrivateVersion&&applied)state.selectedPrivateVersion=applied;const selected=state.selectedPrivateVersion;
   this.setData({fields:selected?.schema.fields??standard?.schema?.fields??[],name:selected?.name??'',privateVersion:selected??null,privateApplied:!!applied&&selected?.template_version_id===applied.template_version_id&&selected?.content_sha256===applied.content_sha256});
  }
  if(['MP03','MP06','MP07'].includes(page)&&state.task){
   if(!(page==='MP03'&&state.selectedPrivateVersion)&&(state.session?.status==='WAITING_CONFIRMATION'||state.session?.status==='QUOTABLE')){
    state.proposal=await api('/tasks/'+state.task.task_id+'/schema-proposal');const diff=changeView(state.proposal),sameChange=this.data.change?.sha256===diff?.sha256;this.setData({change:diff,changeAcknowledged:sameChange?this.data.changeAcknowledged:false,expandedChange:sameChange?this.data.expandedChange:''});if(!this.data.revisionGoalDirty)this.setData({revisionGoal:state.task.goal??''});this.setData({proposal:state.proposal,fields:state.proposal.schema.fields,fieldCards:fieldExamples(state.proposal.schema.fields),calculationViews:state.proposal.schema.fields.filter(f=>f.value_rule).map(f=>({field_id:f.field_id,label:f.label,summary:describeCalculation(f.value_rule,state.proposal.schema.fields),reason:f.value_rule.reason,mode:f.value_rule.mode})),roundingSummary:{NONE:'不允许舍入',HALF_UP:'中点远离零',HALF_EVEN:'中点取偶'}[state.proposal.schema.rounding],
     ...tableView(state.proposal.preview_records,state.proposal.schema),records:state.proposal.preview_records.map(r=>({...r,values:values(r,state.proposal.schema)}))});}
   if(page==='MP07'&&state.proposal)this.loadEditor(state.proposal.schema,'proposal:'+state.proposal.proposal_id+':'+state.proposal.version);
  }
  if(page==='MP04'&&state.task){const p=await readPlan();this.setData({plan:p.plan,bindingId:p.binding_id,contractId:p.contract_id});
   const correction=await businessTransport('/tasks/'+state.task.task_id+'/correction');state.correction=correction.is_correction;this.setData({correction});
   if(p.contract_id)state.confirmation={contract_id:p.contract_id,contract_hash:p.contract_hash,confirmed_plan:p.plan};
   if(p.order_id||state.order?.order_id)state.order=await api('/orders/'+(p.order_id??state.order.order_id));await this.readOriginalRecovery();this.setData({quote:state.quote,order:state.order,canRun:runEnabled(state.order),canCheckout:state.order?checkoutEnabled(state.order):state.capability?.commercial_enabled===true&&state.quote?.access_mode==='PAID',tradeUnavailable:state.order?['NOT_CREATED','PENDING'].includes(state.order.payment_status)&&!checkoutEnabled(state.order):state.quote?.access_mode==='PAID'&&state.capability?.commercial_enabled!==true});}
  if(state.task?.current_run_id&&!state.run)state.run=await api('/runs/'+state.task.current_run_id);
  if(state.run&&['MP05','MP08','MP09','MP10','MP12'].includes(page)){
   state.run=await api('/runs/'+state.run.run_id);this.setData({run:state.run,stageLabel:state.run.stage==='AGENT_BATCH'?'整理与校验':state.run.execution_status==='SUCCEEDED'?'结果已保存':'等待处理'});
   if(state.run.result_version&&(!state.resultSchema||this.schemaRun!==state.run.run_id+':'+state.run.result_version)){await resultSchema();this.schemaRun=state.run.run_id+':'+state.run.result_version;}
   if(page==='MP08'&&state.run.result_version){await refreshRecordQuery(this);if(this.data.bulkOpen)await refreshBulkSession(this);}
   if(page==='MP09'&&state.run.result_version){const r=await api(`/runs/${state.run.run_id}/issues?result_version=${state.run.result_version}&limit=20${this.data.filter?'&severity='+this.data.filter:''}`);this.setData({issues:reviewIssueRows(r.issues),nextCursor:r.next_cursor,affected:r.affected_records});}
   if(page==='MP10'){const issue=state.selectedIssue;if(!issue)throw new Error('请从问题列表选择一项。');this.setData({issue,scopedIssue:!!scopedReviewKind(issue),canUserValue:issue.allowed_decisions.includes('USER_VALUE'),canEvidence:issue.allowed_decisions.includes('CHOOSE_EVIDENCE'),canKeep:issue.allowed_decisions.includes('KEEP_UNRESOLVED')});
     if(this.data.scopedIssue){await refreshIssueReview(this);}else{
     const recordKey=state.run.run_id+':'+state.run.result_version+':'+issue.issue_id;
     if(this.issueKey!==recordKey){
      const owner=state.accountId,run=state.run,schema=state.resultSchema,epoch=this.issueRecordEpoch=(this.issueRecordEpoch??0)+1;
      this.setData({selectedAction:'',selectedEvidence:'',decisionPreview:null,issueRecordAvailable:false,issueFacts:[],issueRecordTitle:'',issueRecordSubtitle:''});
      let record=null;if(issue.record_id){const request=queryBody(run.result_version,{record_id:issue.record_id}),response=await queryRecords(run.run_id,request);
       if(this.issueRecordEpoch!==epoch||state.accountId!==owner||state.run?.run_id!==run.run_id||state.run?.result_version!==run.result_version||state.selectedIssue!==issue)return;
       record=recordQueryView(response,run,schema,request).records[0]??null;
      }
      this.setData(issueView(issue,record,schema));this.issueKey=recordKey;
     }
     if(state.reworkSession&&state.reworkForRun===state.run.run_id){state.reworkSession=await api('/agent-sessions/'+state.reworkSession.session_id);this.setData({reworkReady:state.reworkSession.status==='READY_FOR_INPUT',reworkPhase:STATUS[state.reworkSession.status]});}
     else this.setData({reworkReady:false,reworkPhase:'先明确准备新的调整会话，完成初始化后再提交修改。'});
    const excerpts=[];for(const id of issue.evidence_ids.slice(0,8))excerpts.push(await api('/evidence/'+id));this.setData({excerpts});}}
   if(page==='MP12'&&state.run.result_version){const r=await api('/runs/'+state.run.run_id+'/artifacts'),names=['result.xlsx','standard.xlsx','issues.xlsx'];this.setData({files:r.artifacts,primaryFiles:names.map(name=>r.artifacts.find(f=>f.name===name)).filter(Boolean),additionalFiles:r.artifacts.filter(f=>!names.includes(f.name)),resultVersion:r.result_version});}
  }
  if(page==='MP11'){const id=this.route.evidence;if(!id)throw new Error('请选择需要查看的来源摘录。');this.setData({evidence:await api('/evidence/'+id)});}
  if(page==='MP13'){const r=await api('/tasks?limit=20');this.setData({tasks:r.items,nextCursor:r.next_cursor});}
  if(page==='MP14'){const r=await api('/private-templates?limit=20'+(this.data.name?'&query='+encodeURIComponent(this.data.name):''));this.setData({templates:r.items,nextCursor:r.next_cursor});}
  if(page==='MP15'){const r=await api('/orders?limit=20');this.setData({orders:r.items,nextCursor:r.next_cursor});}
  if(page==='MP16'&&state.order){state.order=await api('/orders/'+state.order.order_id);await this.readOriginalRecovery();this.setData({order:state.order,refundSummary:refundSummaryView(state.order),canRefund:refundSummaryView(state.order).canRefund,canRun:runEnabled(state.order),canCheckout:checkoutEnabled(state.order),tradeUnavailable:['NOT_CREATED','PENDING'].includes(state.order.payment_status)&&!checkoutEnabled(state.order),paymentLabel:labels[state.order.payment_status],refundLabel:labels[state.order.refund_status],fulfillmentLabel:labels[state.order.fulfillment_status]});}
  if(page==='MP17'){this.setData({policy:await api('/privacy/policies?environment='+env.provider+'_'+env.os,'GET',null,null,true)});
   const deletionId=this.data.deletion?.deletion_request_id??deletionReference();if(deletionId)this.setData({deletion:await api('/data-deletion-requests/'+deletionId)});}
  if(page==='MP18'&&state.correction)this.setData({category:'平台纠错',notice:'请说明原资料中的遗漏或错误，并选择是否授权售后限时核对当前任务。审核只覆盖已确认的原资料纠错范围。'});
  remember();
  if(this.visible&&(state.session?.status==='INITIALIZING'||['MP08','MP10'].includes(page)&&state.reworkSession?.status==='INITIALIZING'||page==='MP05'&&state.session&&!['CLOSED','FAILED','CANCELED','INITIALIZATION_FAILED','WAITING_CONFIRMATION','QUOTABLE','AWAITING_PAYMENT'].includes(state.session.status))){
   clearTimeout(this.poller);this.poller=setTimeout(()=>{if(this.visible)this.perform(()=>this.refresh());},2500);}
 },
 onAction(e){const action=e.detail?.action??e.action??e.currentTarget?.dataset?.action,id=e.detail?.id??e.id??e.currentTarget?.dataset?.id;
  this.perform(()=>this.act(action,id));},
 async act(action,id){
  const recoveryActions=['reauthorize','recover-original','cancel-original','acknowledge-recovery','refresh'];
  if(!recoveryActions.includes(action)&&pendingRecovery())throw new Error('请先核对上次提交的原动作，当前不会清除草稿或再次提交。');
  if(action==='confirm-event'){
   const review=this.sourceReview;this.clearEvent();
   if(page!=='MP02'||!this.visible||!review||this.scopeOwner!==state.accountId||id!==review.sourceId)throw new Error('请在当前资料下重新确认。');
   const body=eventBody(review,eventReview(state,this.data.task,id));
   const receipt=await this.write('event-'+id+'-'+review.version,'/tasks/'+review.taskId+'/sources',body);
   if(!this.visible||state.accountId!==review.owner||state.task?.task_id!==review.taskId||state.session?.session_id!==review.sessionId)return;
   state.proposal=null;state.confirmation=null;state.quote=null;
   await this.refresh();checkEventReceipt(review,receipt);
   if(!state.task?.sources?.some(s=>s.source_id===receipt.received_source.source_id&&s.duplicate_relation?.original_source_id===id))throw new Error('资料范围已变化，请先核对清单。');
   this.setData({notice:'已另计一次。各次业务将分别分析，不会自动扣费。'});return;
  }
  this.clearEvent();
  if(action==='cancel-event')return;
  if(action==='review-event'){
   if(page!=='MP02'||!this.visible||this.scopeOwner!==state.accountId)throw new Error('请先刷新当前资料清单。');
   const review=eventReview(state,this.data.task,id);this.sourceReview=review;
   this.setData({eventChoice:{id,count:review.count,next:review.next},notice:''});return;
  }
   if(await issueReviewAction.call(this,action,id))return;
   if(await bulkDecisionAction.call(this,action,id))return;
   if(await recordQueryAction.call(this,action,id))return;
   if(await privateSchemaAction.call(this,action,id))return;
  if(action==='refresh'){if(!state.session)await restore();await this.refresh();return;}
   if(action==='reauthorize'){const result=await reauthenticate();if(!result.changed)await restore();await this.refresh();return;}
   if(action==='recover-original'){await recoverOriginal();this.setData({recovery:recoveryView()});return;}
   if(action==='cancel-original'){if(!recoveryView()?.canCancel||!await confirm('停止尚未提交的原请求','服务端将与原请求按相同操作锁核对。已提交的动作不会被撤回；尚未提交的原标识将禁止迟到执行。资料正文未保存在本机，需要时由你重新填写。','停止原请求'))return;await recoverOriginal(true);this.setData({recovery:recoveryView()});return;}
   if(action==='acknowledge-recovery'){if(!recoveryView()?.canAcknowledge)return;await acknowledgeRecovery();this.pendingKeys={};this.route={};this.editorKey=null;this.setData({notice:'已核对原动作，重新读取当前资源。没有重发提交或打开收银。',recovery:null,error:''});await this.refresh();return;}
   if(action==='upload-check'){await readUploadReceipt(id);this.setData({uploadItems:uploadQueueView(),notice:'已独立核对原文件字节和摘要；没有重新上传。'});return;}
   if(action==='upload-finish'){await finishOriginalUpload(id);this.setData({notice:'原文件已完成并核对关联；没有创建第二个上传。'});await this.refresh();return;}
   if(action==='upload-abandon'){if(!await confirm('放弃未完成的原上传','只放弃这个原upload；已完成原件不能在这里删除。未完成接收副本会清理并释放其预留额度。','放弃此上传'))return;await abandonOriginalUpload(id);await this.refresh();return;}
   if(action==='upload-resume'){const receipt=await readUploadReceipt(id);if(!receipt.can_resume)throw new Error('原上传当前不能续传，请先核对回执。');
    if(!state.capability?.flags[receipt.role==='TEMPLATE'?'template_input':'file_input'])throw new Error('当前环境未开放此文件能力，不能续传。');
    const selected=receipt.mime.startsWith('image/')?await chooseImage():await chooseOffice();if(!selected.path)throw new Error('未选择原文件。');const bytes=await fileBytes(selected.path);
    await resumeOriginalUpload(id,selected.path,bytes.length,sha256(bytes));await finishOriginalUpload(id);await this.refresh();return;}
   if(action==='prepare-rework'){if(!state.run)throw new Error('请从原结果选择问题。');const r=await prepareRework(state.run.run_id,this.key('rework-session'),this.key('rework-request'),config.skillReleaseId);state.reworkSession={session_id:r.session_id};state.reworkForRun=state.run.run_id;this.done('rework-session');remember();await this.refresh();return;}
  if(action==='toggle-files'){this.setData({moreFiles:!this.data.moreFiles});return;}
  if(action==='toggle-record'){this.setData({expandedRecord:this.data.expandedRecord===id?'':id});return;}
  if(action==='edit-field'){this.setData({expandedField:this.data.expandedField===id?'':id});return;}
  if(action==='prepare-correction'){
   const r=await businessTransport('/runs/'+state.run.run_id+'/correction-sessions','POST',{client_request_id:this.key('correction-request'),skill_release_id:config.skillReleaseId},this.key('correction-session'));
   this.done('correction-session');clearDraft(true);state.correction=true;state.session=await api('/agent-sessions/'+r.session_id);remember();await navigate('MP01');return;
  }
  if(action==='start-correction'){
   const authorization=this.data.correction?.authorization;if(authorization?.status!=='APPROVED'||!state.quote?.quote_id)throw new Error('请先查看估费，并等待原单纠错审核通过。');const p=await readPlan();
   state.run=await businessTransport('/corrections/'+authorization.authorization_id+'/runs','POST',{session_id:state.session.session_id,contract_id:p.contract_id,plan_hash:p.plan.plan_hash,quote_id:state.quote.quote_id},this.key('start-correction'));
   this.done('start-correction');remember();await navigate('MP05');return;
  }
   if(action==='toggle-calculation'){this.setData({calculationOpen:!this.data.calculationOpen});return;}
   if(action?.startsWith('calc-mode-')){this.setData({calcMode:action.slice(10)});return;}
   if(action?.startsWith('calc-op-')){this.setData({calcOp:action.slice(8)});return;}
   if(['calc-target','calc-left','calc-right','calc-guard'].includes(action)){const key={'calc-target':'calcTarget','calc-left':'calcLeft','calc-right':'calcRight','calc-guard':'calcGuard'}[action];this.setData({[key]:id});return;}
   if(action?.startsWith('rounding-')){const rounding=action.slice(9);if(!['NONE','HALF_UP','HALF_EVEN'].includes(rounding))throw new Error('不支持此舍入策略。');const draft=clone(this.data.draft);draft.rounding=rounding;this.setData(editorView(draft));return;}
   if(action==='apply-calculation'){
    const draft=clone(this.data.draft);if(!draft)throw new Error('请先载入规范。');const rule=valueRuleFromForm(draft,this.data,uuid()),target=draft.fields.find(f=>f.field_id===this.data.calcTarget);
    if(target.value_rule&&!await confirm('替换已设计算规则','只替换本字段草稿规则。提交后须重新分析、采用并确认；历史结果不变。','替换草稿规则'))return;
    target.value_rule=rule;this.setData({...editorView(draft),notice:'计算规则已加入草稿，服务端仍须核验单位、精度、依赖和预算；未生成或修改任何事实。'});return;
   }
   if(action==='clear-calculation'){
    const draft=clone(this.data.draft),target=draft?.fields.find(f=>f.field_id===id);if(!target?.value_rule)return;
    if(!await confirm('清除字段计算规则','只移除此草稿规则，提交后须重新分析确认。不会自动删掉其他引用或修改旧结果。','清除此规则'))return;delete target.value_rule;this.setData(editorView(draft));return;
   }
  if(action==='add-field'||action==='remove-field'||action==='field-up'||action==='field-down'||action?.startsWith('field-toggle-')||action?.startsWith('field-type-')||action==='remove-rule'||action==='add-rule'){
   const draft=clone(this.data.draft);if(!draft)throw new Error('请等待规范加载。');const index=draft.fields.findIndex(f=>f.field_id===id),field=draft.fields[index];
   if(action==='add-field'){if(draft.fields.length>=50)throw new Error('本次规范最多包含 50 个字段。');draft.fields.push({field_id:'field_'+uuid(),label:'新字段 '+(draft.fields.length+1),order:draft.fields.length,type:'TEXT',required:false,nullable:true,unit:null,description:''});}
   if(action==='remove-field'){if(draft.fields.some(f=>f.field_id!==id&&valueDependencies(f.value_rule).includes(id)))throw new Error('其他已设计算依赖此字段，请先明确调整相应规则。');if(draft.identity_keys.includes(id))throw new Error('该字段用于识别记录，请通过文字调整说明同时修改识别规则。');draft.fields=draft.fields.filter(f=>f.field_id!==id);}
   if(action==='field-up'&&index>0)[draft.fields[index-1],draft.fields[index]]=[draft.fields[index],draft.fields[index-1]];
   if(action==='field-down'&&index>=0&&index<draft.fields.length-1)[draft.fields[index+1],draft.fields[index]]=[draft.fields[index],draft.fields[index+1]];
   if(action?.startsWith('field-toggle-')&&field){const property=action.slice(13);field[property]=!field[property];}
   if(action?.startsWith('field-type-')&&field){const type=action.slice(11);if(field.value_rule)throw new Error('请先明确清除计算规则，再切换字段类型；不会自动丢失规则。');if(field.text_format&&!['TEXT','ENUM'].includes(type))throw new Error('请先明确清除文本格式，再切换为非文本类型；不会自动丢失已设约束。');field.type=type;delete field.scale;delete field.enum_values;delete field.closed_enum;if(field.type==='ENUM'){field.enum_values=[];field.closed_enum=true;}}
   if(action==='remove-rule')draft.rules.splice(Number(id),1);if(action==='add-rule')draft.rules.push(ruleFromForm(draft,this.data));
   draft.fields.forEach((f,i)=>{f.order=i;});this.setData(editorView(draft));return;
  }
  if(action?.startsWith('rule-kind-')){this.setData({ruleKind:action.slice(10)});return;}
  if(action?.startsWith('rule-compare-')){this.setData({ruleComparator:action.slice(13)});return;}
  if(action==='rule-field'||action==='rule-target'){this.setData({[action==='rule-field'?'ruleField':'ruleTarget']:id});return;}
  if(action==='edit-template'){await navigate('MP07',{template:id});return;}
  if(action==='save-template-version'){
   if(!this.data.name.trim())throw new Error('请填写规范名称。');if(!await confirm('保存规范的新版本','请确认字段说明和规则中没有具体记录或个人资料。历史任务仍使用各自已确认的版本。','保存新版本'))return;
   const policy=await api('/privacy/policies?environment='+environment().provider+'_'+environment().os,'GET',null,null,true);
   const consent=await this.write('template-version-consent','/privacy/consents',{policy_version:policy.policy_version,scopes:['SAVE_PRIVATE_TEMPLATE'],action:'GRANT'});
   const template=state.selectedTemplate;await this.write('template-version','/private-templates/'+template.template_id+'/versions',{expected_template_version:template.version,name:this.data.name,schema:this.data.draft,policy_consent_id:consent.consent_id});
   await navigate('MP14');return;
  }
  if(action==='filter-blocker'||action==='filter-all'){this.setData({filter:action==='filter-blocker'?'BLOCKER':''});await this.refresh();return;}
  if(action==='mode-discover'||action==='mode-provided'){if(action==='mode-discover'&&state.session?.required_input_mode==='PROVIDED')throw new Error('本次范围复核先沿用原规范。需要改规则请在分析后明确调整。');if(state.task)throw new Error('当前任务已经提交，切换模式请新建会话。');state.draftMode=action==='mode-discover'?'DISCOVER':'PROVIDED';this.setData({mode:state.draftMode});return;}
  if(action?.startsWith('go-')){await navigate(action.slice(3));return;}
  if(action==='new'){
   if(state.session&&!['CLOSED','FAILED','CANCELED','INITIALIZATION_FAILED'].includes(state.session.status)){
    if(!await confirm('已有整理会话','继续新建会话前关闭当前会话。原始资料会清理，已保存结果继续保留。','关闭并新建'))return;
    await this.write('close-old','/agent-sessions/'+state.session.session_id+'/close',{expected_version:state.session.version,reason:'用户新建整理会话'});}
   clearDraft();const r=await this.write('new','/agent-sessions',{client_request_id:this.key('session-request'),skill_release_id:config.skillReleaseId});
   state.session=await api('/agent-sessions/'+r.session_id);this.setData({text:'',goal:'',notice:'正在准备会话，完成后即可提交资料。'});await this.refresh();return;
  }
  if(action==='add-text'){
   const task=await this.ensureTask();if(!this.data.text.trim())throw new Error('请先粘贴需要整理的文字。');
   const added=await this.write('add-text','/tasks/'+task.task_id+'/sources',{role:'SOURCE',text:this.data.text,expected_task_version:task.version});
    this.setData({text:'',notice:added.reused_existing?'清单中已有相同内容，未重复添加。若代表另一笔业务，请在该资料下选择“另计一次”。':'文字资料已接收。'});await this.refresh();return;
  }
  if(action==='add-image'||action==='add-office'||action==='add-template'){
   if(!state.capability?.flags[action==='add-template'?'template_input':'file_input'])throw new Error('当前平台构建尚未开放文件入口，可先粘贴文字。');
   const task=await this.ensureTask(),selected=action==='add-image'?await chooseImage():await chooseOffice();if(!selected.path)throw new Error('未选择文件。');
   const bytes=await fileBytes(selected.path),role=action==='add-template'?'TEMPLATE':'SOURCE';
   if(bytes.length>(role==='TEMPLATE'?5000000:20000000))throw new Error('文件超过本次大小限制。');
   const png=bytes[0]===137&&bytes[1]===80,jpeg=bytes[0]===255&&bytes[1]===216,pdf=bytes[0]===37&&bytes[1]===80,zip=bytes[0]===80&&bytes[1]===75;
   const ext=selected.name.toLowerCase().split('.').pop(),mime=png?'image/png':jpeg?'image/jpeg':pdf?'application/pdf':zip&&ext==='docx'?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':zip?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':ext==='csv'?'text/csv':'text/plain';
    await refreshUploads();const digest=sha256(bytes),existing=matchingUpload(role,bytes.length,digest);
    const same=role==='SOURCE'&&task.sources.find(s=>s.role==='SOURCE'&&s.status==='RECEIVED'&&s.sha256===digest&&s.bytes===bytes.length);
    if(same){
     if(existing){
      const receipt=await readUploadReceipt(existing.upload_id);
      if(receipt.status!=='COMPLETED'||!receipt.linked||receipt.source_id!==same.source_id)throw new Error('原上传未核实，请先检查文件回执。');
     }else{
      // A paste or a surviving independent occurrence has no active transfer. Recheck its bytes on the Host.
      const receipt=await this.write('reuse-'+same.source_id+'-'+task.version,'/tasks/'+task.task_id+'/sources',
       {role:'SOURCE',source_id:same.source_id,expected_task_version:task.version});
      if(!receipt.reused_existing||receipt.task_version!==task.version||receipt.received_source?.source_id!==same.source_id||receipt.received_source.sha256!==digest)throw new Error('没有核实原资料，请刷新清单。');
     }
     await this.refresh();
     if(state.task?.task_id!==task.task_id||!state.task.sources.some(s=>s.source_id===same.source_id&&s.sha256===digest))throw new Error('当前资料范围已变化，请核对清单。');
     this.setData({notice:'已核对清单中的相同资料，没有再上传。若代表另一笔业务，请在原资料下选择“另计一次”。'});return;
    }
    if(existing){const receipt=await readUploadReceipt(existing.upload_id);
     if(receipt.can_resume){if(!await confirm('找到同一文件的原上传','沿用原upload续传，不创建第二个上传。服务器会核对大小和摘要。','继续原上传'))return;await resumeOriginalUpload(existing.upload_id,selected.path,bytes.length,digest);await finishOriginalUpload(existing.upload_id);}
     else if(receipt.status==='RECEIVED'||receipt.status==='COMPLETED')await finishOriginalUpload(existing.upload_id);
     else throw new Error('同一原上传仍待核对或已损坏，请先查询回执或明确放弃未完成项。');
    }else{const grant=await this.write('upload-grant','/tasks/'+task.task_id+'/upload-sessions',{name:selected.name,bytes:bytes.length,sha256:digest,mime,role});
     await transferOriginalUpload(selected.path,grant);await finishOriginalUpload(grant.upload_id);}

   if(action==='add-template'){state.selectedPrivateVersion=null;state.privateApplied=null;}
   await this.refresh();return;
  }
  if(action==='remove-source'){if(!await confirm('移除资料','只从当前任务的确认范围移除此项，后续方案与费用需要重新确认。','移除资料'))return;
   await api('/tasks/'+state.task.task_id+'/sources/'+id+'?expected_task_version='+state.task.version,'DELETE',null,this.key('remove-'+id));this.done('remove-'+id);await this.refresh();return;}
  if(action==='clear-sources'){if(!writable())throw new Error('当前会话不可调整资料。');const sources=state.task?.sources.filter(s=>s.role!=='TEMPLATE')??[];if(!sources.length)return;
   if(!await confirm('清空来源资料','移除本次全部来源资料；规范文件保留。后续方案和未付报价需要重新确认。','清空资料'))return;
   try{for(const source of sources){await refreshTask();await api('/tasks/'+state.task.task_id+'/sources/'+source.source_id+'?expected_task_version='+state.task.version,'DELETE',null,this.key('remove-'+source.source_id));this.done('remove-'+source.source_id);}}finally{await this.refresh();}return;}
  if(action==='analyze'){
   if(state.selectedPrivateVersion&&(state.privateApplied?.task_id!==state.task?.task_id||state.privateApplied?.version_id!==state.selectedPrivateVersion.template_version_id))throw new Error('请先明确同意将所选精确规范版本用于本次任务。');
   const task=await this.ensureTask();if(!state.consent){await navigate('MP17');this.setData({notice:'请先阅读并确认资料处理用途，再回来开始分析。'});return;}
   await this.write('analyze','/tasks/'+task.task_id+'/preflight',{agent_session_id:state.session.session_id,source_set_version:task.source_set_version,goal_version:task.goal_version});await navigate('MP05');return;
  }

  if(action==='toggle-change'){this.setData({expandedChange:this.data.expandedChange===id?'':id});return;}
  if(action==='acknowledge-change'){if(!this.data.change)throw new Error('请先读取当前完整差异。');this.setData({changeAcknowledged:!this.data.changeAcknowledged});return;}
  if(action==='adopt'){
   const p=state.proposal,t=await refreshTask();if(!p)throw new Error('规范草案尚未准备好。');
   const change=p.change_preview?.schema_change;if(change&&(!this.data.changeAcknowledged||this.data.change?.sha256!==change.sha256))throw new Error('请展开审阅完整差异，核对样本与未知范围后明确确认。');
   await this.write('adopt','/tasks/'+t.task_id+'/schema-adoptions',{...(change?{expected_change_sha256:change.sha256}:{}),session_id:state.session.session_id,expected_proposal_version:p.version,expected_source_set_version:t.source_set_version,expected_goal_version:t.goal_version});
   await navigate('MP04');return;
  }
  if(action==='revise-schema'||action==='save-schema-edit'||action==='revise-goal'){
   const p=state.proposal,t=state.task;if(!p||!t)throw new Error('请先载入当前草案。');
   let request={expected_proposal_version:p.version,expected_task_version:t.version,expected_source_set_version:t.source_set_version,expected_goal_version:t.goal_version};
   if(action==='save-schema-edit'){const patch=schemaPatch(this.originalSchema,this.data.draft);if(!patch.length)throw new Error('还没有修改字段、规则或行对象。');request={...request,patch};}
   else if(action==='revise-goal'){if(!this.data.revisionGoalDirty||this.data.revisionGoal===(t.goal??''))throw new Error('用途尚未改变。');request={...request,new_goal:this.data.revisionGoal,instruction:'按用户明确的新用途重新分析全部已提交资料，并提交完整差异供确认。'};}
   else {if(!this.data.instruction.trim())throw new Error('请说明需要调整的字段、规则或一行代表的对象。');request={...request,instruction:this.data.instruction};}
   if(!await confirm('重新分析并使旧确认失效','此修改使用本会话剩余调整额度。旧方案、采用和未付报价不能继续使用；重新分析后需明确审阅差异、采用规范并确认新费用。','提交调整'))return;
   await this.write(action,'/tasks/'+t.task_id+'/schema-proposal/revisions',request);state.quote=null;state.confirmation=null;state.plan=null;state.proposal=null;this.setData({change:null,changeAcknowledged:false,revisionGoalDirty:false,notice:'调整已提交，请等待全部资料重新分析，再审阅差异。'});
   await navigate('MP05');return;
  }

  if(action==='confirm-plan'){
   if(!state.consent)throw new Error('请先在隐私与数据管理中确认资料处理用途。');const t=await refreshTask(),p=await readPlan();
   if(!p.binding_id)throw new Error('请先采用本次推荐规范。');
   if(p.contract_id)state.confirmation={contract_id:p.contract_id,contract_hash:p.contract_hash,confirmed_plan:p.plan};
   else state.confirmation=await this.write('confirm-plan','/tasks/'+t.task_id+'/confirmations',{session_id:state.session.session_id,plan_id:p.plan.plan_id,plan_version:p.plan.version,plan_hash:p.plan.plan_hash,binding_id:p.binding_id,
    policy_consent_id:state.consent,expected_versions:{task_version:t.version,source_set_version:t.source_set_version,goal_version:t.goal_version}});
   state.quote=await this.write('quote','/tasks/'+t.task_id+'/quotes',{session_id:state.session.session_id,contract_id:state.confirmation.contract_id,confirmed_plan_id:p.plan.plan_id,plan_hash:p.plan.plan_hash,origin_environment:environment()});
   this.setData({quote:state.quote,notice:state.quote.access_mode==='PAID'?'请核对费用与交付内容，再到原平台付款。':'当前环境尚未开放收费批量产出。'});await this.refresh();return;
  }
  if(action==='close-session'){
   if(!state.session||!await confirm('结束本次会话','将停止并清理本次临时资料与环境。已保存结果保留；若原平台之后确认付款，将核对原订单退款。','结束会话'))return;
   await this.write('close-session','/agent-sessions/'+state.session.session_id+'/close',{expected_version:state.session.version,reason:'用户结束本次会话'});await this.refresh();return;
  }
  if(action==='reconfirm-original-order'){
   if(!state.order)throw new Error('请先查询原订单。');const originalId=state.order.order_id;await this.readOriginalRecovery();const original=this.data.orderRecovery;
   if(!original?.canReconfirm)throw new Error('原单尚不能安全重确认，请先核对付款／关单事实。');
   if(!await confirm('停止旧单新收银并重新确认','此操作消耗原会话剩余调整额度，不延长闲置期限。旧单永久只查，不会复用旧订单、自动付款或跨平台付款。需重新分析全部资料、审阅差异、采用规范并明确新费用；晚到付款仍按原订单事实处置。','明确重新分析与确认'))return;
   if(state.order?.order_id!==originalId||original.order_id!==originalId)throw new Error('原单已变化，请重新读取恢复凭据。');
   const result=await businessTransport('/orders/'+originalId+'/reconfirm','POST',{expected_order_version:original.order_version,expected_task_version:original.task_version,expected_session_version:original.session_version,confirm:true},this.key('reconfirm-original-order'));
   if(result?.order_id!==originalId||result.old_order_reused!==false||result.batch_started!==false||[result.task_id,result.session_id,result.operation_id].some(id=>typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id)))throw new Error('恢复回执不可核对，请查询原动作，不能重复提交。');
   this.done('reconfirm-original-order');state.quote=null;state.confirmation=null;state.plan=null;state.proposal=null;state.order=null;state.run=null;this.route={};this.setData({order:null,orderRecovery:null,canRun:false,canCheckout:false,notice:'旧单已停止新收银，正在重新分析。完成后请审阅差异、重新确认费用；未自动付款。'});
   state.task=await api('/tasks/'+result.task_id);state.session=await api('/agent-sessions/'+result.session_id);remember();await navigate('MP05');return;
  }
  if(action==='checkout'||action==='continue-checkout'){
   if(state.correction)throw new Error('原单纠错请走售后审核与原实付权益核验。');
   if(!state.order){if(!state.quote?.quote_id||!state.confirmation)throw new Error('请先确认当前方案与费用。');
    state.order=await this.write('order','/orders',{quote_id:state.quote.quote_id,contract_hash:state.confirmation.contract_hash});remember();}
   state.order=await api('/orders/'+state.order.order_id);remember();if(!checkoutEnabled(state.order))throw new Error('当前原订单不能继续收银，请查询原单或联系售后；不会改用其他平台付款。');
   const checkout=await this.write('checkout','/orders/'+state.order.order_id+'/checkout',{expected_channel:provider});
   try{await pay(checkout.provider_checkout_payload);}finally{state.order=await api('/orders/'+state.order.order_id);remember();this.setData({order:state.order,orderRecovery:null,canRun:runEnabled(state.order),canCheckout:checkoutEnabled(state.order),tradeUnavailable:['NOT_CREATED','PENDING'].includes(state.order.payment_status)&&!checkoutEnabled(state.order),notice:'收银操作已返回。是否实付以原平台查单为准。'});}return;
  }
  if(action==='start-run'){
   if(!state.order)throw new Error('请先查询原订单。');state.order=await api('/orders/'+state.order.order_id);if(!runEnabled(state.order))throw new Error('当前原实付权益不能新开生产，请核对原订单、退款及任务状态。');
   const context=await orderContext(state.order.order_id);state.task=await api('/tasks/'+context.task_id);state.session=await api('/agent-sessions/'+context.session_id);
   const p=await readPlan();state.run=await this.write('start-run','/tasks/'+state.task.task_id+'/runs',{session_id:state.session.session_id,contract_id:p.contract_id,order_id:state.order.order_id,confirmed_plan_hash:p.plan.plan_hash});remember();await navigate('MP05');return;
  }
  if(action==='view-task'){state.task=await api('/tasks/'+id);state.session=await api('/agent-sessions/'+state.task.agent_session_id);state.run=null;state.proposal=null;remember();await navigate(state.task.current_result_version?'MP08':'MP05');return;}
  if(action==='view-order'){state.order=await api('/orders/'+id);const c=await orderContext(id);state.task=await api('/tasks/'+c.task_id);state.session=await api('/agent-sessions/'+c.session_id);state.run=null;state.proposal=null;state.quote=null;state.confirmation=null;state.resultSchema=null;remember();await navigate('MP16',{order:id});return;}
  if(action==='issue'){state.selectedIssue=this.data.issues.find(i=>i.issue_id===id);await navigate('MP10');return;}
  if(action==='evidence'){await navigate('MP11',{evidence:id});return;}
  if(action==='decision-preview'){
   const i=this.data.issue;if(!this.data.selectedAction)throw new Error('请选择补充、来源选项或继续保留待确认。');
   let d={issue_id:i.issue_id,record_id:i.record_id,field_id:i.field_id,action:this.data.selectedAction};
   if(d.action==='USER_VALUE'){if(!this.data.value.trim())throw new Error('请输入明确的补充值。');const field=state.resultSchema?.fields.find(f=>f.field_id===i.field_id);
    let value=this.data.value;if(field?.type==='INTEGER'){value=Number(value);if(!Number.isSafeInteger(value))throw new Error('请提供有效的安全整数。');}if(field?.type==='BOOLEAN'){if(!['true','false'].includes(value))throw new Error('布尔字段填写 true 或 false。');value=value==='true';}d.user_value=value;}
   if(d.action==='CHOOSE_EVIDENCE')d.evidence_id=this.data.selectedEvidence;
   const r=await this.write('decision-preview','/runs/'+state.run.run_id+'/decision-previews',{expected_result_version:state.run.result_version,decisions:[d],scope:{target_record_ids:[i.record_id]}});this.setData({decisionPreview:r});return;
  }
  if(action==='decision-submit'){
   const p=this.data.decisionPreview;if(!p)throw new Error('请先预览本次修改影响。');
   const r=await this.write('decision-submit','/runs/'+state.run.run_id+'/decisions',{preview_id:p.preview_id,preview_hash:p.preview_hash,expected_result_version:state.run.result_version});
   clearDraft(true);state.session=await api('/agent-sessions/'+r.new_session_id);remember();await navigate('MP01');return;
  }
  if(action==='copy-file-link'){
   if(!state.capability?.flags.export)throw new Error('当前构建尚未通过结果领取能力验证。');
   const file=this.data.files.find(f=>f.artifact_id===id);if(!file)throw new Error('请刷新文件列表。');
   if(!await confirm('复制此文件的短期领取链接','此链接五分钟内有效，持有链接的人可以领取该文件。请只在自己的设备或可信接收方使用。','复制链接'))return;
   const link=await this.write('copy-link-'+id,'/artifacts/'+id+'/download-link',{expected_result_version:state.run.result_version});await copyFileLink(link.signed_url);
   this.setData({notice:'已复制五分钟领取链接，可在自己的浏览器领取文件。到期后可再次生成；本次复制不表示文件已经保存。'});return;
  }
  if(action==='download'){
   if(!state.capability?.flags.export)throw new Error('当前构建尚未通过结果领取能力验证，请保留任务后稍后领取。');
   const file=this.data.files.find(f=>f.artifact_id===id),attempt=uuid();if(!file)throw new Error('文件信息已更新，请刷新。');
   const observe=async(status)=>this.write('export-'+status,'/artifacts/'+id+'/export-attempts',{client_attempt_id:attempt,observed_action:status,receipt_source:'CLIENT',environment:environment(),observed_at:new Date().toISOString()});
   const link=await this.write('download-link','/artifacts/'+id+'/download-link',{expected_result_version:state.run.result_version});this.localFile=await fetchFile(link.signed_url);await observe('FETCHED');
   const bytes=await fileBytes(this.localFile);if(bytes.length!==file.bytes||sha256(bytes)!==file.sha256)throw new Error('文件完整性校验失败，请重新领取。');
   this.setData({notice:'文件已下载并校验。打开文件不等于已经保存到其他位置。'});
   this.lastDownload={file,attempt};if(file.name.endsWith('.xlsx')){await observe('OPEN_REQUESTED');await openFile(this.localFile);await observe('OPENED');}return;
  }
  if(action==='saved-confirmed'){if(!this.localFile||!this.lastDownload)throw new Error('请先领取文件。');
   const {file,attempt}=this.lastDownload;await this.write('export-user-confirmed','/artifacts/'+file.artifact_id+'/export-attempts',{client_attempt_id:attempt,observed_action:'USER_CONFIRMED',receipt_source:'USER',environment:environment(),observed_at:new Date().toISOString()});
   this.setData({notice:'已记录你的保存确认。结果文件仍可从此任务再次领取。'});return;}
  if(action==='save-template'){
   if(!this.data.name.trim())throw new Error('请填写规范名称。');const policy=await api('/privacy/policies?environment='+environment().provider+'_'+environment().os,'GET',null,null,true);
   if(!await confirm('保存为我的规范','仅保存字段和规则。请确认名称、字段说明与规则中没有本次具体事实或个人资料。','保存规范'))return;
   const consent=await this.write('template-consent','/privacy/consents',{policy_version:policy.policy_version,scopes:['SAVE_PRIVATE_TEMPLATE'],action:'GRANT'});
   await this.write('save-template','/private-templates',{binding_id:state.run.binding_id,name:this.data.name,policy_consent_id:consent.consent_id});this.setData({notice:'规范已保存，仅当前账号可见。'});return;
  }
  if(action==='delete-template'){const t=this.data.templates.find(x=>x.template_id===id);if(!await confirm('删除私有规范','停止以后复用此规范。已经绑定的历史任务快照继续保留。','删除规范'))return;
   await api('/private-templates/'+id+'?expected_template_version='+t.version,'DELETE',null,this.key('delete-template-'+id));this.done('delete-template-'+id);await this.refresh();return;}
  if(action==='consent'||action==='withdraw'){
   const r=await this.write('process-consent','/privacy/consents',{policy_version:this.data.policy.policy_version,scopes:['PROCESS_DATA'],action:action==='consent'?'GRANT':'WITHDRAW'});
   state.consent=action==='consent'?r.consent_id:null;this.setData({notice:action==='consent'?'已确认资料处理用途，请返回继续整理。':'已撤回新的资料处理授权，运行中的任务将停止并清理。'});return;
  }
  if(action==='delete-task'||action==='delete-account'){
   if(action==='delete-task'&&!state.task)throw new Error('请先选择需要删除的任务。');
   if(!await confirm(action==='delete-task'?'删除任务资料与结果':'注销账号',action==='delete-task'?'立即撤销访问，并清理本任务的原始资料、结果与相关摘录。此操作无法恢复。':'停止全部任务并删除账号资料、结果和私有规范。必要支付、退款和删除凭据按说明保留。','确认删除'))return;
   const r=await this.write('delete','/data-deletion-requests',{resource_scope:{kind:action==='delete-task'?'TASK_CONTENT':'ACCOUNT',resource_ids:action==='delete-task'?[state.task.task_id]:[]},confirmation:true});rememberDeletion(r);clearDraft();this.setData({deletion:r,task:null,session:null,records:[],sources:[],fields:[],draft:null,text:'',goal:'',note:'',notice:'访问已撤销，正在清理所选资料。'});return;
  }
  if(action==='deletion-status'){if(this.data.deletion)this.setData({deletion:await api('/data-deletion-requests/'+this.data.deletion.deletion_request_id)});return;}
  if(action==='retry-deletion'){const job=this.data.deletion;if(!job||job.status!=='PARTIAL_FAILED')return;
   const result=await businessTransport('/data-deletion-requests/'+job.deletion_request_id+'/retry','POST',{},this.key('retry-deletion'));this.done('retry-deletion');rememberDeletion(result);this.setData({deletion:result});return;}
  if(action==='cancel'){
   if(!state.run)throw new Error('当前没有生产中的任务。');if(!await confirm('停止整理','停止后会清理本次环境，已保存结果保留。未交付部分按原订单核对退款。','停止整理'))return;
   await this.write('cancel','/runs/'+state.run.run_id+'/cancel',{expected_run_version:state.run.version,reason:'用户停止整理'});await this.refresh();return;
  }
  if(action==='refund'){
   if(!state.order)throw new Error('请选择原订单。');if(!this.data.canRefund||!refundSummaryView(state.order).canRefund)throw new Error('请先核对原订单的退款请求与可退余额。');if(!await confirm('申请原路退款','可退金额与状态以原支付平台核验为准。处理中不表示已经到账。','申请退款'))return;
   await this.write('refund','/orders/'+state.order.order_id+'/refund-requests',{reason:this.data.note||'用户申请退款',operation_reference:this.key('refund-reference')});await this.refresh();return;
  }
  if(action==='support'){
   if(!this.data.note.trim())throw new Error('请说明遇到的问题，请勿粘贴支付密码或密钥。');
   const r=await this.write('support','/support/tickets',{category:this.data.category,note:this.data.note,content_access_opt_in:this.data.supportAccess,...(state.task?{task_id:state.task.task_id,expected_task_version:state.task.version}:{})});
   this.setData({notice:'问题已记录，编号 '+r.ticket_id,note:''});return;
  }
  if(action==='support-access'){this.setData({supportAccess:!this.data.supportAccess});return;}
  if(action==='load-more'){
   if(!this.data.nextCursor)return;const cursor=encodeURIComponent(this.data.nextCursor);let path,key;
   if(page==='MP13'){path='/tasks?limit=20&cursor='+cursor;key='tasks';}else if(page==='MP14'){path='/private-templates?limit=20&cursor='+cursor+(this.data.name?'&query='+encodeURIComponent(this.data.name):'');key='templates';}
   else if(page==='MP15'){path='/orders?limit=20&cursor='+cursor;key='orders';}
   else{key=page==='MP09'?'issues':'records';path='/runs/'+state.run.run_id+'/'+key+'?result_version='+state.run.result_version+'&limit=20&cursor='+cursor+(this.data.filter?'&severity='+this.data.filter:'');}
   const r=await api(path),items=r.items??r[key];this.setData({[key]:[...this.data[key],...(key==='records'?items.map(x=>recordView(x,state.resultSchema)):key==='issues'?reviewIssueRows(items):items)],nextCursor:r.next_cursor});return;
  }
  throw new Error('此操作当前不可用，请刷新页面后重试。');
 }
};}
