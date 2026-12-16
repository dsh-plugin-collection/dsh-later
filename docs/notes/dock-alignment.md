# dock 与宿主 QueueDock 的集成核对表

> 配套 [设计决策 §8](../design-decisions.md)。给 #28–#32 这批改动做集成用：先看 §1 要不要追平，再看 §3/§4 的归属是否清楚，最后 §5 那几条**只能进真实 GUI**。
>
> 宿主事实来自安装态 `@deepseek-ai/dsh-client-ui-*@0.2.0-rc.2`。两类 CSS 的取法不同，别混：
> - **conversation 包**：CSS 内联进 `lib/client.js`，类名构建期哈希 → 按语义后缀取，如 `grep -o '_panel:after{[^}]*' lib/client.js`；**不引用 bundle 行号**（升级即漂移）。
> - **primitives 包**：CSS **随包发布**为 `lib/*.module.css`（其 `package.json` 的 `files` = `lib/index.js` + `lib/**/*.css` + `lib/types/**/*.d.ts`），可直接读原文，如 `lib/Tooltip.module.css`。
>
> **「已验证？」列口径**：✅ = 本轮在代码里直接读到（附取法）；⚠️ = 只验证了一半 / 依赖版本或需产品决策；❌ = 代码断言不了，必须进真实 GUI。

## §1 像素漂移（要追平 —— Lead 集成后统一改）

| # | 项 | 宿主值 | 插件现值 | 处置 | 谁改 | 已验证？ |
|---|---|---|---|---|---|---|
| P1 | 面板描边粗细 | `.panel:after` `border: .5px solid var(--dsw-alias-border-l1)`、`border-bottom: none`、`border-radius: inherit` | `.ss-dock-body::before` `border: 1px solid var(--dsw-alias-border-l1)` + `border-bottom: none` | 改 `.5px` | Lead | ✅ `grep -o '_panel:after{[^}]*' <conversation>/lib/client.js`；`styles.ts` grep `ss-dock-body::before` |
| P2 | 背景与描边分层 | 两个伪元素：`:before` 只画背景（`--dsw-specific-menu` + `backdrop-filter: --dsw-menu-backdrop-filter`、`z-index: -1`），`:after` 只画描边 | 单个 `::before` 同时承担背景与描边 | 拆两层 | Lead | ✅ 同 P1 两条 grep |
| P3 | 行圆角 | `.row` `border-radius: var(--dsw-radius-md)` | `.ss-dock-row` 字面 `border-radius: 8px` | 换 token | Lead | ✅ styles.ts grep `ss-dock-row {` |
| P4 | 动作按钮圆角形状 | `.action` 带 `corner-shape: round`（另有 `border-radius: 999px`） | `.ss-dock-action` 无 `corner-shape` | 补上；若目标浏览器不支持则在本行登记「有意省略」。**范围已扩大（#238）**：不只 `.action`，全仓 12 条胶囊规则（含 `.ss-dot`、`::after` 等）都要成对；断言见 `tests/styles-pill-corner-shape.test.ts` | Lead | ✅ `_action{` 子串 + styles.ts + `tests/styles-pill-corner-shape.test.ts` |
| P5 | 折叠箭头表达 | `.chevron` 14×14；组件按展开态**换图标** `IconChevronUpOutlineRegular` / `IconChevronDownOutlineRegular`（折叠 = Up、展开 = Down） | 固定 `IconChevronDownOutlineRegular size={14}` + `.ss-dock-chevron.ss-open{transform: rotate(180deg)}` | **#223 已追平**：改条件图标（折叠 `<IconChevronUp size={14}/>` / 展开 `<IconChevronDown size={14}/>`），删除 `rotate` 规则与 `ss-open` 类；兼容层新增 `IconChevronUp` 双候选别名 | chevron-223 | ✅ 真渲染断言（`tests/dock-chevron-direction.test.mjs` 读渲染树里的图标名）；bundle grep `IconChevronUpOutlineRegular` 命中 |
| P6 | 折叠态归一条件 | effect：`rowCount === 0 && !collapsed` → `setCollapsed(true)` | effect：`schedules.length <= 1` → `setCollapsed(true)` | **不是冗余**：两边都有归一；插件空态整块不渲染，它的 `<= 1` 实质是「退回单条直出」。若要追平，改 `length === 0` 的同时要保住「单条恒可见」（宿主 `listVisible = rowCount === 1 \|\| expanded`） | Lead（先判语义再动代码） | ✅ bundle grep `if (rowCount === 0`；ScheduleDock.tsx grep `setCollapsed` |
| P7 | 编辑框描边/圆角/高度 | `.editor`：`border: .5px solid var(--dsw-alias-border-l4)`、`border-radius: var(--dsw-radius-sm)`、`min-height: 28px`、`max-height: 127px`、`resize: none`、`padding: 3px 8px`、`background: --dsw-alias-bg-base` | `.ss-dock-edit-input`：固定 `height: 28px`、`border: 1px solid var(--dsw-alias-border-l2)`、`border-radius: 6px`、`padding: 0 8px` | **归 #30**，与 textarea 改造同做，别拆两处 | dock-editor | ✅ `_editor{box-sizing` 子串；styles.ts grep `ss-dock-edit-input {` |

