import { createPage } from '../../miniapp/src/controller.js';
import { components } from '../../miniapp/src/components.js';
import { titles } from '../../miniapp/src/pages.generated.js';
import { state, reset, issue, sampleText,setRefundFixture } from './client.js';
import { navigationMarkup,rootPages,headerTitle } from '../../miniapp/src/navigation.js';
import { brand } from '../../miniapp/src/brand.js';
import {recoveryMarkup} from '../../miniapp/src/recovery-view.js';
import {uploadMarkup} from '../../miniapp/src/upload-view.js';
const templates = __TEMPLATES__, provider = __P07_PROVIDER__;
let current, renderPending = false,stack=[];
const app = document.getElementById('app');
document.title = `${brand.name} · Documentation preview`;
document.getElementById('brand-name').textContent = brand.name;
document.getElementById('brand-description').textContent = brand.description;
const steps = ['创建会话 / Prepare session', '提交资料 / Add sources', 'Agent 分析 / Analyze', '确认规范 / Confirm', '预估费用 / Estimate', '实付后生产 / Produce', '保留结果 / Retain results'];
document.getElementById('provider').textContent = provider === 'ALIPAY' ? '支付宝 · Alipay' : '抖音 · Douyin';
document.getElementById('steps').innerHTML = steps.map((s, i) => `<li data-step="${i + 1}"><span>0${i + 1}</span>${s}</li>`).join('');
function expression(code, scope) {
  try { return Function('scope', `with(scope){return (${code});}`)(scope); } catch { return undefined; }
}
function value(text, scope) {
  const exact = text.match(/^\{\{((?:(?!\}\})[\s\S])+)\}\}$/);
  if (exact) return expression(exact[1], scope);
  return text.replace(/\{\{([\s\S]+?)\}\}/g, (_, code) => expression(code, scope) ?? '');
}
function parse(source) {
  const t = document.createElement('template');
  // Native self-closing custom elements need explicit end tags in the HTML parser.
  t.innerHTML = source.replace(/<([\w-]+)([^<>]*?)\/>/g, (_, tag, attrs) => ['input', 'img', 'br'].includes(tag) ? `<${tag}${attrs}>` : `<${tag}${attrs}></${tag}>`);
  return [...t.content.childNodes];
}
function nodes(list, scope, component = null, slots = null) {
  const result = document.createDocumentFragment();
  for (const source of list) {
    if (source.nodeType === Node.TEXT_NODE) { result.append(document.createTextNode(value(source.textContent, scope) ?? '')); continue; }
    if (source.nodeType !== Node.ELEMENT_NODE) continue;
    if (source.hasAttribute('p:for')) {
      const entries = value(source.getAttribute('p:for'), scope) || [];
      entries.forEach((item, index) => {
        const child = source.cloneNode(true); child.removeAttribute('p:for');
        result.append(nodes([child], { ...scope, [source.getAttribute('p:for-item') || 'item']: item, index }, component, slots));
      }); continue;
    }
    if (source.hasAttribute('p:if') && !value(source.getAttribute('p:if'), scope)) continue;
    const tag = source.tagName.toLowerCase();
    if(tag.startsWith('b-')&&!Object.hasOwn(components,tag))throw new Error('Unregistered native component in preview: '+tag);
    if (tag === 'slot') { if (slots) result.append(nodes(slots.children, slots.scope, slots.component)); continue; }
    if (components[tag]) {
      const props = { title: '', text: '', action: '', itemId: '', variant: '',icon:'',meta:'', disabled: false, loading: false, selected: false, count: 0 };
      for (const attr of source.attributes) props[attr.name === 'itemid' ? 'itemId' : attr.name] = value(attr.value, scope);
      result.append(nodes(parse(components[tag].xml), props, { props, handler: source.getAttribute('onaction') }, { children: [...source.childNodes], scope, component }));
      continue;
    }
    const target = document.createElement(tag==='image'?'img':tag);
    for (const attr of source.attributes) {
      if (attr.name.startsWith('p:') || attr.name.startsWith('on')) continue;
      const v = value(attr.value, scope);
      if (attr.name === 'disabled' || attr.name === 'loading') { if (v) target.setAttribute(attr.name, ''); continue; }
      if (v !== undefined && v !== null) target.setAttribute(attr.name, String(v));
    }
    if (tag === 'input' || tag === 'textarea') target.value = value(source.getAttribute('value') || '', scope) ?? '';
    const tap = source.getAttribute('ontap');
    if (tap) target.addEventListener('click', event => {
      event.stopPropagation(); const e = { currentTarget: { dataset: { ...target.dataset } }, detail: {} };
      if (tap === 'act' && component?.handler) current[component.handler]?.({ detail: { action: component.props.action, id: component.props.itemId } });
      else current[tap]?.(e);
    });
    const input = source.getAttribute('oninput');
    if (input) target.addEventListener('input', () => current[input]?.({ currentTarget: { dataset: { ...target.dataset } }, detail: { value: target.value } }));
    target.append(nodes([...source.childNodes], scope, component, slots)); result.append(target);
  }
  return result;
}
function render() {
  renderPending = false; if (!current) return;
  const id=current.data.page,tabs=navigationMarkup(id);
  const markup = `<b-frame variant="${rootPages.includes(id)?'page-root':''}"><view p:if="{{loading}}" class="notice">正在处理，请稍候……</view><view p:if="{{error}}" class="error">{{error}}<button class="button" data-action="refresh" onTap="onAction">重新读取状态</button></view><b-message text="{{notice}}"/>${recoveryMarkup}<view p:if="{{!authRequired&&!recovery}}">${['MP01','MP02','MP03'].includes(id)?uploadMarkup:''}${templates[id]}</view></b-frame>${tabs}`;
  const top=app.scrollTop,focused=app.contains(document.activeElement)?document.activeElement:null;
  const focus=focused&&(focused.dataset.field||focused.dataset.property)?{field:focused.dataset.field,property:focused.dataset.property,id:focused.dataset.id,start:focused.selectionStart,end:focused.selectionEnd}:null;
  app.replaceChildren(nodes(parse(markup),current.data));app.scrollTop=top;
  if(focus){const target=[...app.querySelectorAll('input,textarea')].find(el=>el.dataset.field===focus.field&&el.dataset.property===focus.property&&el.dataset.id===focus.id);target?.focus({preventScroll:true});if(target?.setSelectionRange&&focus.start!==null&&target.type!=='number')target.setSelectionRange(focus.start,focus.end);}
  document.getElementById('page-title').textContent = headerTitle(id,titles[id]);
  document.getElementById('page-code').textContent = id;
  document.body.dataset.page = id;
  document.body.dataset.busy = String(current.data.loading);
}
async function navigate(id, query = {}) {
  current?.onHide();
  if(rootPages.includes(id)){current?.onUnload();for(const item of stack)item.instance.onUnload();stack=[];}
  else if(current)stack.push({instance:current,scroll:app.scrollTop});
  current = createPage(id);
  const instance = current;
  current.setData = data => { Object.assign(instance.data, data); if (current === instance && !renderPending) { renderPending = true; queueMicrotask(render); } };
  current.onLoad(query); app.scrollTop = 0; render(); current.onShow();
}
async function back(){current?.onHide();current?.onUnload();const previous=stack.pop();if(!previous){current=null;await navigate('MP01');return;}current=previous.instance;render();app.scrollTop=previous.scroll;current.onShow();}
function dispose(){current?.onHide();current?.onUnload();for(const item of stack)item.instance.onUnload();stack=[];current=null;}
function caption(step, title, subtitle) {
  document.getElementById('caption-title').textContent = title;
  document.getElementById('caption-en').textContent = subtitle;
  document.querySelectorAll('[data-step]').forEach(el => el.classList.toggle('active', Number(el.dataset.step) === step));
}
window.__preview = {
  navigate, back, caption, state, sampleText,
  get current() { return current; },
  async seed(id, stage = 'delivered',scenario='registration') {
    dispose(); reset(stage,scenario);
    if (id === 'MP03') { state.task.mode = 'PROVIDED'; state.selectedTemplate = await (await import('./client.js')).api('/private-templates/demo-template'); }
    if (id === 'MP10') state.selectedIssue = issue;
    await navigate(id, id === 'MP11' ? { evidence: 'demo-evidence' } : {});
  },
  async recovery(status='UNKNOWN',id='MP02'){
    dispose();reset('ready');
    if(status==='AUTH_REQUIRED')state.authRequired=true;
    else state.recoveryFixture={title:'上次提交待核对',status,keySuffix:'合成1234',canCancel:status==='NOT_OBSERVED',canAcknowledge:['COMMITTED','RETIRED','CANCELED','ORDER_REFERENCE'].includes(status),
     message:{UNKNOWN:'上次提交未收到可靠结果。先查询原动作，不要重复提交。',NOT_OBSERVED:'暂未查到提交凭据，不表示原请求一定未执行。可以稍后再查，或明确停止尚未提交的原请求。',COMMITTED:'原动作已提交。读取当前任务或订单，不会重发原请求。',ORDER_REFERENCE:'已找回原订单引用；这不证明付款成功。不会自动打开收银。'}[status]??'合成状态，先核对原动作。'};
    await navigate(id);
  },
  async uploads(status='RECEIVED',id='MP02'){
    dispose();reset('analysis');state.uploadFixture=[{upload_id:'demo-upload-0001',role:'SOURCE',phase:status,title:'资料 · 合成0001',
     detail:({UNKNOWN:'回执待核对',ISSUED:'未完整接收',BUSY:'仍在传输',RECEIVED:'已接收，待完成',COMPLETED:'文件完成，待加入本次范围',LINKED:'已加入本次范围',CORRUPT:'原件缺失或损坏',CLOSED:'原环境已关闭'}[status]??status)+' · 1024 字节',
     canResume:status==='ISSUED',canComplete:status==='RECEIVED',canLink:status==='COMPLETED',canAbandon:['ISSUED','RECEIVED','CORRUPT'].includes(status)}];
    await navigate(id);
  },
  async trade(blocked=true,id='MP16'){
    dispose();reset('quoted');state.order=await (await import('./client.js')).api('/orders/DEMO-NOT-A-REAL-ORDER');state.session.status='AWAITING_PAYMENT';
    state.tradeBlocked=blocked;if(blocked)state.capability.commercial_enabled=false;await navigate(id);
  },
  async format(variant='configured'){
    dispose();reset('analysis');await navigate('MP07');
    const instance=current,start=performance.now();
    while(current===instance&&instance.data.loading&&performance.now()-start<5000)await new Promise(resolve=>requestAnimationFrame(resolve));
    if(current!==instance||instance.data.loading||instance.data.error||!instance.data.draft)throw new Error('Format fixture requires the actual completed MP07 load.');
    const draft=JSON.parse(JSON.stringify(instance.data.draft)),field=draft.fields[0];
    field.type='TEXT';delete field.enum_values;delete field.closed_enum;field.text_format={version:'P07-TEXT-FORMAT-1',pattern:variant==='long'?'^[A-Z0-9_-]{1,64}[一-龥]{0,16}[0-9]{2,8}$':'^[A-Z]{2}[0-9]{4}$',max_codepoints:variant==='long'?128:6};
    if(variant==='empty')delete field.text_format;
    current.loadEditor(draft,'format-fixture-'+variant);await new Promise(resolve=>requestAnimationFrame(resolve));
  },
  async calculation(mode='DERIVE',id='MP07'){
    dispose();reset('analysis','calculation');await navigate(id);const instance=current,start=performance.now();
    while(current===instance&&instance.data.loading&&performance.now()-start<5000)await new Promise(resolve=>requestAnimationFrame(resolve));
    if(current!==instance||instance.data.loading||instance.data.error)throw new Error('Calculation fixture needs completed native page load.');
    if(id==='MP07')instance.setData({calculationOpen:true,expandedField:'',calcMode:mode,calcTarget:mode==='DEFAULT'?'fee':'sum',calcLeft:mode==='DEFAULT'?'raw_fee':'price',calcRight:'tax',calcOp:'DECIMAL_ADD',calcGuard:'eligible',calcGuardValue:'true',calcConstant:'0.00',calcMissingText:'原附加费：明确空白',calcReason:mode==='DEFAULT'?'仅明确缺失且批准条件成立时默认':'明确批准原金额与原税费同单位求和'});
    await new Promise(resolve=>requestAnimationFrame(resolve));
  },
  async schemaChange(variant='standard'){
    dispose();reset('analysis','change-'+variant);await navigate('MP06');const instance=current,start=performance.now();
    while(current===instance&&instance.data.loading&&performance.now()-start<5000)await new Promise(resolve=>requestAnimationFrame(resolve));
    if(current!==instance||instance.data.loading||instance.data.error||!instance.data.change)throw new Error('Schema change fixture needs completed native MP06 load.');
    await new Promise(resolve=>requestAnimationFrame(resolve));
  },
  async refundSummary(variant='UNKNOWN'){
    dispose();reset('delivered');setRefundFixture(variant);await navigate('MP16');const target=current,start=performance.now();while(target.data.loading&&performance.now()-start<5000)await new Promise(resolve=>requestAnimationFrame(resolve));if(target.data.loading||target.data.error||!target.data.refundSummary?.valid)throw new Error('Refund summary fixture requires completed native order view');await new Promise(resolve=>requestAnimationFrame(resolve));
  },
  async orderExpiry(status='QUERY_ORIGINAL',id='MP16'){
    dispose();reset('quoted');state.order=await (await import('./client.js')).api('/orders/DEMO-NOT-A-REAL-ORDER');state.orderRecoveryStatus=status;state.session.status='AWAITING_PAYMENT';state.tradeBlocked=status!=='ACTIVE';
    await navigate(id);const instance=current,start=performance.now();while(current===instance&&instance.data.loading&&performance.now()-start<5000)await new Promise(resolve=>requestAnimationFrame(resolve));
    if(current!==instance||instance.data.loading||instance.data.error||instance.data.orderRecovery?.status!==status)throw new Error('Order expiry fixture needs completed native page and matching original receipt');
    await new Promise(resolve=>requestAnimationFrame(resolve));
  },
  async privateHistory(variant='standard',id='MP14'){
    dispose();reset('analysis','private-'+variant);state.session.status='INPUT_RECEIVED';state.task.mode='PROVIDED';await navigate('MP14');const instance=current,start=performance.now();while(current===instance&&instance.data.loading&&performance.now()-start<5000)await new Promise(resolve=>requestAnimationFrame(resolve));
    if(instance.data.error||instance.data.loading)throw new Error('History fixture needs completed native page');
    const template=instance.data.templates[0];await instance.act('template-history',template.template_id);if(variant!=='list'){await instance.act('more-template-history');const old=instance.data.historyRows.at(-1);await instance.act('read-template-version',old.template_version_id);}
    if(id==='MP03'){await instance.act('select-private-version');const target=current,begin=performance.now();while(current===target&&target.data.loading&&performance.now()-begin<5000)await new Promise(resolve=>requestAnimationFrame(resolve));if(target.data.error||!target.data.privateVersion)throw new Error('Selected private version was not preserved on MP03');}
    await new Promise(resolve=>requestAnimationFrame(resolve));
  },
  async recordSearch(variant='standard'){
    dispose();reset('delivered','records-'+(variant==='long'?'long':'standard'));await navigate('MP08');const instance=current,start=performance.now();while(instance.data.loading&&performance.now()-start<5000)await new Promise(resolve=>requestAnimationFrame(resolve));if(instance.data.loading||instance.data.error||!instance.data.queryReceipt)throw new Error('Record query fixture needs completed real native query');
    if(variant==='search'){instance.setData({queryText:'100%',queryDirty:true});await instance.act('record-search');}
    if(variant==='empty'){instance.setData({queryText:'没有这个完整文字',queryDirty:true});await instance.act('record-search');}
    if(variant==='columns'){await instance.act('record-columns');}
    if(variant==='narrow'){await instance.act('record-columns');for(const id of ['group','amount','eligible','date','code','source'])await instance.act('record-column-toggle',id);await instance.act('record-columns-apply');instance.setData({queryText:'100%',queryDirty:true});await instance.act('record-search');}
    if(variant==='paging')await instance.act('load-more-records');
    await new Promise(resolve=>requestAnimationFrame(resolve));
  },
  async bulkReview(variant='standard'){
    await this.recordSearch('standard');state.bulkVariant=variant;await current.act('bulk-open');await current.act('bulk-option','0');await current.act(variant==='keep'?'bulk-keep':'bulk-user');current.setData({bulkValue:variant==='long'?'明确用户提供的合成备注'.repeat(45):'12.30'});
    if(variant==='initial')return;
    await current.act('prepare-rework');const start=performance.now();while(current.data.loading&&performance.now()-start<5000)await new Promise(resolve=>requestAnimationFrame(resolve));if(current.data.loading||current.data.error)throw new Error('Bulk fixture not ready');
    if(variant==='preparing')return;
    if(variant==='long')current.setData({bulkAction:'KEEP_UNRESOLVED'});await current.act('bulk-preview');
    if(variant==='acknowledged')await current.act('bulk-ack');if(variant==='dirty')current.onInput({currentTarget:{dataset:{field:'bulkValue'}},detail:{value:'修改后需重新预览'}});
    await new Promise(resolve=>requestAnimationFrame(resolve));
  },
  async issueReview(kind='RECORD_RULE',variant='standard'){
    dispose();reset('delivered','review-'+kind);state.selectedIssue=issue;state.reviewVariant=variant;await navigate(variant==='list'?'MP09':'MP10');const target=current,start=performance.now();while(target.data.loading&&performance.now()-start<5000)await new Promise(resolve=>requestAnimationFrame(resolve));if(target.data.loading||target.data.error)throw new Error('Scope fixture not ready: '+target.data.error);
    if(['list','initial'].includes(variant))return;
    await current.act('prepare-rework');if(variant==='preparing')return;
    current.onInput({currentTarget:{dataset:{field:'reviewText'}},detail:{value:variant==='long'?'请逐项核对原规则与原记录关系，保留所有事实，不自动删行或放宽验收。'.repeat(24):'请核对原问题与完整影响范围，保留事实；如需改规则，先出明确差异供我确认。'}});await current.act('review-preview');
    if(variant==='acknowledged')await current.act('review-ack');if(variant==='dirty')current.onInput({currentTarget:{dataset:{field:'reviewText'}},detail:{value:'改过的复核说明须重新预览。'}});if(variant==='expanded')await current.act('review-rule-toggle');await new Promise(resolve=>requestAnimationFrame(resolve));
  },
  dispose,
};
document.getElementById('back').onclick = back;
document.getElementById('restart').onclick = async () => { reset(); caption(1, '先准备会话，再接收资料', 'Session and full Skill must be ready before input'); await navigate('MP01'); };
document.getElementById('gallery').onchange = e => window.__preview.seed(e.target.value,
  ['MP01', 'MP02'].includes(e.target.value) ? 'ready' : ['MP03', 'MP06', 'MP07'].includes(e.target.value) ? 'analysis' : e.target.value === 'MP04' ? 'quoted' : 'delivered');
document.getElementById('gallery').innerHTML = Object.entries(titles).map(([id, title]) => `<option value="${id}">${id} · ${title}</option>`).join('');
caption(1, '先准备会话，再接收资料', 'Session and full Skill must be ready before input');
navigate('MP01');
