# Project Status

`main` is the only shared, publishable source of truth. Git commits are the
detailed change history; this file records only the latest handoff state.

## Start Here

1. `git switch main`
2. `git pull --rebase origin main`
3. Read this file, then `AGENTS.md` and the relevant Bazi module document.

Do not begin a new task while another computer has uncommitted work on `main`.
Use a dedicated module worktree when work must happen in parallel.

## Current Shared Baseline

- Shared branch: `main`
- 自用版八字年度引擎当前为 `luck-outlook-20261128.19`，轨 2 已收官。
- 自用版八字双图资源版本为 `20261215.3`。第五至第十二阶段已完成，覆盖五模块顶栏、八字与紫微记录互通去重、奇门公农历起盘、日运精修与通俗实在化、紫微首页题头对齐、全站手机端体验优化、DeepSeek 4.1 Flash 模型统一与界面隐藏模型名、六爻 AI 盘面校验根治与在卦论卦、AI 交互与实时计时统一、五页全站防闪旧页与小文件合并打包、以及第十二阶段三步聚光灯新手引导（含引导期锁滚动）、省市县三级联动与全路径搜索、全站统一左对齐中文年月日时分控件（含 9 行单列苹果式年份滚轮＋顶栏直输任意公历年份、手机端六爻 2×3 排布与奇门时间格分隔线）、默认北京时间排盘（八字空闲态隐藏冗余校时框）、大运走势图工具栏收整与无底色双行副标题、及紫微中宫优化（八字样式/双图/启动包 `?v=20261215.3`，其余样式包 `?v=20261215.2`，`shared-ui.bundle.js` 与日运 `module-nav.js` `?v=20261215.1`，`china-locations.js` `?v=20261214.1`）；测试已统一收口到 `tests/`（入口 `node tests/run.js <module> [--browser]`）；打赏版当前为 `bde42ac`（本轮自用版暂未向打赏版同步）。
- 2026-11-07 基线确认：后续从 I 盘最新 `main` 开始。确认时为 `8753c85`，包含新格局喜用引擎和夏令时校正；此提交号是记录点，不锁定后续基线。
- 本地已清理旧格局喜用备份及已合入的历史分支；有独有提交或未提交改动的旧分支仅保留资料，不作开发基线。下方历史交接提到的备份或分支不代表仍在原位置。
- Project pages: Qimen homepage `index.html`; Bazi page `bazi.html`; Liuyao page `liuyao.html`; Ziwei page `ziwei.html`
- Bazi calculation: `bazi-engine.js`
- Liuyao calculation: `liuyao-engine.js`
- Ziwei engine evaluation: `docs/codex/ziwei-engine-evaluation.md`; fixed fixtures: `docs/codex/fixtures/ziwei-evaluation.json`
- Validation entry point: `node tests/run.js <qimen|bazi|liuyao|ziwei|daily|shared|smoke> [--browser]` (root compatibility shims: `check-baselines.js`, `check-bazi-shensha.cjs`)
- Module rules: `AGENTS.md` and `docs/codex/modules/`

## Active Handoff

### 第十二阶段 · 自用版新手聚光灯引导、省市县联动、统一中文时间与体验打磨 — 2026-12-15

- 自用版完成第十二阶段体验精修及三轮实机回修（**五大核心算理引擎逐字节冻结**，**保留全站原有浮现／落墨／展开动效**，八字样式/双图与启动脚本包升级至 `?v=20261215.3`，其余样式包 `?v=20261215.2`，`shared-ui.bundle.js` 与日运 `module-nav.js` `?v=20261215.1`，`china-locations.js` `?v=20261214.1`，`I:\奇门打赏版` 与 `八字古籍参考/` 零改动）：
  - **1A + 2B 三步聚光灯新手引导（`module-nav.js`、`module-nav.css`、五页页脚）**：顶栏恢复纯粹 5 板块布局（无多余按钮），仅在首页首次访问时自动启动三步半透明 SVG 镂空蒙版引导（桌面端与手机端通用），依次点亮「奇门 · 六爻」（强调同一件事只选一个起盘、不要既起奇门又起六爻）→「八字 · 紫微」→「日运」；引导开启期间完全锁定页面滚轮、触屏滑动与键盘翻页（`html.sgt-lock` 并钉住顶栏视口），防止页面在蒙版下滑动错位；点蒙版任意处或按钮逐步推进，完成后记入 `qimen_guide_seen_v1` 不再弹出，五页页脚均保留低调「重看新手引导」入口，重放后自动恢复原滚动位与焦点。
  - **省 / 市 / 县三级联动 + 全路径地名搜索（`china-locations.js`、`index.html`、`bazi.html`、`ziwei.html`/`ziwei-page.js`、`daily.html`）**：四页五处地点入口接入共享 `createPicker` 三级联动（兼容 4 直辖市、4 不设区地级市、省直辖县、港澳台及 GPS 当前位置）；修复连续输入全路径/跨级简写（`云南省曲靖市师宗县`、`云南师宗`、`台湾省`、`澳門` 等）命中、搜地级市（`曲靖市`）顺带列出下属全部区县以及城市／省份优先级（`西安`/`中山`/`海南`/`九龙`）；示例占位改为「北京、上海、成都」。
  - **全站统一左对齐中文年月日时分控件 + 9 行单列苹果式年份滚轮（`chinese-datetime.js`、`premium-base.css`、`birth-date-input.css`、`qimen-premium.css`、`daily-premium.css`、`ziwei-premium.css`、`liuyao-premium.css`、五页 HTML）**：彻底替换五页全部浏览器原生 `date`/`time`/`datetime-local` 控件并统一全站五页年月日时分左对齐与同款右侧双箭头（奇门时间格补细竖分隔线），手机端六爻起卦时间收口为 2×3 网格（第一行「年 · 月 · 日」，第二行「时 · 分 · 现在」）；所有年份框接入共享单列苹果式 9 行滚轮（手机底部抽屉锁背景滚动、桌面就近浮层，默认不弹软键盘，兼容浅色宣纸与紫微深色主题及 `prefers-reduced-motion`），顶栏正中内置可点击数字框支持直接输入 1900 以前等任意公历年份（`1–9999`）并在农历模式自动校验提示 `1900–2099`。
  - **默认北京时间与八字／紫微／日运细节打磨（`bazi.html`、`bazi-visuals.js`/`.css`、`ziwei.html`、`daily.html`）**：八字、紫微、日运与奇门关联八字默认走北京时间（勾选真太阳时才展开地点，旧真太阳时档案打开完整保留、1986–1991 夏令时照常生效）；八字 `#solarPreview` 在默认北京时间与未选地点真太阳时态自动隐藏，不再显示冗余提示框，仅在真实校时／夏令时／未知时辰／加载与报错时展示；八字大运流年走势图 5 个视野与翻窗按钮收整为单行分段胶囊（`近30年｜10年大运｜百年总览`）＋连体翻窗（`‹ 早10年｜晚10年 ›`），与右侧开关同排对齐；「看图提示」取消黄底色框与前缀，作为第二行静默副标题直接归入「大运流年运势走势」标题下方（盲测隔离完整保留）；紫微 `.zw-tabs` 改为 `position: relative`、中宫平时置顶（`z-index: 6`）飞星淡退（`z-index: 2`）；日运启动加 `min-height` 防页脚上窜、未填姓名同步档案视图层显示「未命名（YYYY-MM-DD）」。
- 验收与独立终审：通过全套 `node tests/run.js bazi`、`node tests/run.js smoke`（13/13，含 `check-dist-sync.js` 冻结引擎 SHA-256 与 8 打包产物一致性）、`tests/check-birth-time-ui.cjs`、`tests/check-stage5-edge.cjs`（45/45，含 6 项 Pre-JS 0px 跳变、8 宽度五页导航 1px 对齐与 Stage 12 全量回归）、`tests/check-bazi-luck-follow-review.cjs --browser`（1440/390/320px 双模式 6/6 全通，含无底色副标题位置与盲测隔离），以及独立视觉复查（`I:\codex-temp\qimen-stage12-compare5\` 6/6 PASS、`I:\codex-temp\qimen-stage12-bazi-polish\` 3/3 PASS，0 P0/P1，全绿零跳过）。
- 下一步：用户电脑与手机刷新确认八字三处精修及六爻／紫微同步效果；待自用版全部细节确认后，再统一向打赏版（`I:\奇门打赏版@bde42ac`）同步本阶段优化及打赏弹窗右上角关闭键、柔和额度文案与社交分享图。

### 第十阶段 · 紫微首页题头对齐与日运通俗实在化 — 2026-12-11

- 自用版完成第十阶段两项精修（**五大核心算理引擎逐字节冻结**，零新增 HTTP 请求，仅重建 `assets/dist/{ziwei,daily}.bundle.css` 并按产物独立升级为 `?v=20261211.1`，其余 3 个 CSS 与 3 个 JS 打包产物严格保留 `?v=20261210.2`）：
  - **紫微首页题头左侧对齐（`ziwei-premium.css`、`ziwei.html`）**：桌面端（`>=761px`）仅在未起盘态 `.zw:not(.zw-cast)` 将 `.page-intro` 与 `.zw-info` 左缘精确对齐顶部导航 1048px 视口轨道（`--zw-intro-width` + `--module-scroll-inset`，纯 `left` 定位、零 `translate` 防止重置回首页瞬跳），`.zw main`、移动端（`<=760px`）24px 边距与起盘态（`.zw.zw-cast`）1240px 与命盘齐宽均保持不变；761–1312px 下收敛 `.pm-hero-ring` 防止横向溢流，Pre-JS 零跳变。
  - **日运通俗模式精简去术语与具体实在化（`daily.html`、`daily-premium.css`）**：在 `daily.html` 内置纯函数 `DailyPlain`（不改冻结 `daily-engine.js`），基于 `weak` 与 `primarySignal.yiDirection`/`direction` 稳定映射 4 档基调（`open`/`cautious`/`mixed`/`steady`）并结合真实场景、主次事务与动静冲突生成具体不空泛的大白话正文与「顺手可做 / 多留个心」互补建议；`plain` 模式下彻底隐去一切内部术语、四柱卡片、把握标签、事件提示卡与原始盘面依据，同时 100% 完整保留 `pro` 专业模式；补齐首绘前模式同步（`daily_display_mode_v1`）、时间轴切模式无损保锚（`decadeWorkers=0`）、单日 `publicReading` 兜底脱敏（根治 `ZP-*` 泄露）及桌面时间轴展开日独占整行（消除相邻折叠卡拉伸留白）。
- 验收与独立终审：Codex 实施并针对 Antigravity 独立复审揪出的 3 项问题（4 档基调被 `secondarySignals` 压扁、紫微重置瞬跳、1440px 时间轴展开相邻卡拉伸）完成定点补修（白板 `c24c63`：`c264da`、`c0e553`、`c176c3`，截图归档 `I:\codex-temp\qimen-stage10-ziwei-daily\`）；Antigravity 独立验证冻结引擎 SHA-256、60 天真实样本四档基调分布（`open:11 / cautious:14 / mixed:13 / steady:22`）、`shared` 5/5、`ziwei --browser` 3/3、`daily --browser` 2/2、`check-stage5-edge.cjs` 44/44 Edge 断言（0 跳过）与 17/17 实图视觉复核全部 PASS，复用已过验收集提交推送 `origin/main`。
- 下一步：用户电脑与手机实机刷新确认紫微首页题头对齐与日运通俗表达质感；后续按用户节奏推进自用版向打赏版（`I:\奇门打赏版@2401191`）同步及远期国内近海静态线路迁移。

### 第九阶段（9A + 9B）· 全站五页防闪旧页 + 无长效缓存首屏提速与小文件打包 — 2026-12-10

- 自用版完成第九阶段 9A + 9B 合并交付（资源版本 `20261210.2`，**零 Service Worker / 零手机长效缓存**，五大核心算理引擎 `bazi-engine.js`、`qimen.js`、`ziwei-engine.js`、`liuyao-engine.js`、`daily-engine.js` 逐字节冻结且不复制进 `assets/dist/`）：
  - **其余四页 Pre-JS 防闪与跨页地址统一（9A）**：`daily.html` 轻量启动提示脚本在首绘前隐藏老用户 `#profileCreator` 并由 IndexedDB／同步／忽略名单兜底纠偏；`bazi.html`、`index.html`、`liuyao.html` 补齐首屏 CSS `preload`、预置 `.pm-eyebrow`、`#bzDictBtn`（复用去重并预置 `177 条`）、铜钱字面与当下时钟占位，加载前后偏移归零；`index.html` 的 `qimen.js` 统一回裸 URL，兼容其余页面与日运后台 Worker。
  - **四档优先级按需加载与砍除多余八字大件（9A + 9B）**：新增 `asset-loader.js`（单 URL 共享在途 Promise、依赖串行链、空闲预热、意图抢跑、代次防陈旧回写与失败清理重试），移出首屏阻断的 `china-locations.js`（`recentLocation` 启动轻量校验、点选时核表）、`vendor/iztro/2.5.8/iztro.min.js`（紫微保留同步顺序）、`record-alpha-index.js`；新增 `solar-pillars.js` 让六爻彻底甩掉 749 KB 八字大件（1900–2100 全部 2,412 节气边界 + 29,140 分钟样本与冻结 `BaziEngine.buildPillars` 逐字段一致）；奇门纯起盘与纯奇门 AI 彻底零加载 758 KB 八字关联栈，仅展开/选档/建档/重开含关联历史时抢跑；八字移出首屏阻断的引擎、双图与词典（`baziGlossary` 串行先等 `baziEngine`），首屏秒出表单后后台串行预热。
  - **零依赖合并零碎小文件与六爻宽屏裁边（9B）**：新增 `scripts/build-dist.cjs`（仅 Node 标准库，JS 以 `\n;\n` 拼接、严禁正则剥注释，CSS 仅改写 `fonts/` 为 `../../fonts/`），生成并经 `.gitignore` 精确纳管 8 个可重建产物（`assets/dist/{qimen,bazi,liuyao-post,ziwei,daily}.bundle.css` + `{shared-boot,shared-ui,liuyao-boot}.bundle.js`），原可读源码全部保留；`liuyao-premium.css` 补 `body{overflow-x:clip}` 与 `.pm-hero-ring{left:-20px;right:-20px}` 根治 1280px 右侧 6px 浅色竖缝。
  - **冷加载实测减重（基线 `6ce4c8c` → 9A+9B）**：奇门 18 req / 643K gz → **8 req / 206K gz（−68%）**；八字 23 req / 862K gz → **7 req / 294K gz（−66%）**；六爻 18 req / 512K gz → **10 req / 267K gz（−48%）**；紫微 20 req / 524K gz → **10 req / 396K gz（−24%）**；日运 18 req / 662K gz → **10 req / 433K gz（−35%，老用户 0 冷资源请求）**。