> **集成落地结果（Lead，合并 #28–#32 时统一处理）** —— 上表「插件现值」列记录的是**整改前**状态，此处登记结论，勿再按旧值走查：
>
> | 项 | 结果 | 落点 |
> |---|---|---|
> | P1 描边粗细 | ✅ 已改 `.5px` | `styles.ts` `.ss-dock-body::after` |
> | P2 背景/描边分层 | ✅ 已拆 `::before`(背景) + `::after`(描边) | 同上 |
> | P3 行圆角 | ✅ 已换 `var(--dsw-radius-md)`（原字面 `8px`）；**兜底是后来补的**：#227 之前全仓 13 处 `var(--dsw-radius-*)` 都裸着用（低代次宿主上整条声明失效 → 直角），现为 `var(--dsw-radius-md, 12px)` | `styles.ts` `.ss-dock-row`（全仓 13 处见 #227） |
> | P4 `corner-shape` | ✅ 已补（并注明 `round` 本就是初始值） | `styles.ts` `.ss-dock-action` |
> | P5 折叠箭头 | ✅ **已追平**（#223）：改成条件图标——折叠 `IconChevronUp`、展开 `IconChevronDown`，`.ss-dock-chevron.ss-open{transform: rotate(180deg)}` 已删除。此前登记的「chevron 上下对称、两种做法视觉一致，故保留 rotate」**是错的**：宿主折叠画 Up、展开画 Down，而旧实现恒用 Down + rotate，两个状态**都与宿主相反**。落点：`ScheduleDock.tsx` 的 chevron 容器、`primitives-compat.ts` 的 `IconChevronUp`、`styles.ts` P5 注释、`tests/dock-chevron-direction.test.mjs` | `ScheduleDock.tsx` chevron 容器 + `primitives-compat.ts` |
> | P6 折叠归一条件 | ✅ 已按语义判定移除该 effect（单条由 `expanded` 强制直出，宿主空态本组件整体不渲染），推理写在代码注释里 | `ScheduleDock.tsx` 折叠态复位口径注释 |
> | P7 编辑框 | ✅ 已随 #30 的 textarea 改造一并对齐（`.5px`/`--dsw-radius-sm`/`min-height 28`/`max-height 127`/`resize:none`） | `styles.ts` `.ss-dock-edit-input` |
> | P7 之后的补充 | ⚠️ **P7 只覆盖了输入框本身**。整行的骨架（lead 是否保留、保存/取消的形态与容器、在途禁用语义）当时没有任何一行登记，于是「P7 ✅」是真的、整行却不是一族。现补 S11–S14 四行，落点见 `ScheduleDock.tsx` 的 `renderRow` 编辑分支与 `primitives-compat.ts` 的 `InlineEditorCompat` |


> **#224–#228 的归属（2026-12，dock 与宿主 CSS 的最后一轮逐条比对）**：这五条此前**不在这两张表里** —— 不是判断为「不用追平」，是**从来没被量过**。各自的落点见 §2 对应行（S3 / S7 / S7a）与 `docs/ui/37-official-style-contract.md` §2/§4/§7：
>
> | issue | 缺陷 | 落点 |
> |---|---|---|
> | #224 | 动作区间距 `10px`（宿主 8px） | §2 S7a |
> | #225 | 折叠头缺 `:disabled { cursor: default }` | §2 S3 |
> | #226 | 7 条 `:focus-visible` 不合契约 §4（5 条用填充色当环色、2 条写死 2px） | 契约 §4 |
> | #227 | 13 处 `var(--dsw-radius-*)` 无兜底（契约 §2 旧记 12 处） | 契约 §2 |
> | #228 | `.ss-dock-action:hover` 未包 `@media (hover: hover)` | §2 S7 |
>
> 断言全部落在 `tests/dock-official-css.test.ts`（含一组内存变异自证）。

## §2 一致项（已对齐，集成时勿改坏）

