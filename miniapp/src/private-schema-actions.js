import {state,api,businessTransport,remember,refreshTask,rememberDeletion} from './client.js';
import {environment,navigate,confirm} from './platform.js';
import {privateHistoryView,privateVersionView} from './private-schema-view.js';
const writable=()=>state.session&&['READY_FOR_INPUT','INPUT_RECEIVED','WAITING_CONFIRMATION','QUOTABLE'].includes(state.session.status);
const path=id=>'/private-templates/'+id;
export async function loadPrivateHistory(page,id,cursor){
 if(!cursor)page.setData({templateHistory:null,historyRows:[],historyCursor:null,historyTemplateId:id,privateVersion:null,privateFieldOpen:'',privateGlobalsOpen:false,privateName:''});
 const result=privateHistoryView(await businessTransport(path(id)+'/versions?limit=10'+(cursor?'&cursor='+encodeURIComponent(cursor):'')),id);
 if(cursor&&(page.data.historyTemplateId!==id||page.data.templateHistory?.snapshot_version!==result.snapshot_version))throw new Error('历史快照已变化，请重新打开版本历史。');
 const rows=cursor?[...page.data.historyRows,...result.versions]:result.versions;
 if(new Set(rows.map(v=>v.template_version_id)).size!==rows.length)throw new Error('版本分页存在重复，请重新读取。');page.setData({templateHistory:result,historyRows:rows,historyCursor:result.next_cursor,historyTemplateId:id});
}
export async function loadPrivateVersion(page,id,versionId){
 page.setData({privateVersion:null,privateFieldOpen:'',privateGlobalsOpen:false});const view=privateVersionView(await businessTransport(path(id)+'/versions/'+versionId),id,versionId);page.setData({privateVersion:view,privateName:page.data.privateName||view.name});return view;
}
async function policy(){return api('/privacy/policies?environment='+environment().provider+'_'+environment().os,'GET',null,null,true);}
async function fresh(page,chosen){const exact=await loadPrivateVersion(page,chosen.template_id,chosen.template_version_id);if(exact.content_sha256!==chosen.content_sha256)throw new Error('所选版本摘要已变化，请重新选择。');return exact;}
export async function privateSchemaAction(action,id){
 if(action==='template-history'||action==='use-template'){await loadPrivateHistory(this,id);return true;}
 if(action==='more-template-history'){if(this.data.historyCursor)await loadPrivateHistory(this,this.data.historyTemplateId,this.data.historyCursor);return true;}
 if(action==='read-template-version'){if(!this.data.historyRows.some(v=>v.template_version_id===id))throw new Error('请从当前历史快照选择版本。');await loadPrivateVersion(this,this.data.historyTemplateId,id);return true;}
 if(action==='toggle-private-field'){this.setData({privateFieldOpen:this.data.privateFieldOpen===id?'':id});return true;}
 if(action==='toggle-private-globals'){this.setData({privateGlobalsOpen:!this.data.privateGlobalsOpen});return true;}
 if(action==='close-template-history'){this.setData({templateHistory:null,historyRows:[],historyCursor:null,historyTemplateId:'',privateVersion:null,privateName:''});return true;}
 if(action==='select-private-version'){
  const chosen=this.data.privateVersion;if(!chosen)throw new Error('请先打开需要复用的历史版本并核对定义。');const exact=await fresh(this,chosen);
  if(!await confirm('选择这个规范版本','选择 v'+exact.version+'，稍后仍需在已准备好的本次会话中明确同意复用。不会自动分析、付款或替换为最新版本。','选择此版本'))return true;
  state.selectedPrivateVersion=exact;state.privateApplied=null;state.draftMode='PROVIDED';this.setData({mode:state.task?.mode??'PROVIDED'});await navigate('MP03');return true;
 }
 if(action==='prepare-private-session'){
  const chosen=state.selectedPrivateVersion,owner=state.accountId,oldId=state.session?.session_id;if(!chosen)throw new Error('请先选择私有规范版本。');
  this.setData({mode:'PROVIDED'});await this.act('new');if(state.accountId!==owner)throw new Error('账号已变化，请重新选择本人规范。');
  if(state.session?.session_id&&state.session.session_id!==oldId){state.selectedPrivateVersion=chosen;state.draftMode='PROVIDED';this.setData({mode:'PROVIDED',privateVersion:chosen,privateApplied:false,notice:'新会话正在完整准备；尚未提交所选规范或任何资料。'});await this.refresh();}return true;
 }
 if(action==='clear-private-selection'){
  if(state.privateApplied&&state.privateApplied.task_id===state.task?.task_id)throw new Error('这个版本已成为当前规范输入；需要修改请重新选择并明确应用。');state.selectedPrivateVersion=null;state.privateApplied=null;this.setData({privateVersion:null,privateApplied:false,fields:[]});await this.refresh();return true;
 }
 if(action==='copy-private-version'){
  const chosen=this.data.privateVersion,name=this.data.privateName.trim();if(!chosen||!name)throw new Error('请打开版本并填写独立副本名称。');const exact=await fresh(this,chosen);
  if(!await confirm('复制为独立私有规范','只复制 v'+exact.version+' 的完整字段和规则，不复制记录、证据、来源或任务权益。副本以后独立编辑；请确认名称和规则没有具体个人资料。','明确保存副本'))return true;
  const current=await policy(),consent=await this.write('private-copy-consent','/privacy/consents',{policy_version:current.policy_version,scopes:['SAVE_PRIVATE_TEMPLATE'],action:'GRANT'});
  const result=await businessTransport(path(exact.template_id)+'/copies','POST',{source_version_id:exact.template_version_id,expected_source_sha256:exact.content_sha256,name,policy_consent_id:consent.consent_id,confirm:true},this.key('private-copy'));
  if(!/^[a-f0-9-]{36}$/i.test(result?.template_id??'')||!/^[a-f0-9-]{36}$/i.test(result.template_version_id??'')||result.template_id===exact.template_id)throw new Error('副本回执不可核对，请查询原动作。');this.done('private-copy');this.setData({notice:'已保存独立副本；原规范和已采用任务没有变化。'});await this.refresh();await loadPrivateHistory(this,result.template_id);return true;
 }
 if(action==='apply-private-version'){
  const chosen=state.selectedPrivateVersion;if(!chosen)throw new Error('请先选择需要复用的精确版本。');if(!writable())throw new Error('请先新建会话并等待完整准备完成。');if(!state.consent)throw new Error('请先在隐私与数据确认本次资料处理用途。');const exact=await fresh(this,chosen);
  if(!await confirm('本次复用私有规范 v'+exact.version,'只授权将这个精确版本用于本次任务的完整分析；不表示规则已适合新资料。之后仍需审阅分析和采用规范、确认费用。本次复用同意15分钟内有效，可在隐私与数据撤回未来复用。','同意本次复用'))return true;
  const task=await this.ensureTask(),current=await policy(),consent=await this.write('private-reuse-consent','/privacy/consents',{policy_version:current.policy_version,scopes:['REUSE_PRIVATE_TEMPLATE'],action:'GRANT'});
  await this.write('private-reuse','/tasks/'+task.task_id+'/standard',{private_template_version_id:exact.template_version_id,private_template_sha256:exact.content_sha256,reuse_consent_id:consent.consent_id,expected_task_version:task.version});state.selectedPrivateVersion=exact;state.quote=null;state.confirmation=null;state.proposal=null;state.plan=null;state.privateApplied={task_id:task.task_id,version_id:exact.template_version_id};remember();await refreshTask();await this.refresh();this.setData({notice:'已将所选版本用于当前规范输入。请添加实际资料并完整分析，再审阅确认。'});return true;
 }
 if(action==='delete-private-template'){
  const template=this.data.templates.find(t=>t.template_id===id);if(!template)throw new Error('请从本人当前规范列表选择删除对象。');
  if(!await confirm('删除私有规范的全部历史内容','立即停止该规范的未来复用，清除它保存的所有版本正文与名称。独立复制的规范和已经采用的任务快照继续保留；它们需要分别选择删除。','明确删除规范内容'))return true;
  const result=await this.write('private-delete-'+id,'/data-deletion-requests',{resource_scope:{kind:'PRIVATE_TEMPLATE',resource_ids:[id]},confirmation:true});
  rememberDeletion(result);this.setData({templateHistory:null,historyRows:[],historyCursor:null,privateVersion:null,historyTemplateId:'',privateName:'',notice:'所选规范已停止访问，正在清理全部历史内容；可在隐私与数据查询进度。'});await this.refresh();return true;
 }
 if(action==='withdraw-private-reuse'){
  if(!await confirm('撤回以后复用私有规范','停止已有复用同意用于新的复用请求；已经采用的任务快照和已保存规范继续保留。需要删除内容时请使用主动隐私删除。','撤回复用同意'))return true;
  const current=await policy();await this.write('private-reuse-withdraw','/privacy/consents',{policy_version:current.policy_version,scopes:['REUSE_PRIVATE_TEMPLATE'],action:'WITHDRAW'});this.setData({notice:'已撤回以后复用私有规范的同意；历史快照保留。'});return true;
 }
 return false;
}
