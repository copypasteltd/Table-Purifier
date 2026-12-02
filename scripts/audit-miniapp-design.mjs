import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createPreviewServer} from '../docs/preview/server.mjs';
import {root} from '../docs/preview/build.mjs';
import {brand} from '../miniapp/src/brand.js';
process.env.PLAYWRIGHT_BROWSERS_PATH??=path.join(root,'runtime/tools/playwright');
const {chromium}=await import('playwright');
const output=path.join(root,'runtime/ui-fidelity'),media=path.join(root,'docs/media/design-review');
await mkdir(output,{recursive:true});await mkdir(media,{recursive:true});
const server=await createPreviewServer();let browser;const cases=[],failures=[],screenshots=[],regressions=[];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
async function ready(page,id){await page.waitForFunction(id=>window.__preview?.current?.data.page===id&&!window.__preview.current.data.loading,id);const error=await page.evaluate(()=>window.__preview.current.data.error);if(error)throw new Error(id+': '+error);}
async function seed(page,id,scenario='registration'){const stage=['MP01','MP02'].includes(id)?(scenario==='quotation'?'analysis':'ready'):['MP03','MP06','MP07'].includes(id)?'analysis':id==='MP04'?'quoted':'delivered';await page.evaluate(({id,stage,scenario})=>window.__preview.seed(id,stage,scenario),{id,stage,scenario});await ready(page,id);}
async function measure(page){return page.evaluate(()=>{
 const app=document.getElementById('app'),bounds=app.getBoundingClientRect(),visible=el=>el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';
 const controls=[...app.querySelectorAll('button,input,textarea')].filter(visible),small=controls.filter(el=>{const r=el.getBoundingClientRect();return r.width<47.5||r.height<47.5;}).map(el=>({label:el.textContent.trim().slice(0,48)||el.getAttribute('aria-label')||el.dataset.field,width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height}));
 const overflows=[...app.querySelectorAll('view,button,input,textarea,img,text')].filter(el=>visible(el)&&!el.closest('.horizontal')&&getComputedStyle(el).position!=='fixed').filter(el=>{const r=el.getBoundingClientRect();return r.width&& (r.left<bounds.left-1||r.right>bounds.right+1);}).map(el=>({tag:el.tagName,css:el.className,text:el.textContent.trim().slice(0,48)})).slice(0,10);
 const nav=app.querySelector('.bottom')?.getBoundingClientRect(),action=app.querySelector('.action-bar.fixed,.action-bar.fixed-home,.home-footer .action-bar')?.getBoundingClientRect();
 const overlap=!!(nav&&action&&action.bottom>nav.top+1);
 const images=[...app.querySelectorAll('img')].filter(el=>!el.complete||!el.naturalWidth).map(el=>el.getAttribute('src'));
 const pageEl=app.querySelector('.page');
 const fixedTop=Math.min(nav?.top??bounds.bottom,action?.top??bounds.bottom),goal=app.querySelector('input[data-field="goal"]')?.getBoundingClientRect();
 const goalObscured=!!(goal&&bounds.width>=375&&goal.bottom>fixedTop+1&&goal.top<bounds.bottom);
 const initialTop=app.scrollTop;app.scrollTop=app.scrollHeight;const last=[...app.querySelectorAll('.page button,.page input,.page textarea')].filter(el=>visible(el)&&!el.closest('.action-bar.fixed,.action-bar.fixed-home,.home-footer')).at(-1)?.getBoundingClientRect();const lastObscured=!!(last&&last.bottom>fixedTop+1);app.scrollTop=initialTop;
 return {width:bounds.width,document_overflow:app.scrollWidth>app.clientWidth+1,small_targets:small,element_overflows:overflows,toolbar_overlap:overlap,initial_goal_obscured:goalObscured,last_control_obscured:lastObscured,missing_icons:images,gutter:parseFloat(getComputedStyle(pageEl).paddingLeft),folder_count:app.querySelectorAll('.folder').length,controls:controls.length};
 });}