| # | 项 | 宿主值 | 插件值 | 已验证？ |
|---|---|---|---|---|
| S1 | 外壳几何 | `.dock`：`--dsh-composer-side-clearance` / `--dsh-composer-dock-inset` / `--dsh-composer-card-max-width` 的 calc、`flex: none`、负下边距 `calc(0px - var(--dsh-composer-stack-gap) - 3px)` | `.ss-dock-root` 同 calc 同负 margin | ✅ |
| S2 | 面板 | `.panel`：顶部 `--dsw-radius-lg`、`padding: 2px 0`、`isolation: isolate`、`--dsh-scrollbar-thumb{,-hover}` 用滚动条别名 | `.ss-dock-body` 同 | ✅ |
| S3 | 折叠头 | `.header`：高 36px、`gap: 10px`、`padding: 4px 12px`、`border-radius: var(--dsw-radius-md)`、`:focus-visible` → `var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, …)` + `outline-offset: -2px`、`:disabled{cursor:default}` | `.ss-dock-header` 同（radius 走 `var(--dsw-radius-md, 12px)`）；`:disabled { cursor: default; }` 于 #225 补齐，此前缺失 → 真机 `getComputedStyle(header).cursor === 'pointer'`，编辑态 / 命令在途时游标不变形，用户以为没点上而再点一次 | ✅ `tests/dock-official-css.test.ts`（#225 两条：禁用态逐字 + 基础态仍 pointer） |
| S4 | 计数排版 | `.count`：13px / 500 / line-height 24px、`Inter, var(--dsw-font-family)` | `.ss-dock-count` 同 | ✅ |
| S5 | 列表滚动 | `.list`：`max-height: 180px; overflow-y: auto` | `.ss-dock-list` 同 | ✅ |
| S6 | 行几何与分隔 | `.row`：`min-height: 36px`、`gap: 10px`、`padding: 4px 5px 4px 12px`；相邻行 `box-shadow: inset 0 1px 0 var(--dsw-alias-border-l1)` | `.ss-dock-row` / `.ss-dock-row + .ss-dock-row` 同，**竖直 padding 改 2px**：插件行是两行（20px 文本 + 4px + 8px 轨道 = 32px），照抄 4px 会让总高 40px 比官方 36px 高一截；2px 时总高回到 36px（classic 6px 轨道 30+4=34 由 min-height 托住） | ✅ 浏览器实测两档均 36px |
| S7 | 动作按钮交互态 | `.action`：28×28、`radius 999px`、`--dsw-alias-label-tertiary`、`:focus-visible` → 官方环（offset `-2px`）、`:disabled{cursor:default;opacity:.45}`；`:hover:not(:disabled)` **包在 `@media (hover: hover)` 里** | `.ss-dock-action` 全套同值（含 `.45`）；hover 底与焦点环按 #226/#228 对齐：hover 一度裸写在顶层（触屏点按即命中 `:hover`，底色残留到下次点击别处，像按钮卡住），焦点环一度缺 `, 2px` 兜底（0.1.7-rc.2 之前整条 `outline` 简写失效 → 没有环） | ✅ `tests/dock-official-css.test.ts`（#228 媒体查询 + #226 环写法） |
| S7a | 动作区间距 | `.actions { display: flex; flex: none; align-items: center; gap: 8px; }` | `.ss-dock-actions { display: flex; align-items: center; gap: 8px; flex: none; }` —— #224 前为 `10px`（真机 `getComputedStyle(actions).gap === "10px"`），比宿主宽，编辑行的保存/取消与旁边四枚按钮的间隙与原生队列行对不齐。**注意只有动作区是 8px**：`.ss-dock-row` 与 `.ss-dock-header` 的 10px 是宿主同值，不许「顺手统一」 | ✅ `tests/dock-official-css.test.ts`（含 row/header 的 10px 反向守卫） |
| S8 | 空态 | 条目为 0 不渲染 | 同 | ✅ |
| S9 | 单条直出 | `listVisible = rowCount === 1 \|\| expanded` | `expanded = schedules.length === 1 \|\| !collapsed` | ✅ 语义等价 |
| S10 | 管子接缝 | attach 壳隐含"自己是最后一条 dock"（宿主 todo/goal 浮卡式、queue attach 式垫底，见 design-decisions §8.6） | 插件 order 30 排在 queue 之下 → 读**可见邻居的几何**：`dock-stack.ts` 从 `[data-slot]` 锚点找包含自己的条目（兼容 0.2.x 直接子元素与 0.3.0 `data-slot-item` 包装层），跳过空包装层与 `[data-slot-error]`，上方最近可见条目 `margin-bottom < 0` 落 `.ss-dock-attach-above`（管子化顶边）、下方还有可见条目落 `.ss-dock-has-below`（让出末位负边距），不再嗅探邻居身份（规则文本唯一事实来源 `dock-stack-contract.md` §2） | ✅ 判据与探测已落进 `dock-stack.ts` / `styles.ts`，`tests/dock-stack.test.ts` 与 `tests/dock-tube-seam.test.ts` 覆盖两代 DOM 形状（design-decisions §8.7）；**未新增抄宿主的几何值**，只换判据来源 —— §2 S1 那套 calc 与 `-9px` 原样；真机复核见 §5 G3 |
| S11 | 编辑行骨架 | `QueueDock.tsx:195-265`：`[lead(单条)][InlineEditor][.actions: 保存/取消]`；lead 在编辑分支**之前**，所以编辑态行首 glyph 仍在 | 同序：`{schedules.length === 1 && <span className="ss-dock-lead">}` → `<InlineEditorCompat>` → `<div className="ss-dock-actions">`（保存/取消两枚） | ✅ 真机三代（0.1.2-rc.1 / 0.2.0-rc.2 / 0.2.2-rc.5）：子元素顺序与 `rowLeft` 与普通行一致；行首时钟 14px（与官方 lead 同尺寸，原 `leadWidth:16` 已改 14） |
| S12 | 编辑行按钮形态 | `.action`：28×28 圆形、`IconCheckOutlineRegular size={14}` / `IconCloseOutlineRegular size={14}`、`radius 999px` + `corner-shape: round`、`--dsw-alias-label-tertiary`、各包一层 `Tooltip(portal, side bottom, delayMs 500)` | 复用 `.ss-dock-action` 与 `Tooltip(...tooltipPortalProps)`；文案 `editSave` / `editCancel`（宿主 `queue.save` / `queue.cancelEdit` 的对应项） | ✅ 文字按钮 `.ss-dock-row-save` 已整块删除 |
| S13 | 编辑行在途语义 | `QueueDock.tsx:246/257`：保存 `disabled={busy !== null \|\| text.trim() === ''}`、取消 `disabled={busy !== null}`、**编辑器不 disabled** | 逐条同值（保存 `busy \|\| editingText.trim().length === 0`、取消 `busy`、`InlineEditorCompat` 无 `disabled` prop） | ✅ 真机：空正文时保存 `disabled:true`、取消 `false` |
| S14 | 行内报错的落位 | （宿主 QueueDock 无行内错误位；取 GoalBar `editBar` 的 `.error` 形状）`flex:1; min-width:0; overflow:hidden; nowrap; ellipsis; state-error-primary` | `.ss-dock-edit-err` 同值 | ✅ 旧 `flex-basis:100%` 在无 `flex-wrap` 的行里落不到第二行，只会挤歪编辑器 |

## §3 #32 ①② 的死状态与空类名（含归属变更说明）

| # | 项 | 本轮实测事实 | 处置 | 谁改 | 已验证？ |
|---|---|---|---|---|---|
| D1 | `cancelling` 只写不读 | 本 worktree 基线 `b7fc4b7`：小写标识符 `cancelling` 仅 **1** 次命中（`useState` 声明），`setCancelling` **3** 次（添加 / 2.5s 后清除 / 回滚）→ 该集合从不参与渲染；删除按钮在命令往返期间既无 `disabled` 也无 pending，可连点 | **代码归属变更**，不是文档结论：原记在 #32（文档 issue），现改由 **#29（dock-tooltip／动作区）** 替换 DockTip 时一并处理，倾向宿主式一把 `busy` 锁（`disabled: busy !== null` 覆盖全 dock 动作）。#32 侧只保留记录 | dock-tooltip | ✅ `grep -c`（大小写分列）+ `grep -n "cancelling"` |
| D2 | `.ss-pending` 空类名 | JSX 挂 **3** 处（暂停 / 恢复 / 插话的 className 拼接），`styles.ts` 内 `.ss-pending` 规则 **0** 条 → 在途反馈实际全靠 `.ss-dock-action:disabled{opacity:.45}` | 同归 **#29**：补规则或删类名，不留「看着在做事情」的空类 | dock-tooltip | ✅ `grep -c ss-pending styles.ts` = 0；组件内 3 处命中 |
| D3 | 删除按钮无在途锁 | 宿主是 `busy` 一次锁全 dock；插件按动作分集合（`steering`/`pausing`/`resuming`/`saving`），删除这一路没接进去（与 D1 同源） | 归 #29 一起定；集成时以 #29 的 `busy` 版本为准 | dock-tooltip | ✅ |

> **给 Lead 的冲突提示**：D1/D2/D3 与 #31（折叠／交互锁）碰同一段渲染代码。#31 要求 header 在 `interactionActive` 时禁用，而 `interactionActive` 的定义本身就要用「有没有请求在途」——与 #29 的 `busy` 锁是同一个变量。**集成时合并成一个 `busy`**，别留两套状态。

## §4 tooltip 差异（#29 的落点；风格面可从代码核对）

