import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createPreviewServer } from '../docs/preview/server.mjs';
import { root } from '../docs/preview/build.mjs';

// Every context and browser launched here is closed, including failed captures.
const media = path.join(root, 'docs/media'), records = [];
const smokeOnly = process.argv.includes('--smoke');
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(root, 'runtime/tools/playwright');
const { chromium } = await import('playwright');
const server = await createPreviewServer();
let browser;
const problems = [];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
async function ready(page, id) {
  await page.waitForFunction(id => window.__preview?.current?.data.page === id && !window.__preview.current.data.loading, id);
  const error = await page.evaluate(() => window.__preview.current.data.error);
  if (error) throw new Error(`${id}: ${error}`);
}
async function screenshot(page, file) {
  await page.locator('#cursor').evaluate(el => el.style.visibility = 'hidden');
  await page.screenshot({ path: path.join(media, file), animations: 'disabled' });
  await page.locator('#cursor').evaluate(el => el.style.visibility = '');
  const bytes = await readFile(path.join(media, file));
  records.push({ path: `docs/media/${file.replaceAll('\\', '/')}`, bytes: bytes.length, sha256: digest(bytes),
    provider: await page.evaluate(() => window.__preview.state.capability ? document.getElementById('provider').textContent : ''),
    page: await page.evaluate(() => document.body.dataset.page), viewport: page.viewportSize(), kind: 'SOURCE_PREVIEW_WITH_SYNTHETIC_FIXTURES' });
}
try {
  await mkdir(path.join(media, 'screenshots/alipay'), { recursive: true });
  await mkdir(path.join(media, 'screenshots/douyin'), { recursive: true });
  await mkdir(path.join(root, 'runtime/docs-recording'), { recursive: true });
  browser = await chromium.launch({ headless: true });
  for (const provider of smokeOnly ? ['ALIPAY'] : ['ALIPAY', 'DOUYIN']) {
    const context = await browser.newContext({ viewport: { width: 430, height: 920 }, deviceScaleFactor: 1, locale: 'zh-CN', reducedMotion: 'reduce' });
    try {
      const page = await context.newPage();
      page.on('pageerror', error => problems.push(error.message));
      page.on('dialog', dialog => dialog.accept());
      await page.goto(`${server.url}/?provider=${provider}`); await ready(page, 'MP01');
      for (let i = 1; i <= (smokeOnly ? 1 : 18); i++) {
        const id = `MP${String(i).padStart(2, '0')}`;
        const stage = i <= 2 ? 'ready' : [3, 6, 7].includes(i) ? 'analysis' : i === 4 ? 'quoted' : 'delivered';
        await page.evaluate(({ id, stage }) => window.__preview.seed(id, stage), { id, stage }); await ready(page, id);
        if (id === 'MP02') { await page.locator('textarea[data-field="text"]').fill(await page.evaluate(() => window.__preview.sampleText)); await ready(page, id); }
        await screenshot(page, `screenshots/${provider.toLowerCase()}/${id}.png`);
      }
    } finally { await context.close(); }
  }
  const context = await browser.newContext({ viewport: { width: 1600, height: 1060 }, deviceScaleFactor: 1, locale: 'zh-CN',
    ...(smokeOnly ? {} : { recordVideo: { dir: path.join(root, 'runtime/docs-recording'), size: { width: 1600, height: 1060 } } }) });
  let video;
  const timing = [];
  try {
    const page = await context.newPage(); video = page.video();
    page.on('pageerror', error => problems.push(error.message)); page.on('dialog', dialog => dialog.accept());
    await page.goto(server.url); await ready(page, 'MP01');
    await page.evaluate(() => document.body.classList.add('recording'));
    await page.addStyleTag({ content: '#cursor{left:0;top:0}' });
    const started = Date.now();
    const pause = async (ms = 1300) => page.waitForTimeout(smokeOnly ? 30 : ms);
    const caption = async (step, zh, en) => {
      timing.push({ seconds: Number(((Date.now() - started) / 1000).toFixed(2)), step, zh, en });
      await page.evaluate(({ step, zh, en }) => window.__preview.caption(step, zh, en), { step, zh, en });
    };
    const click = async action => {
      const target = page.locator(`[data-action="${action}"]`).first(); await target.scrollIntoViewIfNeeded();
      const box = await target.boundingBox(); if (!box) throw new Error(`Missing action ${action}`);
      await page.evaluate(({ x, y }) => { const cursor = document.getElementById('cursor'); cursor.style.left = `${x - 11}px`; cursor.style.top = `${y - 11}px`; }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 }); await pause(350); await target.click();
      await page.waitForFunction(() => !window.__preview.current.data.loading);
      const error = await page.evaluate(() => window.__preview.current.data.error); if (error) throw new Error(error);
    };
    await caption(1, '先准备会话，再接收资料', 'Session + full Skill before any user input'); await pause(1600);
    await click('new'); await page.waitForFunction(() => window.__preview.current.data.ready); await pause();
    await caption(2, '粘贴资料，说明表格用途', 'Only user-submitted data enters the session');
    await page.locator('input[data-field="goal"]').fill('汇总活动报名信息，一位报名者对应一行');
    await click('go-MP02'); await ready(page, 'MP02');
    await page.locator('textarea[data-field="text"]').fill(await page.evaluate(() => window.__preview.sampleText)); await pause(1800); await click('add-text');
    await page.evaluate(() => window.__preview.navigate('MP17')); await ready(page, 'MP17'); await pause(); await click('consent');
    await page.evaluate(() => window.__preview.navigate('MP01')); await ready(page, 'MP01');
    await caption(3, '先分析全部资料，再提出规范', 'Synthetic Agent states · No live model call'); await click('analyze'); await ready(page, 'MP05');
    await page.waitForFunction(() => window.__preview.current.data.session?.status === 'WAITING_CONFIRMATION'); await pause(); await click('go-MP06'); await ready(page, 'MP06');
    await caption(4, '你确认一行是什么、字段是什么', 'Review the schema and a small preview before quoting'); await pause(2300);
    await screenshot(page, 'schema-desktop.png');
    await click('adopt'); await ready(page, 'MP04'); await pause();
    await caption(5, '确认方案，查看原单位封顶报价', '199 CNY fen is a fixture amount, not a service price'); await click('confirm-plan'); await pause(1800);
    await caption(6, '模拟实付确认后，才进入批量', 'Mock order verification · No checkout or money transfer'); await click('checkout'); await pause(); await click('start-run'); await ready(page, 'MP05');
    await page.waitForFunction(() => window.__preview.current.data.session?.status === 'CLOSED'); await pause(); await click('go-MP08'); await ready(page, 'MP08');
    await caption(7, '保留结果，把不确定的事实留给你', '2 accepted + 1 needs review · Missing does not become zero');
    await page.evaluate(() => document.getElementById('app').scrollTop = 0); await pause(2000);
    await screenshot(page, 'overview.png');
    await click('go-MP09'); await ready(page, 'MP09'); await pause(); await click('issue'); await ready(page, 'MP10'); await pause();
    await click('evidence'); await ready(page, 'MP11');
    await caption(7, '每个疑问，都能回到保留的依据', 'Evidence excerpt and locator remain with the result'); await pause(2000);
    await page.evaluate(() => window.__preview.navigate('MP12')); await ready(page, 'MP12');
    await caption(7, '九文件持续保留，任务环境整体清理', 'Simulated CLOSED state · Native Ubuntu cleanup is NOT_RUN'); await pause(2200);
    await page.locator('#app').evaluate(el => el.scrollTop = 460); await pause(1400);
    await caption(7, '提交未知先查原动作，不重复提交', 'Recovery is synthetic · No automatic replay or payment');
    await page.evaluate(()=>window.__preview.recovery('UNKNOWN','MP02'));await ready(page,'MP02');await pause(2000);
    await click('recover-original');await pause(1800);await click('acknowledge-recovery');await ready(page,'MP02');await pause(1200);
    await caption(7, '登录失效后明确授权，再核对账号', 'Explicit authorization only · No original write is repeated');
    await page.evaluate(()=>window.__preview.recovery('AUTH_REQUIRED','MP02'));await ready(page,'MP02');await pause(2000);await click('reauthorize');await pause(1400);
    await caption(7, '上传响应未知先核对原文件，不重复计量', 'Synthetic upload receipt · No actual file is transferred');
    await page.evaluate(()=>window.__preview.uploads('RECEIVED','MP02'));await ready(page,'MP02');await pause(2000);await click('upload-check');await pause(1000);await click('upload-finish');await pause(1800);
    await caption(7, '新交易停止，仍可核对原单与售后', 'Revoked admission is synthetic · No actual checkout, payment or refund');
    await page.evaluate(()=>window.__preview.trade(true,'MP16'));await ready(page,'MP16');await pause(2400);await click('refresh');await pause(1400);
    await caption(4, '格式约束保留原值，不自动补零改写', 'Versioned full-value format · Bounded syntax · Host validation required');
    await page.evaluate(()=>window.__preview.format('configured'));await ready(page,'MP07');await page.locator('[data-property="text_format_pattern"]').first().scrollIntoViewIfNeeded();await pause(2000);
    await page.locator('[data-property="text_format_pattern"]').first().fill('^ID[0-9]{4}$');await page.locator('[data-property="text_format_limit"]').first().fill('6');await pause(1800);
    await caption(4, '采用前明确审阅派生、默认与舍入', 'Approved same-record rules · No inferred defaults · Synthetic demonstration only');
    await page.evaluate(()=>window.__preview.calculation('DERIVE','MP06'));await ready(page,'MP06');await page.locator('[data-calculation-approval]').scrollIntoViewIfNeeded();await pause(2200);
    await page.evaluate(()=>window.__preview.calculation('DEFAULT','MP07'));await ready(page,'MP07');await page.locator('[data-field="calcMissingText"]').scrollIntoViewIfNeeded();await pause(2200);await page.locator('[data-action="apply-calculation"]').scrollIntoViewIfNeeded();await pause(1600);
    await caption(4, '完整差异与样本影响分开核对', 'Full schema diff · Sample-only impact · No guessed full-record count');
    await page.evaluate(()=>window.__preview.schemaChange('standard'));await ready(page,'MP06');await page.locator('[data-schema-change]').scrollIntoViewIfNeeded();await pause(1800);await click('toggle-change');await page.locator('[data-change-after="code"]').scrollIntoViewIfNeeded();await pause(2000);await page.locator('[data-action="acknowledge-change"]').scrollIntoViewIfNeeded();await pause(1500);await click('acknowledge-change');await pause(1200);
    await caption(5, '原单过期不等于未付，未知先查原单', 'Expired quote is not unpaid proof · Never automatically reopen cashier');
    await page.evaluate(()=>window.__preview.orderExpiry('QUERY_ORIGINAL','MP16'));await ready(page,'MP16');await page.locator('[data-order-recovery]').scrollIntoViewIfNeeded();await pause(1800);
    await page.evaluate(()=>window.__preview.orderExpiry('RECONFIRM_AVAILABLE','MP16'));await ready(page,'MP16');await page.locator('[data-action="reconfirm-original-order"]').scrollIntoViewIfNeeded();await pause(2000);
    await page.evaluate(()=>window.__preview.orderExpiry('RETIRED','MP16'));await ready(page,'MP16');await page.locator('[data-order-recovery]').scrollIntoViewIfNeeded();await pause(1800);
    await caption(4, '查看旧版完整规则，复制与复用分别确认', 'Exact private schema history · Independent copy · Explicit reuse consent');
    await page.evaluate(()=>window.__preview.privateHistory('standard'));await ready(page,'MP14');await page.locator('[data-private-version]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1700);await click('toggle-private-field');await pause(1800);await click('toggle-private-field');await click('toggle-private-globals');await pause(1800);await click('toggle-private-globals');
    await page.locator('[data-field="privateName"]').fill('合成旧版独立副本');await click('copy-private-version');await page.locator('[data-private-history]').scrollIntoViewIfNeeded();await pause(1800);
    await page.evaluate(()=>window.__preview.privateHistory('standard','MP03'));await ready(page,'MP03');await page.locator('[data-selected-private-version]').scrollIntoViewIfNeeded();await pause(1800);await click('apply-private-version');await pause(1800);
    await caption(7, '在指定结果版本中搜索，选列不改匹配范围', 'Read-only literal search · Matched count is not the batch total');
    await page.evaluate(()=>window.__preview.recordSearch('standard'));await ready(page,'MP08');await page.locator('[data-record-query]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1700);await page.locator('[data-field="queryText"]').fill('100%');await click('record-search');await page.locator('[data-record-matches]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1800);
    await click('record-columns');await page.locator('[data-record-columns]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1700);await click('record-columns-cancel');
    await page.evaluate(()=>window.__preview.recordSearch('narrow'));await ready(page,'MP08');await page.locator('[data-record-matches]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1900);
    await page.evaluate(()=>window.__preview.recordSearch('paging'));await ready(page,'MP08');await page.locator('[data-record-matches]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1700);
    await caption(7, '完整筛选范围与例外分别确认，原结果不直接改写', 'Exact whole-query batch preview · Explicit exceptions · New seven-step flow only');
    await page.evaluate(()=>window.__preview.bulkReview('initial'));await ready(page,'MP08');await page.locator('[data-bulk-panel]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1800);
    await page.evaluate(()=>window.__preview.bulkReview('standard'));await ready(page,'MP08');await page.locator('[data-bulk-impact]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(2000);await click('bulk-ack');await pause(1500);await click('bulk-close');
    await page.evaluate(()=>window.__preview.bulkReview('zero'));await ready(page,'MP08');await page.locator('[data-bulk-impact]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1800);
    await caption(7, '规则、同键组与整批问题先复核，原阻断不自动解除', 'Scope recheck · Explicit instruction · Original schema and blockers preserved');
    await page.evaluate(()=>window.__preview.issueReview('RECORD_RULE','expanded'));await ready(page,'MP10');await page.locator('[data-review-rule]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1700);await page.locator('[data-review-impact]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1800);
    await page.evaluate(()=>window.__preview.issueReview('IDENTITY_GROUP','standard'));await ready(page,'MP10');await page.locator('[data-review-impact]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1800);await click('review-cancel');
    await page.evaluate(()=>window.__preview.issueReview('BATCH_COUNT','standard'));await ready(page,'MP10');await page.locator('[data-review-impact]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1800);await click('review-ack');await pause(1700);
    await caption(7, '逐笔退款与整单金额分开核对，未知占额不等于已退回', 'Per-request refunds · Exact original-unit occupancy · Partial is not full');
    for(const variant of ['PARTIAL','UNKNOWN','UNVERIFIED']){await page.evaluate(v=>window.__preview.refundSummary(v),variant);await ready(page,'MP16');await page.locator('[data-refund-summary]').evaluate(el=>el.scrollIntoView({block:'start'}));await pause(1900);}
    await caption(2, '相同资料默认复用，另一笔业务需另行确认', 'Duplicate submissions are reused · A separate occurrence needs explicit confirmation');
    await page.evaluate(()=>window.__preview.seed('MP02','ready'));await ready(page,'MP02');
    for(let i=0;i<2;i++){await page.locator('[data-field="text"]').fill('合成报名 · 同一位报名者参加两场活动');await click('add-text');await pause(1100);}
    await click('review-event');await page.locator('[data-event-review]').scrollIntoViewIfNeeded();await pause(2000);
    await click('confirm-event');await page.locator('[data-event-link]').scrollIntoViewIfNeeded();await pause(2000);
    await writeFile(path.join(root, 'runtime/docs-recording/timeline.json'), JSON.stringify(timing, null, 2) + '\n');
  } finally { await context.close(); }
  if (video) await copyFile(await video.path(), path.join(root, 'runtime/docs-recording/walkthrough.webm'));
  if (problems.length) throw new Error(problems.join('\n'));
  const sourceFiles = ['miniapp/src/controller.js','miniapp/src/source-events.js','miniapp/src/client.js','miniapp/src/platform.js','miniapp/src/journal.js','miniapp/src/recovery-view.js','miniapp/src/upload-queue.js','miniapp/src/upload-view.js', 'miniapp/src/components.js', 'miniapp/src/theme.css','miniapp/src/presentation.js','miniapp/src/navigation.js','miniapp/src/schema-editor.js','miniapp/src/value-rule-editor.js','miniapp/src/schema-change-view.js','miniapp/src/order-recovery-view.js','miniapp/src/refund-summary-view.js','miniapp/src/private-schema-actions.js','miniapp/src/private-schema-view.js','miniapp/src/record-query-actions.js','miniapp/src/record-query-view.js','miniapp/src/bulk-decision-actions.js','miniapp/src/bulk-decision-view.js','miniapp/src/issue-review-actions.js','miniapp/src/issue-review-view.js',
    'miniapp/src/brand.js','miniapp/src/assets/brand/logo.png','assets/brand/current.json',
    'docs/preview/main.js','docs/preview/client.js','docs/preview/platform.js','docs/preview/quotation-fixture.js','docs/preview/calculation-fixture.js','docs/preview/schema-change-fixture.js','docs/preview/order-recovery-fixture.js','docs/preview/refund-summary-fixture.js','docs/preview/private-schema-fixture.js','docs/preview/record-query-fixture.js','docs/preview/bulk-decision-fixture.js','docs/preview/issue-review-fixture.js','docs/preview/build.mjs','docs/preview/server.mjs','docs/preview/index.html','docs/preview/preview.css',
    ...Array.from({ length: 18 }, (_, i) => `miniapp/src/pages/MP${String(i + 1).padStart(2, '0')}.xml`)];
  const sources = [];
  for (const file of sourceFiles) sources.push({ path: file, sha256: digest(await readFile(path.join(root, file))) });
  const receipt = { protocol: 'P07-DOCUMENTATION-MEDIA-1', captured_at: new Date().toISOString(),
    preview: 'Actual native templates/components/controller rendered by documentation-only browser adapters; all data and server/payment/Agent/cleanup states are synthetic.',
    live_codex: 'NOT_RUN', native_devices: 'NOT_RUN', real_payments: 'NOT_RUN', ubuntu_cleanup: 'NOT_RUN',
    browser_closed: true, source_files: sources, screenshots: records };
  await writeFile(path.join(media, 'capture-receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log(JSON.stringify({ screenshots: records.length, browser_errors: problems.length, video: !smokeOnly, closed_contexts: true }));
} finally {
  await browser?.close(); await server.close();
}