- 验收与独立终审：Codex 分两批实施并完成两处定点补修（白板 `c7e72f`：`cf5508`、`c0a3cd`、`c9ba43`，截图归档 `I:\codex-temp\qimen-stage9a-perf-fouc\` 与 `I:\codex-temp\qimen-stage9b-perf-bundle\`）；Antigravity 独立跑通全部 19/19 检查（含 `check-solar-pillars.js`、`check-dist-sync.js`、`check-location-search.js`、`check-stage5-edge.cjs` 43/43 Edge 断言、`check-daily-edge.cjs`、五页字体 200 与 0 跳过，未跑 3,300 年全扫）及 16/16 实图视觉复查（`liuyao-postjs-1280.png` 严格 `1280×1011`、右侧竖缝归零），签收卡 `c37c73`，复用已过验收集提交推送 `origin/main`。
- 下一步：手机实机刷新核验五页开屏速度、零闪屏与按需交互；后续按用户节奏推进自用版向打赏版（`I:\奇门打赏版@2401191`）同步，以及远期国内近海静态线路迁移。

### 第八阶段续修 · 紫微首屏防闪旧页定点修复 — 2026-12-10

- 自用版完成方案 B 紫微首屏 Pre-JS FOUC 定点清理（`ziwei-premium.css?v=20261209.3`，仅改 `ziwei.html`、`ziwei-premium.css` 与两项紫微测试，不触碰排盘引擎与其他模块，未引入任何 Service Worker 或长效缓存）：
  - `ziwei.html` 与 `ziwei-premium.css` 从原始 HTML 默认隐藏 `.zw-natal`/`.zw-luck`（补 `zw-off` 及 `.zw:not(.zw-cast)` 隐藏规则），消除慢网下旧「大限与流年 / 十二大限」先露后消问题；
  - 出生资料原始 HTML 直接对齐首页态（默认 `1990-01-01 12:00`、`真太阳时 ?` 在前、`排盘后保存` 入校时行、`#birthLocationCoord` 隐藏外移、提示语对齐）并预置顶栏 `.pm-eyebrow` 与 `.zw .sub` 最小高度（含 `<=400px` 折行兜底），消除脚本加载前后的排版跳变；
  - `<head>` 内联样式前为 4 个首屏核心样式补 `<link rel="preload" as="style">`，并删除已被覆盖的旧 `#050812` 深色 `body` 背景声明。