插件 `.ss-dock-tip` 自带注释「逐字对齐官方 `Tooltip.module.css` `.bubble`（portal: true 层）」。**该说法本轮复核为真**，逐值对照如下（宿主值取自 `dsh-client-ui-primitives/lib/Tooltip.module.css`）：

| # | 项 | 宿主 `.bubble` | 插件 `.ss-dock-tip` | 差异 / 处置 | 已验证？ |
|---|---|---|---|---|---|
| T1 | 层级 | `position: fixed; z-index: 100`；带 `[data-portal]` 时 **`z-index: 1100`** | `position: fixed; z-index: 1100` | 数值等价（插件走的就是 portal 档）。QueueDock 传 `portal: true`，所以替换后仍是 1100 | ✅ 可读原文 |
| T2 | 尺寸与排版 | `width: max-content; max-width: 50vw; padding: 3px 7px; border-radius: var(--dsw-radius-sm); font-size: 13px; line-height: 20px; white-space: pre-line; overflow-wrap: break-word` | 同值 | 无差异；替换时 `maxWidth` 无需另给（CSS 已 `50vw`） | ✅ |
| T3 | 配色 | `background: var(--dsw-alias-tooltip-bg); color: var(--dsw-static-neutral-bluish-00)` | 同 | 无差异 | ✅ |
| T4 | 入场动画 | `animation: tooltip-in 150ms var(--ds-ease-in-out)` + `@media (prefers-reduced-motion: reduce){animation:none}` | `ss-dock-tip-in` 150ms 同 ease + 同 reduced-motion 关闭 | 无差异（换组件后这两条自定义规则与 keyframes 一起删） | ✅ |
| T5 | 定位 transform | `data-side='bottom'` → `translateX(-50%)`；`'top'` → `translate(-50%,-100%)`；另有 `'right'` 与 `[data-align='end']` 两组变体 | 只有 bottom（`translateX(-50%)`）与 `[data-side="top"]` | 插件少 right／end 对齐档；用宿主组件即自动获得 | ✅ |
| T6 | 钉住与快捷键 | `[data-pinned]{pointer-events:auto}`、`[data-has-shortcut]` 的 padding 变体、`.label{min-width:0}` | 无对应实现 | 属能力缺失，替换即补齐 | ✅ |
| T7 | 延迟语义 | `delayMs`（hover）与 `focusDelayMs`（focus）**分档**；Esc／Tab 撤下；`openOnClick` 可钉；`disabled` 可抑制整条 tooltip | 单一 500ms，hover 与 focus 共用；无 Esc／Tab／钉住／disabled | 按 #29 映射表改：`delayMs={500}` + `focusDelayMs`（宿主 QueueDock 不设 → 键盘到位即出）；不可用原因改走 `Tooltip disabled` + 原生 `title` | ✅ |
| T8 | anchor 包裹 | 组件把 ref 合并进 `children`（`children.ref`） | 额外 `<span class="ss-dock-tip-anchor">`（`display: inline-grid; flex: none`） | 替换后可删该 span；注意 `flex: none` 若去掉，按钮列宽会随状态变化而抖动（#3 的行宽预算问题） | ⚠️ 宽度抖动需真机看（→ G2） |

## §5 集成后必须在真实 GUI 核对的项（代码断言不了）

| # | 项 | 判据 | 谁做 | 已验证？ |
|---|---|---|---|---|
| G1 | tooltip **遮挡表现** | 值层面已核对（§4：portal 档 1100），但 fixed 元素是否真压在 composer 卡片／面板浮层之上取决于运行时 stacking context（dock 侧 `isolation: isolate`、面板 `z-index: 1099/1100`）；窄视口下翻转与不裁切 | Lead（真机 + `scripts/capture/`） | ❌ 表现层验证不了；✅ 数值可从 `Tooltip.module.css` 读到 |
| G2 | 按钮列宽与行宽预算 | 去掉 `.ss-dock-tip-anchor` 后，图标列在 pending／done／禁用态之间不抖动；三个 28px 按钮下正文仍不被挤成纯省略号（#3） | Lead | ❌ |
| G3 | 两条 dock 同屏 | 真队列条与提醒条同时出现时，两块面板负 margin 叠加、两个顶圆角相接处无重影／双描边；`.5px` 描边在 DPR=1 与暗色主题下肉眼可见（P1）。判据改成读可见邻居几何后：上方是 attach 式 dock（含第三方或实验里的非队列 dock）必须成管；上方是 goal／todo 浮卡时不应成管；上方是崩溃空锚点 `[data-slot-error]` 与下方空包装层都不算可见 dock（design-decisions §8.7） | Lead（`scripts/seam-check/capture.mjs` 取帧 + `criteria.mjs` 判定） | ✅ **0.3.0 隔离实例已复核**（2026-12-16，0.3.0-rc.2，`scripts/ui-matrix/instance.ts`）：`data-slot-item` 包装层下 `.ss-dock-root` 独存时为 `ss-dock-root`（圆角 16px、顶描边 1px、margin -9px）；上方插入可见的 attach 式包装条目（合成，无真实队列同屏）后挂上 `.ss-dock-attach-above`（圆角 0、无顶描边）；下方插入可见包装条目后挂 `.ss-dock-has-below`（margin 0）；移除合成条目后均复原。单条 dock 与旧代逐像素不变的历史结论仍成立。历史（0.2.1-rc.2，按旧直接子元素判据）：#41 B2 的两条 `[data-queue-dock]` 相邻规则曾在真机验证过重叠 3px 为有意消缝、接缝无水平线。**DPR 档位（#62，2026-11-10 已收口）**：`docs/media/seam-matrix/` 现在是 **16 帧 = 8 个组合 × DPR{1,2}**，1x 那 14 张基线 PNG 重采后逐字节未变，2x 的 14 张是新增对照。判据侧的单位规则见 `scripts/seam-check/criteria.mjs` 模块头与 `capture-demo.mjs` 的 `toCropRowPx`。仍未覆盖：2x 的**真机 GUI** 帧（这一档只有 demo 合成矩阵；真机那一侧要 `capture.mjs` 带 DPR 重跑，见 §8 第 10 项末尾） |
| G4 | textarea 自适应高度 | 编辑多行提醒随行高增长、超上限内部滚动，收起后不留残余；dock `max-height: 180px` 滚动不跳 | dock-editor 作者，Lead 复验 | ⚠️ 宿主算法可读（`scrollHeight + offsetHeight - clientHeight`） |
| G5 | Enter／IME 与 composer 抢键 | dock 内聚焦时 Enter 只保存，不触发宿主提交；`busyEnter=queue` 与 `=steer` 两档一致；输入法组合态 Enter 不提交 | dock-editor | ⚠️ 现有 `event.stopPropagation()` 是宿主没有的一行，动机未证（见 C3） |
| G6 | 进度条动画相位 | 切走会话再切回、折叠→展开重挂载后条长不归零、无每秒跳变；`prefers-reduced-motion` 下走静态宽度不塌缩 | dock-i18n／Lead | ⚠️ 逻辑可读，观感需实测 |
| G7 | 语言切换即时性 | 走插槽 `locale` seat 后切语言，dock 文案与 `t` 引用同步更新，且不出现裸 key（字典晚到的首帧） | dock-i18n | ⚠️ `translate` 缺词条时返回 key 本身（见 #28 时序小节） |
| G8 | 折叠态状态播报 | 收起时「未确认」／「处理中」有 `role="status"` 可读；展开后行内细节仍在且不重复播报 | #31 作者，Lead 复验 | ❌ 需读屏 |