function record(meta,result){const failed=result.document_overflow||result.small_targets.length||result.element_overflows.length||result.toolbar_overlap||result.last_control_obscured||(meta.variant==='quotation'&&result.initial_goal_obscured)||result.missing_icons.length||result.gutter!==16||result.folder_count>1;cases.push({...meta,...result,passed:!failed});if(failed)failures.push({...meta,...result});}
try{browser=await chromium.launch({headless:true});
 for(const provider of ['ALIPAY','DOUYIN']){
  const context=await browser.newContext({viewport:{width:375,height:920},locale:'zh-CN',reducedMotion:'reduce'});
  try{const page=await context.newPage();page.on('pageerror',error=>failures.push({provider,page_error:error.message}));page.on('dialog',d=>d.accept());await page.goto(server.url+'/?provider='+provider);await ready(page,'MP01');
   const branding=await page.evaluate(()=>({title:document.getElementById('page-title').textContent,name:document.querySelector('.home-brand .hero')?.textContent,logo:document.querySelector('.brand-logo')?.getAttribute('src')}));
   if(branding.title!==brand.name||branding.name!==brand.name||branding.logo!==brand.logo)failures.push({provider,brand_mismatch:branding});
   for(const width of [320,375,390,430]){await page.setViewportSize({width,height:920});for(let n=1;n<=18;n++){
    const id='MP'+String(n).padStart(2,'0');await seed(page,id);await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode().catch(()=>{}))));record({provider,page:id,viewport:{width,height:920},variant:'standard'},await measure(page));
   }}
   for(const id of ['MP01','MP06','MP10']){await page.setViewportSize({width:375,height:920});await seed(page,id,'quotation');await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode().catch(()=>{}))));
    const filename=`${provider.toLowerCase()}-${id}.png`;await page.screenshot({path:path.join(media,filename),animations:'disabled'});screenshots.push({path:'docs/media/design-review/'+filename,sha256:digest(await readFile(path.join(media,filename))),scenario:'SYNTHETIC_QUOTATION',provider,page:id});
    if(provider==='ALIPAY'){await page.screenshot({path:path.join(output,id+'-after.png'),animations:'disabled'});}
    record({provider,page:id,viewport:{width:375,height:920},variant:'quotation'},await measure(page));
    await page.evaluate(()=>{const nodes=[...document.querySelectorAll('#app view,#app text,#app button,#app input,#app textarea')],sizes=nodes.map(el=>{const c=getComputedStyle(el);return {font:parseFloat(c.fontSize),line:parseFloat(c.lineHeight)};});nodes.forEach((el,i)=>{el.style.fontSize=sizes[i].font*1.35+'px';el.style.lineHeight=(sizes[i].line||sizes[i].font*1.5)*1.35+'px';});});
    record({provider,page:id,viewport:{width:375,height:920},variant:'text-135-percent-simulation'},await measure(page));
   }
   await page.setViewportSize({width:812,height:430});await seed(page,'MP06','quotation');record({provider,page:'MP06',viewport:{width:812,height:430},variant:'landscape'},await measure(page));
   await page.setViewportSize({width:320,height:700});await seed(page,'MP01','quotation');await page.evaluate(()=>{const c=window.__preview.current;c.setData({homeSources:c.data.homeSources.map(s=>({...s,name:'供应商文件名称很长而且没有空格'.repeat(3)+'.pdf'}))});});record({provider,page:'MP01',viewport:{width:320,height:700},variant:'long-filenames'},await measure(page));
   await seed(page,'MP06','quotation');await page.evaluate(()=>{const c=window.__preview.current;c.setData({fieldCards:c.data.fieldCards.map(f=>({...f,label:'需要完整阅读的很长字段名称',reason:'原资料中的含义应保留，并可以继续进入字段编辑'}))});});record({provider,page:'MP06',viewport:{width:320,height:700},variant:'long-field-labels'},await measure(page));
   await seed(page,'MP02');await page.evaluate(()=>window.__preview.current.setData({error:'网络暂时不可用，请重试。输入的文字继续保留。',text:'尚未提交的合成内容'}));record({provider,page:'MP02',viewport:{width:320,height:700},variant:'network-error'},await measure(page));
   // Recovery/reauthorization states use the real shared view. No real funds or account calls.
   for(const status of ['UNKNOWN','NOT_OBSERVED','COMMITTED','ORDER_REFERENCE','AUTH_REQUIRED']){
    await page.setViewportSize({width:320,height:700});await page.evaluate(s=>window.__preview.recovery(s),status);await ready(page,'MP02');
    record({provider,page:'MP02',viewport:{width:320,height:700},variant:'recovery-'+status},await measure(page));
    const controls=await page.evaluate(()=>({submit:!!document.querySelector('[data-action="add-text"]'),recover:!!document.querySelector('[data-action="recover-original"]'),authorize:!!document.querySelector('[data-action="reauthorize"]')}));
    const protectedView=!controls.submit&&(status==='AUTH_REQUIRED'?controls.authorize:controls.recover);regressions.push({provider,test:'recovery-no-business-write-'+status,passed:protectedView});if(!protectedView)failures.push(regressions.at(-1));
    if(status==='UNKNOWN'||status==='AUTH_REQUIRED'){
     const file=path.join(media,'MP02-'+provider.toLowerCase()+'-recovery-'+status.toLowerCase()+'.png');await page.locator('.phone').screenshot({path:file});screenshots.push({path:path.relative(root,file).replaceAll('\\','/'),sha256:digest(await readFile(file))});
    }
   }
   for(const status of ['UNKNOWN','ISSUED','BUSY','RECEIVED','COMPLETED','LINKED','CORRUPT','CLOSED']){
    await page.setViewportSize({width:320,height:700});await page.evaluate(s=>window.__preview.uploads(s),status);await ready(page,'MP02');
    record({provider,page:'MP02',viewport:{width:320,height:700},variant:'upload-'+status},await measure(page));
    const actions=await page.evaluate(()=>[...document.querySelectorAll('[data-action^="upload-"]')].map(el=>el.dataset.action));
    const valid=actions.includes('upload-check')&&actions.includes('upload-resume')===(status==='ISSUED')&&actions.includes('upload-finish')===['RECEIVED','COMPLETED'].includes(status)&&(!['BUSY','CLOSED','LINKED'].includes(status)||!actions.includes('upload-abandon'));
    regressions.push({provider,test:'original-upload-controls-'+status,passed:valid});if(!valid)failures.push(regressions.at(-1));
    if(status==='RECEIVED'||status==='ISSUED'){const file=path.join(media,'MP02-'+provider.toLowerCase()+'-upload-'+status.toLowerCase()+'.png');await page.locator('.phone').screenshot({path:file});screenshots.push({path:path.relative(root,file).replaceAll('\\','/'),sha256:digest(await readFile(file))});}
   }
   await page.evaluate(()=>window.__preview.uploads('RECEIVED'));await ready(page,'MP02');await page.locator('[data-action="upload-finish"]').click();await ready(page,'MP02');
   const linkedUpload=await page.locator('[data-action="upload-finish"]').count()===0;regressions.push({provider,test:'explicit-upload-finish-preserves-original-row',passed:linkedUpload});if(!linkedUpload)failures.push(regressions.at(-1));
   for(const id of ['MP04','MP16'])for(const blocked of [true,false]){
    await page.setViewportSize({width:320,height:700});await page.evaluate(({blocked,id})=>window.__preview.trade(blocked,id),{blocked,id});await ready(page,id);
    record({provider,page:id,viewport:{width:320,height:700},variant:'trade-'+(blocked?'revoked':'admitted')},await measure(page));
    const actions=await page.evaluate(()=>[...document.querySelectorAll('[data-action]')].map(el=>el.dataset.action));const checkout=actions.includes('checkout')||actions.includes('continue-checkout');
    const valid=checkout===!blocked&&(id==='MP04'?actions.includes('view-order'):actions.includes('refresh')&&actions.includes('go-MP18'));
    regressions.push({provider,test:'trade-admission-controls-'+id+'-'+(blocked?'revoked':'admitted'),passed:valid});if(!valid)failures.push(regressions.at(-1));
    if(blocked&&id==='MP16'){const file=path.join(media,'MP16-'+provider.toLowerCase()+'-trade-revoked.png');await page.locator('.phone').screenshot({path:file});screenshots.push({path:path.relative(root,file).replaceAll('\\','/'),sha256:digest(await readFile(file))});}
   }
   for(const variant of ['configured','long','empty']){
    await page.setViewportSize({width:320,height:700});await page.evaluate(v=>window.__preview.format(v),variant);await ready(page,'MP07');
    record({provider,page:'MP07',viewport:{width:320,height:700},variant:'text-format-'+variant},await measure(page));
    const field=await page.evaluate(()=>window.__preview.current.data.draft.fields[0]),input=page.locator('[data-property="text_format_pattern"]').first();
    const retained=await input.inputValue()===(field.text_format?.pattern??'');regressions.push({provider,test:'text-format-visible-'+variant,passed:retained});if(!retained)failures.push(regressions.at(-1));
    if(variant==='configured'){await input.scrollIntoViewIfNeeded();const file=path.join(media,'MP07-'+provider.toLowerCase()+'-text-format.png');await page.locator('.phone').screenshot({path:file});screenshots.push({path:path.relative(root,file).replaceAll('\\','/'),sha256:digest(await readFile(file))});}
   }
   await page.evaluate(()=>window.__preview.format('empty'));await ready(page,'MP07');await page.locator('[data-property="text_format_pattern"]').first().fill('^ID[0-9]{4}$');await page.locator('[data-property="text_format_limit"]').first().fill('6');
   await page.locator('.field-trigger').nth(1).click();await page.locator('.field-trigger').first().click();
   const kept=await page.locator('[data-property="text_format_pattern"]').first().inputValue()==='^ID[0-9]{4}$';regressions.push({provider,test:'text-format-unsaved-draft-preserved',passed:kept});if(!kept)failures.push(regressions.at(-1));
   await page.locator('[data-action="field-type-INTEGER"]').first().click();await page.waitForFunction(()=>!window.__preview.current.data.loading);
   const explicit=await page.evaluate(()=>window.__preview.current.data.draft.fields[0].type==='TEXT'&&window.__preview.current.data.draft.fields[0].text_format.pattern==='^ID[0-9]{4}$'&&!!window.__preview.current.data.error);
   regressions.push({provider,test:'text-format-no-implicit-removal-on-type-change',passed:explicit});if(!explicit)failures.push(regressions.at(-1));
   for(const mode of ['DERIVE','DEFAULT']){
    await page.setViewportSize({width:320,height:700});await page.evaluate(mode=>window.__preview.calculation(mode,'MP07'),mode);await ready(page,'MP07');
    record({provider,page:'MP07',viewport:{width:320,height:700},variant:'value-rule-'+mode},await measure(page));
    const exact=await page.locator('[data-field="calcReason"]').inputValue();const visible=exact.length>0&&await page.locator('[data-action="apply-calculation"]').count()===1&&(mode!=='DEFAULT'||await page.locator('[data-field="calcMissingText"]').inputValue()==='原附加费：明确空白');
    regressions.push({provider,test:'value-rule-editor-visible-'+mode,passed:visible});if(!visible)failures.push(regressions.at(-1));
    await page.locator(mode==='DEFAULT'?'[data-field="calcMissingText"]':'[data-action="calc-op-DECIMAL_ADD"]').scrollIntoViewIfNeeded();const file=path.join(media,'MP07-'+provider.toLowerCase()+'-calculation-'+mode.toLowerCase()+'.png');await page.locator('.phone').screenshot({path:file});screenshots.push({path:path.relative(root,file).replaceAll('\\','/'),sha256:digest(await readFile(file))});
   }
   await page.evaluate(()=>window.__preview.calculation('DERIVE','MP06'));await ready(page,'MP06');
   record({provider,page:'MP06',viewport:{width:320,height:700},variant:'value-rule-approval'},await measure(page));
   const approval=await page.evaluate(()=>{const data=window.__preview.current.data,cards=[...document.querySelectorAll('[data-calculation-rule]')];return cards.length===2&&cards.every(card=>{const rule=data.calculationViews.find(r=>r.field_id===card.dataset.calculationRule);return rule&&card.innerText.includes(rule.summary)&&card.innerText.includes(rule.reason);})&&document.querySelector('[data-calculation-approval]').innerText.includes('中点取偶');});
   regressions.push({provider,test:'value-rule-full-approval-visible',passed:approval});if(!approval)failures.push(regressions.at(-1));
   await page.setViewportSize({width:320,height:920});await page.locator('[data-calculation-approval]').scrollIntoViewIfNeeded();
   const approvalFile=path.join(media,'MP06-'+provider.toLowerCase()+'-calculation-approval.png');await page.locator('.phone').screenshot({path:approvalFile});screenshots.push({path:path.relative(root,approvalFile).replaceAll('\\','/'),sha256:digest(await readFile(approvalFile))});
   await page.evaluate(()=>window.__preview.calculation('DERIVE','MP07'));await ready(page,'MP07');await page.locator('[data-field="calcReason"]').fill('合成明确批准同单位合计');await page.locator('[data-action="toggle-calculation"]').click();await page.locator('[data-action="toggle-calculation"]').click();
   const keptCalculation=await page.locator('[data-field="calcReason"]').inputValue()==='合成明确批准同单位合计';regressions.push({provider,test:'value-rule-draft-preserved',passed:keptCalculation});if(!keptCalculation)failures.push(regressions.at(-1));
   for(const variant of ['standard','long','empty']){
    await page.setViewportSize({width:320,height:700});await page.evaluate(v=>window.__preview.schemaChange(v),variant);await ready(page,'MP06');
    record({provider,page:'MP06',viewport:{width:320,height:700},variant:'schema-change-'+variant},await measure(page));
    const initial=await page.locator('[data-action="adopt"]').isDisabled();regressions.push({provider,test:'schema-change-explicit-adopt-'+variant,passed:initial});if(!initial)failures.push(regressions.at(-1));
    await page.locator('[data-action="toggle-change"][data-id="field:code"]').click();
    const complete=await page.evaluate(()=>{const field=window.__preview.current.data.change.fields.find(f=>f.id==='code');return document.querySelector('[data-change-before="code"]').innerText===field.before&&document.querySelector('[data-change-after="code"]').innerText===field.after&&document.querySelector('[data-schema-change]').innerText.includes('不代表全量影响');});
    regressions.push({provider,test:'schema-change-rendered-full-values-'+variant,passed:complete});if(!complete)failures.push(regressions.at(-1));
    record({provider,page:'MP06',viewport:{width:320,height:700},variant:'schema-change-expanded-'+variant},await measure(page));
    if(variant==='standard'){await page.locator('[data-change-after="code"]').scrollIntoViewIfNeeded();const file=path.join(media,'MP06-'+provider.toLowerCase()+'-schema-change.png');await page.locator('.phone').screenshot({path:file});screenshots.push({path:path.relative(root,file).replaceAll('\\','/'),sha256:digest(await readFile(file))});}
   }
   await page.evaluate(()=>window.__preview.schemaChange('standard'));await ready(page,'MP06');await page.locator('[data-action="acknowledge-change"]').click();const enabled=!await page.locator('[data-action="adopt"]').isDisabled();regressions.push({provider,test:'schema-change-acknowledgement-enables-current-adoption',passed:enabled});if(!enabled)failures.push(regressions.at(-1));
   await page.locator('[data-action="go-MP07"]').first().click();await ready(page,'MP07');await page.locator('[data-field="revisionGoal"]').fill('明确的新用途草稿');await page.locator('.field-trigger').first().click();await page.locator('.field-trigger').first().click();const goalKept=await page.locator('[data-field="revisionGoal"]').inputValue()==='明确的新用途草稿';regressions.push({provider,test:'schema-change-goal-draft-survives-collapse',passed:goalKept});if(!goalKept)failures.push(regressions.at(-1));
   for(const id of ['MP04','MP16'])for(const status of ['ACTIVE','QUERY_ORIGINAL','RECONFIRM_AVAILABLE','RUNTIME_CLOSED','RETIRED','PAID_OR_REFUND','UNAVAILABLE']){
    await page.setViewportSize({width:320,height:700});await page.evaluate(({status,id})=>window.__preview.orderExpiry(status,id),{status,id});await ready(page,id);
    record({provider,page:id,viewport:{width:320,height:700},variant:'order-expiry-'+status},await measure(page));
    const controls=await page.locator('[data-action="reconfirm-original-order"]').count(),expected=status==='RECONFIRM_AVAILABLE';const exact=await page.evaluate(()=>{const data=window.__preview.current.data.orderRecovery,card=document.querySelector('[data-order-recovery]');return card&&card.innerText.includes(data.title)&&card.innerText.includes(data.message)&&data.unknown_is_unpaid===false;});
    const safe=exact&&controls===(expected?1:0)&&(status==='ACTIVE'||await page.locator('[data-action="continue-checkout"]').count()===0)&&await page.locator('[data-action="start-run"]').count()===0;
    regressions.push({provider,test:'order-expiry-safe-controls-'+id+'-'+status,passed:safe});if(!safe)failures.push(regressions.at(-1));
    if(id==='MP16'&&['QUERY_ORIGINAL','RECONFIRM_AVAILABLE','RETIRED'].includes(status)){await page.locator('[data-order-recovery]').scrollIntoViewIfNeeded();const file=path.join(media,'MP16-'+provider.toLowerCase()+'-order-expiry-'+status.toLowerCase()+'.png');await page.locator('.phone').screenshot({path:file});screenshots.push({path:path.relative(root,file).replaceAll('\\','/'),sha256:digest(await readFile(file))});}
   }
   for(const variant of ['list','standard','legacy','long']){
    await page.setViewportSize({width:320,height:700});await page.evaluate(variant=>window.__preview.privateHistory(variant),variant);await ready(page,'MP14');record({provider,page:'MP14',viewport:{width:320,height:700},variant:'private-history-'+variant},await measure(page));
    if(variant!=='list'){
     const details=await page.evaluate(()=>window.__preview.current.data.privateVersion);for(const field of details.fieldDefinitions){await page.locator('[data-action="toggle-private-field"][data-id="'+field.id+'"]').click();await ready(page,'MP14');const shown=await page.locator('[data-private-field="'+field.id+'"]').innerText(),passed=shown===field.definition;regressions.push({provider,test:'private-history-full-field-'+variant+'-'+field.id,passed});if(!passed)failures.push(regressions.at(-1));}
     await page.locator('[data-action="toggle-private-globals"]').click();await ready(page,'MP14');const full=await page.locator('[data-private-globals]').innerText()===details.globalDefinition;regressions.push({provider,test:'private-history-full-globals-'+variant,passed:full});if(!full)failures.push(regressions.at(-1));record({provider,page:'MP14',viewport:{width:320,height:700},variant:'private-history-expanded-'+variant},await measure(page));
     if(variant==='standard'){await page.evaluate(()=>{const c=window.__preview.current;c.setData({privateFieldOpen:'',privateGlobalsOpen:false});});await page.locator('[data-private-version]').evaluate(el=>el.scrollIntoView({block:'start'}));const file=path.join(media,'MP14-'+provider.toLowerCase()+'-private-history.png');await page.locator('.phone').screenshot({path:file});screenshots.push({path:path.relative(root,file).split(path.sep).join('/'),sha256:digest(await readFile(file))});}
    }
   }
   await page.evaluate(()=>window.__preview.privateHistory('standard','MP03'));await ready(page,'MP03');const chosen=await page.evaluate(()=>({id:window.__preview.state.selectedPrivateVersion.template_version_id,applied:window.__preview.state.privateApplied}));const selectionSafe=chosen.applied===null&&await page.locator('[data-action="analyze"]').isDisabled()&&!await page.locator('[data-action="apply-private-version"]').isDisabled();regressions.push({provider,test:'private-version-selected-before-explicit-use',passed:selectionSafe});if(!selectionSafe)failures.push(regressions.at(-1));record({provider,page:'MP03',viewport:{width:320,height:700},variant:'private-version-selected'},await measure(page));
   await page.locator('[data-action="apply-private-version"]').click();await ready(page,'MP03');const applied=await page.evaluate(()=>window.__preview.state.privateApplied?.version_id===window.__preview.state.selectedPrivateVersion.template_version_id);const appliedSafe=applied&&!await page.locator('[data-action="analyze"]').isDisabled();regressions.push({provider,test:'private-version-explicit-use-only',passed:appliedSafe});if(!appliedSafe)failures.push(regressions.at(-1));record({provider,page:'MP03',viewport:{width:320,height:700},variant:'private-version-applied'},await measure(page));
   await page.evaluate(()=>window.__preview.privateHistory('standard'));await ready(page,'MP14');await page.locator('[data-field="privateName"]').fill('合成旧版独立副本');await page.locator('[data-action="copy-private-version"]').click();await ready(page,'MP14');const copySafe=await page.evaluate(()=>window.__preview.current.data.historyTemplateId!=='00000000-0000-4000-8000-000000000014'&&window.__preview.current.data.historyRows[0].copied_from_version_id!==null&&window.__preview.state.privateApplied===undefined);regressions.push({provider,test:'private-version-independent-copy-only',passed:copySafe});if(!copySafe)failures.push(regressions.at(-1));record({provider,page:'MP14',viewport:{width:320,height:700},variant:'private-history-copy'},await measure(page));
   // Real controller events: goals and selected mode survive page navigation, never persisted as content.
   await page.setViewportSize({width:375,height:640});await page.evaluate(()=>window.__preview.seed('MP01','ready'));await ready(page,'MP01');
   await page.locator('input[data-field="goal"]').fill('保留这个用途，一条记录一行');await page.locator('.mode').filter({hasText:'我有规范'}).click();
   await page.locator('[data-action="go-MP02"]').first().click();await ready(page,'MP02');await page.locator('textarea[data-field="text"]').fill('合成资料：甲，19.90 元');await page.locator('[data-action="add-text"]').click();await ready(page,'MP02');
   const saved=await page.evaluate(()=>({goal:window.__preview.state.task.goal,mode:window.__preview.state.task.mode}));const passed=saved.goal==='保留这个用途，一条记录一行'&&saved.mode==='PROVIDED';regressions.push({provider,test:'draft-goal-and-mode-survive-navigation',passed,...saved});if(!passed)failures.push(regressions.at(-1));
   await seed(page,'MP10','quotation');const preparationExplicit=await page.locator('[data-action="prepare-rework"]').isVisible();regressions.push({provider,test:'rework-preparation-requires-explicit-action',passed:preparationExplicit});if(!preparationExplicit)failures.push(regressions.at(-1));await page.locator('[data-action="prepare-rework"]').click();await ready(page,'MP10');const initial=await page.evaluate(()=>({choice:window.__preview.current.data.selectedAction,disabled:document.querySelector('[data-action="decision-preview"]').disabled}));
   const safe=initial.choice===''&&initial.disabled;regressions.push({provider,test:'issue-decision-requires-explicit-choice',passed:safe});if(!safe)failures.push(regressions.at(-1));
   await page.locator('[data-action="KEEP_UNRESOLVED"]').click();await page.locator('[data-action="evidence"]').first().click();await ready(page,'MP11');await page.locator('#back').click();await ready(page,'MP10');const retained=await page.evaluate(()=>window.__preview.current.data.selectedAction==='KEEP_UNRESOLVED');regressions.push({provider,test:'evidence-return-keeps-explicit-decision',passed:retained});if(!retained)failures.push(regressions.at(-1));
   await seed(page,'MP06','quotation');await page.locator('[data-action="go-MP07"]').first().click();await ready(page,'MP07');
   await page.locator('input[data-property="label"]').first().fill('修改后仍保留的字段');await page.locator('.field-trigger').nth(1).click();await page.locator('.field-trigger').first().click();const draftKept=await page.locator('input[data-property="label"]').first().inputValue()==='修改后仍保留的字段';regressions.push({provider,test:'field-collapse-retains-unsaved-draft',passed:draftKept});if(!draftKept)failures.push(regressions.at(-1));
   await seed(page,'MP12','quotation');const beforeCount=await page.locator('[data-action="download"]').count();await page.locator('[data-action="toggle-files"]').click();const afterCount=await page.locator('[data-action="download"]').count();const allFiles=beforeCount===3&&afterCount===9;regressions.push({provider,test:'all-nine-artifacts-remain-reachable',passed:allFiles});if(!allFiles)failures.push(regressions.at(-1));
   await seed(page,'MP08','quotation');const collapsed=await page.locator('.record').first().locator('.field-row').count();await page.locator('[data-action="toggle-record"]').first().click();const expanded=await page.locator('.record').first().locator('.field-row').count();const allFields=collapsed===5&&expanded===9;regressions.push({provider,test:'record-preview-expands-to-all-fields',passed:allFields});if(!allFields)failures.push(regressions.at(-1));
   await page.setViewportSize({width:375,height:540});await seed(page,'MP01');const input=page.locator('input[data-field="goal"]');await input.focus();await input.evaluate(el=>el.scrollIntoView({block:'center'}));const accessible=await input.evaluate(el=>{const r=el.getBoundingClientRect(),footer=document.querySelector('.home-footer').getBoundingClientRect();return r.top>=100&&r.bottom<=footer.top;});regressions.push({provider,test:'focused-goal-reachable-in-short-viewport',passed:accessible});if(!accessible)failures.push(regressions.at(-1));
   await page.evaluate(()=>window.__preview.dispose());
  }finally{await context.close();}
 }
}catch(error){failures.push({exception:error.message});}finally{await browser?.close();await server.close();}
const sourceFiles=['miniapp/src/theme.css','miniapp/src/components.js','miniapp/src/controller.js','miniapp/src/client.js','miniapp/src/platform.js','miniapp/src/journal.js','miniapp/src/recovery-view.js','miniapp/src/upload-queue.js','miniapp/src/upload-view.js','miniapp/src/presentation.js','miniapp/src/schema-editor.js','miniapp/src/value-rule-editor.js','miniapp/src/schema-change-view.js','miniapp/src/order-recovery-view.js','miniapp/src/private-schema-actions.js','miniapp/src/private-schema-view.js','miniapp/src/navigation.js','miniapp/src/brand.js','miniapp/src/assets/brand/logo.png','assets/brand/current.json','docs/preview/main.js','docs/preview/client.js','docs/preview/calculation-fixture.js','docs/preview/schema-change-fixture.js','docs/preview/order-recovery-fixture.js','docs/preview/private-schema-fixture.js','docs/preview/build.mjs','scripts/audit-miniapp-design.mjs',...Array.from({length:18},(_,i)=>'miniapp/src/pages/MP'+String(i+1).padStart(2,'0')+'.xml')];
const sources=[];for(const file of sourceFiles)sources.push({path:file,sha256:digest(await readFile(path.join(root,file)))});
const report={protocol:'P07-DESIGN-FIDELITY-1',captured_at:new Date().toISOString(),reference:'P07-DS-B1.0.0',brand_release_id:brand.releaseId,brand_name:brand.name,cases,regressions,failures,screenshots,sources,browser_closed:true,scope:'Actual native source with the user-approved brand overlay in documentation browser adapters; synthetic data; text scaling is simulated. Native devices, keyboard, dark mode and Ubuntu are NOT_RUN.'};
await writeFile(path.join(output,'audit.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({cases:cases.length,regressions:regressions.length,failures:failures.length,browser_closed:true,report:'runtime/ui-fidelity/audit.json'}));if(failures.length){console.log(JSON.stringify(failures.slice(0,8),null,2));process.exitCode=1;}
