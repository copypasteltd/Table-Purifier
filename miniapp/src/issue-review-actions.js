import {state,api,businessTransport,pendingRecovery,clearDraft,remember} from './client.js';
import {confirm,navigate} from './platform.js';
import {canonical,digestText} from './journal.js';
import {scopedReviewKind,clearIssueReviewPreview,reviewContextView,reviewRequest,reviewPreviewView} from './issue-review-view.js';
import {refreshBulkSession} from './bulk-decision-actions.js';
export async function refreshIssueReview(page){
 const issue=state.selectedIssue,run=state.run,owner=state.accountId,key=run.run_id+':'+run.result_version+':'+issue.issue_id;if(!scopedReviewKind(issue))throw new Error('此问题请按字段决定或联系支持核对。');
 if(page.reviewKey!==key){clearIssueReviewPreview(page);page.setData({reviewContext:null,reviewText:''});page.reviewKey=null;}
 const epoch=page.reviewEpoch;let data;try{data=await businessTransport('/runs/'+run.run_id+'/issues/'+issue.issue_id+'/review-context?result_version='+run.result_version);}catch(error){if(!(epoch===page.reviewEpoch&&owner===state.accountId&&state.run?.run_id===run.run_id&&state.run?.result_version===run.result_version&&state.selectedIssue?.issue_id===issue.issue_id)&&Number.isInteger(error.httpStatus))return;throw error;}
 if(epoch!==page.reviewEpoch||owner!==state.accountId||state.run?.run_id!==run.run_id||state.run?.result_version!==run.result_version||state.selectedIssue?.issue_id!==issue.issue_id)return;
 const view=reviewContextView(data,run,issue,state.resultSchema);if(page.data.reviewPreview&&page.data.reviewPreview.context.context_sha256!==view.context_sha256)clearIssueReviewPreview(page);page.reviewKey=key;page.setData({reviewContext:view});await refreshBulkSession(page);
}
async function write(page,action,path,body){const r=await businessTransport(path,'POST',body,page.key(action));page.done(action);return r;}
export async function issueReviewAction(action){
 if(action==='review-rule-toggle'){this.setData({reviewRuleOpen:!this.data.reviewRuleOpen});return true;}
 if(action==='review-cancel'){clearIssueReviewPreview(this);this.setData({reviewText:''});return true;}
 if(action==='review-ack'){if(!this.data.reviewPreview)throw new Error('请先核对复核影响与原问题状态。');this.setData({reviewAcknowledged:!this.data.reviewAcknowledged});return true;}
 if(action==='review-preview'){
  await refreshBulkSession(this);if(state.reworkForRun!==state.run?.run_id)throw new Error('新会话与原结果不匹配。');const run=state.run,issue=state.selectedIssue,owner=state.accountId,request=reviewRequest(this.data,run,issue,state.reworkSession);clearIssueReviewPreview(this);const epoch=this.reviewEpoch;
  let response;try{response=await write(this,'issue-review-preview','/runs/'+run.run_id+'/issue-review-previews',request);}catch(error){if((epoch!==this.reviewEpoch||owner!==state.accountId||run.run_id!==state.run?.run_id||run.result_version!==state.run?.result_version||issue.issue_id!==state.selectedIssue?.issue_id)&&Number.isInteger(error.httpStatus))return true;throw error;}if(epoch!==this.reviewEpoch||owner!==state.accountId||state.run?.run_id!==run.run_id||state.run?.result_version!==run.result_version||state.selectedIssue?.issue_id!==issue.issue_id)return true;
  this.setData({reviewPreview:reviewPreviewView(response,request,run,issue,state.resultSchema),reviewAcknowledged:false});return true;
 }
 if(action==='review-submit'){
  const p=this.data.reviewPreview;if(!p||!this.data.reviewAcknowledged)throw new Error('请先预览，并明确承认原问题保持开放、原结果不变。');const request=reviewRequest(this.data,state.run,state.selectedIssue,state.reworkSession);if(digestText(canonical(request))!==p.request_sha256||Date.parse(p.preview.expires_at)<=Date.now())throw new Error('复核说明、范围或会话已变化，请重新预览。');
  const owner=state.accountId,run=state.run,epoch=this.reviewEpoch;if(!await confirm('安排 '+p.context.affected_records+' 条范围重新核对','只把你明确填写的说明送入新的完整分析。原阻断继续保留，不删除原记录，不自动改事实或放宽规则。新方案仍需采用、确认、估费和实付核验。','确认安排新分析'))return true;
  if(owner!==state.accountId||run.run_id!==state.run?.run_id||run.result_version!==state.run?.result_version||epoch!==this.reviewEpoch||pendingRecovery())throw new Error('上下文已变化，请重新核对原动作。');
  const r=await write(this,'issue-review-submit','/runs/'+run.run_id+'/issue-reviews',{preview_id:p.preview.preview_id,preview_hash:p.preview.preview_hash,expected_result_version:run.result_version,new_session_id:p.new_session_id,scope_sha256:p.scope_sha256,affected_records:p.context.affected_records,original_result_unchanged_acknowledged:true,confirm:true});
  if(r.new_session_id!==p.new_session_id||r.requires_seven_step_flow!==true)throw new Error('原复核提交回执不可核对，请查询原动作。');if(owner!==state.accountId||run.run_id!==state.run?.run_id||run.result_version!==state.run?.result_version||epoch!==this.reviewEpoch)return true;
  clearDraft(true);state.session=await api('/agent-sessions/'+r.new_session_id);state.draftMode='PROVIDED';remember();clearIssueReviewPreview(this);await navigate('MP01');return true;
 }
 return false;
}
