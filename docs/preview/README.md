# 页面预览与媒体复现 / Preview and media reproduction

[中文](../../README.md) · [English](../../README.en.md) · [媒体](../media/README.md)

加载 `miniapp/src` 的真实页面模板、32 个组件、业务控制器、字段编辑和主题，用浏览器映射原生节点及事件。构建只在文档 bundle 内替换 client/platform，使用这里独立的合成夹具；生产适配器和配置不改写。

The documentation build renders actual native templates, components, controller, schema editor and theme, substituting independent client/platform fixtures without modifying production source.

## 边界 / Scope

- 资料、身份、Session、报价、订单、模型、生产、CLOSED 均为内存夹具。All states are synthetic and in memory.
- 不连接业务 API、数据库、Codex、支付或真实下载；不证明宿主渲染或 Ubuntu 清理。No live integration or native-device acceptance.
- 预览收费/导出 flags 不改变产品默认关闭的能力。Fixture flags do not enable product capabilities.
- CSP 禁止网络连接，临时服务只监听 `127.0.0.1`、提供页面脚本/样式及明确白名单中的本地图标。CSP denies connections; the loopback server serves only allowlisted page assets and local icons.
- 录制鼠标、表单和实际控制器动作，未拍摄平台 IDE。Recordings show browser source interaction, not a platform IDE.

## 准备 / Prerequisites

先 `npm ci`。本机需有浏览器所需系统库，PATH 中的 FFmpeg/FFprobe，及项目 Python 环境中的 Pillow；脚本不提权安装系统包。浏览器二进制下载在本项目：

```powershell
# Windows PowerShell
$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD/runtime/tools/playwright"
npx playwright install chromium --only-shell
```

```bash
# Ubuntu / POSIX
export PLAYWRIGHT_BROWSERS_PATH="$PWD/runtime/tools/playwright"
npx playwright install chromium --only-shell
```

Dependencies, browser binaries and caches stay inside ignored project runtime. No credentials or Docker/WSL are needed or used.

## 查看 / Explore

```bash
npm run docs:preview
```

打开 `http://127.0.0.1:4173`，抖音增加 `?provider=DOUYIN`。右侧索引可查看 18 页；重播/刷新重置内存。完成后关闭标签、Ctrl+C 终止本次预览。

Open the loopback URL; add the provider query for Douyin. Use the selector or Restart. Close unused tabs and stop the preview when done.

## 采集与转码 / Capture and encode

```bash
npm run design:audit
npm run docs:capture
npm run docs:media
npm run docs:verify
```

1. `capture-docs.mjs` 遍历两端 18 页，采集 430×920 页面截图，以 1600×1060 录制完整交互；检查页面错误、会话就绪、付款夹具门禁和结果状态。`try/finally` 关闭页面、上下文、浏览器和临时 HTTP 服务。
2. WebM 和时间线只存 `runtime/docs-recording`。FFmpeg 制作 H.264 / yuv420p / faststart MP4、加速流程 GIF 和来源依据 GIF，Pillow 制作两张页面联系表。
3. `capture-receipt.json` 记录真实来源摘要及真实性范围；`manifest.json` 保存最终媒体 SHA-256、大小、尺寸、时长、编码及录制时间线。
4. `verify-repository-docs.mjs` 只读校验链接、36 个页面、摘要与来源一致性，不启动浏览器或业务服务。

The capture traverses both providers and exercises actual controller actions, asserting fixture lifecycle gates and closing resources even on failure. Raw WebM stays ignored. FFmpeg/Pillow produce committed MP4/GIF/contact sheets; JSON records source hashes, boundaries and metadata. The final verifier reads local files only.

生成覆盖同路径展示素材，不修改冻结 B 原稿、真实结果、密钥或生产配置。UI/控制器变化后重采受影响媒体，随中英说明提交推送。Generated presentation assets overwrite previous media only; refresh and commit evidence after relevant source changes.

## 品牌定稿 / Approved identity

当前预览与媒体使用 **词元拾序 + 06 折纸归档**，与两端原生源码共用身份 JSON 和图片。品牌规则见[定型文档](../brand/README.md)。2026-10-28 的验收记录保留为历史，本轮检查为 2026-11-01；服务器仍运行原部署版本。The preview and native source share the approved identity. Current media/audit evidence is dated separately from the preserved historical server deployment.

## 设计还原检查 / Fidelity checks

`npm run design:audit` 遍历两端 18 页、四种宽度与长内容/放大文字/错误/横屏场景，并检查交互回归；完整凭据写入被忽略的 `runtime/ui-fidelity/audit.json`。三页 375×920 合成报价截图输出到 `docs/media/design-review`。修改源码后，应将 PASS 的运行收据按当次日期保存至 `docs/实施/验证记录`，并同步更新 README、还原说明及文档校验器的收据路径。当前为 [2026-12-13 R024 设计记录](<../实施/验证记录/ui-design-fidelity-2026-12-13-R024.json>)，362 个布局场景和 266 项交互。MP02 按同一段合成文字连续提交两次，再分别测试取消、确认另计和移除原项。旧版 [多笔退款设计记录](<../实施/验证记录/ui-design-fidelity-2026-12-03-R021.json>)；[R018范围复核设计记录](<../实施/验证记录/ui-design-fidelity-2026-12-03-R018.json>)保留历史；[R017批量决定设计记录](<../实施/验证记录/ui-design-fidelity-2026-12-03-R017.json>)保留历史；[R016记录查询设计记录](<../实施/验证记录/ui-design-fidelity-2026-12-03-R016.json>)保留历史；[R014历史记录](<../实施/验证记录/ui-design-fidelity-2026-12-02-R014.json>)保留历史；[R013原单记录](<../实施/验证记录/ui-design-fidelity-2026-12-02-R013.json>)保留历史；[R012差异记录](<../实施/验证记录/ui-design-fidelity-2026-12-02-R012.json>)保留历史；[R011计算记录](<../实施/验证记录/ui-design-fidelity-2026-12-02-R011.json>)保留历史；[R010格式记录](<../实施/验证记录/ui-design-fidelity-2026-12-02-R010.json>)保留历史；[R009收据](<../实施/验证记录/ui-design-fidelity-2026-12-02-R009.json>)保留历史；[R008收据](<../实施/验证记录/ui-design-fidelity-2026-12-02-R008.json>)保留历史；[R007收据](<../实施/验证记录/ui-design-fidelity-2026-12-02.json>)单独保留；[2026-11-01收据](<../实施/验证记录/ui-design-fidelity-2026-11-01.json>)保留历史。新增未知提交/授权失效等恢复状态，录屏包含明确查询与授权动作；不能称原生付款/授权验收。判定范围见 [还原说明](../实施/B方案前端还原与验收.md)。

`npm run design:before` 可从初始 Git 提交 `a9d9699` 只读重建三页旧前端，仍使用同一组当前合成报价夹具，不切换或覆盖工作区。普通 `docs:media` 使用已保存的修复前/后截图与冻结参照图生成对照，不依赖历史 Git 可用性。`npm run design:icons` 重新生成 19 个同系列 SVG / 4 倍 PNG；修改图标后重新构建、核验并采集媒体。

The layout audit checks native source rendered through browser adapters and records each scenario, source hashes and resource cleanup. Before captures read the initial commit without checking it out. Comparison images preserve the reference aspect ratio and label synthetic fixtures. Browser text enlargement and a shortened viewport simulate layout pressure; they do not prove native Dynamic Type or actual keyboard avoidance.