## §6 注释与实现不符（只记录；`ScheduleDock.tsx` 正被并行修改，**本表作者不动它**）

| # | 现有说法 | 实测 | 归谁改 |
|---|---|---|---|
| C1 | 「官方 Tooltip 的完整 API 依赖宿主 slots/portal 上下文」（自研 DockTip 的理由） | **不成立**：`Tooltip` 是 primitives 公共导出（`lib/types/index.d.ts` 的 `export { Tooltip }`）；`TooltipSuppression = createContext(null)`，无 provider 时读到 `null` 即走常规路径；`portal: true` 时组件自己 `createPortal(content, document.body)`。宿主自己用得也多：conversation bundle 内 `primitives.Tooltip` **9** 处、goal 包 **6** 处。**注意**：本仓 `SchedPanel` 目前**并没有**用它（它只从 primitives 导入 `IconCloseOutlineRegular`）——早期调查里「SchedPanel 已在用 Tooltip」的说法经复核不成立，别当依据 | dock-tooltip（#29 替换时自然消失） |
| C2 | 文件头「多条：折叠为『数量 header + **下一条预览**』」 | 折叠时只渲染 header，列表整体不渲染 | #31 作者（与 C3 同段代码） |
| C3 | 编辑 `onKeyDown` 里的 `event.stopPropagation()` | 宿主无此行，注释未写动机；换 textarea 时必须重测（G5） | dock-editor |
| C4 | 本仓文档里的 `CountdownChip.tsx` / `DateTimePicker.tsx` / `client/styles/*.css` / `docs/logo.svg` / `docs/logo-transparent.svg` / `toast.tsx` / `--ss-*` 全套旧 token 表 | 仓库中均不存在（`grep -rn "CountdownChip" src/` = 0；`src/client/toast.tsx` 无此文件；`styles.ts` 只定义 `--ss-bar-divider` 一个自定义属性） | docs（本轮已修，见 §7 备注） |

## §7 有意差异（不要当 bug 追平）