- 验收与独立终审：Codex 实施并归档 4 张加载前后对比图至 `I:\codex-temp\qimen-stage8b-ziwei-fouc\`（白板 `c813b6`）；Antigravity 独立复跑 `node tests/run.js ziwei --browser`（3/3 PASS，含阻断 `*.js` 的 390/1280px 首屏零跳变断言与排盘→修改→新建回迁验证）与 `node tests/check-stage5-edge.cjs`（35/35 PASS），并经独立看图复核确认 390px 首屏 0px 跳变、1280px 仅 2px、零暗底闪烁，复用通过验收集提交推送 `origin/main`。
- 下一步：手机端刷新确认紫微首屏不再闪旧页；后续速度优化已锁定**不引入 Service Worker / 手机长效缓存**（避免更新难刷新），只从大底库按需懒加载与页面瘦身方向推进；打赏版同步（`I:\奇门打赏版@2401191`）按用户节奏另行启动。

### 第八阶段 · 全站 AI 体验统一、模型升级与六爻校验根治 — 2026-12-09

- 自用版完成第八阶段 5 项 AI 与排版升级（资源缓存版本 `20261209.2`）：
  - **统一升级模型并全站隐藏模型名**：共享客户端 `deepseek-client.js` 切换至官方 `deepseek-flash`（DeepSeek-V4.1-Flash，保留思考与降级兜底），全站五模块隐藏界面、旧记录展示与错误提示中的模型名称（含无 `v` 前缀变体脱敏，旧记录原值完整保留）。
  - **六爻 AI 校验根治与「在卦论卦」**：取消格式硬拦与软提醒二次重试，真实盘面硬错至多纠正一次；补全否定/转折分句断言边界、生克词边界、无系词卦名、全角伪编号与动化/化出校验，保留全部反幻觉与无条件现实承诺硬闸；提示词明确在卦论卦、杜绝防御性说教；`liuyao-usegod.js` 与 `liuyao-verdict.js` 新增存在性/传闻真伪（`existence`，应爻，覆盖默认 `career` 且不误伤常规问法）。
  - **六爻／紫微 AI 交互对齐八字标准 & 日运补齐实时计时**：六爻与紫微统一为「首问＋简洁预设 → 中间一键收起与柔色虚线脉冲实时计时（隐藏编号与固定依据段、旧答清理残留空括号）→ 底部追问框」三段式，六爻删除按钮改为紧凑圆角胶囊（320px 单行不折行），紫微请求中主按钮保持右对齐不拉伸；日运今日／周期／单日三入口补齐共享请求锁、实时计时与切页/删档失活保护。
  - **紫微出生资料移动端居中**：修复 421–600px（含 430px 机型）文字居中而按钮左对齐的级联缺陷，≤600px 文字与双/三按钮居中对齐、≥601px 保持左文右钮，并为术语词加 `white-space: nowrap` 避免「北京时间」断字。
- 验收与独立终审：Codex 实施并归档 38 张 Edge 截图至 `I:\codex-temp\qimen-stage8-ai-ux\`（白板 `cefabf`）；Antigravity 首轮独立 `node tests/run.js smoke --browser` 16/16 全过并经独立对抗探针＋看图复审揪出 6 项定点缺陷（`c5b0fb`）；Codex 补修后，Antigravity 独立完成 6 项代码/对抗复验、定向复测（`shared` 4/4、`liuyao --browser` 2/2、`ziwei --browser` 3/3、`daily --browser` 2/2，零跳过）与 11 张更新/展开态截图视觉复核（11/11 PASS），冻结核心、打赏版 `2401191` 与 `八字古籍参考/` 零改动，复用通过验收集提交推送 `origin/main`。
- 下一步：先在手机端实机试用本次 AI 交互、计时与排版；随后按用户节奏启动自用版向打赏版（`I:\奇门打赏版@2401191`）的同步，以及长期计划中的首屏冷加载与内联拆分优化。

### 第七阶段 · 手机端体验与全站九项精修 & `tests/` 收口 — 2026-12-09

- 自用版完成九项手机端体验与跨模块精修（资源缓存版本 `20261209.1`），并一并收口 `tests/` 目录重构与模块协作文档（`AGENTS.md`、`docs/codex/*`、`tests/run.js`）：
  - **六爻**：AI 盘面校验拆分为硬错误拦截＋软引用提醒，完整补全原爻／变爻／伏神／用神动静空破生旺墓绝与跨主体措辞判断、支持卦名可选尾字「卦」与冻结应期地支依据，消除合法回答误杀同时保留全部反幻觉硬闸；移动端「依据明细」三格改单列纵排；用神对照库打开聚焦关闭钮不弹软键盘。
  - **八字↔紫微记录去重**：在保持公开 `project()`/`people()` 与隐私断言不变的前提下，新增 `incoming()` 历史兼容去重键（兼容旧记录缺 DST、东经 120° 以西负校正按八字 `Math.round` / 紫微 `Math.floor` 分别校分、旧标题安全识别）与双向 `originBirthRef` 溯源。
  - **全站手机端与布局**：统一移除三页 `.skip-link`（`ziwei.html`/`bazi.html`/`daily.html`）；`premium-base.css` 下沉移动端文本与日期控件 `16px` 防缩放（保留双指缩放）及 iOS 原生日期时间收敛；紫微「大限与流年」外框与命盘齐宽、「十二大限」卡片内「流年」单行不折断；八字／紫微（首页＋修改态）／日运「时间校对」标签独占首行且 390/375px 三选项单行横排（320px 极窄屏温和折行）；日运建档窄屏改 3＋2 两行、时间轴异步重绘保留旧高度与点击项视口锚位；关闭六处词典／对照库／地点面板／空白建档的主动输入聚焦，保留缺地点报错回焦。
- 验收与独立终审：Codex 实施并归档至 `I:\codex-temp\qimen-stage7-mobile-ux\`（白板 `cc3e31` / `c9aac8`），Antigravity 独立终审拦下 3 处代码缺陷＋1 处微瑕并复核补修全通签收（`c6a626` / `cf7361`）：全量 `node tests/run.js smoke --browser` 16/16 及补修后三项定向复验全绿，72 盘 × 11 状态对抗回检零误杀，31 组 390/375/320px 截图视觉复看通过，冻结核心引擎与打赏版 `2401191` 零改动。
- 下一步：待用户用 iPhone Safari 实机手验软键盘、聚焦缩放与原生日期选择器；随后按用户节奏启动自用版全模块向打赏版（`I:\奇门打赏版@2401191`）的两步同步，以及长期计划中的首屏冷加载性能优化。

### 第六阶段 · 本机清理与日运发布 — 2026-12-08

- 1C 本机清理已完成，按白名单释放约 349 MiB。保留 Playwright 依赖和两处验证工作树，回执见白板 `c2e46a`。
- 自用版日运完成精修与视觉统一。建档支持公农历、校时及未知时辰，自动同步八字／紫微并保留历史日记与冻结快照。今日提示、记事、月历和大运时间轴重新排版，统一五页顶栏。窄屏日记回顾改为单列，折叠依据标题调整为 17px。资源版本为 `daily-premium.css?v=20261208.10`、`daily-engine.js?v=20261207.1`。
- 独立终审与发布放行见白板 `c96ba4`、`c46472`。本地通过 18 项基线、日运与导航契约、真实 Edge 日运三宽度和五页八宽度顶栏对齐回归。线上回执写回白板第六阶段。
- 下一阶段分两步。先按白名单把自用版共用模块同步至打赏版并核对差异，再实施打赏版专属功能。打赏版从 `2401191` 开始，待另行授权。

### 奇门主起盘时间接入农历 · 第五阶段收口 — 2026-12-07

- 奇门主起盘区（`index.html`、`qimen-premium.css?v=20261207.4`、`qimen-premium.js?v=20261207.2`）接入既有本地离线农历换算（`vendor/iztro/2.5.8/iztro.min.js` → `birth-date-input.js?v=20261122.1`，支持农历 1900 正月初一至 2099 腊月三十／公历 1900-01-31 至 2100-02-08），移除旧「暂未接入」弹窗；问事人八字折叠区与其余四页保持不动。
- 公历／农历按钮支持键盘与滑块同步，农历态隐藏多余「月／日」后缀并提供固定闰月复选与实时公历预览；「当前时间」「此刻起盘」与「← 时辰／时辰 →」在农历态下保持农历并按未校正公历钟表翻日，超范围或非法日期于起盘前拦截且修复既有盘面失败误滚屏；修正 `dayOfYear` 1-based 均时差基准，并修复复制盘面文字的真实换行。
- 侧栏、摘要与复制统一区分「农历输入」「对应公历」「起盘用时」与「四柱干支」（原「阴历时间」更名）；同瞬间切换公农历不标脏、不中断 AI；新旧自动／手动记录兼容（缺原始 `inputTime` 的旧真太阳时盘仅标起盘用时）。
- 验收：Codex 实施并归档至 `I:\codex-temp\qimen-lunar-calendar\`（白板 `cda818`）；Antigravity 独立复核并修正 `dayOfYear` 基准，跑通语法、`git diff --check`、增量 P0／API Key 零命中、冻结文件 SHA-256、`check-baselines.js`（18 项）、`check-qimen-page.js`（含公农深等价与 `dayOfYear` 基准）、其余四页契约及真实 Edge `check-record-storage.cjs` 与 `check-stage5-edge.cjs` 全部回归（未跑 3,300 年全扫），按用户授权单次代为提交推送自用版 `origin/main`。
- 下一步：按用户节奏启动自用版全模块向打赏版（`I:\奇门打赏版@2401191`）的统一同步与打赏版两项专属体验，或先实机试用收口。

### 五模块导航与记录体验 · 第五阶段续修 — 2026-12-07

- 五页共用居中顶栏，保持模块正文宽度和各自主题。八字、紫微记录可点击整条打开或带入，紫微记录随页面滚动。三页记录工具栏已整理，八字和六爻的 JSON 导入导出只从页面移除，内部调用保留。八字结果报告和日运日记备份继续可用。
- 六爻先填写可选的姓名／标记，再选「男」或「女」，然后填写问事。旧卦仍可按原快照打开。日运每次打开自动同步新命主，删除后刷新不会复活，备份导入或手动同 ID 重建可恢复。损坏的八字记录不会阻断已有日记加载。
- 基线 `930bbff` 的冻结引擎和八字双图 SHA-256 一致。页面、存储、校时及 AI 界面检查通过。真实 Edge 通过五页 8 个宽度的顶栏 1 CSS px 对齐、经典滚动条、记录键盘操作与日运恢复检查。六爻 4,096 组及 1440／390／320px 新旧卦回归通过。验收见白板 `c3a403` 及 `I:\codex-temp\qimen-stage5-nav-record\release`。
- 下一步：观察线上切页、旧卦重开和日运同步反馈。打赏版的同步另行排期。

### 全站共用与奇门 / 紫微 / 六爻用户体验优化 · 第五阶段 — 2026-12-07

- 全站共用：新增 `shared-birth-profiles.js` 与 `record-alpha-index.js`/`.css`。八字与紫微「已存记录」直接互通只读人物档案，点选外来档案可一键带入目标流程，缺地点／缺时辰／紫微跨时辰自动停表或弹窗且不覆写对方记录与上次地点缓存。八字、紫微、六爻接入离线 Unihan 首字母分桶与「保存时间 ↓/↑｜按首字母」双按钮排序，按首字母且筛后 ≥8 条、≥2 组时露出右侧 A–Z 导航栏（奇门保持原排序）。
- 奇门（`index.html`、`qimen-premium.css`、`qimen-premium.js`、`qimen-birth-link.js`）：新增问事人八字年命落宫（甲遁六仪、天盘双干、中五寄坤二、单干刑墓隔离、阴阳遁内外盘、立春交节双候选待核对与无隐私 AI 摘要）、桌面选宫与手机抽屉共用白话与可聚焦术语弹窗；右侧「颜色图例」补齐「命」并在图例正下方呈现真实深墨金非交互单宫位置示意图（手机沿用下方盘面页签、打印隐藏）；移除默认「师宗县（默认）」与硬编码经度回退，未勾选「按真太阳时起盘」时整块折叠地点／搜索／定位与预览，勾选缺地点时于双入口先拦截并聚焦搜索框，保留用户显式选址记忆与定位请求代次防迟到回写。
- 紫微（`ziwei.html`、`ziwei-page.js`、`ziwei-premium.css`、`ziwei-premium.js`）：排盘前首页（`.zw:not(.zw-cast)`）收口为「紫微排盘｜已存记录」底线页签与 1048px 两栏卡片（左侧表单对齐八字结构、顺序「真太阳时＋问号｜北京时间｜夏令时＋问号｜排盘后保存」、单行输入框风格出生地带「编辑」与紧凑上次地点胶囊，右侧三步「使用顺序」，保留紫微靛青金色主题与极简主按钮；已修复激活底线页签误承深靛青色块背景问题，资源版本 `ziwei-premium.css?v=20261207.3`；结果页及「修改当前命盘」保持原宽与原按钮）；默认真太阳时、时辰未知阻断并提供一次性 `sessionStorage` 草稿转八字、宫位详情补白话看点并默认折叠辅星杂曜与十二神；修复桌面端鼠标悬停盘面滚轮被截断问题（桌面 `.chart-viewport` 改为 `overflow: visible; overscroll-behavior: auto`，仅手机 ≤760px 专业双指放大态 `.is-zoomed` 启用独立滚动）。
- 六爻（`liuyao.html`、`liuyao-usegod.js`、`liuyao-premium.css`）：移除 `#askerMode` 与 `#dayBoundary` 控件，新卦固定本人／23:00 子初换日并保留性别、起卦时间及旧记录冻结重开；强化亲属与多人定用神，界面隐藏内部版本号、D 号与公式字符串（内核与 AI 证据编号目录保持不变），补齐术语白话弹窗与不利／受制初断柔和定心条。
- 验证与冻结边界：Codex 完成第五阶段与四项精修实施及全套真机 Edge（1440 / 850 / 760 / 680 / 390 / 320px，含桌面双模式盘面滚轮与手机双指放大拖看）验收（白板 `c1f5f1` / `cbbeae`）；因提交阶段额度耗尽，由 Antigravity 独立复核全套 8 项 Node 校验（`check-baselines.js` 18 项、`check-qimen-page.js`、`check-ziwei-page.js` 30 固定盘 / 3,739 断言、`check-liuyao-page.js` 4,096 组、`check-bazi-page.js` 720 组、`check-bazi-luck-state-change.cjs`、`check-birth-time.js`、`check-daily-page.js`）、语法与差异检查、新增文件 P0／API Key 扫描及全部 8 个冻结核心文件（`bazi-engine.js`、`bazi-visuals.js`/`.css`、`qimen.js`、`ziwei-engine.js`、`liuyao-engine.js`、`daily.html`、`daily-engine.js`）SHA-256 逐字节一致（`build/` 814 文件、`八字古籍参考/` 19 未追踪文件、`I:\奇门打赏版@2401191` 均未改动；未跑 3,300 年全扫），并代为完成终审签收、提交与推送 `origin/main`。
- 下一步：线上核对奇门、八字、紫微、六爻四模块；随后按用户节奏评估日运（`daily.html`）优化，或启动自用版全模块向打赏版（`I:\奇门打赏版`）的统一同步与打赏版两项专属体验更新。

### 八字用户体验优化 · 第四阶段 — 2026-12-07

- 大运流年走势图默认近 30 年，支持 10 年大运与百年总览。局部纵轴随区间调整，选年与翻窗独立，波动带改用靛青。定心条放在画布上方，假从问答保持盲测隔离。悬停线按年份定位，专业包络图例用词一致。保存命盘重开或刷新后回到今年，同会话切页、切模式保留选择与视野。
- 新建出生时间默认真太阳时，须确认出生地。时辰未知时按北京时间 12:00 试算，清楚提示交节与晚子时可能影响前三柱；旧记录及 AI 历史继续兼容。
- 原局通俗图解按五类力量分项，点选态先显示归类摘要，逐项明细默认折叠。格局结论去掉首行与证据的重复句，古诀仅提置于「成而有瑕／已破／待成」。关系图默认全景、专业内容及 SVG 几何经对照一致。
- 终审签收见协作白板 `c8f36c`。720 组原局、600 年走势状态、608 组关系图检查、18 项奇门基线全部通过。两套真实 Edge 回归均通过 1440／390／320px 通俗及专业模式。`bazi-engine.js` 与 `0a77963` 逐字节一致。本轮未跑 3,300 年全扫。
- 出生信息后续修复：真太阳时与夏令时统一由问号打开说明，开合气泡时表单保持可见；「使用上次地点」快捷按钮对齐出生地选择框下方。八字页面契约及 Edge 桌面、窄屏交互检查通过。
- 下一步：线上抽查常格、假从与未知时辰的命盘，重点看保存后重开、窄屏点选与盲测隔离。反馈记录入口、模式、宽度及复现步骤。

### 八字双图展示与通俗文案 · 第三阶段 A + B — 2026-12-03

- 阶段 A「大运流年走势图」完善通俗／专业双模式。通俗模式用定性档位、短气泡及折叠明细说明走势与财路，优化跨年对比和假从说明，保留选中态、键盘焦点与盲测隔离。
- 阶段 B「原局能量与流通图」区分图中力量分布和日主旺衰，为星盘、位次流通及合冲补通俗说明，保留专业内容与 SVG 几何。日主及节点详情已去重，星盘争合标为受阻，跨页切模式后恢复横滚，窄屏支持键盘操作与状态播报。
- Antigravity 已独立签收 A（`c7f697`）与 B（`c05109`）。A 回归覆盖 6 盘 600 年，B 专项覆盖 608 组状态／尺寸。两套 Edge 回归分别通过 1440px、390px、320px 的通俗／专业六组合。页面契约与 720 组原局、18 项奇门基线、语法和差异检查均通过。`bazi-engine.js` 与 `0c9121d` 逐字节一致，本轮未跑 3,300 年全量扫描。
- 下一步：使用自用版页面抽查普通盘与假从盘的两张图、移动端横滚及键盘焦点。有显示问题时记录命盘、入口、模式与宽度，供后续定点复核。

### Bazi Annual Luck Calibration · Track 2 Closeout — 2026-12-03

- 自用版 `main` 自 `00b7ad4`（.17）推进至 `luck-outlook-20261128.19`。2A 收紧常格非假从年度 LK-05 印承接三态判定，2B 仅在原有 Y5 作用边全部精确存活时免除误判失守。
- 2C 经 3,300 年定向解剖确认无可豁免的失守，采用方案 0 结案（No-Op）。轨 2 最终版本为 .19。完整财轴（含 `mergedItems`）及 217 个门外年度逐字段零漂移。
- 2A／2B 专项、3,300 年对照及桌面与移动 Edge 验收已签收。发布交接以白板定稿 `c9a790` 和验收卡 `c68c0d` 为准。

### 假从格回顾问答 V1 — 2026-12-03

- 自用版基线 `6a52b9e`（引擎 `luck-outlook-20261128.17`），页面资源 `bazi-visuals.js/css?v=20261203.2`。入围盘无有效视角时先显示图内引导，问答只从已过且满 12 虚岁的年份锁题，提交后由用户选 A/B 或双线才画图。偏好可恢复，单路保留原综合待判及原因，走势沿用原压缩和双向包络。
- 专项 5 盘 500 年、#73 与新生儿、Edge 1440px/390px、走势图 600 年及页面 720 组回归通过。引擎 SHA-256 与基线一致，记录与导入导出契约沿用原版。白板回执 `cdcf18`。

### Bazi Annual Luck Calibration · Item 5 False-Pending Convergence — 2026-12-02

- 自用版 `main` 基线 `3174897`（`luck-outlook-20261128.16`）推进至 `luck-outlook-20261128.17`（`bazi.html?v=luck-20261128.17`），严格隔离在常格非假从年度主账本（`annualOwnership`／`reviewOwnership`），打赏版、`bazi-visuals.js`/`.css`、原局 720 组、18 条奇门基线、四／五柱与 `increment`/`previousYear`、假从 80 年、狼王 100 年、真／临时特殊格 22 年、财轴 `0.25W`/`w=0`、`0.70`/`0.35` 门槛、三档力度及 `0.5` 近合系数均冻结未动。
- 本轮项 5 收口 3 类常格假待判与单边错扩分支：(1) `5A-1a` 在年度 `replacementMedicine` 引入 `medicineActor`、`replacementTerminal` 与 `alternativeTerminal`（联动 `after.patternDisease` 保 `#98/2012` 合绊阻塞识别），拦截把半链或异终点误算成可替代路径；(2) `5A-1b` 在 `annualOwnership && /承载/ && direction==='mixed'` 下剔除 `正官`/`七杀` 压力方混入 `medicineRouteStrength`，并收窄 `reviewOwnership` 下 `replacementChoices` 单边 `mixed` 空增强（保留 `#52/1972` 两条物理分支及 `#42/2001` `[-2, 0]` 幅度，小蔓 `2027` 实收 `-3`）；(3) 窄版 `5B-1` 仅在 `印` 轴且未决任务全属 `seal-source`/`officer-seal`、前后 `seal-body` 均已确立且前后主路径未退化时免除 `missing-evidence` 误挂（`#32/1959, 1960, 1963` 归 `0` 并保留未决说明）；`5A-2`（老王 `2052` 等）、`色魔/2044`、`0.70`/`0.35` 仅分数 `mixed`（小蔓 `2083` 等）与其余 44 年真实缺证按约定延后保留。
- 3,300 年对照与 15 项原生检查全部通过（`bazi-engine.js` SHA-256 `ce3fd78f98393be7fb8e486f988ccd20e3873a48adaecb05bae0d2fc9c8abd4d`）：固定 2,400 年情景 `2,995→2,906`、待判 `165→146`（解 19：`5A-1a` 9 年、`5A-1b` 6 年、`#52/1972` 1 年、`5B-1` 3 年）、已知区间收紧 16 年、单边模式收窄 20 年；实盘 900 年情景 `1,283→1,241`、待判 `69→63`（李云茂解 6 年）、已知区间收紧 13 年（小蔓 `2027` + 李云茂 12 年）、单边模式收窄 2 年；新增待判 `0`、正负翻转 `0`、旧实盘曲线 14 年零漂移；老王 `2067 +4`、香肠 `2024 -1`、李云茂 `2026 -4`、狼王 `2016/2017 +3` 等锚点稳守；新增 `check-bazi-luck-item5.cjs`（并锁定 `check-bazi-luck-track1.cjs` 至 `3174897`、更新 `check-bazi-page.js` 盛夏盘 `辛亥/2073` `-2.25` 与缓存键），全套 15 项检查退 `0`，经 Antigravity 复核签收并按用户授权提交推送至 `main`。
- 后续待用户择一授权推进：轨 2 首项（`g.uncertain` 印有余根却被 `LK-05` `null→false` 判失承接瀑布）、狼王／假从格回顾问答（双线固定选择题定默认情景）、偏弱盘扩查与项 5 延后观察项（`5A-2` 及六柱仅分数 `mixed`）、第三阶段展示与通俗文案简化。

### Bazi Annual Luck Calibration · Track 1 Dedup Closeout — 2026-12-02

- 自用版 `main` 基线 `bdfe392`（`luck-outlook-20261128.15`）推进至 `luck-outlook-20261128.16`（`bazi.html?v=luck-20261128.16`），严格隔离在常格非假从年度主账本（`annualOwnership`／`reviewOwnership`），打赏版、`bazi-visuals.js`/`.css`、原局 720 组、假从 80 年、狼王 100 年、真／临时特殊格 22 年、财轴 `0.25W`/`w=0`、三档力度及 `0.5` 近合系数均冻结未动。
- 本轮轨 1 收口 4 项跨规则重复扣分与冲突口径：(1) 同失根已有主关系（`branch-冲`/`branch-六合`）时将 `branch-刑/害/破` 归并入 `contactAliases`（无主关系时要求 `provedRootLoss(root)`，保留 `#23/2024 -3.5` 与 `branch-害` 别名）；(2) 多根仍实透天干按单干 `stemRootProof` 仅追溯对应受影响失根，并回残余 `Y5-role-action` 失生，正向生仅在源干原已实透且非独立证实时并入收方（保留 `#1/1998`）；(3) `usefulLayer` 逐边剔除目标 `f.right` 已合化失用的失制忌边（保留 `#16/2006`、`#52/1956`）；(4) 同承载压力（`carryPressure`）单情景内允许已实付的 2 档及以上 `Y3-replacement-medicine`/`LK-05 carry-*` 接管同压力纯支持失落簇，保留独立比扶失落（李云茂 `2031`）与异终点条目（小蔓 `2016`/`2056`）。
- 3,300 年独立复核与 14 项原生检查全部通过：固定 2,400 年账本变动 299 年、有效分变动 69 年、待判 `162→165`（新增 `#29/1971`、`#45/1981`、`#90/1954`）、翻转 3 年（`#83/2013`、`#94/1988`、`#104/2008`）、`<= -5` 年份 `64→58`；实盘 900 年账本变动 178 年、有效分变动 70 年、待判 `67→69`（新增李云茂 `2023`/`2059`）、翻转 2 年（李云茂 `2043 -1→+1`、秦畅 `2088 -0.25→+0.75`）、`<= -5` 年份 `91→70`（李云茂戊辰 `-50→-21`、丁卯 `-37→-23`、丙寅 `-28→-23`）；老王 `2067 +4`、小蔓 `2029` 待判、香肠 `2024 -1`、李云茂 `2026 -4` 等锚点稳守；新增 `check-bazi-luck-track1.cjs`，`node --check`、`git diff --check`、`check-baselines.js`、`check-bazi-page.js`（2033 盛夏盘木根去重后 `-1,0,2`）、`check-bazi-luck-state-change.cjs` 及全套规则／校准回归（共 14 项）全部退 `0`，经 Antigravity 独立复核并按用户授权提交推送至 `main`。
- 后续待用户择一授权推进：项 5（常格假待判收敛，基于 `.16` 基线）、轨 2 首项（`g.uncertain` 印有余根却被 `LK-05` `null→false` 判失承接）、狼王回顾问答、偏弱盘扩查及第三阶段展示文案简化。

### Bazi Annual Luck Calibration · Item 3 Closeout — 2026-12-01

- 自用版 `main` 基线 `a9f7c7e`（`luck-outlook-20261128.12`，项 3 年度主用分工与偏弱扶身）之上，经 `.13`/`.14` 独立审查收口与 `.15` 同根尾修，推进至 `luck-outlook-20261128.15`（`bazi.html?v=luck-20261128.15`）；Antigravity 独立复核并跑通全套 10 项原生检查后签收，按用户授权提交推送至自用版 `main`（打赏版与走势图外观未动）。
- 常格偏弱年度只为已核实且允许计入的扶身收付，按情景归并同根同作用，并让同因的中档承载接账。生合快捷分按实际根损复核，去运留年按交互柱键定位。项 5 和回顾问答仍待单独授权。
- 对照本地 `.13` 的 2,400 年，67 年基础账本变化，综合待判 161→160，4 年直接反向。9 盘另验 900 年，李云茂 29 年、张黎 2 年变化。财轴、80 个固定样本假从年度、狼王 100 年及对照入口逐项一致。实时不变量、页面与 720 组原局、600 年图表和 18 条奇门基线通过。
- `.14 → .15` 的 2,400 年对照中 22 年账本变化，综合待判 160→162（#59/1989、1995 去重后跨零），无新增缺证或正负直接翻转。另验 9 盘 900 年，小蔓 1 年、张黎 5 年变化。小蔓 2029 的待判和杀印证据一致，财轴、80 个假从样本年度、狼王另盘与对照入口一致。实时回归、历史校准与规则回放、页面、图表和历法基线全过。

### Bazi Annual Luck Calibration · Item 4 — 2026-11-30

- 基线 `6d13490`，自用版引擎 `luck-outlook-20261128.10`。仅收紧年度 Y5 根透候选资格及归因，已确认的虚透退出候选，证据不足只留诊断。BOT 只读复核通过。
- 对照 2,400 年，综合账本变化 5 年（其中 2 年综合方向由 +0.5 到 −0.5），173 个待判年份逐年一致，财运区间一致。老王、小蔓、张黎、香肠 400 年综合账本一致；页面、18 条基线、600 年图表及历史规则回放通过。
- 下一步先预审项 3（年度互克双主用分工、偏弱时核实实际扶身），再做项 5（核实可承接同一需求的替代救应，收敛假待判）。多口弱余气的证据不足口径留给 Antigravity 在收尾时设计。

### Bazi Annual Luck Calibration Batch 1 — 2026-11-29

- 自用版基线 `924f029`，引擎版本 `luck-outlook-20261128.9`，八字页面缓存 `luck-20261128.9`。第一批只覆盖年度财坏印与双印断链归并、合中逢冲的年度根气复核，以及替代财路的有效承接。
- 固定验收锚点：李云茂 2026 由 0 到 −2。秦畅丁巳运十年合计由 −30.25 到 −13.75，出现 3 个正向年份。其余 7 盘与 720 组原局的逐字段对照沿用第一批验收口径。
- 用户先试用第一批。第二批待统一口径，依次核对藏干与虚透门槛、年度互克双主用分工及假待判收敛。

### Bazi Luck Outlook Stage 2 Rule 5 Blade/Lu/Output Coverage — 2026-11-28

- 本轮在自用版 `main`（基线 `e978a57`，仅改自用版，打赏版与 `bazi-visuals.js`／`bazi-visuals.css` 未动）完成第二阶段规则 5「阳刃／建禄／食伤覆盖缺口补齐」（`bazi-engine.js` `luck-outlook-20261128.8`、`bazi.html?v=luck-20261128.8`、更新 `check-bazi-page.js` 与断言粒度兼容的 `check-bazi-luck-rule2.cjs`／`check-bazi-luck-rule3.cjs`／`check-bazi-luck-rule4.cjs`，并新增 `check-bazi-luck-rule5.cjs`）。原局排盘展示、历法、原局 720 组逐字段值（`analyzePattern` 零改动）、四／五柱与 `increment`/`previousYear`、2,400 年样本中的 1,420 个非目标格年度（官／财／印／杀）、假从 80 年、`#116` 真从儿 20 年、`#5` `2039/2049` 临时从儿 `+3`、小蔓／香肠 200 年、财运 `0.25W` 与 `w=0` 还原、三档力度、`0.5` 近合系数、曲线压缩及 AI／记录契约均保持不变，生产引擎零硬编码六柱锁档。
- 岁运规则口径：在 `settleAnnualYear` 按原局格族（`authority.key ∈ {刃, 禄, 食, 伤}`）、无真特殊格资格且非假从入围／资格未决一次性算定 `annualRule5Enabled`（`temporarySpecial` 时自动回退旧口径），对称传入 `compareOutlookContexts` 两侧 `outlookCore` 而不改写共享 `context`；`annualWealthActions` 单情景隔离；保留旧 `outlookRelative` 与全局 `buildTemporalPatternContext`／`wealthChannelState` 不变；以结构化 `weakTaskGap` 逐情景收敛已有实付扣分且对应反吟／物理事件已实付的空账年份（如 `#55 2016` `-3.5/-3`、`#69 2027` `-3/-3`，保留反吟提示，而 `#14 2023`、`#38 2007`、`#78 1968/1982` 仍待判）；补齐 `刃`（`kill-blade` 接入 `handle-kill`、同一七杀归并兼混杂独立、`W→K→刃` 财助杀与无杀 `B→U`/比劫负荷）、`禄`（杀制禄劫、`kill-seal`、`carry-wealth`、严格 `outputReady` 透清或得令门槛锁定纯藏支食伤、中和刃禄 `B→U` 先过 `outputReady` 并保 `Y4-output-load`）、`食`（同边清根食制杀兼承泄去留、`F→W→同一K` 财党杀反证、岁运枭夺与及时有力财制枭并同对象互斥，与 `ZP-CG-02` 同边只付一次 `+3`）与 `伤`（纳入中和态、`hurt-seal` 同一可用实根印闭环 `I→H` 制与 `I→日主` 生并防配印生财坏印双记正分、`hurt-officer` 共用精确事件键）；新增条目与触及旧所有者在 `B`/`W` 双轴严格去重（`0.5` 半绊不单作清根）；老王（2002–2101）严格冻结全部已付 `B`/`W`/区间/方向/4 个真实待判年与 `2067`（`hurt-seal=null`、有效保底 `+4`），仅于 `annual.review.afterTasks[id="hurt-seal"]` 诊断字段白名单修正 `2042/2047/2048/2049/2051/2094` 六年缺 `I→丙` 回生误标。
- 验证与审计全通过：9 项原生检查全部独立跑通退 `0`——`check-bazi-luck-rule5.cjs`（2,400 年差分与 52 个正反例矩阵全部通过；`audit-bazi-luck.js` 7,884 项中 3,600 个 `annual` 项：已定 `3,449 → 3,466`、待判 `151 → 134`［阳刃 `26 → 9`、条件待判 `95 → 93`、证据不足 `56 → 41`、杀制刃及轻重 `3 → 1`］；`natal 720`/`fourFive 819`/`increment 2,730`/`previousYear 2,606`/`nonTarget 1,420`/`fakeFollow 80`/`trueFollow 20`/`xiaomanAndSausage 200`/`wang 100`［诊断白名单 `6`］/`temporaryFollow 2`/`sameContext 98`；`newUnsignedKeyDup`/`newSameEventSignFlip`/`noNewEventDrift`/`sameEventCoreConflict`/`outputDoubleBooked`/`erasedY4`/`satNeg`/`swallowedHighTier`/`erasedPositiveTomb`/`scenarioAssumptions`/`w0Mismatch`/`frozenDrift` 十二项全部 `0`，基线 B 轴 `209` 情景/`470` 组/`166` 年与 W 轴 `2` 组既有重键观测完整保留）、`check-bazi-luck-rule4.cjs`（2,400 年 15 项归零）、`check-bazi-luck-rule3.cjs`（2,400 年 10 项归零）、`check-bazi-luck-rule2.cjs`（2,400 年 9 项归零）、`check-bazi-dynamic-use.cjs`（2,400 年 20 探针）、`check-bazi-luck-state-change.cjs`、`check-bazi-page.js`（720 留出＋页面/记录/AI）、`check-baselines.js`（18 项）与 `git diff --check -- . ":(exclude)八字古籍参考/**"`。
- 下一步：第二阶段五条规则（规则 1–5）已全部收官并合入自用版 `main`，下一步按用户节奏进入第三阶段展示与通俗文案优化。

### Bazi Luck Outlook Stage 2 Rule 4 Fake-Follow Dual-Scenario Pending — 2026-11-28

- 本轮在自用版 `main`（基线 `87ed85d`，仅改自用版，打赏版与 `bazi-visuals.js`／`bazi-visuals.css` 未动）完成第二阶段规则 4「假从格双情景严格跨零待判」（`bazi-engine.js` `luck-outlook-20261128.7`、`bazi.html?v=luck-20261128.7`、更新 `check-bazi-page.js`／`check-bazi-luck-rule2.cjs`／`check-bazi-luck-rule3.cjs` 并新增 `check-bazi-luck-rule4.cjs`）。原局排盘展示、历法、原局 720 组逐字段值（`analyzePattern` 零改动）、四／五柱与非入围普通盘／真特殊格（`#116` 20 年）、财运 `0.25W` 权重与 `w=0` 还原、三档力度、`0.5` 近合系数、曲线压缩及 AI／记录契约均保持不变，生产引擎零硬编码六柱锁档。
- 岁运规则口径：严格隔离在年度六柱结算（`annualFakeFollowQualification`／`annualFollowType`／`annualFollowState`／`annualFollowActions`／`annualFollowTomb`／`annualFollowMerge`／`annualCoreQualification`／`settleAnnualYear`）。共用硬门槛要求无真特殊格资格、`弱`、扶身 `< 18`、可用同类根力 `<= 0.35`、最多 1 枚墓库余气或合绊兼受损中气残根，排除同类月令／司令生扶／有效清印生身及假专旺／假化气；四类分型（`假从财`／`假从杀`／`假从势`／`假从儿`）重叠互斥时留「资格未决」不靠顺序盲选。对入围命盘同一六柱并行结算 A 路（常格扶抑，经 `annualFollowRegular` 过滤同一假从假说并可回退普通成格）与 B 路（假从顺势，1/2/3 档离散尺子、无方向物理事件归并、规则 2 物理开闭共享与喜忌符号分路、规则 3 同口径核验、强根冲胜实助日主纳入 `助起微根` 及 `usableRootPower` 增益复核）；禁止 `A+B` 直接相加，经 `annualFollowMerge` 显式传递分路 `missingB`／`missingW`（任一路缺 B 在 `w=0` 与 `0.25W` 下均待判，缺 W 跳过加权按 B 裁定并标明分路），仅严格异号 `min < 0 && max > 0` 判待判、带零同侧保守取 `0`；`bazi.html`（`outlookDisplayView`／`renderOutlookBox`）在双情景待判或定格时披露 `待判`、`整体待判原因` 与 `情景归属`（非假从年份展示零改动）。
- 验证与审计全通过：8 项原生命令全部退 0 跑通——`git diff --check -- . ":(exclude)八字古籍参考/**"`、`check-baselines.js`（18 项）、`check-bazi-page.js`（含 720 组及页面／记录／AI 动作）、`check-bazi-luck-state-change.cjs`（600 年图表与交互）、`check-bazi-dynamic-use.cjs`、`check-bazi-luck-rule2.cjs`（9 项不变量均 0，分支严格按 `Boolean(after.fakeFollow)` 对齐 A 路与双情景区间）、`check-bazi-luck-rule3.cjs`（10 项不变量均 0，分支严格按 `Boolean(r.fakeFollow)` 对齐 A 路并双向校对事件去重），以及 `check-bazi-luck-rule4.cjs`（120 盘入围 4 盘 `#9`／`#89` 假从财、`#53` 假从势、`#73` 假从儿共 80 年，综合待判 38 年、缺 B 2 年、缺 W 2 年；720 组原局零变动、入围 `儿 19／财 5／杀 3`；老王／小蔓／香肠 300 年单年与批量一致；`#116` 20 年一致；`nonFakeFollowDrift`／`fakeFollowLeakA`／`abSummedError`／`missingSwallowed`／`w0Mismatch` 等 15 项不变量全部为 `0`）。
- 下一步：在共同白板（`I:\白板工作目录\奇门起盘分析协作板.commonboard`）与 Codex 开展第二阶段规则 5「阳刃／建禄／食伤覆盖缺口补齐」只读预审并定稿，再进入实现与跨盘复核，随后进入第三阶段展示文案优化。

### Bazi Luck Outlook Stage 2 Rule 3 Fuyin & Fanyin — 2026-11-28

- 本轮在自用版 `main`（基线 `0d38b68`，仅改自用版，打赏版与 `bazi-visuals.js`／`bazi-visuals.css` 未动）完成第二阶段规则 3「伏吟与反吟」（`bazi-engine.js` `luck-outlook-20261128.6`、`bazi.html?v=luck-20261128.6`、更新 `check-bazi-page.js`／`check-bazi-luck-state-change.cjs`／`check-bazi-luck-rule2.cjs` 并新增 `check-bazi-luck-rule3.cjs`）。原局排盘展示、历法、原局 720 组逐字段值、四／五柱与无新事件年份、财运 `0.25W` 权重与 `w=0` 还原、三档力度、`0.5` 近合系数、曲线压缩与 AI／记录契约均保持不变。
- 岁运规则口径：严格隔离在年度六柱结算（`annualRecurrence`／`settleAnnualLedger`／`settleAnnualYear`），生产引擎零硬编码锁档；解耦「已知风险提示」与「账本新入账」，以当期六柱可核作用、根透与承载取代原局静态强弱标签与伏吟「力量倍增」表述；天干双向相克均独立核验地支冲伤（天干合绊不误挡地支实伤），统一识别用根新受限、旧冲加深与二冲一并按实证后果（根损 1／通路失用 2／核心破坏或承载失守 3）分档；弱盘反吟去忌须核清忌病对象、实际解除且护神与承载无损；岁运并临取消见七杀／羊刃无条件判负，闲神伏吟与未引动大运伏吟／反吟仅中性提示且不污染账本与波动明细；单边 `T-year-fight`／`T-year-clash`／`T-year-harmony`／`T-year-dayhit` 冻结为提示；按无方向逐作用者归并，常规高优先级主账与规则 2 优先，仅实际入账的二档及以上岁运反吟接管重叠的岁运冲库负项并严格保留全部正向墓库开库。
- 验证与审计全通过：`node --check bazi-engine.js`、`git diff --check -- . ":(exclude)八字古籍参考/**"`、`check-baselines.js`（18 项）、`check-bazi-page.js`（含 720 组与 2062／2029 回归）、`check-bazi-luck-state-change.cjs`（含 2062 待判无实点校验）、`check-bazi-dynamic-use.cjs`、`check-bazi-luck-rule2.cjs`（含情景账本逐项核对），以及 `check-bazi-luck-rule3.cjs`（5 组正反例与 3 项硬探针、720 组原局零变动、三盘各 100 年单年与批量一致：老王 2037 `0`／2041 `−4`、小蔓 2024 `+3`／2029 待判 `−1～+3`、香肠 2024 `−1`／2034 `−1`／2042 `+0.5` 且 `W=−2` 保留双柱明细；固定 2,400 年年度伏吟／反吟 `507` 年／`544` 柱位、有实证 `84` 年／`89` 柱位、归并入账 `43` 年，`changedB=89`、`changedW=0`、`changedPending=7`、`changedDirection=48`、`flips=21`，规则 1+2+3 十项不变量 `unsignedKeyDup`／`sameEventSignFlip`／`swallowedHighTier`／`erasedPositiveTomb`／`noNewEventDrift`／`changedSpecial`／`outputDoubleBooked`／`sameEventCoreConflict`／`erasedY4`／`satNeg` 均为 `0`）。
- 下一步：在共同白板（`I:\白板工作目录\奇门起盘分析协作板.commonboard`）完成第二阶段规则 4「假从格双情景严格跨零待判」的 Codex 只读预审并定稿，再进入实现与 2,400 年复核；规则 5 及第三阶段展示文案优化按序推进。

### Bazi Luck Outlook Stage 2 Rule 2 Four-Tomb Opening & Closing — 2026-11-28

- 本轮在自用版 `main`（基线 `07e2a96`，仅改 `qimen-app`，打赏版与 `bazi-visuals.js`／`bazi-visuals.css` 未动）完成第二阶段规则 2「辰戌丑未墓库开闭」（`bazi-engine.js` `luck-outlook-20261128.5`、`bazi.html?v=luck-20261128.5`、更新 `check-bazi-page.js`／`check-bazi-luck-state-change.cjs`／`check-bazi-dynamic-use.cjs` 并新增 `check-bazi-luck-rule2.cjs`）。原局排盘展示、历法、原局 720 组逐字段值、财运 `0.25W` 权重与 `w=0` 还原、三档力度、`0.5` 近合系数、曲线压缩与 AI／记录契约均保持不变。
- 岁运规则口径：仅在年度六柱结算（`settleAnnualYear`／`annualTombDecision`）逐根裁定四库冲开、暗伤、土动与合闭，仅豁免获准开库的那一类冲而不改原局与普通大运／流月；土冲土按激旺而非冲去，结合当期喜忌与规则 1 过旺病象／停记普通扶助实证记账；藏干开库支持同类多对墓库冲放行与同五行（`STEM_WX`）阳干透出／月令司令核验，未决状态不再误撤原有 `T-natal-clash`；常规高优先级主账优先于 `Y3-tomb` 结算，保留 `T-year-tkdc` 与 2/3 档主账并仅在重叠子项去重；身弱不任财的财库不写 `open[key]`（保 `W-peer`），移除 `ZP-QX-003` 冗余死代码；合绊沿用 `0.5` 不二次折减，丑未戌三刑不凭名扣分。
- 验证与审计全通过：`node --check bazi-engine.js`、`git diff --check -- . ":(exclude)八字古籍参考/**"`、`check-baselines.js`（18 项）、`check-bazi-page.js`（含 720 组结构与页面回归）、`check-bazi-luck-state-change.cjs`、`check-bazi-dynamic-use.cjs`（实时校验当前代码规则 1 不变量全归零），以及 `check-bazi-luck-rule2.cjs`（四组正反例、720 组原局零变动、老王 2037 `0`／2030 `−5`、小蔓 2024 `+3`、香肠 2024 `−1`／2030 `+2.5` 三盘各 100 年单年与批量完全一致；固定 2,400 年有墓库事件 `660` 年、无墓库事件 `1,740` 年零漂移，`changedB=369`、`changedW=5`、`changedPending=21`、`changedDirection=104`、`flips=13`［正转负 `4`、负转正 `9`］、正向开财库 `3` 例［`#68 1981`、`#92 2003`、`#94 1988`］，全部不变量 `outputDoubleBooked`／`sameEventCoreConflict`／`tombSwallowedHigh`／`tkdcErased`／`tombUnsignedDuplicates`／`tombOppositeSigns`／`nonTombYearDrift`／`erasedY4`／`satNeg`／`changedSpecial` 均为 `0`）。
- 下一步：在共同白板（`I:\白板工作目录\奇门起盘分析协作板.commonboard`）完成第二阶段规则 3「伏吟与反吟」（岁运并临、原局伏吟、原局反吟、岁运反吟 `T-year-tkdc` 校准）的 Codex 只读预审并定稿，再进入实现与 2,400 年复核；规则 4～5 及第三阶段展示文案优化按序推进。

### Bazi Luck Outlook Stage 2 Rule 1 Dynamic Useful Arbitration — 2026-11-28

- 本轮在自用版 `main`（基线 `bb71472`，仅改 `qimen-app`，打赏版与 `bazi-visuals.js`／`bazi-visuals.css` 未动）完成第二阶段规则 1「动态喜用仲裁与药过成毒」（`bazi-engine.js` `luck-outlook-20261128.3`、`bazi.html?v=luck-20261128.3`、更新 `check-bazi-page.js` 并新增 `check-bazi-dynamic-use.cjs`）。原局排盘展示、历法、财运 `0.25W` 权重与 `w=0` 还原、三档力度、`0.5` 近合系数、曲线压缩与 AI／记录契约均保持不变。
- 岁运规则口径：当年六柱按「格局核心护神 ＞ 极端调候 ＞ 体能旺衰」动态仲裁；纳入全部 10 类过旺病象（`ZP-QX-001`～`ZP-QX-010`，含 `金多土变`）且仅在比例触发后实证有效路径与受害对象才入账；弱转强扶助满溢仅抵消普通扶身加分而不倒扣承载不足，强转弱承泄失守须有真实根源受损且保留出口失守；原局主调候解除即退场，反向极端偏枯须独立实证；护格防误伤仅保护主制方与非过旺／非忌神对象，且不把针对伤格施害方的救应反判为伤格；泄身反伤病象生效或缓解时统筹整条 `日主→食伤` 轴避免与 `Y4-output` 重复或反向对冲；真特殊格受损沿用第一阶段复核。
- 验证与审计全通过：`node --check bazi-engine.js`、`git diff --check -- . ":(exclude)八字古籍参考/**"`、`check-baselines.js`（18 项）、`check-bazi-page.js`（含 720 组结构与页面回归）、`check-bazi-luck-state-change.cjs`（600 年状态校验），以及 `check-bazi-dynamic-use.cjs`（10 类病象、3 组对照、20 个复核探针、老王 2037 净 `0`／小蔓 2024 `+3`／香肠 2024 `−1` 三盘各 100 年单年与批量完全一致，固定 2,400 年综合待判 `142 → 145`、正负互换 `47` 年、主账变化 `311` 年、`changedWealth=0`、`changedSpecial=0`、`outputDoubleBooked=0`、`sameEventCoreConflict=0`）。
- 下一步：在共同白板（`I:\白板工作目录\奇门起盘分析协作板.commonboard`）与 Codex 开展第二阶段规则 2「辰戌丑未墓库开闭」（先对齐经典问题与口径、白板预审，再进入实现与 2,400 年复核）；规则 3～5 及第三阶段展示文案优化按序推进。

### Bazi Luck Outlook Stage 1 Ledger Calibration — 2026-11-27

- 本轮在自用版 `main`（基线 `db0f3978`，仅改 `qimen-app`，打赏版与 `bazi-visuals.js`／`bazi-visuals.css` 未动）完成第一阶段年度账本校准（`bazi-engine.js` `luck-outlook-20261127.3`、`bazi.html?v=luck-20261127.3`、扩充 `check-bazi-page.js` 与 `check-bazi-luck-state-change.cjs`）。继续冻结近合保留系数 `0.5`、三档离散力度、原有曲线压缩、`a_t = B + 0.25W`（含 `w=0` 还原）及严格跨零待判门闩，不改原局排盘、历法、喜用展示、AI 与记录契约。
- 年度账本口径：同因按物理事件／路径逐项归并（`Y3-core-gate` 与 `W-food`／`W-bridge` 同路食伤生财只在 `B` 轴合并记一次重档并保留 `W` 原档位；混合条目只并重合事件、保留独立扶身等其余事件），六柱承载优先于原局偏弱，未触动旧病旧药对称归零，`Y3-core-gate` 新增「紧贴牵制减力」后余力／制约足量判据（不足降为 `Y3-core-partial` 1 档），并在已定实线年份保留非阻塞待核提示于 `annual.reservations`、`annual.unresolvedNotes` 与年度折叠详情（保持 `annual.uncertainty` 为空以兼容曲线渲染）。
- 验证与审计全通过：`node --check`、`git diff --check`、`check-baselines.js`（18 项基线）、`check-bazi-page.js`（含 720 组结构复查及新增正反例）、`check-bazi-luck-state-change.cjs`（600 年综合待判 `21`、财运待判 `144`），以及 120 盘 2,400 年固定样本审计（重档补足 `69` 次、原局已成误补 `0` 次、重档破坏 `3` 次、同路财路 `B` 轴重计 `4 → 0`）；老王／小蔓／香肠三盘复算与 2030 庚戌最坏情景稳健性（`+4.75`，压力测试最低仍 `+0.75`）已归档于本阶段验收对照报告，香肠 2024（`−1`）按阶段边界如实保留。
- 下一步：在共同白板（`I:\白板工作目录\奇门起盘分析协作板.commonboard`）与 Codex 协作稳步开展第二阶段，按单条规则先定口径、再落代码与反例核验（动态喜用仲裁与药过成毒、辰戌丑未墓库开闭、伏吟／反吟、假从格双情景严格跨零待判、阳刃／建禄缺口补齐）；第三阶段展示与多维文案优化仍暂缓。

### Bazi Luck Outlook Calibration & Single-Line Trend UI — 2026-11-27

- 本轮在 `main`（基线 `8dbe5b8`）完成八字大运流年引擎三阶段改造与走势图交互升级（`bazi-engine.js` `luck-outlook-20261126.4`、`bazi-visuals.js`／`bazi-visuals.css`／`bazi.html` 资源版本 `20261127.1`，新增 `check-bazi-luck-state-change.cjs` 并扩充 `check-bazi-page.js`），不改动原局排盘、历法、AI 与记录契约。
- 引擎口径：完成上游窄修、完整六柱核验通路但只计岁运当年实际介入作用的存量／流量分离、三档离散力度与同类／同向去重（含 `mixedReplacement` 情景联动与原局未藏乙同年度跨项重复扣分去重）、财运按 `a_t = B + 0.25W` 并入综合主线（支持 `w=0` 逐年还原）以及综合主线严格异号反转才标待判。
- 走势图展示与交互：移除独立「财运走势」副图，统一为单条综合走势线并常显底部财运与综合明细；展示层新增默认开启的「起步体感淡入」（底层客观分值不变）；「包络」与「起步体感淡入」各自配独立悬停／手机问号气泡说明；总览点击年份自动聚焦近 30 年（前 14 + 当年 + 后 15），横向拖动与底部按钮融合跨年对比；待判年份改为无垂直文字柱的连续平滑包络加轻量水平虚线占位；鼠标滑过不再改写底部明细区，消除页面上下抖动。
- 验证通过：`node --check`（4 个修改／新增 JS／CJS）、`node check-baselines.js`（18 项奇门基线）、`node check-bazi-page.js`（含 720 组测例）、`node check-bazi-luck-state-change.cjs`（含 600 年状态与 390px 模拟状态）及 `git diff --check`。用户已在本地预览（`http://127.0.0.1:8088/bazi.html`）实测并授权直接在 `main` 提交推送；沙箱无头浏览器截图未跑通，手机气泡与细节待实机试用继续观察。
- 下一步（用户先试用一天、多看不同命盘后再推进，暂不实现）：
  1. 大运交接过渡（“换煤”渐进过渡感）；
  2. 扩展跨盘通用依据以深化／收敛「待判」年份结论，而非只停在「待判」；
  3. 简化走势图面向普通用户的冗余专业数字（如「助力 6、阻力 5.5、净值 +0.5」等）。

### Bazi Visual Charts Mobile UX Polish — 2026-11-25

- 针对实机手机体验优化双图谱展示与交互（`bazi.html`、`bazi-visuals.css`、`bazi-visuals.js`，资源缓存更新至 `20261124.4` / `20261124.3`），不改动排盘算法内核与 AI／记录契约：
  - 流通图（`#baziRelationVisual`）：移动端紧裁切 `viewBox` 改为以日主圆心（`CX=370`）水平对称居中；普通与放大双模式均支持横向滑动并默认居中日主；放大开关移至画布右上角并改为放大镜 `+`/`-` 图标；移动端画布保留四边 14px 圆角并与下方图例／详解对齐；全图禁用移动端点击灰块高亮（`-webkit-tap-highlight-color: transparent`）。
  - 大运流年走势图（`#baziLuckVisual`）：固定使用平滑曲线并移除折线切换控件；拆分 `pointercancel` 防止滑动误触选年；`selectLuckYear` 改为原地替换上方选择区与详解区并做视口顶部锚定，解决图内选年页面上跳问题；移动端副图标题改为粘性定位，步进条改为两行居中。
- 验证通过：`node --check .\bazi-visuals.js`、`check-bazi-page.js`（720 组测例）、`check-baselines.js`（18 项基线）、双图谱全五行／对称居中校验脚本与 `git diff --check`，并完成 390px／1440px 浏览器与实体手机核验。本轮按用户授权提交并推送至 `main`。
- 下一步（交接给 Codex／内核评审）：第一阶段先修同扇区 ≥5 干支节点防重叠与 `renderLuckSectionAsync` 异常失败提示／重试；第二阶段先输出字段映射与防重复计分方案（岁运双边力度与关系图模型有效权重占比），确认后再实现。

### Bazi Relation Flow and Luck Trend Charts — 2026-11-24

- 在八字「格局喜用」和「大运流年」卡片底部内嵌两张默认展开的可视化互动图（`bazi-visuals.css`、`bazi-visuals.js`），不改动排盘算法内核、历史记录、导出与 AI 契约。
- 原局能量与流通图支持日主生克泄耗星盘、四柱位次流通、干支合冲刑破三层切换；五扇瓣按非线性强弱分级并设极弱保底，食伤按喜忌与强弱动态标为「泄秀／泄气／生泄」，十天干统一四字意象并接入方案 A 水墨底纹（己土 A2 沃野阡陌、庚金 A1 霜刃汉古剑，其余沿用方案 A），下方采用全宽双栏「交互焦点详解」。
- 大运流年起伏走势图采用分帧异步推算（`renderLuckSectionAsync` + 竞态取消），支持 10 步大运总览、单运放大、`⇄ 跨年对比` 及与上方大运／流年选择双向联动。
- 验证通过：主程序区 `node --check .\bazi-visuals.js`、`check-bazi-page.js`（含 720 组测例）、`check-baselines.js`（18 项基线）及 `git diff --cached --check`；分支阶段已完成全五行／十干／异步取消校验及 1440px／390px 浏览器核心交互与无横溢核对。本轮按用户明确授权在 `main` 提交并推送；隔离工作树 `codex/bazi-visual-charts-20261124` 暂保留。

### Bazi / Ziwei Calendar Switch Appearance — 2026-11-22

- 八字和紫微公历／农历采用等宽分段外观，分别沿用墨金纸色和靛青主题；保留原生单选、键盘焦点及原有事件绑定，共享日期样式缓存更新。
- 八字页面检查、两页 1440px／390px 浏览器检查通过，核对点击与键盘切换、选中态、无横溢及日期控件尺寸不变；另核对紫微 390px 暗色主题。换历、闰月、校时、历史和算法逻辑未改，未重跑相关大套回归。
- 本轮按用户授权直接在 main 提交推送；详细报告与手机局部截图位于 `I:\codex-tasks\bazi-ziwei-calendar-switch-20261122`。

### Bazi Birth Time Input — 2026-11-22

- 八字出生时间直接显示年月日时分。新建默认北京时间，可切换真太阳时，夏令时独立保留。旧记录和导入记录按原设置恢复。
- 自用版共享地点搜索在空查询时显示北京、广州、上海、成都、昆明，完整地点库继续用于搜索和奇门定位。
- 八字、紫微、奇门页面检查、18 项历法基线、校时及地点搜索检查通过。Edge 390px／1440px 核对输入布局，并验证旧盘导入重开、校时切换、县区回填和奇门定位。

### Bazi Structural Headings — 2026-11-22

- 八字结构性标题退出术语自动注释，移除格局喜用报告标题旁的问号。正文术语和五行分布说明仍可打开。
- 八字页面、显示和术语检查通过。390px 手机视口验证标题为连续文本、正文术语可点开，并核对切换专业和大运流年后的标题。

### Bazi Useful References and Pattern Labels — 2026-11-10

- 标准和专业共用「格局喜用」「大运流年」「本盘命格结论」标题。命格特质上方提示成格前提，八处说明标签加全角冒号，移除五行分布末尾的说明。
- 生扶太过的五类病象复核候选五行能否制约过量印星、是否影响原有作用和日主承载。已接通且属于取法差异的木制土在喜用参考显示「疏土参考 · 木」，调候参考标题也显示对应元素。
- 页面检查、18 项基线和桌面／手机双模式浏览器核对通过。理论样本公历 1984-04-13 08:00（北京时间）触发土多火晦，可用于查看原有规则和解释。

### Bazi Pattern Copy and Noble Badge — 2026-11-10

- 命格区统一显示格局喜忌和 33 个格局的白话特质，正面特质先点明特点。喜用参考注明十神与实际作用，从格、化气、专旺的本盘结论列成格依据，独立取法保留古籍出处与适用条件。
- 红色「贵格」覆盖 21 个具名格局及财旺生官。仅按原局实际主格、作用和破救证据裁决，独立于评分与大运。常格财旺生官保留原格名，并在本盘结论说明依据。
- 22 条路径已用样本核对，同名有瑕、线索与运中补格不误贴。八字页面检查、18 项基线、五模块入口检查通过。

### Bazi Useful Priority Fallback — 2026-11-09

- 原裁决没有主用且已有佐用时，按原顺序把佐用升为主用。各项条件和限制保留，岁运仍按原有证据要求判断。
- 顶部与喜用区共用裁决，顶部展开只显示忌与取法差异。两种卡片状态已在本地 8082 核对，八字、岁运和历法回归通过。

### Bazi Mobile Luck Selection — 2026-11-08

- 手机打开「大运流年」时，大运与流年分别定位选中项，首尾靠边。切换大运时保留大运行的滚动位置，只定位新流年；手动横滑位置随流年切换保留。
- 八字页面检查、18 项基线以及 320px、390px、1440px 浏览器验证通过。用户已授权随本轮推送。

### Bazi Pattern and Useful Display — 2026-11-08

- 格局喜用页覆盖 33 个显示格局。标准版分长处、短处和一句话，专业版分项解释格局喜忌，单盘结论另按现有判定展示成立、受损与救应。
- 顶部仅有佐用时合为「取用参考」，五行后缀的限制归入对应解释；喜用区合为一个「查看取用依据」。统一栏目标题层级，格名和成格结论为 15px。判格、取用引擎、AI 与导出沿用原规则。
- 八字页面检查、18 项基线和 8082 桌面／手机浏览器验证通过。用户已授权提交并推送本轮；下一步由用户审阅 33 项文案。

### Bazi / Ziwei Mainland Daylight Saving — 2026-11-07

- 用户授权在当前 `main` 的 `f123cc3`（含新引擎 `60e3323`）基础上补完夏令时并本地提交；从该基线创建 `codex/birth-daylight-saving-20261107`，验证后本地提交并快进合入 `main`。保留新引擎定格、取用、评分和既有紫微输入修复，不推送或发布。
- 两页共用 `birth-time.js` 的中国大陆1986至1991年日期表：勾选表示原记录为夏令钟表时间，先减60分钟，再按选择换算真太阳时；关闭真太阳时也可单独校正夏令时。切换日跳过／重复小时分别校验与说明，跨日完整调整日期；农历先转换公历后校正。日序和分钟运算不依赖电脑本地时区。
- 新建默认不勾选，适用时段显示推荐，日期离开范围时清除选择；说明复用八字帮助浮窗和紫微术语浮窗／手机底部面板。修正新增八字浮窗受表单入场动画影响的定位及关闭后溢出；紫微时间选项和校正预览占完整表单行。
- 保存原始输入、夏令时选择、标准时间和最终排盘结果；重开／编辑不会重复减时。旧记录缺失字段按关闭处理，只改姓名保留问答；改变校时后沿用既有出生资料覆盖确认，取消不落盘。八字报告／AI注明校正，紫微匿名AI继续使用校正后的盘面，保留出生资料隐私边界。
- 验证通过：`check-birth-time.js`（六年切换边界、两内核、跨日／农历、恢复、上海／UTC／纽约三时区）；八字完整检查（含720合法同源例）；紫微30固定盘／3717断言；20组取用／240合法例；PAT-215迁移1200例及246例门槛扰动；18历法基线；奇门消费者；修改／新增JS语法与diff检查。
- 隔离浏览器验证通过：`check-birth-time-ui.cjs` 的首次校正、叠加真太阳时与既有确认弹窗、同ID编辑恢复、旧问答保护、取消／确认覆盖、跳时拒绝、范围外清除，以及1440／768／390px帮助开合与无横溢；`check-ziwei-record-flow.cjs` 既有保存、改名、失败回滚和手机流程。已查看关键桌面／手机截图；未读取用户记录、未调用真实AI，手机为模拟视口。
- 本地预览：`http://127.0.0.1:8082/bazi.html` 与 `ziwei.html`，沿用现有服务。范围仅中国大陆上述六年夏令钟表规则；港澳台、海外及其他历史时制不在本次支持范围。下一步由用户验收，再另行决定推送。

### PAT-215 已本地提交并合入 main，不推送 — 2026-11-07

- 用户确认实际通关在对准主病且作用成立时可获较高优先级，但不是永远第一；明确授权本地提交、合入 main，不推送。
- 规则提交 `60e332319664f688f501be525a811152bd5806e8` 已由协调窗口快进合入 `I:\奇门起盘分析` 的 `main`。来源分支 `codex/bazi-pattern-review-20261106` 保留且工作区干净；未删除分支／worktree，未推送。
- 固定方案 `docs/codex/modules/pattern-review-plan-v1.md`；实施记录 `pattern-review-20261106.md`，迁移与边界 `pattern-review-audit-v1.md`（后两项位于 `docs/codex/modules/`）。规则／自动检查完成；真实桌面／手机浏览器验收未执行，不计为通过。用户在知悉该状态后另行授权本地合入。
- 引擎／规则 `2026.11.07.1-review`，取用 `ZP-USE-2026.11.07-v2-review`，基准 `v13-review`。23,916时间样本重建两次一致；1,200合法四柱迁移、246×8项门槛扰动已记录。评分权重／锚点／分档、历法与模型不改。
- 合入后 main 实际工作区再跑完整八字（含720原局同源例）、20组取用／240合法例、18历法基线、奇门消费者、4个JS语法及diff检查，全部 exit 0。
- 原有夏令时／紫微改动不包含在规则提交。非重叠6文件SHA256前后相同；重叠3文件原始未提交增删行逐项相同，仍保持未提交。
- 合入前备份：`I:\奇门起盘分析备份\20261107-PAT215合入main前-042949`，含9个原改动文件、binary patch、main历史bundle。恢复保护stash `85b44a7b24e511c4f0da78a57cf8c55e2d5629d2` 已应用并保留，没有drop。
- stash恢复时唯一冲突为 `bazi.html` 脚本相邻引用；同时保留原夏令时脚本与新引擎版本，其余自动恢复。未把这些原改动暂存入本次规则／状态提交。
- `http://127.0.0.1:8082/bazi.html` 已HTTP核对加载新资源及原夏令时脚本，无须停止现有服务；这只是资源核验，不冒充真实视口验收。
- 下一步：等待用户新任务或真实页面反馈；旧分支已完成本轮职责，可另行授权清理。后续开发从最新 main 新建分支，不在保留的旧分支继续累积；未获新授权不得推送或发布。

### Bazi Useful-Element v2 Local Integration — 2026-11-06

- 用户授权将已确认的取用 v2 阶段版本合入本地 `main`，不授权 GitHub 推送；只整合取用、必要展示／AI 同源合同、测试及文档，不包含另一窗口的夏令时／紫微改动。
- 本节所在提交是阶段基线，不表示整个格局喜用理论已复核通过。已知上游定格、有效根／作用链、成格与病药结算的审查问题保留，当前不修复、不继续开展整体复查。
- 新增合入前工作区快照：`I:\奇门起盘分析备份\20261106-v2合入main前`；原始 main bundle／ZIP、备份标签与 v1 快照继续保留。整合提交须从不含其他窗口改动的暂存树独立验证。
- 独立暂存树验证通过：引擎及两个检查脚本语法、八字页面完整检查、20 组取用行为检查（240 合法理论例）、18 基线、奇门页面契约及暂存差异空白检查；不将这些检查解释为整体理论或现实准确率通过。
- 下一步：等待用户明确指令，再从当前阶段基线继续 `codex/bazi-useful-arbitration-20261106`。复查除来源、成立条件、反证和优先级外，逐条记录与已确认取用规则的依赖，以及修正是否影响取用依据、优先级、条件用／忌项和最终取舍；不为维持个人答案倒改规则。
- 合并方式为本地快进；其他窗口未提交改动原样保留，未推送。线上版本不因本次本地合并而更新。

### Bazi Useful-Element Arbitration Candidate — 2026-11-06

- 工作分支：`codex/bazi-useful-arbitration-20261106`，起点 `56ab5a2`；尚未合并、提交或推送。用户只授权本地实现及成功后的整合，不授权 GitHub 发布。
- 旧版完整备份：`I:\奇门起盘分析备份\20261106-取用仲裁前-56ab5a2`，含已验证的完整历史 bundle、源码 ZIP、恢复说明；标签 `backup/bazi-before-useful-20261106`。旧评分回滚点不变。
- 当前候选：PAT-214／`ZP-USE-2026.11.06-v2`，引擎／规则 `2026.11.06.2`、资源 `20261106.3`。修正 v1 未选通关收益漏账、潜在风险直接入忌及“通关只能低级辅助”的非对称处理；分月取法另列，不并为默认喜忌。
- 页面／AI／导出同源，保留现有 UI 结构，不新增用户路线选择。用神总论默认重点结论与一句理由，完整依据原生折叠；条件不足标“有条件”，有效双面证据才标“喜中带忌”。大运卡继续复用 `evaluateLuckOutlook`，不以旧五行分数改写原局档位。
- 验证：页面完整检查、20 组专项（240 个合法小网格）、独立只读审查 5,760 个合法小网格、18 基线及奇门契约通过。v11 时间网格 23,916 项重建直方图与 v10 不变，未改评分权重／公式。两项审查反例（佐用调候清空主用、合化阻断仍按近距判害）均已修复并补回归；不把规则检查当现实准确率。
- 预览只用 `http://127.0.0.1:8082/bazi.html`，服务根目录为 I 盘项目。隔离浏览器桌面／平板／手机检查默认折叠、键盘开合与无横溢，未改用户存储或调用真实 AI。原始 main 完整备份保留；v1 文件快照另存 `I:\奇门起盘分析备份\20261106-v1候选-进入v2前`。
- 并发边界：另一窗口的夏令时改动涉及 `birth-time.js`、八字时间入口、紫微及相关检查；本候选保留这些改动但不认领。两项未分离前不切换主分支或整批暂存，以免将其他工作混入本次交付。

### Bazi Consolidated Delivery — 2026-11-06

- 用户授权将本轮累计的八字岁运规则、条件说明、性别字样、依据折叠、新建/保存/AI 问答流程、按钮排列及“AI分析”页签一起提交推送至 `main`，包含相应检查、回放脚本和诊断文档，共七个文件。
- 交付前检查通过：三个修改/新增 JS 文件语法、八字完整检查（含记录/AI 自动保存与失败恢复）、18 基线、7,884 项覆盖回放及 diff 检查。回放结果与诊断报告一致；此前桌面和手机模拟验证沿用，未调用真实 AI。
- 本节汇总覆盖以下两项“未提交/本地预览”的历史状态，Git 提交记录为本轮实现明细。命理规则覆盖仍有已披露的缺口；Git 推送与线上页面部署分别确认，不把覆盖回放当作预测准确率。
- 下一步：从最新 `main` 开始后续工作，按用户反馈处理；本轮未修改其他术数模块、个人技能或浏览器记录。

### Bazi Save / New Chart / AI Actions — 2026-11-06

- UI copy: 结果区“AI断命”页签改为“AI分析”。
- Owner: 当前 `main` 本地修改；使用项目内 `.codex/skills/ponytail/SKILL.md`（full）。沿用下方未提交的岁运和界面修改，不发布。
- 顶部新增“新建八字排盘”，与上方“八字排盘”共用新建流程，清空当前盘/问答/编辑身份，不改旧记录；未保存内容离开时确认。保留用户当前的起盘后保存选择。
- “保存命盘”按实际保存结果显隐，成功后隐藏，未保存时保留；失败时恢复“重试保存”。AI 区重复“保存”已移除，导出报告保留；分析/导出按钮同宽同高，手机下方式选项独占一行、按钮并排。
- 有效发起 AI 分析前先保存命盘，完成回答和追问后更新同一 ID 的问答；未勾选起盘后保存也适用。取消 API Key 不生成新记录，请求失败不伪造问答。首次完整回答前隐藏空会话、连续追问与一键收起，读回已有问答后显示，删除最后一问后再次隐藏。
- 修改出生资料清除旧问答前确认，取消不改原盘/记录；只改姓名保留问答与创建时间，自动保存不覆盖自定义记录标题。分析期间阻止新建、改盘、载入其他盘及删除当前内容；保留每问冻结的模式/上下文和岁运选择。
- 存储失败不冒充成功：首次存盘失败不发 AI 请求；回答落盘失败仍留在页面，保留重试及报告导出。记录格式异常沿用原保护停止写入。
- Checks: `node check-bazi-page.js`（追加真实控制器/存储函数的模拟 AI 回包、首问/追问、稳定 ID、标题、改盘确认、存储失败重试、取消新建、失败回复可见性和旧记录保护场景）；检查脚本语法及 diff 检查通过。真实浏览器用独立 `8766` 存储验证自动/手动保存、新建不删旧记录、已有模拟问答导入恢复/收起、首问前显隐、桌面/390px 按钮尺寸和无横向溢出，无页面错误。
- Delivery: 未调用真实 AI，未修改用户 `8765` 地址的记录；测试服务结束后关闭。实际本地预览仍为 `http://127.0.0.1:8765/bazi.html`，未提交推送或发布，等待用户验收。

### Bazi Luck Coverage Diagnosis / Local Preview — 2026-11-06

- Owner: 当前 `main` 本地修改；起点 `3ae7a8f`，开始时已 fetch 核对与 `origin/main` 一致。
- Changed: 岁运版本 `luck-outlook-20261106.1`；按实际路径与破坏结算未定项的可行状态；刑害破名称不再单独封锁尚可用根气。明确区分规则结论、条件分析、规则覆盖不足、资料和加载问题；默认一句条件解释，页面/AI 共用标签与完整证据，不改原局、排盘、起运及记录格式。
- UI follow-up: 日柱主星读取当前命盘性别，男显示“元男”、女显示“元女”；页面检查及独立浏览器男女切换、390px 显示验证通过，未保存测试命盘。
- UI follow-up: AI 页“推理依据”改为原生 details，默认收起，点击或键盘展开查看完整原内容。页面检查及桌面/390px 收起、键盘展开验证通过；未改分析上下文、未请求 AI。
- Evidence: `docs/specs/2026-11-06-bazi-luck-coverage-audit.md`；只读 `audit-bazi-luck.js` 复用 18 出生时点、按八字精确节气重排，男女各十运及每运十年，共 7,884 项；直接结论 636→953，仍有 5,211 项条件分析、1,720 项覆盖不足。这是覆盖回放，不是真实命例准确率；初筛固定四柱统计另列，不能混用。
- Checks: 页面完整检查、18 基线、引擎/检查/回放脚本语法、diff 检查通过。真实本地浏览器核对新资源、相邻大运四项参照、年度条件分析及依据展开；390px 模拟视口无页面横向溢出，未调用 AI。预览 `http://127.0.0.1:8765/bazi.html`。
- Delivery: 未提交、未推送或发布，等待用户本地验收；在线页面仍是原版。范围仅八字相关文件和对应诊断记录。
- Caution: 阳刃、食伤与禄等分支仍有明显覆盖缺口，月令/阶段共同参照未明时不提供整体方向；不能把“需复核”文案减少视为规则全部完成。下一步仅按用户验收及报告缺口继续，不扩大到其他模块。

### Bazi Address Visibility / Qimen Time Inputs — 2026-11-02

- 八字：出生地址行由真太阳时开关控制，取消勾选即隐藏并关闭地址编辑面板，重新勾选保留已选地点；关闭时预览不再展示地址经纬。自动保存默认勾选。依用户追加要求，真太阳时默认不勾选（含新建表单重置），选项前显示“时间校对：”；旧记录编辑仍恢复其原时间口径，不改计算引擎。
- 奇门：依用户追加意见不再使用五个宽独立框；日期为一组连续组合输入、时分为与日期行等宽的组合，单位贴近数值，输入字号 16px、数字对齐，时分选项仅补零显示不重复单位；保留下拉提示、焦点反馈，不改控件 ID、选项值或起盘取值。更新样式缓存版本。
- 验证：八字页面检查、奇门页面检查、18 基线、`check-input-controls.cjs`（独立存储，地址显隐与编辑面板关闭、历史编辑状态恢复、默认自动保存，奇门五个控件单位/尺寸/取值及 1440/1024/390/320 宽度）；检查桌面截图。未调用 AI，手机为模拟视口。
- 复核修正：浏览器检查脚本改用共用的 `check-playwright-env.cjs`（`PLAYWRIGHT_PATH` / `BASE_URL`，默认 `http://127.0.0.1:8000` / 可选 `PW_CHANNEL`，找不到 Playwright 时打印 SKIP 并退出 0），去掉本机绝对路径；奇门下拉框铺满整格、单位与箭头不拦截点击；八字“时间校对：”改为独立文字，“排盘后保存”与其分开。

### Ziwei Input and AI Controls Release — 2026-11-02

- 用户授权将下方几轮紫微改动合并提交推送到 `main`：姓名/时间口径直显，自动/手动保存、同记录修改及独立新建；出生资料改变后确认清理旧解读；解读方向/方式直显；右上角有底色 API Key 按钮与原生设置弹窗；八方向各六个独立预设问题。
- 发布前复核通过：30 紫微固定盘/3714 断言、AI 控件浏览器检查、命盘保存修改新建浏览器检查、18 基线、DeepSeek 客户端检查、页面及展示脚本语法与 diff 检查。未调用真实 AI、未验证实体手机。计算内核和其他模块本轮未改，六爻试验工作树不纳入提交。
- 本节覆盖以下两项“未提交”状态，以下内容保留为实施历史；后续从最新 main 开始。此前日运旧版本断言问题仍未改，不宣称全仓检查全绿。

### Ziwei AI Direction / Reading Style — 2026-11-02

- 追加：移除标题右侧模型徽标，API Key 使用有底色的“设置 API Key”按钮并适配明暗主题。八个可选解读方向各重写完整六问（共 48 个），不再共用后五问；本命/无运限状态仍不强制请求运限分析，逐条点击只填入问题、不自动发送。紫微检查增至 3714 断言，浏览器逐方向核对六问独立、填入正确且不改盘/记录。
- 追加控件精简：解读类型/方式取消折叠并直接显示；API Key 改为模型标签旁的右上角小按钮，使用原生模态弹窗，保留原保存逻辑并在弹窗内显示保存错误。验证保存/关闭、Escape 与焦点返回和手机弹窗宽度。
- 参照奇门拆分“解读类型/方向”和“解读方式”：方向保留综合、本命、事业、财富、关系、身心、大限、流年；方式新增简断、详断、只看结论、逐宫细断、运限重点，默认简断，设置区默认展开。
- 请求独立携带方向与方式并控制篇幅/展开；每条问答冻结当时方式，旧记录无该字段仍兼容。保留六段白话/依据结构与多领域合参，不移植奇门的一事一断或其用神规则；运限重点需已有运限，不推断未提供的流月/流日。
- 检查：紫微 30 固定盘/3585 断言（包含五种方式的请求上下文与隐私边界）；AI 控件浏览器检查（切换设置不改盘/记录、摘要与选项一致）；记录新建/修改回归。均使用独立存储，未调用真实 AI。与下方输入保存流程一并保留为本地修改，未提交推送。

### Ziwei Chart Save/Edit/New Flow — 2026-11-02

- 追加输入区简化：移除“更多选项”折叠层，姓名与时间口径均直接可见；选择真太阳时后显示出生地点设置。同步移除折叠层脚本/样式引用，验证桌面与手机可见性及地点显隐。
- 本地新增：姓名移出更多选项；“排盘后保存”默认勾选，新盘可取消自动保存并手动保存；修改已存命盘更新同一 ID/创建时间；摘要区和输入区均有新建入口，新建不删除旧记录。运限日期随当前记录保存恢复。
- 修改出生资料若已有 AI 问答，先明确确认覆盖与清空旧解读，取消不落盘；只改姓名保留问答。写入失败回滚原记录且不切换展示盘；AI 请求期间禁止切换/重排/新建，避免回答串盘。修复纯本命问答的 null 运限导致旧记录无法重新打开。
- 检查：紫微 30 固定盘/3569 断言；`check-ziwei-record-flow.cjs` 独立浏览器验证自动/手动保存、同 ID 修改、改名、覆盖确认、失败回滚、新建与手机模拟；既有 AI 折叠删除浏览器检查。未调用真实 AI；本轮未提交推送。

### Ziwei Consolidated Release — 2026-11-02

- 用户明确授权全部紫微本地修改一起提交推送至 `main`：紫微星夜界面与多图层/运限展示、本地术语解释卡、白话 AI 五段正文及独立依据、农历闰月输入校验、回答折叠/删除、移除记录导入导出入口。包括相应测试；不含六爻设计试验工作树。
- 验证通过：紫微 30 固定盘及 3567 断言、AI 控件真实浏览器检查（独立存储、键盘折叠/删除/回滚、手机模拟）、八字检查、六爻检查、18 基线、共享 DeepSeek 客户端检查、4 个紫微 JS 语法检查与 diff 空白检查。未调用真实 AI，未测试实体手机。
- 已知既有检查问题：`check-daily-page.js:135` 仍要求 `bazi-engine.js?v=20260820.1`，而日运页面使用 `.2`，导致日运检查失败；相关文件与远端基线一致，本次不修改日运、不宣称全仓检查全绿。
- 发布目标：`main`；本节汇总覆盖下面两项“未提交”的历史交接状态。后续若继续改动，从最新 main 开始；未采用的设计技能尚未删除。

### Ziwei AI Answer Controls — 2026-11-02

- 本次只补紫微问答操作：参照八字使用原生 details/summary，默认展开、可键盘折叠；会话内重绘保留折叠状态，不改记录格式。删除移到每条问题标题栏，保留确认、持久化与写入失败回滚。
- 移除记录区 JSON 导入/导出按钮及页面事件，搜索占满原工具行；不删除已有记录，不改排盘、提示词或模型配置。页面脚本/视觉缓存版本已更新。
- 检查：`node check-ziwei-page.js`（30 固定盘、3567 断言）；`node check-ziwei-ai-ui.cjs`（独立浏览器存储验证键盘折叠、重绘保持、取消/确认删除、刷新恢复、存储异常回滚、390px 手机与入口移除）；未调用真实 AI 或读取用户浏览器记录。
- 本地修改，未提交推送；八字仅作只读参考。原有紫微修改保留。

### Ziwei Lunar Input Validation — 2026-11-02

- Owner: current local checkout，`codex/bazi-ui-preview-20261014`；本次仅修改紫微文件。
- Changed: 农历转公历后用原始历法回查年月日及闰月标记，拒绝不存在的闰月；吸收条件式解释结构（成立依据、制约条件、运限触发），四化必须绑定化星与宫位。页面资源版本 `20261102.1`。
- Checks: `node check-ziwei-page.js`（30 固定盘、2930 断言，含无效闰月与合法闰月早晚子时等价盘）；`node check-baselines.js`（18 基线）；`node check-deepseek-client.js`；两个修改 JS 的语法检查；`git diff --check`。全部通过。
- Delivery: 本地修改，未提交、推送；未调用真实 AI，未做本轮真实浏览器验收。
- Next task: 本地验收农历输入报错及新 AI 解读结构；历史夏令时/海外时区、新亮度表尚未接入，时间公式和有效历史盘保持不变。

### Bazi Luck Concise Local Preview — 2026-10-14

- Owner: current local checkout; branch `codex/bazi-ui-preview-20261014`，沿用下方界面预览。
- Changed: 岁运四项结论默认仅显示标签与一句解释，依据、合冲口径和流月按需展开；规则 `luck-outlook-20261014.1` 修正破坏检查跳过、无实际七杀的裁食触发与已核对未补足条件被误当空证据。用户授权有明确部分依据时显示带“需复核”的倾向，最终未定状态与分歧继续保留。详见规则审查文档第 15 节。
- Delivery: 仅本地修改，尚未提交推送或发布。
- Checks: `node --check bazi-engine.js`、`node --check check-bazi-page.js`、`node check-bazi-page.js`、`node check-baselines.js`（18 基线）、`git diff --check`；真实本地浏览器桌面及 390px 视口的简明结论、依据折叠、流月展开选择与流年切换，无页面横向溢出和浏览器错误。设计检测仅保留既有纸色风格提示。
- Next task: 用户验收简明展示、四项参照与复核倾向。
- Caution: 倾向仅代表已有明确依据；关键资料或比较口径不足仍待判。条件测试不证明现实预测准确率，未调用真实 AI API。

### Bazi UI Local Preview — 2026-10-14

- Owner: current local checkout; branch `codex/bazi-ui-preview-20261014`.
- Changed: 八字页纸色与墨绿界面；分清模块导航、出生信息、命盘摘要与分析；完整格局依据按需展开；加入编辑与结果出现动效、键盘及减少动态效果适配。计算引擎和 AI 分析语义保持原样。
- Checks: `node check-bazi-page.js`；`git diff --check`；本地真实浏览器桌面及 390px 视口的出生时间、地址搜索、排盘、标准/专业、依据展开、大运流年选择和局部表格滚动。浏览器无错误日志。
- Delivery: 本地预览，未推送或发布。技能 `impeccable`、`emil-design-eng` 安装在用户级技能目录，不随项目提交。
- Next task: 用户验收八字界面的视觉、层级和动效，再决定是否推广或发布。
- Caution: 手机验证为浏览器视口模拟；未调用真实 AI API。机械设计扫描中的纸色提示为本次选定风格，紧凑表格保留数据字号；正文对比度提示已修正。

### Bazi Luck Pending Refinement — 2026-10-10

- Owner: current local checkout; previous published baseline `24a22c3`; delivery on `main`.
- Changed: 岁运判断 `luck-outlook-20261010.3`，先确认实际任用、先结算有效救应，再按未定项的实际可能作用判断是否阻断方向。详情见 `docs/specs/2026-10-09-bazi-luck-rule-audit.md` 第 14 节。
- Checks: `node --check bazi-engine.js`; `node --check check-bazi-page.js`; `node check-bazi-page.js`; `node check-baselines.js`（18 基线）; `git diff --check`；真实本地浏览器的新资源、相邻大运、年度标签与证据展开。全部通过。
- Delivery: 2026-10-10 用户授权提交推送本次待判优化及对应文档；当前交接以本文件所在提交为准；不包含本地 `.agents/` 技能文件。
- Next task: 验收发布页面的四项结论、待判原因及作用条件展开。
- Caution: 关键未定项可能改变结论时仍待判；条件检查不证明现实预测准确率，未调用真实 AI API。以下是此前已发布模块的历史交接记录。

### Previous Published Handoff

- Owner: P1
- Working branch: `main` (use the I-drive checkout only)
- Last shared baseline: `b6e0e33`; release code baseline: `2909d8b`（包含 `db10da1`、`2488459`、`2909d8b` 三次六爻修复）
- Changed: 六爻判断内核 v4 修复问题主体和欠款目标路由、休囚空破原神误计有效、静用神休囚月破日克的规则优先级、AI 世应/六亲干支/生克方向错配及无条件结果承诺；旧版 AI 回答保留原文并标识版本，不再作为新版追问上下文。排盘和记录 schema 保持兼容。
- Checks: `node .\check-liuyao-page.js`（4096 输入、12 月建 × 60 日辰 × 4 代表盘、伏神、优先级、AI 错配和页面用神入口）；4096 个 `buildPlate()` 快照与修复前 `HEAD` 完全一致；`node .\check-qimen-page.js`; `node .\check-bazi-page.js`; `node .\check-baselines.js`（18 基线）；`node .\check-deepseek-client.js`; 两个修改 JS 的 `node --check`; `git diff --check`；`node .\check-ziwei-page.js`（30 固定盘，1159 断言）。全部通过。
- Next task: 手机线上验收用神纠错和真实 AI 返回；随后用问题、占时与结果均已冻结的独立卦例验证实际表现。六爻线上资源版本 `20260905.4`。
- Caution: 无根优先规则仅覆盖明确的休囚静用神月破日克组合（来源：https://zh.wikisource.org/zh-hans/增刪卜易/10），不是完整流派仲裁器。AI 校验覆盖明确事实对应与常见确定性承诺，不能证明所有自然语言推论；本轮未请求真实付费 API。`check-daily-page.js` 的既有 V3.1 资源断言问题未改动。

## Replace At Each Handoff

```text
Owner: P1 or P2
Last shared commit: <short SHA>
Changed: <one-line module summary>
Checks: <exact commands and result>
Next task: <one clear task>
Caution: <known limitation or none>
```

## Worktree Policy

- Module worktrees are for parallel or risky edits only.
- Each module worktree commits a focused change for coordinator review.
- Only the coordinator integrates that commit into `main`, updates this file,
  verifies the combined state, and pushes it.
