# 词元拾序 · Table Purifier

[简体中文](README.md) · [English](README.en.md) · [Documentation](docs/README.md) · [Screenshots & demos](docs/media/README.md) · [Changelog](CHANGELOG.md)

**Turn intentionally submitted text, files and images into structured tables with an agreed schema, traceable evidence and independent validation.** Bring an existing standard, or let a Codex Agent propose one from the material. Review it, receive a quote, pay, and then produce the complete result.

Alipay and Douyin mini programs are the first surfaces, using the selected **B Jade Folders** visual system. The backend wraps the official Codex SDK as an Agent. A trusted application service owns confirmation, pricing, payment verification, independent validation, publication and destruction of the entire task runtime. Web and public API access are later phases.

![B Jade Folders source preview: home, schema and issue detail](docs/media/design-review/after-board.png)

> Media scope: screenshots, MP4 and GIF are captured from a **browser documentation adapter running the actual native templates, components and controller**. Data, Agent progress, quotes, orders and cleanup states are synthetic fixtures. These are not native-device screenshots, live Codex results, real payments or proof of Ubuntu isolation and cleanup. Demo amounts are not service prices.

## Approved brand · 词元拾序 / Logo 06

The user selected **词元拾序** and **06 Folded Paper**, released as `P07-BRAND-CIYUANSHIXU-1.0.0`. The jade document, warm orange table and paper fold connect scattered material with structured delivery. Shared mini-program source, native titles, documentation preview, screenshots, MP4 and GIF now carry the approved identity. The ten original candidates and frozen B references remain historical evidence.

[Identity and usage rules](docs/brand/README.md) · [Chinese mini-program summary and description](docs/brand/miniapp-listing.md) · [Transparent marks, lockups, avatars and cover](assets/brand/ciyuan-shixu/v1.0.0/README.md) · [Historical exploration](docs/brand/logo-exploration.md)

![Approved 词元拾序 / Folded Paper identity](assets/brand/ciyuan-shixu/v1.0.0/brand-board.png)

Table Purifier remains the English project alias; repository paths, API contracts and service identifiers retain their existing names. No new image request or update to the running server is included in this brand revision.

## LAN HTTP deployment · 2026-10-31