| # | 项 | 宿主 | 插件 | 原因 | 已验证？ |
|---|---|---|---|---|---|
| I1 | 折叠头 lead 图标 | `IconQueueOutlineRegular`（默认 14px） | `IconClockOutlineRegular size={14}` | 语义是提醒；尺寸跟官方 lead 同为 14px | ✅ |
| I2 | 单条时行首图标 | `rowCount === 1` 时行首仍渲染 lead | 无行首图标，`HH:MM` 占第一列 | 行宽预算紧（见 G2、#3） | ✅ |
| I3 | 计数文案 | 「N 条排队消息」 | 「N 条定时提醒」 | 不绑宿主 `conversation` NS 复用词条（§8.3） | ✅ |
| I4 | 行内容 | 单行 preview（200 字截断 + `projectUserText`） | 两行：`时间 · 倒计时 · 正文` + 进度条 | clock-scoped 条目的核心信息 | ✅ |
| I5 | 进度条 | 无 | `.ss-dock-bars` + 三个插件自有变量 `--ss-bar-duration` / `--ss-bar-delay` / `--ss-bar-divider` | 同上；`styles.ts` 只定义 `--ss-bar-divider`，另两个由组件内联注入 | ✅ |
| I6 | 行文本投影 | `projectUserText(text, [])` | ~~`item.prompt` 直出 + `title`~~ → 已改走宿主 `conversation.user.text` 工厂 | **已解决，见 I13**（那条记录了完整依据与两个前提差异）。原先标"待产品决策"是判断错了：这不是产品取向问题，是我们没接线，而且代价是行里露出 base64 线格式 | ✅ |
| I7 | 折叠／结构可访问性 | `aria-controls` + `id` + `hidden`（保留 DOM）、header `disabled: interactionActive` | ~~只有 `aria-expanded`，列表条件卸载，header 永不 disabled~~ | **已由 #31 修掉**（现与宿主同形：`useId()` + `aria-controls` + `hidden` 常驻 + `interactionActive` 锁头）。保留此行记录原委；修它确实影响了 §4 的 anchor 包裹方式 | ✅ |
| I8 | 附件带**位置**与横向策略 | `[lead] [attachments] [preview] [status] [actions]`，`.attachments{max-width:55%; overflow:hidden}`（静默裁切） | **位置照抄宿主**：附件带是 `.ss-dock-row` 的第一个子元素，缩略图在正文左侧同一排；横向**不抄** `max-width:55%`，改 `flex:0 1 auto + overflow-x:auto` | ⚠️ **本行推翻旧决策，记录原委**：旧结论是「附件独占正文下方一带，与正文不抢横向」，实测那样行高 **68px**，而它头顶上就是原生队列行（**36px**）——两行叠在一起观感明显不是一族，用户直接反馈「和 DSH 的不一样」。**位置才是观感的主因，横向策略才是该自己定的部分**：宿主那 55% 是给它的单行正文让路，我们没必要连"超出就静默裁掉"一起继承。改后实测 38px、缩略图 `dx=12 dy=6 26×26` 与原生同排同尺寸（原生也是 26×26——`.5px` 描边在 DPR=1 下都被抬成 1px，两边一致） | ✅ |
| I9 | 缩略图 effect 依赖 | `QueueThumb` 依赖 `[attachment, loadImage]`（对象） | 依赖 `[attachment_id, sessionId, loadImage]`，块内容经 `blockRef` 读取 | **隐性前提差异，最容易照抄错的一条**：宿主 dock 没有每秒 tick，对象身份稳定；本仓 `schedules` 每秒由 `.map()` 造新对象，照宿主写法等于**每秒重启一次加载**。宿主内部虽有 `attachmentId` 缓存键去重，但会变成每秒一轮 promise churn | ✅ |
| I10 | 附件降级形态 | 加载失败与加载中都是同一个无声空占位 | 两态分开：**能力缺失**（这台宿主没有 `uiConversation` face）→ 图片位直接不渲染；**读取失败**（本该有却拿不到）→ 退化成「图片不可用 + 大小」可读 chip | 前者不是异常，满屏「不可用」是噪音；后者才值得明说。且元数据（`name`/`bytes`）随块带出，宿主没有这一层信息可用 | ✅ |
| I11 | `loadImage` 注入形状 | `queueDockEntry` 用 `inject: (sessionId) => …` 在注入时绑死会话 | 零参 `inject` + `loadImage(sessionId, ref)`，与仓内既有 `callCommand` 同形 | 本仓 `ClientSlotDeclaration.inject` 的镜像声明是 `() => object`（不收参数），照宿主形状写直接 TS2322。**顺带一条待办**：该镜像声明与宿主契约不符——宿主 `runInject` 实际调用 `inject(binding.key, actions)`，镜像却声明成零参，后来人照镜像会误以为拿不到 sessionId（Lead 拟另开小 issue，不塞进 #38） | ✅ |
| I12 | 单条时的行首 glyph | `{rowCount === 1 && <span className={css.lead}><IconQueueOutlineRegular /></span>}`（`QueueDock.tsx:197`，注释原话："Single-item strip has no count header, so the row itself carries the queue glyph"） | 同款分支，图标用**官方时钟** `IconClockOutlineRegular size={14}` | 多条时 glyph 在计数 header 里，单条时 header 不渲染 → 行首空出来、左边缘与原生队列对不齐。图标尺寸对齐官方 lead（`queue-outline` 默认 14px），原 16px 改 14px。**为什么是时钟不是闹钟**：图标集里 `IconAlarmClockOutline{Regular,Medium,Artwork}` 确实存在，但在**整个上游仓库零消费方**；而 `IconClockOutlineRegular` 是宿主定时任务 UI 全程在用的那个（`ui-schedule/ScheduleTaskTab.tsx:121` 空状态、`DeliveryHistory.tsx:152` **行级** `deliveryGlyph`）——官方选的"定时/提醒"就是时钟，别自作聪明换闹钟 | ✅ |
| I13 | 正文文本投影 | `renderFactorySlot('conversation.user.text', { text, facts: {collapseWhitespace,trimWhitespace}, interactive: false, ellipsis: true })`，正文 span **无** title | **已接上**：`DockPrompt` 组件走同一工厂，`facts` 同取值；悬停全文走官方 `Tooltip` + `onlyWhenClipped`（见 I14） | 不接的后果比"少个 chip"严重：会话引用的线格式是 `@[标签](dsh-session:<base64url(sessionId)>)`（`dsh-session-reference/lib/types/uri.js:45`，40~60 字符 base64），而 composer 提交用的正是 clipboard 投影（`input/facade.ts:426` `draft: projection.clipboardText`，"chips expanded to their clipboard form"）→ 这串 base64 **会**进我们的 sidecar 并原样显示在行里。**接线前我误判过一次**：以为 dock 拿不到 `renderFactorySlot`、属上游契约缺口——实际 `ui-renderer/scoped-slots.tsx:556` 是 `{...standard, renderFactorySlot: boundRenderFactorySlot(entry)}`，**每个 slot 条目无条件拿到**（对照：`renderSlot` 只在声明 `children` 时给、`useStore` 只在有 store 时给）。真机 fiber 探针也证实我们 dock 的 props 里就有它。**两个必须注意的前提差异**：① 函数身份按 entry 稳定（宿主 `WeakMap` 缓存，注释明写为 memo 而设计），所以能进 `useMemo` deps；② 我们有每秒 tick 而宿主没有 → 投影必须 memo，且必须待在**组件**里（`renderRow` 是 `.map()` 调用的普通函数，hooks 写进去编译不报错、运行时才炸）。降级三层：prop 缺失→原文、factory 未注册→`{fallback: text}`、调用期抛错→try/catch；渲染期抛错由宿主 `FactoryErrorBoundary` 吞成 `<div data-factory-error>`，不炸行。锁在 `tests/dock-user-text-projection.test.ts` | ✅ |
| I14 | 正文悬停全文 | 宿主正文 span 没有 title；官方对被裁长文本用 `Tooltip({ onlyWhenClipped })`（`ui-chat/StatsPills.tsx:179` 的 `FULL_READING_TOOLTIP`、`ui-agent-team/TeamBoard.tsx:51`） | 原先挂**原生** `title={text}`（`3ff0f9a` 留下，无条件弹、操作系统画气泡）→ 改为 `<Tooltip label={归一空白后的正文} side="top" delayMs={500} onlyWhenClipped portal>`，与同一 dock 另外 7 处同族 | 三处不对：(1) 原生 title 由操作系统画，不受主题控制，与同浮层 7 处官方 `.bubble` 两种材质；(2) 宿主正文本来就没 title，它全仓 6 处 title 全是文件名/禁用原因/发送中；(3) 无条件弹，行没被裁也甩整块全文。**代价**：`onlyWhenClipped` 只在 0.2.2 代起才有（逐代实测 ≤0.2.1-rc.4 一律无、0.2.2-alpha.2 起一律有），旧代次静默忽略该键 → 退化成"每行都弹"（仍是官方气泡，比原生 title 好）。锁在 `tests/dock-prompt-tooltip.test.ts`；真机两向已验：被裁（`BNl2La_ellipsis` `sw 1584 / w 423`）弹官方气泡，未裁（`短文本`，`sw == w`）悬停后 `[role=tooltip]` 计数 0 | ✅ |

## §8 怎么复核

1. 宿主 conversation CSS：`grep -o '_panel:after{[^}]*' …/dsh-client-ui-conversation/lib/client.js`（哈希前缀会变，用后缀 + 伪元素匹配）。
2. 宿主 primitives CSS：直接读 `…/dsh-client-ui-primitives/lib/Tooltip.module.css` 等原文。
3. 插件值：`grep -n 'ss-dock' src/client/styles.ts`；组件侧 grep className 拼接。
4. 死类名自查：JSX 出现的每个 `ss-*` 都要能在 `styles.ts` 找到规则（D2 即此法发现）。
5. 顶替宿主条目这件事**不要尝试**：`list` 槽同 `id` 只在同 `priority` 冲突，priority 不同两条都渲染（§8.1 结论二）。
6. **源码级正则断言：匹配前先剥注释。** 本仓大量断言是对源文件文本跑正则，而注释里的三行 `//` 说明会**切断跨行匹配**——实测踩过：`#39` 的字段漂移锁因为 serializer 里一段注释被打断，把**已经输出**的 `delivery_mode` 误报成漂移，看起来像实现有 bug，其实是断言写错。新写这类断言时先剥 `//` 与 `/* */`，并在注释里说明为什么剥。
7. **变异验证必须双向断言。** 只断言"变异后变红"不成立——变异脚本自身有 bug（例如 `before`/`after` 用了同一组下标，等于没变异）时，那一排 ✅ 全是绿的，看起来像做过完整验证，实际一次有效变异都没发生。正确形态是同时要求**变异前该绿的绿**（`holdsBefore === true`）与**变异后该红的红**，任一不满足即判该次验证无效。这条比任何单条锁都贵，因为它决定"绿"这个数字能不能信。
8. **`data-*` 探针分两类，只有第二类必须锁。** 样式钩子（`.ss-*` 类名）改名后果是视觉变化、肉眼可查，不强制断言；**验证接口**（被测试或真机定位使用的 `data-ss-dock`、`data-ss-dock-row`、`data-ss-dock-attachments`、`data-ss-attach` 取值集合）视同公共接口，改名必须与断言同一次提交变更——它的失败形态是"查不到元素"，极易被误判成"dock 没渲染 / 这条没附件"，而不是"探针没了"。现状核实（`216f93d`）：4 个探针中 3 个曾无锁，已由 #39 第 11 项补齐。
9. **`every` 跨轮是否丢附件：已查证，不需要行为级测试。** `advanceEvery`（`src/projection.ts`）返回 `{ ...record, scheduledAt: 新时刻 }`——**只换 `scheduledAt`，`record.id` 跨轮保持不变**；而投递侧 `attachmentsOf(record.id)` 按 id 取，故每轮取到同一批附件。结论：`#39` 第 5 项的源码级锁已经足够，补 FakeAgent/FakeSession 那套重假件只是在锁一个不会变的东西。**若将来出现"换轮换新 id"的路径，这条结论作废**，届时第 5 项必须升级为行为级。