The authorized native deployment is available at **[http://192.168.31.20:18707/](http://192.168.31.20:18707/)**, opening the Alipay documentation preview; a [Douyin preview](http://192.168.31.20:18707/preview/douyin.html) is also available. Both use synthetic fixtures without API connections. The P1 Web product remains a future phase.

The API, Worker, dedicated PostgreSQL 14 cluster and Nginx HTTP listener run as system services with boot startup enabled. A dedicated Node.js 24.22.2 runtime, Python tools and English/Chinese OCR are installed. No Docker/WSL, HTTPS listener, certificates, HSTS or HTTPS redirects are configured. Forward the tunnel to **`192.168.31.20:18707`**.

As requested, generated database usernames/passwords and runtime secrets are plaintext in **`/root/cfg/table-purifier/credentials.json`** on the server, with directory/file permissions `0700/0600`. Separate `api.env` and `worker.env` files are in the same directory; persistent services never receive migration administrator credentials. Real values are excluded from Git.

HTTP health, migration readiness, non-root confinement and cleanup of a synthetic live process tree were checked on the server. Dedicated Codex, App ID and payment credentials remain unconfigured and their gates stay disabled. A ready health endpoint is not live end-to-end acceptance. [Bilingual deployment/maintenance guide](docs/deployment/README.en.md) · [Deployment evidence](docs/deployment/verification-2026-10-31.json).

## B design fidelity update

The shared frontend now follows the retained B folder layout, file/field cards, table headers, type scale, spacing, icon family and fixed actions. Each platform still has 18 pages and 32 components. Records expand to all fields and downloads expand to all nine files. The goal and schema mode survive navigation; returning from evidence preserves the explicit decision.

[Reference / before / after comparisons and page coverage](docs/实施/B方案前端还原与验收.md) · [164 layout cases and 14 interaction regressions](docs/实施/验证记录/ui-design-fidelity-2026-11-01.json). Coverage includes 320/375/390/430 widths, landscape, simulated larger text, long content and errors. These are browser checks of native source; native devices, actual keyboards and system text scaling remain unverified.

## Watch the workflow

![Seven-step walkthrough with synthetic fixtures](docs/media/walkthrough.gif)

- [Full MP4 recording](docs/media/walkthrough.mp4): source-page interactions from session creation to results, issues and evidence; no audio track.
- [36-page screenshot gallery](docs/media/README.md): 18 Alipay pages and 18 Douyin pages.
- [Capture receipt](docs/media/capture-receipt.json) and [media manifest](docs/media/manifest.json): source hashes, file hashes, dimensions and durations.
- [Reproduce the preview](docs/preview/README.md) without model, platform or payment credentials or the business API / Worker.

## Problem and behavior

Registration lists, orders and operational details arrive in inconsistent chat text, images and documents. Users may lack a suitable standard, while a cleaned spreadsheet may still hide conflicts and lose its sources.

Table Purifier asks users to agree on **structure** separately from **facts**. A schema defines what a row represents, field types, required values, units, precision and rules. Submitted sources supply facts. Example rows do not become facts; missing values do not silently become zero. Conflicts, omissions and unverifiable derivations remain review items.

| Mode | User supplies | Agent does | User reviews |
| --- | --- | --- | --- |
| `PROVIDED` | Sources and a standard file or private schema | Understands the schema, analyzes the full submitted scope, proposes mappings and a plan | Schema, scope, rules and plan |
| `DISCOVER` | Sources and an optional description of intended use | Proposes row semantics, fields, types, rules and at most five preview records | Adopts or edits the schema, then confirms the plan |

Broad input is the product direction; current source has explicit format and resource limits below. Uncertain facts require review.

## Mandatory seven-step lifecycle

```mermaid
flowchart LR
  S1[1 Create Session\nPreload complete Skill] --> S2[2 Submit sources]
  S2 --> S3[3 Agent analyzes]
  S3 --> S4[4 Review or adjust]
  S4 -->|Reanalyze adjustments| S3
  S4 --> S5[5 Estimate price]
  S5 --> S6[6 Verify actual payment\nBatch production and validation]
  S6 --> S7[7 Persist results\nRelease Agent and destroy task runtime]
```

1. **Prepare the session first.** Assemble and verify the complete Skill text, all references, contracts and tool source, run isolation probes and initialize the Agent. No user goal, text, file or schema is accepted before `READY_FOR_INPUT`.
2. **Accept intentional input.** Choose a mode, submit sources, define scope and consent to processing for this purpose.
3. **Let the Agent analyze.** Codex selects tools, reads the full scope, interprets and cleans data, and proposes a schema and small preview. Python, OCR and document libraries are tools; this is not a fixed parser pipeline.
4. **Require user review.** Edit fields, types, units or rules, or request changes in natural language. Changes invalidate the previous confirmation and unpaid quote.
5. **Quote through the trusted service.** Bind the quote to exact source, schema, plan, Skill and version information. Display and cap the amount in the platform's integer unit. Alipay CNY fen and Douyin diamonds have no implicit conversion.
6. **Produce after verified payment.** The server verifies platform signatures and queries the original order before creating a `PAID` Run. A client checkout return, unknown status or free entitlement cannot authorize paid production. Independent validation checks values, rules, evidence and coverage.
7. **Persist before cleanup.** Copy all nine files into independent storage, read back hashes, commit durably and atomically publish results with a cleanup outbox. Then stop all task processes, revoke access and remove originals, session content, intermediate files, OCR, caches, content logs and the entire task runtime. **Final result files remain available.**

A closed runtime is never resumed. Reworking starts a fresh Session with full preload, a selected parent result and required originals resubmitted, followed by analysis, confirmation and a new estimate. Platform-caused errors may use the original paid entitlement after limited support consent, operator approval and exact plan binding; cumulative processing budgets do not reset. [Lifecycle contract, Chinese](docs/需求深化/07-统一七步流程与Session生命周期.md)

### Pricing, budgets and failures

Current `flat-v1` uses the trusted preflight reading-unit count `N` (1–50): `quote = baseMinor + (N - 1) × unitMinor`. A quote exceeding `maxMinor` is rejected so scope can be adjusted; it is not silently clamped into a cheaper sale. The confirmed quote caps the charge for that scope; changes require reconfirmation. Template values 100 / 10 / 3000 are development examples. Douyin requires its verified SKU's own diamond price policy, without reusing CNY settings.

Defaults are 120 seconds for initialization, 300 for analysis, a cumulative 900 for batch processing, five adjustment rounds and 3600 idle seconds. Limits and failures stop execution and trigger cleanup; payment, fulfillment and refund remain separate states. Query the original order when status is unknown rather than paying again. A processing refund is not an arrival confirmation. Uncertain facts remain review items.

## User interaction

| Surface | Action | Outcome |
| --- | --- | --- |
| Home / sources | Create a session, wait until ready, submit material | Explicit source scope |
| Schema input / recommendations / editor | Bring or edit a schema, fields and rules | Versioned schema and preview |
| Plan and quote | Confirm scope and plan, inspect the capped estimate | Quote bound to the current plan |
| Checkout / order / progress | Pay, query server confirmation, start production | Separate payment, fulfillment, refund and execution states |
| Results / issues / evidence | Review accepted, unresolved and excluded records | Accounted records and retained excerpts |
| Downloads / private schemas | Fetch files; separately consent to saving structure | Nine result files and a reusable private schema |
| Privacy / support | Manage consent, deletion and limited support access | Trackable requests |

Each platform has 18 pages and 32 B components, generated from shared templates and a controller with host adapters. Ordinary completion destroys the runtime and retains results. Explicit privacy deletion can remove selected results. Download grants last five minutes and can be reissued; underlying files do not expire with links. Opening a document, copying a link and confirming a saved copy are recorded separately.

## Nine-file delivery

| File | Purpose |
| --- | --- |
| `standard.xlsx` | Readable schema; `__P07_SCHEMA__` retains complete structure and digest |
| `standard.json` | Machine-readable schema, types, rules and version |
| `result.xlsx` | Readable structured output |
| `accepted.csv` | Accepted records for importing elsewhere |
| `result.json` | Records, field states and dispositions |
| `issues.xlsx` | Unresolved values, conflicts and other issues |
| `provenance.jsonl` | Field evidence, necessary excerpts and locators |
| `validation.json` | Independent validation, coverage and counts |
| `manifest.json` | Artifact names, sizes, SHA-256 and result version |

Candidates must equal accepted + needs review + excluded. Count mismatches, unsupported facts and derivations without reproducible approved rules block automatic acceptance. Zero candidates are not successful delivery. Reading every unit alone does not prove semantic completeness.

## Architecture and stack

```mermaid
flowchart TB
  A[Alipay / Douyin\nShared native templates + adapters] --> H[Trusted Fastify API]
  H --> D[(PostgreSQL\nRLS / idempotency / leases / outbox)]
  H --> P[Platform identity / payment query\nSigned callbacks / refunds]
  D --> W[Worker orchestration]
  W --> G[Per-session Codex Agent\nFull Skill / restricted tools / model broker]
  G --> T[Python / document tools / optional OCR]
  G --> V[Independent validation]
  V --> R[(Independent persistent results\nNine files survive Session destruction)]
  R --> C[Atomic publication + cleanup outbox\nStop processes / revoke / destroy runtime]
  R --> H
```

| Layer | Current choice | Responsibility and limits |
| --- | --- | --- |
| Mini programs | XML / JavaScript / CSS, esbuild, two generated native projects | Separate host identity, checkout, files and export; **currently no Taro** |
| API / Worker | Node.js `>=22.14 <27`, TypeScript 5.9, Fastify 5 | Trusted orchestration separate from Agent execution |
| Agent | Official `@openai/codex-sdk` **0.164.0** | Pinned SDK / CLI layout; full Skill, tool scope, versions and budgets |
| Database | PostgreSQL; native integration tests use PostgreSQL 18 | Twelve migrations, 66 actual tables, RLS and separate app / Worker / migration roles |
| Documents | ExcelJS, Python 3.10+, pypdf, Pillow, optional Tesseract | Agent-callable tools; unavailable OCR never reports fabricated success |
| Isolation target | **Native Ubuntu 22.04**, Landlock / seccomp / cgroup v2 | Non-root, delegated cgroups, constrained dependency reads and dedicated model broker; no Docker / WSL |
| Verification / media | Vitest, Python unittest, Playwright, FFmpeg | Fixtures and previews remain separate from live acceptance |

**Taro:** shared source is not a Taro implementation. This handoff retains existing native generation. Taro + React + TypeScript remains an architecture evaluation item; no migration was performed. Each host capability still needs verification. [Decision record](docs/implementation-decisions.md)

The trusted Host owns authorization, confirmation, pricing, payment facts, validation, publication and cleanup. The Agent reads, analyzes, suggests schemas, cleans and writes constrained transformation code. It cannot grant payment rights or publish results. Dedicated credentials and a restricted broker replace desktop Codex login, global `auth.json`, personal HOME and merchant secrets.

## Scope and actual readiness

**Formal source/build release v0.1.0:** [Release assets](https://github.com/copypasteltd/Table-Purifier/releases/tag/v0.1.0) · [Build, setup and acceptance scope](<docs/releases/v0.1.0.md>). The tag workflow verifies the exact commit before publishing four ZIPs and checksums. Functional development stays paused; model/platform/commerce flags stay disabled. A formal GitHub Release does not mean deployment, platform submission or complete external acceptance.

**2026-12-03 paused checkpoint:** Functional edits and automatic continuation are paused at the user’s request. R023 stage code passed type checking, backend build and 16 focused tests; its full regression, final native build and final review remain pending. The last complete verification is R022’s 682 tests. See the [current gap list and checkpoint](<docs/实施/持续构建/R023-checkpoint.md>). No deployment or sales.

**2026-12-01 gap inventory:** the [numbered progress and source-gap report](<docs/实施/2026-12-01-缺口盘点/README.md>) maps all 42 functional requirements and 66 original development tasks to 37 source/contract gaps and 15 external or acceptance items. The five synthetic observations retain their original inventory scope. See [continuous build progress](<docs/实施/持续构建/README.md>) for subsequent implementation: the first round strengthens location, finite normalization, optional-missing and conditional-required checks. Round two adds artifact-v2 empty templates/audit sheets, field-source linkage and six scoped report sections; approved exclusion, semantic merges/splits and real quality remain incomplete. Round three freezes original runtime identities and compute budgets; changed or missing runtime metadata cannot silently authorize new checkout or execution. Round four adds content-free tool metadata, bounded progress transport and safe partial conflict versions; frontend request recovery/comparison and full operator auditing remain open. Round five adds completed-turn thread/file checkpoints, bounded original-job result recovery and Host validation/recovery/publication budget accounting; missing checkpoints never trigger blind model replay. Live thread layout, Linux durability and mid-model recovery remain unverified. Round six adds one mechanically bounded metadata repair: durable feedback binds the original candidate, preserves records/facts/schema, revalidates independently within the original budget, and uses original-order failure handling. Semantic quality and live repair acceptance remain open. Round seven adds an account-scoped content-free request journal, read-only original-action lookup and an explicitly confirmed cancellation fence; restart/reauthorization never blindly replays writes. Safe version notices preserve in-page drafts, and rework preparation requires an explicit action. Native authorization, upload-stream recovery and full field comparison remain open. Round eight adds independently verified original-upload receipts, bounded same-ID retransmission, explicit abandonment and a content-free per-file queue. Lost acknowledgements never create a second upload/source; unresolved uploads block analysis and input quotas include pending reservations. Live picker/device-network and production durability acceptance remain open. Round nine binds original quote environments and admission digests, rechecking current evidence and the effective price before new orders, checkout creation and cached-parameter replay. Revocation disables new trade without deleting original queries, refunds or paid rights; clients refresh action hints and unknown creates remain query-only. Live qualification, host-origin attestation, funds and devices remain unverified. Round ten adds versioned bounded text formats to the implementation contract, editor, Agent controls and Host validation. Mismatches retain original facts for review; work exhaustion never skips later checks, and schemas/nine-file delivery/private versions preserve the constraint. Fixed first-version private-schema foreign-key ordering and candidate warnings downgrading Host blockers. Complex expressions, live-model and device/performance acceptance remain open. Round eleven adds explicitly approved same-record derivations, conditional defaults and rounding. Host uses bounded exact BigInt rational arithmetic; defaults require verified missing originals and an exact approved absence excerpt, never replacing zero/false. Status, version, evidence and complete lineage are checked; failures retain facts for review and outputs cannot be directly overridden. Native approval/editing, nine-file delivery and private versions preserve rules. Complex units/date/cross-record work, live-model and semantic fitness remain open. Round twelve adds complete Host schema-definition comparisons with explicitly sample-only impact. Original revision files bind durable job digests; goal edits increment versions and invalidate old confirmations/unpaid quotes. Adoption submits the current diff digest and Host recomputes the projection. Native views show full definitions, unknown all-record impact and deliberate adoption. Full semantic record impact, live-model/devices and expiry policies remain open. Round thirteen adds original-order expiry receipts, permanent old-cashier fences and deliberate reanalysis/repricing. Only never-submitted or explicitly verified recent unpaid closure permits recovery; generic CLOSED/UNKNOWN is not unpaid proof. Late money and idle cleanup share one original-unit refund fence without reviving destroyed runtimes; native production controls read server RUN permission. Remote close, live funds and comprehensive reconciliation remain open. Round fourteen adds owner-scoped private-schema history, complete old-version reads, independent copies and exact-version reuse. Saving/reuse consent is separate; reuse grants are time-limited and bound to one task/version, with disabled/deleted/withdrawn states checked before cached responses. Native clients explicitly select/apply/delete and restore applied task snapshots without rewriting prior versions. Round fifteen adds reclamation of ledger-owned objects: completed-upload intake copies require verified original source readback; terminal session residues and unpublished half-packages require locks and publication-reference checks; isolation probes belong to their original session. Corrupt originals, active uploads and published results are protected, while unknown directories are never deleted merely for age. Round sixteen adds exact-version read-only literal record search, disposition/single-field filters and explicit column projection, with separate match/batch counts and query-bound cursors. Search text stays out of URLs and write journals; stale responses cannot mix into new scopes, and issue details read the exact record directly. Round seventeen adds same-field/same-issue-type bulk USER_VALUE or KEEP_UNRESOLVED approval over the entire matching query, not the loaded page. Fully prepared sessions, conserved eligibility/exception counts, 15-minute action/session/scope snapshots and submit-time recomputation preserve the original result; consent withdrawal and duplicate confirms serialize. Known values cannot be cleared by keeping unresolved. Round eighteen adds fieldless rule/identity-group/batch-count recheck with explicit instructions, full impact context and immutable session-bound approval. Original blockers remain open, initial reanalysis preserves the original schema and the Worker receives the exact approved instruction, without direct deletion or rule relaxation. Bulk evidence choice, arbitrary subsets, direct split/merge/exclusion and native-device/full-scale acceptance remain open. Round nineteen adds earliest-due original-payment polling, transactional job dedupe, durable failure backoff and explicit in-flight generations. Failures do not change funds; late positive facts still require original-channel/amount/unit checks, without creating orders, checkout or refunds. Round twenty extends original refunds with fair durable polling, transactional dispatch/completion, explicit generations and an immutable first-submit marker. Uncertain submissions query only their original reference; failures retain occupancy, partial refunds settle in the original unit, stale negatives cannot regress success and contradictions require reconciliation. Round twenty-one adds a single-snapshot multi-refund summary: every request, refund-ledger amount and original-order counter/occupancy is checked. Last success cannot hide unknown/processing requests, partial and full original refunds are distinct, and unpaid/inconsistent orders expose no refundable balance. Submit/settlement gates recheck scope; both native order screens show counts and exact amounts and clear stale allowances on refresh failure. Round twenty-two adds independent-operator, exact-owner/app/channel/unit/Shanghai-business-day comparison of normalized statement rows against one bounded local snapshot. It reports duplicated facts/original charges (including linked cross-day payments), omissions and amount/unit/date/refund-terminal differences with exact separated totals. Source authenticity/completeness remain unverified; it writes no funds, rights, jobs or reconciled status. Authorized statement retrieval/verification, full daily reconciliation, audited operator/terminal-contradiction resolution and live funds acceptance remain open. Full acceptance, charging and deployment remain unapproved; frozen baselines are unchanged.

| Area | Current fact |
| --- | --- |
| Formats | TXT, JSON, CSV, XLSX, DOCX, text-extractable PDF, PNG, JPEG; image OCR needs an engine |
| Input budget | Up to 10 sources, 20 MB each / 50 MB total; 50,000 Unicode code points; standard up to 5 MB |
| Processing | Up to 50 reading units, 50 fields, 1,000 candidates and 5 preview records |
| Scanned PDFs | No automatic per-page OCR; supply readable text or supported images |
| Mobile files | Enabled per host/build evidence; arbitrary office-file picking off by default |
| Checked locally | Type checks, builds, unit/native database integration tests, Python tools, static docs and generated mini programs |
| Deployment checked | Ubuntu 22.04 HTTP services, twelve migrations, native read isolation and synthetic live process-tree/session cleanup; see deployment evidence |
| Not run live | Complete dedicated Codex business workflow; platform login/checkout/refunds; four device environments |
| Default gates | Agent, platforms and commerce off; live evidence must match App, OS, host SDK, build, SKU and configuration digests |
| Later | Web / public API; P1 endpoints explicitly report unimplemented behavior |

Building source is not external integration acceptance. No real credentials, customer data or runtime directory are included. Native deployment scripts for the authorized server are provided separately. [Source evidence, Chinese](docs/实施/验证与交付记录.md) · [Repository verification](docs/repository-verification.md) · [Server deployment](docs/deployment/README.en.md)

## Install and verify locally

Run at the repository root. These commands do not deploy applications or publish mini programs. Node.js `>=22.14 <27`, npm and Python 3.10+ for document tools are required. Lock files specify exact dependency versions.

```bash
git clone git@github.com:copypasteltd/Table-Purifier.git
cd Table-Purifier
npm ci
npm run typecheck
npm test
npm run build
npm run build:miniapps
```

`npm test` includes real project-local native PostgreSQL integration tests with temporary roles, databases and files. Tests stop their child processes and clean their resources. They do not invoke Docker / WSL or change system PostgreSQL services. Initial dependency and native executable package installation needs network access. Current source checks ran on Windows / Node 22.14.0 / npm 10.9.2. Ubuntu 22.04 is the runtime target.

Prepare Python tools on Ubuntu:

```bash
python3 -m venv runtime/python-tools
runtime/python-tools/bin/python3 -m pip install -r agent/tools/requirements.txt
runtime/python-tools/bin/python3 -m unittest discover -s tests/tools -p test_read_document.py -v
```

On Windows use `runtime/python-tools/Scripts/python.exe`. These commands do not enable the Agent or configure OCR.

### Preview and regenerate media without credentials

```bash
export PLAYWRIGHT_BROWSERS_PATH="$PWD/runtime/tools/playwright"
npx playwright install chromium --only-shell
npm run docs:preview
# Open http://127.0.0.1:4173; close the tab and press Ctrl+C when finished.
```

PowerShell: `$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD/runtime/tools/playwright"`. Browser system libraries must already exist; scripts do not elevate privileges or install OS packages.

```bash
npm run design:audit
npm run docs:capture
npm run docs:media
npm run docs:verify
```

Media generation requires `ffmpeg` / `ffprobe` on PATH and Pillow in the project Python environment. Capture closes its own pages, contexts, browser and local HTTP server, including on failure. [Preview instructions](docs/preview/README.md)

### Local business development

Dedicated model credentials, App IDs and payment credentials are not ready. Source checks, tests and documentation preview are independent. For controlled local integration, read the [technical guide, Chinese](docs/实施/源码技术说明.md), then prepare project-local `.env`. Optionally use `npm run db:dev` for a loopback-only native database. It creates ignored project-local credentials and connection files, leaves an existing `.env` intact, and stops its child process on Ctrl+C. Run `npm run dev:api` and `npm run dev:worker` in separate terminals afterward.

Missing integrations remain unavailable. Do not enable charges or bypass isolation, payment or evidence gates for a demo. The separately authorized 2026-10-31 LAN deployment is described above; no container orchestration, platform submission or publication is performed.

## Configuration

| Template | Purpose |
| --- | --- |
| [.env.example](.env.example) | API / Worker databases, dedicated model, platform and pricing flags; real values in `.env` |
| [miniapp/config.example.json](miniapp/config.example.json) | HTTPS API, App aliases, build ID; use `config.local.json` for local overrides and rebuild |
| [config/isolation-profile.example.json](config/isolation-profile.example.json) | Native Ubuntu isolation, cgroup, executable and dependency digests |
| [config/processor-policy.example.json](config/processor-policy.example.json) | Actual processor, region, retention and deletion limitations matching notices |
| [config/douyin-product.example.json](config/douyin-product.example.json) | Platform-approved SKU and signature settings |
| [config/release-evidence](config/release-evidence/README.md) | Exact-build live capability templates |

`P07_PRICE_*` configures prices in the original unit, not an exchange rate. `P07_AGENT_ENABLED`, `P07_ALIPAY_ENABLED`, `P07_DOUYIN_ENABLED` and `P07_COMMERCE_ENABLED` default to `false`. Never commit real keys, `.env`, private settings, real evidence content or runtime data.

## Repository and documentation

```text
src/                  API, domain, Agent, Worker, payment, storage and validation
src/mini-alipay/       Generated Alipay: 18 pages / 32 components
src/mini-douyin/       Generated Douyin: 18 pages / 32 components
miniapp/src/           Shared pages, components, controller and host adapters
agent/skill/           Full Skill, references and contracts
agent/tools/           Document tools and pinned Python requirements
native/                Native Ubuntu isolation launcher C source
migrations/            Twelve SQL migrations
tests/                 Unit, integration and Python tool tests
config/                Credential-free templates
assets/                Requirements, original B design assets, contracts and baselines
docs/实施/             Current implementation and evidence
docs/需求深化/         Requirements, rules, exceptions, tracing and lifecycle
docs/开发/             Frozen development contracts
docs/preview/          Documentation adapters and synthetic fixtures
docs/media/            Screenshots, MP4, GIF and manifests
docs/背景/             Historical snapshots and former root entry points
scripts/               Build, validation, capture and packaging utilities
```

`runtime/`, `node_modules/`, `dist/` and output archives stay out of Git. Two small historical package receipts are retained for frozen checks. Original README and AGENTS bytes are archived without rewriting old manifests. `NOT_IMPLEMENTED` / `NOT_RUN` in frozen documents describes their historical design stage; current facts are in these READMEs, implementation guides and handoff evidence.

[Documentation index](docs/README.md) · [Source index](SOURCE_README.md) · [Contributing](CONTRIBUTING.md) · [Agent instructions](AGENTS.md) · [Bilingual changelog](CHANGELOG.md)

## Future synchronization

For subsequent changes, maintain both READMEs, affected requirements and technical documentation, and bilingual changelog entries. Regenerate affected screenshots, GIFs, recordings and manifests when UI or workflow changes. After checks pass, commit and push to **`git@github.com:copypasteltd/Table-Purifier.git`**, then verify remote HEAD matches the local commit. This standing instruction covers repository updates, not deployment or application publication; see CONTRIBUTING and AGENTS.