10. **宿主 rc 升级必查两项（管子判据的唯一护栏）**。接缝判据现在读的是**可见邻居的几何**（`src/client/dock-stack.ts` 在 `[data-slot]` 锚点下找包含自己的条目，兼容 0.2.x 直接子元素与 0.3.0 `data-slot-item` 包装层，跳过空包装层与 `[data-slot-error]`，上方最近可见条目 `margin-bottom < 0` ⇒ `.ss-dock-attach-above`，下方还有可见条目 ⇒ `.ss-dock-has-below`；规则文本唯一事实来源 [`dock-stack-contract.md`](dock-stack-contract.md) §2），不再嗅探宿主 QueueDock 根上的私有属性 `[data-queue-dock]`。**本轮没有新增抄宿主的几何值，只换了判据来源** —— §2 S1 那套 `--dsh-composer-*` calc 与 `-9px` 负下边距原样，所以复查项跟着换轨（旧 A 检查的来历见 `docs/design-decisions.md` §8.6 → §8.7；那条声明当初"无处可查"、就是本条补的那个"处"，别再让它悬空）：

   ```sh
   H=~/.npm/_npx/*/node_modules/@deepseek-ai   # 安装态宿主（通配可能展开成多份：本机有 0.2.1-rc.2 与 0.1.5-rc.3）
   # A. 插槽出口结构是否仍是「[data-slot] 锚点下各条目（直接子元素，或 0.3.0 的 data-slot-item 包装层）」（位置判据的地基）
   grep -o 'const ANCHOR_STYLE = [^;]*' $H/dsh-client-ui-renderer/lib/client.js   # 期望 { display: "contents" }
   grep -o '"data-slot": slotKey' $H/dsh-client-ui-renderer/lib/client.js         # 期望每份安装各命中 1 处（出口锚点属性）
   grep -o 'data-slot-item' $H/dsh-client-ui-renderer/lib/client.js              # 0.2.x 期望 0 处；0.3.x 期望 1 处（条目包装层）
   # B. 位置探测是否仍命中 —— 静态测不到，必须真机 DOM
   #    document.querySelector('[data-slot="conversation.input.dock"] .ss-dock-root') 非空，
   #    在 0.3.0 上它的 parentElement 是 div[data-slot-item][style="display:contents"]，
   #    且同一锚点下各 dock 根/包装层互为兄弟；有队列在上时根上应出现 ss-dock-attach-above
   #    （../devkit/instance.mjs boot 起隔离实例 —— devkit 在本工作区兄弟目录、不随插件发布，
   #    没有它的人这一条只能交给维护者采集；取帧走 scripts/seam-check/capture.mjs）
   ```

   A 变（锚点不再 `display:contents`，或在条目外再插一层非 contents 包装）→ 探测 fail-open；B 不命中同理。失配方向是 **fail-open**：**管子静默退化为 §8.6 修复前的观感**（圆角相撞、双描边），不会报错、不会变红，只有肉眼看得到 —— 所以基础态才刻意保留末位 attach、只有明确不是末位时才让位，常见路径不依赖「选择器必须命中」（论证见 design-decisions §8.7 的 fail-open 段）。此时要么改选择器适配，要么回到 #43 推宿主提供 dock 栈契约。**这条地基为什么只能真机**：conversation / renderer 两个包不在插件依赖树里，worktree 内静态 grep 到的是渲染器源码、不是现场 DOM —— 结论由 devkit 隔离实例或 live 实例出（判据 5/7，落 `dock-stack-contract.md` §6）。

   另有一项**同属升级复查、但换了罪名**的检查：抄来的几何值仍是宿主 queue attach 壳的，`grep -o '_panel{[^}]*border-radius:[^;]*' $H/dsh-client-ui-conversation/lib/client.js` 期望 `var(--dsw-radius-lg) var(--dsw-radius-lg) 0 0`。这条期望值沿用 design-decisions §8.6 记的 `0.2.0-rc.2` 基线（本轮在 `0.2.1-rc.2` 复读到同值；`0.2.0-rc.2` 那份本机已没有、未再验），而本机另一份 `0.1.5-rc.3` 用同一条 grep 命中的 `_panel` **不是**这个值 —— 所以复查必须认 GUI 实际加载的那份安装。它变了属**几何漂移**（归 §1 那张表追平），不再等于判据失效：判据已经不关心邻居是谁，`[data-queue-dock]` 如今只剩「同屏截图比对时用它定位宿主队列条」这一个用途（design-decisions §8.5 的护栏）。哈希前缀（`_panel` 前的 `_xxxx_` 段）随构建变化，**用后缀匹配，别锁整串**。

   还有一把**跟着判据一起改的尺**（本轮的教训，别当成别人的事）：#42 的反向守卫原来写的是「任何声明 margin 的 `.ss-dock-root` 规则都必须带 `-9px`」，它与新方案的规则 A（不是栈底就让位）天然冲突 —— 不收窄就把新方案永久判红。`tests/dock-tube-seam.test.ts`（现 10 条）与 `tests/dock-stack.test.ts`（7 条）里这件事现在是四块：**「反向守卫 1」** 数 `data-queue-dock` 在 `styles.ts` 出现 **0 次**；**「反向守卫 2」** 用 `deepEqual(所有把 .ss-dock-root 下边距归零的规则, [§2 A 那一条逐字文本])` —— 豁免精确到**逐字选择器 + 逐字声明**，所以无前缀写法、`:last-child` 反向形态、改成 `margin` 简写三种都照样报红；**「反向自证」** 在内存里把嗅探规则或别的 margin 覆盖塞回 `styles.ts`，两条守卫必须立刻变红（防永真）；**「恰好三条」**（判据 1 那条用例的后半）把所有挂在 `[data-slot]` 锚点上的 `.ss-dock-root` 规则与 §2 三条做 `deepEqual` —— 多一条就是绕过设计文档私自改观感。另外两条**这次改掉或删掉的**：原「源序」断言（管子规则必须排在基础规则之后）已**删**，理由在它的前提是错的 —— B 是 (0,4,0)、基础只有 (0,1,0)，盖过靠特指度，挪顺序观感一个字都不变，留着就是一条假装在守护什么的永真断言；原「demo 与 `styles.ts` 同源」比的是 demo ↔ 测试常量 `TUBE`（两边同时写着旧选择器所以绿，真实产物根本不在比较链上），现在**以 `styles.ts` 为唯一基准**反查 demo。理由与来历见 design-decisions §8.7。升级复查时若这几条变红，先分清是判据改了（要同批改本表 §2 S10 与本条）还是几何漂了（归 §1）。

   真机复核不要靠肉眼：`scripts/seam-check/capture.mjs` 负责实机取帧（带安全闸：拒绝默认端口 3080、必须显式 `--allow-state-write`），`scripts/seam-check/criteria.mjs` 负责判据 1–4。用例与「矩阵齐备」的断言在 `tests/seam-pixel-criteria.test.mjs`，采样帧在 `docs/media/seam-matrix/`。**#62 之后这里的口径（2026-11-10）**：manifest 是 **16 条 = 8 个组合 × DPR{1,2}**，`"dpr"` 是**顶层字段**（不是 geo 里的自报值——采集脚本对「请求 dpr ≠ 页面实测 `window.devicePixelRatio`」直接抛错，档位没生效就不许留帧，否则 2x 那一档会静默退化成 1x 的复制品）；护栏断的是 **DPR 档位覆盖 ⊇ {1,2} 且两档组合集相同**，⚠️ **不是帧数** —— 把 `matrix.length === 8` 改成 `=== 16` 是最省事的错法：采 16 帧全在 1x 照样绿，而 #62 要的恰恰是 2x 那一档。1x 那 14 张基线 PNG 重采后逐字节未变（`git status docs/media/seam-matrix` 对 1x 为空），新增 14 张 2x 帧。demo 侧的同源与形状由 `tests/dock-tube-seam.test.mjs` 两条用例守着：「demo 与 `styles.ts` 同源：**以产物为基准**」（先从 `styles.ts` 读出契约三条，再剥掉 `.scheme[data-scheme="B3"] ` 前缀去 demo 里逐字比对）与「demo 复刻了渲染器形状：`[data-slot]` 锚点包住各兄弟条目」。**像素 AE 不进 CI**（CI 的 node:22 容器没有浏览器，CI 内只守结构判据：同源 + 形状 + 五现场存在），AE 手工跑 `scripts/seam-check/capture-b3-scenes.mjs --out /tmp/seam-b3-shots`，产物**不落仓**；五档现场的实测数字与那条判据校正都写在 [`dock-stack-contract.md`](dock-stack-contract.md) §6 的 demo 对照节。**DPR>1（#62）已覆盖**，覆盖的是 demo 合成矩阵这一侧：两档内部直角组/圆角组的缺口都可分（1x 分离区间 (3, 14]、2x (6, 30]，换算后阈值 6/12 各自落在区间内）。**仍未覆盖**：真机 GUI 的 2x 帧（`capture.mjs` 记了 `dpr` 但从不按档取帧，也没断言），以及「`.5px` 描边在 2x 下是否更明显」——后者是**人眼判断**，不是自动断言，谁复测谁在 §8 第 10 项下面补一行，别写成用例。
