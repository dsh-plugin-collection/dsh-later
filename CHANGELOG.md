# 更新日志

本文件记录面向使用者的重要变更。细粒度提交历史见 git log。

## 未发布

### 与第三方插件的关系（跨插件兼容）

本插件与 **`dsh-rewind-plugin`**（第三方，提供消息行上的 `↶`「回退到此消息」按钮）
共享同一个宿主出口：官方 `user` 条目声明的 `conversation.chat.user-actions` 子槽。
两者是否互相遮挡只取决于**装饰方式**，所以这里把口径写死：

- **不抢渲染位**：`bubbleMarker` 的标记只**包住**官方 priority-0 条目（`entry-overlay.ts`），
  官方行仍是唯一渲染者，`user-actions` 出口原样存在 —— rewind 的 `↶` 不会静默消失。
  这条由 `tests/host-slot-guard.test.ts` 静态扫描守着（负 priority 的影子注册、裸写
  `entry.component =` 都会判红）。
- **叠加而非覆盖**：两插件都包同一条目时，后包那层包住前一层；本插件被外层包住时
  置 `inactive` 直通，卸载只还原自己那层，不打回外层引用的原始组件。
- **真机互操作门禁**：`npm run verify:interop` 会真的装上
  `dsh-rewind-plugin@0.30.0-alpha.4`，断言普通消息行与 `/later` 标记行上
  `复制` 与 `↶` 同时存在（`normalRewind` / `laterRewind`）。当前 0.4.0-rc.2 上 12 项全过。

**本版没有为兼容 rewind 改动任何代码**——上面那三条是 1.23.0（issue #19）留下的机制，
本版只是继续沿用并复核。本版唯一碰消息行的改动是下方「`bubbleMarker: hover` 点开气泡后
时钟不再消失」，它是 `openOnClick` 固定气泡与 hover 档可见性规则相撞造成的**自身缺陷**，
与 rewind 无关；但它同属那一行的装饰层，改动后已重跑 `verify:interop` 复核互操作仍全过。

**如果你看到 `↶` 不见了**：先确认 `dsh-rewind-plugin` 是否装了（本插件不会、也无法
替它提供回退按钮）。

### Relationship with third-party plugins (cross-plugin compatibility)

This plugin shares one Host outlet with **`dsh-rewind-plugin`** (third-party; it puts the
`↶` "revert to this message" button on message rows): the `conversation.chat.user-actions`
child slot declared by the official `user` entry. Whether the two hide each other depends
only on **how each decorates**, so the rules are fixed here:

- **No shadowing.** The `bubbleMarker` decoration only wraps the official priority-0 entry
  (`entry-overlay.ts`); the official row stays the sole renderer, so the `user-actions`
  outlet survives and rewind's `↶` never silently disappears. `tests/host-slot-guard.test.ts`
  scans for negative-priority shadow registrations and bare `entry.component =` writes.
- **Stacking, not overwriting.** When both wrap the same entry, the later layer wraps the
  earlier one; when an outer layer wraps this plugin, it goes `inactive` and passes through,
  and unmounting restores only its own layer.
- **Real-GUI interop gate.** `npm run verify:interop` installs
  `dsh-rewind-plugin@0.30.0-alpha.4` for real and asserts that `copy` and `↶` coexist on both
  a normal message row and a `/later` marked row (`normalRewind` / `laterRewind`). All 12
  checks pass on 0.4.0-rc.2.

**This release changes no code for rewind compatibility** — those three mechanisms date from
1.23.0 (issue #19); this release keeps and re-verifies them. The only message-row change
here is the `bubbleMarker: hover` clock fix below, which is a defect of its own (the pinned
`openOnClick` bubble colliding with the hover-tier visibility rule), unrelated to rewind —
though it touches the same decoration layer, so `verify:interop` was re-run afterwards and
still passes.

**If `↶` is missing**: first check whether `dsh-rewind-plugin` is installed. This plugin
neither provides nor can substitute that button.


- **fix** **`bubbleMarker: hover` 档下，点开气泡后时钟图标不再消失**。官方 `Tooltip` 的 `openOnClick` 会把气泡固定住，而气泡是 portal 到 `body` 的独立节点——固定之后鼠标移开，行的 `:hover` / `:focus-within` 都不再成立，时钟按 hover 档的规则淡出到 `opacity: 0`，于是只剩一个孤零零的气泡（实测 `markOpacity: "0"` + `tipVisible: true`）。现在给时钟加 `tabIndex={-1}`：点它时拿到焦点、行的 `:focus-within` 成立，时钟保持可见；点到别处时官方 `useDismissOnOutsidePointer` 关气泡、焦点同时移走，两者同步收场。既然可变焦，补上契约 §4 的焦点环（`outline-offset: 1px`）。

### English

- **fix** **With `bubbleMarker: hover`, the clock no longer disappears once the bubble is pinned.** The official `Tooltip`'s `openOnClick` pins the bubble, which is portaled to `body`; once the pointer leaves, neither `:hover` nor `:focus-within` holds on the row, so the hover-tier rule faded the clock to `opacity: 0` and left a bare bubble (measured `markOpacity: "0"` with `tipVisible: true`). The clock now carries `tabIndex={-1}`: clicking it takes focus, `:focus-within` holds, and the clock stays visible; an outside pointerdown dismisses the bubble and moves focus in the same stroke. Being focusable, it also gets the §4 focus ring (`outline-offset: 1px`).


- **fix** **到点提醒行改成官方 `TurnTriggerNodeView` 的折叠结构，长提醒不再在行内铺开**（承接 #20 / #244 的对齐走查）。旧版是 `<div>` + `align-items: center` + 无限换行的正文：长提醒会在行里**铺满多行**，把时钟图标挤到第二行开头、行高撑到 83px —— 而官方永远不会出现这种形态，因为它的标题恒为单行、全文只进折叠体。现在同官方结构：`<section>` 卡片壳 + `<button aria-expanded>` 单行头（图标 + 标题 + 右侧时刻 + 箭头）+ 展开体（左内距 40px、`max-height: 240px` 可滚）。实测同一场景行高 83 → 45、文本高 57 → 19（单行），`aria-expanded` 与展开体均正常。正文不再靠悬浮提示兜底，而是点开即可读全文。

### English

- **fix** **The reminder row now uses the official `TurnTriggerNodeView` disclosure structure, so long reminders no longer sprawl inside the row** (continuing the #20 / #244 alignment walk). The old version was a `<div>` with `align-items: center` and unbounded wrapping: a long reminder wrapped across several lines, pushing the clock icon to the start of the second line and growing the row to 83px — a shape the official view never produces, because its title is always one line and the full text lives in the disclosure body. It now matches: a `<section>` shell plus a `<button aria-expanded>` header (icon, single-line title, right-aligned clock, chevron) and a body with 40px leading inset and a scrollable `max-height: 240px`. Measured on the same input: row height 83 → 45, text height 57 → 19 (one line), with `aria-expanded` and the body behaving correctly.


- **fix** **标记气泡换成官方 `Tooltip`，自绘那套整条删掉**（承接 #20 走查的裁决）。原来 `.ss-later-mark` 用 `::after` / `::before` 手绘气泡 + 菱形箭尾，被关在消息行的层叠上下文里（`z-index: 3`）、`nowrap` 且无 `max-width`，长文案会跑出可视区。现在改用官方 `Tooltip`（`side='right'` 即原位、`portal`、`openOnClick` 让触屏也能点开、`maxWidth: 320` 会换行）。代价是丢箭头与自研投影，`docs/ui/37` §6 那条登记随之作废、§3.1 / §8 的清单同步收口。

- **fix** **设置页 7 个枚举下拉的描边、滚动条与放置对齐官方 `Menu`**（裁决为「只对齐材质与放置」：保留自己的 `listbox` 语义与 5 处示意图预览）。① 补 `--dsw-elevation-stroke-color: border-l1`（不补就继承 `:root` 的 `l4`，描边比 app 里任何菜单都浅）；② 滚动条按官方口径重绑 l2；③ `max-height: 240px` + `overflow-y` —— 原来完全没有，行数多或视口窄时整卡溢出视口。放置这一面是实打实修缺陷：卡片被包在 `overflow: auto` 的 `.options` 与 `overflow: hidden` 的 `.panel` 两层里，小视口下最后一个下拉**实测 62px 被裁掉**；现在菜单 portal 到 `body`、用 `fixed` 坐标跟触发器，放不下时自动翻到上方 —— 修后同样场景裁剪 0px、菜单完整落在视口内。**底色没有跟随官方的半透明材质**：官方菜单浮在被压暗的面上，半透明只是透出那层暗底；本卡紧贴表单字段、底下是密集正文，半透明底会把下一行文字透上来叠字（截图可见「未确认时」压在选项上），且 `backdrop-filter` 在 headless 渲染管线里直接跳过、`@supports` 判为真也救不回来。

- **test** **`SCHEDULE_TITLE_MAX` 加防漂移看守**。该常量必须自持（0.1.2 / 0.1.5 两代没有上游 `MAX_TITLE_LENGTH` 导出，直接 import 会让插件在那一代加载失败），自持的风险是悄悄跟上游分家；新增 `tests/schedule-title-max-drift.test.ts` 两头钉住：本地值是 120，且已装上游若导出该常量则必须同值。顺带核实两件「待办」：本插件只产生 `after`/`at`/`every` 三种记录、从不产生 daily/weekly/cron，所以「历法解析改用上游」无对象；`every` 的推算本来就走上游 `resolveEveryOccurrence`；`MIN_EVERY_INTERVAL_SECONDS` 是**有意不跟随**上游的（上游自己从 300 漂到 60，本仓取严一侧并有三条理由记录在案）。

### English

- **fix** **The message marker's bubble is now the official `Tooltip`.** The hand-drawn `::after`/`::before` bubble was confined to the message row's stacking context (`z-index: 3`), `nowrap`, and had no width cap, so long labels could run past the viewport. The official tooltip brings a body portal, viewport fitting and wrapping (`maxWidth: 320`), plus `openOnClick` so touch users can open it. The arrow and the self-authored shadow are gone with it, so the §6 exemption for that shadow is retired.

- **fix** **The settings dropdown now matches the official `Menu` border, scrollbar and placement** (scope: material and placement only — the `listbox` semantics and five preview illustrations stay). Missing `--dsw-elevation-stroke-color` made its border lighter than every menu in the app; scrollbar thumbs rebind to the elevated l2 pair; `max-height`/`overflow-y` were absent entirely. The background deliberately stays opaque: the official translucency only filters a dimmed surface, whereas this card sits against dense form text — a translucent fill let the next line bleed through (visible in the captured screenshot), and headless render pipelines skip `backdrop-filter` outright, which `@supports` cannot detect. Placement was a real defect: the card sits inside an `overflow: auto` container and an `overflow: hidden` panel, and the last dropdown lost **62px** to that clipping at a small viewport. It now portals to `body`, tracks the trigger with `fixed` coordinates and flips above when the space below is short — same scenario, 0px clipped.

- **test** **Drift guard for `SCHEDULE_TITLE_MAX`**, which has to stay local (0.1.2 / 0.1.5 have no upstream `MAX_TITLE_LENGTH`), so a drift test pins both the local value and the upstream one when the installed generation exports it. Also verified two long-standing follow-ups: this plugin never produces daily/weekly/cron records, so reusing upstream calendar resolvers has no subject, and `every` occurrences already go through upstream `resolveEveryOccurrence`; `MIN_EVERY_INTERVAL_SECONDS` is deliberately *not* followed (upstream drifted 300 → 60; we keep the strict side with three reasons on record).


- **chore** **登记 `0.4.0-rc.2` / `0.4.1-alpha.1` 内核代次，dev 基线移到 `0.4.1-alpha.1`**。npm 通道已前进到 `latest`/`next` = `0.4.0-rc.2`、`alpha` = `0.4.1-alpha.1`（2026-12-29 发布）。rc.1 → rc.2 逐包对照：392 包里 376 包相同或只差版本号，16 包有实质变化且都不在插件导入面上 —— 升级指南唯一一条是「新文本文件默认 0644」，chat 只改 turn-tail 分支与注释，conversation/layout/sidebar 是 `--dsh-frame-leading-clearance` 的壳层 CSS，其余为 web-frontend 重建与 Windows DLL；插件导入的 12 包零差异。0.4.1-alpha.1 换线同样无断口：`dsh-agent` 新增 inbox 类型、`cordis` 4.3.0 → 4.3.1-alpha.1、primitives 新增 `DisclosureAccessory`、schedule 移除 cleanup-failure 类型，插件均未引用。两代四面 **绿 2 / 红 0 / 未判定 0**、`verify:ui` 通过 2 / 不通过 0、`verify:interop` 全过；11 枚 kernel-scoped devDependencies 升到 `0.4.1-alpha.1`，cordis / schemastery 钉到 `4.3.1-alpha.1` / `3.21.1-alpha.1`（0.4.1 线的 `dsh-schedule` 顶层 import `FiberError`，旧 cordis 喂不动；peer 声明面不动）；版本 1.23.0 → **1.24.0**（尚未发布），`VERIFIED_ON['1.24.0']` 覆盖 25 代，`engines.dsh` 与 8 枚 peer 各多一条 `>=0.4.1-alpha.1 <0.5.0-0`（0.4.1 是新 tuple，semver 不放行无同 tuple 比较子的预发布，这条是必要的而非冗余）。

### English

- **chore** **Registers kernel generations `0.4.0-rc.2` / `0.4.1-alpha.1` and moves the dev baseline to `0.4.1-alpha.1`.** The rc.1 → rc.2 diff touches 16 of 392 packages, none on the plugin's import surface (the only upgrade-guide item is 0644 for new text files; chat's turn-tail internals; shell-layer CSS); the 0.4.1-alpha.1 line switch is likewise gap-free (additive inbox types, cordis 4.3.1-alpha.1, a new Disclosure accessory, removed cleanup-failure types — none referenced). Four faces green on both generations; UI matrix and interop pass. devDependencies move to `0.4.1-alpha.1` (cordis / schemastery pinned to the same kernel line), `VERIFIED_ON['1.24.0']` now covers 25 generations, and peers/engines each gain a `>=0.4.1-alpha.1 <0.5.0-0` clause (a new tuple needs its own comparator for prerelease admission).

- **fix** **控件与宿主对齐的第二批：hover 全部包进媒体查询、五处几何改抄官方、被覆盖徽标换官方 `Tag`**（承接 [issue #20](https://github.com/dsh-plugin-collection/dsh-later/issues/20) 的走查）。`#228` 当年只收了 dock 动作按钮一处，全仓 21 条 `:hover` 里还有 17 条裸写（官方是 351 : 311），触屏点完底色会残留；现在除消息行标记的 tooltip 两个伪元素（触屏靠点按展开，包起来就永远打不开）外全部进 `@media (hover: hover)`，并加了全仓看守 `tests/hover-media-coverage.test.ts`（含豁免表的反向过期检查）。几何五处：`.ss-confirm` 圆角改走 `radius-md` 并去掉字重（与同插件 `.ss-card-save` 统一）、`.ss-quick-chip` 按官方 `Button .sm + .outline` 改 28px / `radius-sm` / 0.5px 透明边框 + inset 描边、`.ss-task-del` 999px → 6px、`.ss-help-btn` 焦点环偏移 `-1px` → `1px`、`.ss-input` 36px → 34px；另删掉 `.ss-hover-status-dot` 那圈官方自 0.1.7-rc.1 就不存在的光晕、`.ss-sched-btn` 静止色回 `label-tertiary` 且悬停升档。设置卡的「被覆盖」徽标在 `Tag` 可用的代次改渲染官方 `Tag tone="neutral"`（与自绘规则逐字同值），0.1.2-rc.1 上回落自绘。

- **docs** **官方风格契约收口**：`docs/ui/37` 的 radius 计数 16 → 18、胶囊清单 13 → 12 块（并写明少掉的两条是对齐官方所致）、§7 验收表补「hover 包媒体查询」一行；§6 里快捷芯片那条的**对照物改判** —— 早先拿 `Pill`（24px 胶囊）比，实际该跟 `Button.sm + .outline` 比，真实差距只有 2px 高与描边粗细，两条都已对齐，保留自绘的只剩选中态语义；新增一条登记说明 Beta 徽标为什么不换 `Tag`（`Tag` 不转发 `aria-*`，而它的 `aria-label` 是解释性的）；§8 删掉「开关两态未修」那句过期记录（#241 / #244 已收口）。

### English

- **fix** **Second alignment batch: every `:hover` now sits inside `@media (hover: hover)`, five geometry fixes copy the official values, and the overridden badge renders the official `Tag`.** `#228` had only fixed the dock action button; 17 of the repo's 21 `:hover` rules were still bare (the host's own ratio is 351 : 311), so a tap on touch left the highlight stuck. All are wrapped now except the two tooltip pseudo-elements on the message marker, which need bare `:hover` to be reachable at all on touch. A repo-wide guard (`tests/hover-media-coverage.test.ts`) keeps it that way, including a reverse check for stale exemptions. Geometry: `.ss-confirm` moves to `radius-md` and drops its font weight (matching `.ss-card-save`), `.ss-quick-chip` follows `Button .sm + .outline` (28px, `radius-sm`, 0.5px transparent border + inset stroke), `.ss-task-del` 999px → 6px, `.ss-help-btn` focus offset `-1px` → `1px`, `.ss-input` 36px → 34px; the halo the host dropped in 0.1.7-rc.1 is gone from `.ss-hover-status-dot`, and `.ss-sched-btn` rests at `label-tertiary` again with an ink lift on hover. The settings card's overridden badge renders `Tag tone="neutral"` where `Tag` exists and falls back to the hand-rolled rule on 0.1.2-rc.1.

- **docs** **Style-contract clean-up**: radius count 16 → 18, capsule list 13 → 12 blocks (with the reason), a new acceptance row for hover coverage; the quick-chip row's **reference was wrong** — it compared against `Pill` (24px capsule) instead of `Button.sm + .outline`, and both real deltas are now aligned, leaving only the selected-state semantics as a deliberate deviation; a new row explains why the Beta badge keeps its own rule (`Tag` does not forward `aria-*`); §8's stale "switch still unaligned" sentence is removed.


- **fix** **到点提醒行与官方 `TurnTriggerNodeView` 对齐，并给长提醒补回全文出口**（[issue #20](https://github.com/dsh-plugin-collection/dsh-later/issues/20)）。旧写法只抄对了卡片壳（边框 / 圆角 / 背景令牌），另外四处各写各的：常态色被写成官方的悬停档、图标与正文不同色、完全没有悬停反馈、时刻混在正文里跟正文字号走、行高硬编 22px（用户调大字号会挤行）。现在常态色回 `label-tertiary`、图标 `inherit`、悬停底色与升档补齐（包在 `@media (hover: hover)` 里，带 100ms 过渡与 `prefers-reduced-motion` 兜底）、时刻右对齐并降到 `--dsw-font-xxs-12`、行高交回继承。另外 `summary` 被截到 120 字符而提醒正文上限 1000，现在原文经 `laterReminder.prompt` 挂到该行的悬浮提示上。

### English

- **fix** **The reminder row now matches the official `TurnTriggerNodeView`, and long reminders get their full text back** ([#20](https://github.com/dsh-plugin-collection/dsh-later/issues/20)). Only the card shell was aligned before; the color tier, the icon color, the hover feedback, the clock placement and the hard-coded line height all diverged. Resting color is back to `label-tertiary`, the icon inherits, hover gets its background and tier (inside `@media (hover: hover)`, with a 100ms transition and a reduced-motion guard), the clock moves to the right edge at `--dsw-font-xxs-12`, and line height is inherited again. The reminder prompt (up to 1000 chars, while `summary` is clipped to 120) now rides on the row as a tooltip via `laterReminder.prompt`.

## 1.23.0 — 2026-12-28

- **chore** **登记 `0.4.0-alpha.3` / `0.4.0-rc.1` 内核代次（当前 `alpha` 与 `latest`/`next` 通道），并把 GitHub `main` 的 PR #18 与 issue #19 修复合流到同一条 main**。两代逐包源码对照关键面未变（抽样 28 个包；`alpha.3 → rc.1` 源码零差异，仅 cordis/schemastery 依赖范围升级；chat 侧仅移除本插件未使用的 `batchStart`）。四面 `mount,function,type,gate` **绿 2 / 红 0 / 未判定 0**、`verify:ui` 两代全过、`verify:interop`（+ `dsh-rewind-plugin@0.30.0-alpha.4`）两代全过；`devDependencies` 11 枚 kernel-scoped 包升到 `0.4.0-rc.1`，`VERIFIED_ON['1.23.0']` 覆盖 23 代（1.23.0 尚未发布）。

- **fix** **长轮次等待期间的到期提醒不再标红为错误，dispatch 写盘失败会自动补写**：到期提醒通过 `followup` + 等待会话空闲投递；会话处于常驻长轮次（turn 保持打开）时，提醒会正常停留在「到点待发送」。旧样式把这种 overdue 状态标成 error 红色且 tooltip 写「已到期」，把正常等待误报成故障；现改为中性 secondary 色，文案改为「待发送 · 等待当前长轮次或会话空闲」，分组状态徽标的 overdue 档也从 error 降为 info。另修复：消息已 `followup` 成功但 `schedule/change {operation:'dispatch'}` 写盘失败时，记录会留在 active 状态并在下次 drive 重复投递；现在会登记待补写 dispatch，约 1 秒后重试补写并刷新到期索引，期间跳过该记录不再重复投递（周期提醒补写保留 `acceptedAt`，手动插话路径同样覆盖并排 1 秒重试）。新增 `tests/overdue-neutral.test.ts` 与 runtime 回归用例。

- **fix** **开启「定时消息标记」后，dsh-rewind 的 ↶ 等行内按钮不再消失**（[issue #19](https://github.com/dsh-plugin-collection/dsh-later/issues/19) 问题一）。旧实现在 `conversation.chat.node` 上以 priority `-10` 注册自己的 `user` / `steering` 行，把官方 priority `0` 的 `UserMessageNodeView` 整行挤掉；官方行里声明的 `conversation.chat.user-actions` 随之失去出口，注册在其中的按钮（dsh-rewind 的 ↶）静默消失。现在改为包住官方 priority-0 条目：官方行、官方操作区与 `user-actions` 子槽仍是唯一渲染者，本插件只在官方内容工厂的输出外叠标记（`left` / `hover` 在气泡左侧加钟，`meta` 在气泡上方加一行），没有 `source.later` 的消息一个 DOM 都不动；`bubbleMarker: off` 时整层包装还原。

- **fix** **`/schedule` 到点提醒显示为「定时提醒 · HH:MM · 内容」，不再折叠成「自动化任务」**（[issue #19](https://github.com/dsh-plugin-collection/dsh-later/issues/19) 问题二）。DSH 把唤醒一轮的 context 消息渲染成 `turn-trigger` 节点，官方只看 `source.kind === 'schedule'` 就标成「自动化任务」并默认折叠，`summary`（`HH:MM · 内容`）在标题里看不到；dsh-later 的提醒到点也会开 Turn，于是落到同一行。现在提醒消息的 `source` 多挂一个 `laterReminder: { v: 1 }` 标记（改动通知不挂），客户端包住官方的 `turn-trigger` 与 `context` 条目：带标记的本插件提醒渲染成一行可读文字，其它唤醒来源（官方提醒、goal、webhook、subagent…）原样交回官方渲染。

### English

- **chore** **Registers kernel generations `0.4.0-alpha.3` / `0.4.0-rc.1` and merges the PR #18 / issue #19 fixes onto one main.** A 28-package source diff finds nothing on the plugin surface; mount / function / type / gate are green on both generations and `VERIFIED_ON['1.23.0']` now covers 23 generations.


- **fix** **Overdue reminders during a long-turn wait no longer render as errors, and a failed dispatch write is retried.** Overdue rows take a neutral waiting copy; a `dispatch` that fails after a successful followup/steer is remembered and reconciled on the next drive without re-delivering.

- **fix** **The scheduled-message marker no longer hides dsh-rewind's ↶ and other inline actions** ([issue #19](https://github.com/dsh-plugin-collection/dsh-later/issues/19)). It wraps the official priority-0 entries instead of shadowing them with a `-10` row, so the `user-actions` outlet survives.

- **fix** **`/schedule` reminders render as "Scheduled reminder · HH:MM · content", not a collapsed "Automation task"** ([issue #19](https://github.com/dsh-plugin-collection/dsh-later/issues/19)). A `laterReminder` marker lets the client wrap the official `turn-trigger` so only dsh-later rows change.

### 致谢

- **[@HeHeHe-Gu](https://github.com/HeHeHe-Gu)**：本版 #19 由其报出（定时消息标记覆盖整行使 ↶ 消失、`/schedule` 提醒折叠成「自动化任务」），两处修复落在本版。
- **[@Turroise](https://github.com/Turroise)**：长轮次等待中到期提醒的中性等待样式、失败 dispatch 的自动补写由其 PR #18 提出（`acceptedAt` 补写同支落地）；1.18.0 的 0.3.0 声明层适配亦先行提出。

## 1.22.0 — 2026-12-25

- **fix** **定时标记 tooltip 箭尾改 8px 菱形、沉进胶囊**（对应提交 [`cafd68e`](https://github.com/dsh-plugin-collection/dsh-later/commit/cafd68e)）。旧箭尾 6px 菱形对角线 8.5px，跨不过胶囊缘到图标之间 11px 的缝：+4px 时尾根埋进圆角、尖差 4.8px，+1px 时尾根反露 0.76px，两头不沾。改 8px 菱形 + `right:100%` 后尾根沉进胶囊缘 0.66px（融合无缝）、尖离图标描边 0.34px。

- **chore** **登记 `0.3.0-rc.5` 内核代次，确认代码零适配**。内核 `next` 通道已指向 `0.3.0-rc.5`（`latest` 仍是 `0.3.0-rc.4`，`alpha` 仍是 `0.4.0-alpha.1`）；对已装树逐包 diff：389 个包中 378 个有差异、其中 **368 个只差 `package.json` 的版本号**，8 枚 kernel-scoped 包、主包 `dsh` 与客户端内联面（primitives / theme / renderer / conversation / locale）零文件差异，其余差异只有内嵌版本串/构建串；有实质变更的只有 `dsh-tool-pwsh`（`description` 执行期可省、模型 schema 仍严格）、`dsh-client-ui-tool`（终端卡片识别 pwsh 转后台的 marker）与 `dsh-cua-windows` 原生二进制，都不在本插件面上（上游 `dsh-v0.3.0-rc.4...dsh-v0.3.0-rc.5` 共 7 个提交）。`0.3.0-rc.5` 入 `KERNEL_GENERATIONS`（继承末代 tuple 的 `ceiling` 声明，见下一条），`devDependencies` 11 枚 kernel-scoped 包升到 `0.3.0-rc.5`，`VERIFIED_ON['1.21.0']` 扩到 20 代；四面 **绿 1 / 红 0**、UI 真 GUI **通过 1 / 不通过 0**（badge=1、错误=0）、`npm test` 140 个文件 1301/1301、双 tsconfig 通过、发布面自检通过。顺带把 `next` 通道从空转救回来：此前 `latest` / `next` / `alpha` 三个 dist-tag 全塌在 `1.21.0`。详见 `docs/verification.md`。

- **chore** **末段上界 `<0.4.0-0` 抬到 `<0.5.0-0`，0.4 线进声明面**。semver 里 `0.4.0-alpha.1 > 0.4.0-0`，旧上界恰好把 0.4 线的第一个预发布关在门外——[issue #17](https://github.com/dsh-plugin-collection/dsh-later/issues/17) 的用户就是这样被整行 disable 的。改动只在声明面：台账末代 tuple（`0.3.0-rc.1` 至 `rc.5`）的 `ceiling` 改为 `0.5.0-0`，`engines.dsh` 与 8 枚 peer 同走 `segmentCeiling` 生效；`VERIFIED_ON` 与代次表不动，0.4 线**进了声明面、没进台账**。实测 `--versions 0.4.0-alpha.1 --steps mount,function,type,gate` **绿 1 / 红 0**：同源=same、投递 `spliced=1 dispatch=Y`、已关闭会话 `spliced=2 dispatch=Y`、子会话不该投=Y、`at` 形状 5/5、type 换线 19 处两个 tsconfig 通过、gate 本代与最新都 pass。护栏同步翻面：`0.4.0-0` / `0.4.0-alpha.1` / `0.4.0-rc.1` / `0.4.0` / `0.4.1` 从「拦」改为「放行」，`0.5.0-*` 接棒成为新的拦截线；`peer-range-fold` 的探针集补上两侧边界。`npm test` 140 个文件 1301/1301、双 tsconfig 通过。注意**已发布的 1.21.0 仍带 `<0.4.0-0`**，在 0.4 上照旧被拒——这一格要等下一次发版。详见 `docs/verification.md`。

- **chore** **ui-matrix 给账号面板的已知 `console.error` 开白名单**（对应提交 [`ea1cbf8`](https://github.com/dsh-plugin-collection/dsh-later/commit/ea1cbf8)）。0.4.0-alpha.1 上 `verify:ui` 判过一次红：结构判据全过（按钮 / dock / 面板 / badge 全在），只挂在账号面板一条 `[deepseek-account] account read failed`。同机重跑 rc.5 对照错误=0，账号服务本体两代逐字节相同 ⇒ 是内核侧账号面板的变化，不是本插件面，进白名单。

- **chore** **登记 `0.4.0-alpha.1` 内核代次——换线，但插件用到的面没被改到**。npm `alpha` 通道指向它（`latest` 仍是 `0.3.0-rc.4`，`next` 是 `0.3.0-rc.5`）。这一代与 rc.4 → rc.5 那种补丁线不同：381 个共有包里 **326 个有实质文件差异**，包集合也掉了 8 个、进了 6 个；但 8 枚 kernel-scoped 包里 7 枚的顶层符号集完全相同，唯一变的 `dsh-agent` 只是把 `CreateAgentFromDataOptions` 改名成 `AgentStartOptions`，本插件一个都没引用。掉的与进的包都不在插件面上。四面 **绿 1 / 红 0**、UI 真 GUI **通过 1 / 不通过 0**（badge=1、错误=0）、`npm test` 140 个文件 1302/1302。`engines.dsh` 与 8 枚 peer 各多一条 `>=0.4.0-alpha.1 <0.5.0-0`，`devDependencies` 升到 `0.4.0-alpha.1`，`VERIFIED_ON` 新开 `1.22.0` 一行覆盖 21 代。**三条通道现在都能定版**（`alpha` 不再「未判定」）。顺带修了 `foldSegmentClauses`：它原先只比上界，会把 `>=0.4.0-alpha.1 <0.5.0-0` 折进 `>=0.3.0-rc.1 <0.5.0-0`，而 semver 默认不放行 tuple 与任何比较子都不同的预发布——折掉就丢了 `0.4.0-rc.1` 的可安装面，逐点等价判据当场抓到。详见 `docs/verification.md`。

### English

- **fix** **The schedule-marker tooltip arrow is now an 8px diamond sunk into the capsule** ([`cafd68e`](https://github.com/dsh-plugin-collection/dsh-later/commit/cafd68e)). At 8px with `right:100%` the tail sinks 0.66px into the capsule and the tip sits 0.34px off the icon stroke.

- **chore** **Registers kernel generation `0.3.0-rc.5` and confirms zero code adaptation.** `next` points at it (`latest` is still rc.4); of 389 installed packages, 378 are byte-identical on this plugin's surface.

- **chore** **Tail ceiling widens from `<0.4.0-0` to `<0.5.0-0`, admitting the 0.4 line.** In semver `0.4.0-alpha.1 > 0.4.0-0`, so the old ceiling excluded the first 0.4 prerelease; the 0.4 line now enters the declaration surface.

- **chore** **The UI matrix whitelists the account panel's known `console.error`** ([`ea1cbf8`](https://github.com/dsh-plugin-collection/dsh-later/commit/ea1cbf8)). Every structural check passed on 0.4.0-alpha.1; the single error is the host's account panel, and an rc.5 control shows zero.

- **chore** **Registers kernel generation `0.4.0-alpha.1`** — a new line, though nothing on this plugin's surface changed: 326 of 381 shared packages are byte-identical.
## 1.21.0 — 2026-12-23

- **feat** **繁体中文时间写法与时段词被认出来了**（[issue #16](https://github.com/dsh-plugin-collection/dsh-later/issues/16)）。`明天10點`、`後天9點`、`30分鐘後`、`兩小時後`、`一個鐘頭後`、`十點半` 与简体同解；`早上/上午/下午/晚上` 时段词新增支持（`明天下午3点` → 15:00），与 24 小时制冲突的 `下午15点` 报「数值无效」而不猜。根因是字形变体被复制进正则：匹配层重写为「词典（变体 = 同词条的拼法）→ 最长匹配扫描 → 语言无关语法」（`src/time-matcher.ts` + `src/time-words.ts` 重构），正文改从**原文**切（归一化只作用于匹配视图），`落後檢查` / `鐘聲響起` / 全角字母原样保留；`parseScheduleSpec` 走同一条路。既有 1276 条用例零回归，新增 10 条钉住 issue 里的每一行输入。

- **feat** **借原生 Schedule 的两条投递政策：归档中的会话不再被冷唤醒，已删会话的 sidecar 顺手批删**。原生 Schedule（0.3.x）成熟后做了一次「自建件 vs 原生能力面」的逐项对照，先落地的是两处政策借用（借口径、不借实现，论证见 `docs/design-decisions.md` §14）：① **归档闸**——扫描器按原生 `archiveAdmission()` / 归档拒投的口径，不再冷唤醒归档中的会话；到期条目记 `undelivered(archived)`（留痕、不丢、250ms 宽限后重试），解档后自动补投，无需任何用户动作；到期条目**不**让路（原生口径：归档连 run 都拒），这点与静默期相反。② **目标消失批删**——唤醒前先问 `sessionPersistence.stat`（header-only、不激活，原生校验会话目标的同一手），查无此会话就清掉它的 sidecar（新增 `discardSidecar()`，与 #207 的空文件自删同口径），一并修掉「已删会话每轮扫描都走一遍叫不醒、烧完退避梯子再刷一条假的『停止自动唤醒』告警」的老毛病；design-decisions §1c 代价 1（sidecar 残留）就此关闭。两道闸都带退化面：`workspaceRegistry` / `sessionPersistence` 服务缺席（老代次）时恒放行，行为退回借用之前；`canWakeColdSession` 同步收下归档闸（第四条拒绝理由）。新增 `tests/archive-gate-cleanup.test.ts` 6 例；全量 1294 绿。

- **feat** **dock / 面板的改动现在会告诉模型**：新建、改内容、暂停、恢复、删除提醒时向会话注入一条 `[SCHEDULE CHANGE]` 通知（`change:` 五动词 + `schedule_id_json` / `schedule_prompt_json` / `scheduled_at_json`），借原生 Schedule 的 change notice 口径、方向相反——收件人是本会话的模型而非改动者之外的会话。投递走 `agent.inject`（排给下一 pre-step、不唤醒 driver），老代次无 `inject` 退 `followup`；idle 时补一次 flush 落盘；模型工具通道不发（改动者自己就是模型）。实现见 `src/change-notice.ts` 与 `tests/change-notice.test.ts`（7 例），论证见 `docs/design-decisions.md` §14c。

- **fix** **dock 进度条外边距 `-2/0/+2`**：条上提 2px 吃进文本↔条的 gap（4→2）、条下补 2px（4→6）；行高 36 与官方轨道 8 都不动，是 #270「只增加下边距」约束下的定稿形态（`docs/ui/42` 的 F 档；上两版 A–E 的对照仍在该页）。

- **fix** **`30分鐘後` 一类输入的正文不再被污染**。旧文法 `分钟?` 让 `分` 单独成单位，`鐘後` 掉进提醒内容；最长匹配下 `分鐘` 是一个完整词条，单位表从词典派生（`tests/unit-table-sources.test.ts` 的单一事实来源不变）。

- **chore** **登记 `0.3.0-rc.4` 内核代次，确认代码零适配**。内核 `latest` 与 `next` 双通道都已指向 `0.3.0-rc.4`；对已装树逐包 diff：8 枚 kernel-scoped 包、主包 `dsh` 与客户端内联面（primitives / theme / settings / renderer / conversation / locale）除 `package.json` 版本号外零文件差异，其余差异只有内嵌版本串/构建串；有实质变更的只有 `dsh-tool-bash` / `dsh-client-ui-tool`（bash 工具描述运行时可选化，回移 #10715）与 `dsh-cua-windows` 原生二进制，都不在本插件面上（上游 `dsh-v0.3.0-rc.3...dsh-v0.3.0-rc.4` 仅 4 个提交）。`0.3.0-rc.4` 入 `KERNEL_GENERATIONS`（继承末代 tuple 的 `ceiling: '0.4.0-0'`），`devDependencies` 11 枚 kernel-scoped 包升到 `0.3.0-rc.4`，`VERIFIED_ON['1.20.0']` 扩到 19 代；四面 **绿 1 / 红 0**、UI 真 GUI **通过 1 / 不通过 0**（badge=1、错误=0）、`npm test` 137 个文件 1276/1276、双 tsconfig 通过。README 支持矩阵同步为 19 代、`0.3.0-rc.4`。详见 `docs/verification.md`。

### English

- **feat** **Traditional Chinese time forms and period-of-day words** ([#16](https://github.com/dsh-plugin-collection/dsh-later/issues/16)). `明天10點`, `30分鐘後`, `兩小時後` now parse like their simplified counterparts; `早上/上午/下午/晚上` are new (`明天下午3点` → 15:00). The matching layer is rewritten as lexicon → longest-match scan → language-agnostic grammar.

- **feat** **Two delivery policies borrowed from native Schedule.** Archived sessions are no longer cold-woken — due entries record `undelivered(archived)` and resume once unarchived — and a deleted session's sidecar is pruned before waking. Both degrade to pass-through on older kernels.

- **feat** **Dock and panel edits now tell the model.** Creating, re-wording, pausing, resuming or deleting a reminder injects one `[SCHEDULE CHANGE]` notice, delivered via `agent.inject`; kernels without `inject` fall back to `followup`.

- **fix** **Dock progress-bar margins are `-2/0/+2`.** The bar moves up 2px to absorb the text↔bar gap (4→2) and gains 2px below (4→6); the 36px row height and the official 8px track are untouched.

- **fix** **`30分鐘後` no longer pollutes the reminder text.** The old grammar let `分` stand as a unit on its own, dropping `鐘後` into the content; under longest-match `分鐘` is one entry.

- **chore** **Registers kernel generation `0.3.0-rc.4` and confirms zero code adaptation.** Both `latest` and `next` point at `0.3.0-rc.4`; per-package diffs show the kernel-scoped packages and the client-inline surface byte-identical apart from version strings.

## 1.20.0 — 2026-12-17

- **chore** **登记 `0.3.0-rc.2` / `0.3.0-rc.3` 两个内核代次，确认代码零适配**。内核 `latest` 与 `next` 双通道都已指向 `0.3.0-rc.3`；对已装树逐包 diff 取证：rc.1 → rc.2 只有注释与 doc-note 路径迁移，rc.2 → rc.3 在 8 枚 kernel-scoped 包、主包 `lib/` 与客户端内联面（primitives / theme / settings / renderer / conversation / locale）上零差异——有实质变更的 cua / user-questions / working-directory / tool-registry-native 等都不在本插件面上。两代入 `KERNEL_GENERATIONS` 台账（末代 tuple 逐代继承 `0.4.0-0` 上界），`devDependencies` 升到 `0.3.0-rc.3`，`VERIFIED_ON['1.19.0']` 扩到 18 代；四面全量 **绿 18 / 红 0**、UI 矩阵 **通过 2 / 不通过 0**（真 GUI 实例），README 支持矩阵同步为 18 代。详见 `docs/verification.md`。
- **feat** **设置卡的「外观」折叠段现在无论收起还是展开，都看得出来是一组包含多项的折叠段**。它原先只是一行弱化的标题 + 箭头，展开后 7 个字段也没有边界，与常开段区分不开；现在收进一层轻卡片容器（设置卡面 `settings-card-fill` / `settings-card-stroke`，老内核无 token 时退回 `bg-layer-2` / `border-l4`，圆角带兜底值），折叠头提到与常开段标题同级（13px/600、`label-primary`），右侧显示项数摘要（如「7 项」），展开后字段区顶部有一条 `border-l1` 细线分隔；折叠/展开交互、`aria-expanded` 与 `hidden` 语义不变。旧设计见 `docs/ui/38-settings-section-grouping.html`，已同步为新形态。
- **feat** **设置卡里的下拉全部换成同一套自绘列表，并为能直观区分的五档加上示意图预览**。原生 `<select>` 的 `<option>` 放不下 SVG，外观段里的进度条风格、定时消息标记、按钮位置、侧栏状态显示原先只能靠文字判断，现在与时钟图标风格一致改成 combobox/listbox：触发按钮和每个选项内联对应预览（官方/原效果进度条、气泡左上/上方/悬停标记、时钟按钮在输入框左/右、侧栏行带/不带状态徽标），上下/Home/End/Enter/Escape 与点外部关闭行为在所有下拉上一致；插话投递、未确认处理这两个纯行为枚举没有预览，也走同一套控件以统一外观与键盘交互。
- **feat** **侧栏时钟 badge 新增第三种「官方描边」风格（`official`），`auto` 在 DSH 0.3.0+ 上自动选中它**。几何对齐 DSH 0.3.0 官方 `clock-outline`（16×16、`r=6.5`、1px 非缩放描边、平头指针 `M8 4V8.5L11 10`），叠上同一圆上的进度弧，沿用定时紫 / warn / error 三态与呼吸/脉冲/静止动画；`classic` 经典点阵与 `modern` 现代 24 体系保持不变。设置 **设置 → 外观 → 时钟图标风格** 现在有 `auto` / `official` / `modern` / `classic` 四项，选项文案为「自动（推荐）/ 官方描边（DSH 0.3.0+）/ 现代描边（DSH 0.2.x）/ 经典点阵（DSH 0.1.x）」，每项内联对应图标；`auto` 优先读 DSH 启动清单 `__DSH_BOOT__.release.version`（0.3.0+ → official、0.2.x → modern、0.1.x → classic），读不到时退回原有的 `configForms` / `settingsScope` 服务探测。进度弧周长改为从弧自身的 `r` 计算，不再写死 modern 的 9.5。新增 `assets/icons/icon-presence-official-*.svg`，README 与 `docs/notes/icons.md` 同步三版对照；`docs/ui/41` 提案页更新为已落地说明。
- **feat** **dock 进度条默认对齐官方进度条，并在非暂停行加上官方流光**。轨道改为与宿主 `.timeline-progress` 同形（8px 高 / 8px 圆角 / `.5px` `border-l1` 描边 / 剩余段底色用 `bg-base`——即官方分段条 `pending` 的底色，深色下就是那条黑底，角形随宿主全局 superellipse），非暂停行（含 overdue）叠同款 `timeline-flow` 扫光（100deg · 3s 线性循环），暂停行静止、`prefers-reduced-motion` 下停止；填充色、10px 保底宽度与等分刻度不变；暂停行的剩余段借用官方分段进度条 `data-part=blocked` 的静态斜纹（`timeline.css:99`，135deg · 3px/6px，仅轨道、不滚动，classic 档仍保持「原条 + 静止」不叠纹理）。原胶囊外观保留为设置项 `progressBarStyle: classic`（官方同步为默认，未读到设置时也落官方），可在 **设置 → 外观 → 进度条风格** 切换，保存即生效，不需刷新。紧凑档在官方同步下按官方轨道画 8px。行高与行内图标同步对齐官方：两行内容下 `.ss-dock-row` 竖直内边距收到 `2px`、总高仍为 36px（官方 `.row` 同高），行首/折叠头时钟与行内动作图标统一 14px（官方 lead 与动作按钮同尺寸）。
- **fix** **DSH 0.3.0 上提醒 dock 与原生队列条之间的接缝恢复无缝**。0.3.0 起渲染器给输入框 dock 插槽的每个条目加了 `data-slot-item`（`display:contents`）包装层，旧的 `> .ss-dock-root` 直接子代选择器与 `previousElementSibling` 探测全部静默失效——原生队列条下沿与提醒 dock 顶边之间重新出现圆角和一条顶描边。现在位置由 `src/client/dock-stack.ts` 在包装层两侧找最近的**可见**条目后算出（跳过空包装层与 `[data-slot-error]` 崩溃空锚点），落到 `.ss-dock-attach-above` / `.ss-dock-has-below` 两个类上；三条接缝规则改为后代选择器，兼容 0.2.x 直接子元素与 0.3.0 包装层。已在 0.3.0-rc.2 隔离实例验证：上方是 attach 式 dock 时顶圆角 0、无顶描边，下方还有 dock 时让出贴 composer 的负边距；单条提醒与旧代观感不变。注意这与功能面无关：底部「插话发送全部排队消息」快捷键仍只作用于原生待发送队列，定时提醒每行仍用自己的插话按钮。

### English

- **chore** **Registers kernel generations `0.3.0-rc.2` / `0.3.0-rc.3` and confirms zero code adaptation.** The kernel's `latest` and `next` tracks both point at `0.3.0-rc.3`; per-package diffs show this plugin's surface unchanged.

- **feat** **The collapsible "Appearance" section now reads as a group of several items whether collapsed or expanded.** It moves into a light card container with an item-count summary, a divider above the fields, and a header at the same level as always-open sections.

- **feat** **Every dropdown in the settings card now uses the same custom listbox, and the five style-oriented ones get inline diagram previews.** Native `<select>` options cannot reliably render SVG, so previews live in the option rows.

- **feat** **A third "official stroke" clock style (`official`) joins the sidebar badge, and `auto` picks it on DSH 0.3.0+.** The geometry matches DSH 0.3.0's `clock-outline`.

- **feat** **Dock progress bars now match the official progress bar by default, with the official sheen on non-paused rows.** The track is the host's `.timeline-progress` shape (8px height, 8px radius); the old appearance is kept as a `classic` setting.

- **fix** **The seam between the reminder dock and the native queue bar is seamless again on DSH 0.3.0.** Since 0.3.0 the renderer wraps every list-slot entry in a `data-slot-item` container; the layout now accounts for that wrapper.

## 1.19.0 — 2026-12-15

- **feat** **dock 里每行进度条现在能逐行播报了**（对应提交 [`1ee2981`](https://github.com/dsh-plugin-collection/dsh-later/commit/1ee2981)）。`aria-label` 逐行唯一，未走完时永不报 100，`aria-valuetext` 带上行内那句人话。旧实现所有行共用同一个「定时提醒」，读屏器连读 N 遍同样的名字；而 `Math.round(0.995*100)` = 100，`ratio < 1` 却表示还在排队。此前 `role="progressbar"` 只有几何锁、没有播报侧判据。

- **chore** **顶段上界 `<0.3.1-0` 放宽到 `<0.4.0-0`，0.3.x 补丁线一次收掉**（对应提交 [`96baf87`](https://github.com/dsh-plugin-collection/dsh-later/commit/96baf87)）。1.18.0 的尾条款会把内核的 0.3.x 补丁线直接挡掉（门禁 reject ⇒ 插件整行消失）。改动只在声明面，台账末代加 `ceiling: '0.4.0-0'`、engines 与 8 枚 peer 同走 `segmentCeiling`；验证面不动，跨到 0.4.x 仍要登记加重发。

### English

- **Each progress bar row in the dock is announced separately now** ([`1ee2981`](https://github.com/dsh-plugin-collection/dsh-later/commit/1ee2981)). The label is unique per row, a row never reports 100 before it is done, and the spoken text carries the row's own countdown.

- **The tail ceiling moves from `<0.3.1-0` to `<0.4.0-0`, admitting the whole 0.3.x patch line at once** ([`96baf87`](https://github.com/dsh-plugin-collection/dsh-later/commit/96baf87)). The 1.18.0 clause would have blocked the kernel's first 0.3.x patch line outright (gate reject, plugin row disappears).

## 1.18.0 — 2026-12-14

- **feat** **跟上内核 0.3.0 线，换线不再让插件整块消失**（上界从 `<0.2.3-0` 放开到 `>=0.3.0-rc.1 <0.3.1-0`）**。**

  内核把只发了 4 个 alpha（11-22 → 12-05）的 `0.2.3` 线**整体跳过、直接改叫 `0.3.0`**：
  `alpha` = `0.3.0-alpha.1`（12-11）、`next` = `0.3.0-rc.1`（12-12），而 `latest`
  仍停在 `0.2.2-rc.5`（11-18 起冻结）。本仓 `engines.dsh` 的尾条款是
  `>=0.2.2-alpha.2 <0.2.3-0`，那个上界**同时挡住 0.2.3 与 0.3.0 两条线**。

  后果不是"少一个功能"而是**插件整块消失**：内核的 `evaluatePluginCompatibility`
  是硬 skip 而不是警告。实测在 `0.3.0-rc.1` 上插件行被直接 disable，内核日志原文
  `Plugin dsh-later@1.17.0 is incompatible with dsh 0.3.0-rc.1`——用户看到的是一夜之间
  定时按钮与 dock 都没了，而不是一条能读的报错。

  现在声明追加一条 `>=0.3.0-rc.1 <0.3.1-0`（`engines.dsh` 与 8 个 `dsh-*` peer 同步），
  代次台账登记 `0.3.0-rc.1`，共 **16 代**。本地 devDependencies 一并从 `0.2.2-rc.2`
  升到 `0.3.0-rc.1`：`lib/client.js` 里内联的是 dev 那一份 client 原语包，声明支持到
  末代而本仓还编译在旧代上，差异会以「本地绿、线上偏」的形式出现。

  **代码零适配**，逐项核过而不是"跑起来没报错"：

  | 核过什么 | 结论 |
  |---|---|
  | 主包 `dsh` 的依赖面 | 91 → 99 个包：新增 10 个、移除 2 个，12 个包名在 `src/` 里逐个 grep **均 0 命中** |
  | 删掉的 6 个子路径入口 | `dsh-session/fork`·`surface`、`dsh-llm`·`dsh-commands`·`dsh-jobs` 的 `brand`、`dsh-tools/presentation`：全仓零引用，且**主入口仍 re-export 同名符号**——删的是入口不是能力 |
  | `SessionOrigin` | **是放宽不是沿用**：`0.2.2-rc.5` 的会话头是 `origin?: 'subagent'`，本代是 `'subagent' \| 'side' \| 'rewind'`。本仓判据 `origin !== 'subagent' && depth === 0` 于是把 `side`（用户自己的旁挂会话）与 `rewind`（顶替源会话的回放子会话）都判 root ⇒ 收得到提醒，语义正确无需改 |
  | Session 形状 | 仍 `ownEvents()` + `inheritedEventCount`，`sessionApi` 不变 |

  实测（`--versions 0.3.0-rc.1 --steps mount,function,type,gate`）：放开上界**之前**是红，
  且红因只有一处（门禁 disable 插件行 ⇒ `/user-schedule-create` 不存在）；放开之后
  同源=same、投递 `spliced` dispatch=Y、已关闭会话同样、子会话(depth=1) 不该投=Y、
  `at` 形状 5/5、type 换线 19 处两个 tsconfig 通过、gate 本代与最新语义都 pass。
  全量 **16 代同轮重跑：绿 16 / 红 0 / 未判定 0**。UI 面
  `verify:ui -- --versions 0.3.0-rc.1`：按钮=Y、dock=1 行、面板=Y、badge=1、
  错误=0 警告=0（真 GUI 截图，来源 real-gui）。

  ⚠️ 有一处**不是回归**的计数差别，记下来免得下次被当成坏了：0.3.0 上到点投递会多出
  第二条 `agent/inbox/spliced`（`spliced=2`，其余 15 代都是 1）。第二条来自
  `dsh-agent-loop` 的 `returnClaims()`——**回合在开步之前就因错误结束**时，内核把已认领
  的那条消息退回 next-turn 队头，两条事件的荷载逐字相同、消息 `id` 也相同。0.2.2 线
  根本没有这个符号（整套 claim/queues 机制是 0.3.0 才有的）。回归脚本的探针会话没有
  provider/model、回合一律 error，所以它每代稳定出现；真实 GUI 里回合成开步，只有一条。

### 致谢

- **[@Turroise](https://github.com/Turroise)**：本版的 0.3.0 声明层适配由其先行提出，并核过四条上游破坏性变更，结论已并入台账。

### English

- **Support for the kernel's 0.3.0 line, so a renumbered line no longer drops the plugin entirely.** The ceiling moves off `<0.2.3-0` and gains `>=0.3.0-rc.1 <0.3.1-0`.



- **[@Turroise](https://github.com/Turroise)** proposed the 0.3.0 declaration-layer adaptation first, and checked four upstream breaking changes now folded into the ledger.

## 1.17.0 — 2026-12-11

- **feat** **设置项按用途分段，「外观」默认折叠。**

  原来 10 个字段挤在同一个「显示设置」段里：想调外观的人要滚过 3 个数字格，
  想调配额的人要跳过 6 行开关——两类人都要穿过不属于自己的字段。现在分成：

  | 段 | 字段 | 默认 |
  |---|---|---|
  | **外观** | 按钮显隐 / 按钮位置 / 分组徽标 / 时钟风格 / 气泡标记 / 侧栏状态 | **折叠** |
  | **容量限制** | 单会话上限 / 允许长文本 / 字符上限 | 常开 |
  | 时间设置 | 智能时段 5 个 HH:mm | 常开 |
  | 投递设置 / 高级语法 | 不变 | 常开 |

  只折叠外观，因为它是「调一次就不再管」的视觉偏好；容量与时段是用户会反复改的
  运维项，藏起来等于每次多点一下。折叠头形态照抄同仓 `dsh-suggest-ghost` 的
  `appearanceOpen`（13px/500、`label-tertiary`、chevron 默认 `.65` 不透明度、
  展开转 180°、负 8px margin 拉回左边界），不另造一套。

  顺带修了两处失效措辞：「显示定时按钮」的说明还写着「输入框**右侧**」，
  但上一版加了 `buttonPlacement` 之后这句话已不成立（可以挂左边）——中英日三处
  都改成「输入框工具行」。

- **feat** **设置页可以选定时按钮挂左侧还是右侧了。**

  时钟按钮一直挂在输入框工具行右端、模型选择器左边——那是宿主
  `conversation.input.right` 插槽的位置，不是 bug，但也没得选。现在设置卡的
  「显示设置」段多了一项「按钮位置」：

  | 档位 | 位置 | 对应插槽 |
  |---|---|---|
  | `right`（默认） | 右端，模型选择器之前 | `conversation.input.right` |
  | `left` | 左端，与加号、权限/模式芯片同组 | `conversation.input.left` |

  **默认仍是右侧**，与改动前完全一致——不替已有用户改界面。切换即时生效，
  不需要刷新页面。

  只做两档：宿主的 `conversation.input.activity` 是 single 槽、会被别的插件
  抢占，不适合常驻按钮。

  实现上必须**重新注册**插槽条目，不能靠 CSS 挪：两个插槽是宿主 `InputBar` 里
  两处 `renderSlot(...)` 的调用位置，落点就是各自的 DOM 父节点，`order` /
  `flex-direction` 只能排同组次序。所以切档走「先 dispose 旧条目、再注册新条目」
  ——顺序颠倒会让同一个 `id: 'later'` 在宿主 ledger 里出现两份，撤旧那步可能把
  刚挂的那份摘掉（表现为要拨两次开关才生效）。

  跨代次无降级：两个插槽在 15 个代次里都存在（逐代扫
  `dsh-client-ui-conversation` 的 `lib/client.js`，`input.left` / `.right` 各命中 2 次，
  `0.1.2-rc.1` 至 `0.2.3-alpha.3` 全部为真）。

- **fix** **dock 正文的悬停提示从原生 `title` 换成官方气泡，且只在被省略号裁掉时才弹。**

  鼠标停在待发送提醒那一行上，原先弹的是浏览器/系统原生的方块提示：颜色、圆角、字号、
  延迟都不归我们，也不跟主题走；而同一个 dock 里另外 7 处（动作区的编辑/恢复/暂停/删除/
  插话，编辑行的保存/取消）用的是官方 `Tooltip`。同一块浮层里两种气泡，观感明显不是一族。

  现在走官方判据 `Tooltip({ onlyWhenClipped })`——只有行真的被裁出省略号才弹，
  与官方给长文本配全文提示的做法同源（`ui-chat` 的 `StatsPills`、`ui-agent-team` 的
   `TeamBoard` 都这么用）。官方队列条的正文本来就没有 title，所以这一步也是朝宿主靠，
  不是背离它。

  气泡文案取**折叠空白后**的正文（与投影同一套 `facts`）：官方气泡样式是
  `white-space: pre-line`，直接给原文会让气泡里出现原文的换行。

  **跨代次代价**：`onlyWhenClipped` 是 0.2.2 代才有的 prop（逐代实测：≤ `0.2.1-rc.4`
  一律没有，`0.2.2-alpha.2` 起一律有）。更老的宿主会静默忽略这个键，那一档退化成
  「每行悬停都弹整段文本」——仍是官方气泡、500ms 延迟、portal 1100 层级，比原来的
  原生 title 好，但不是新版行为。

### English

- **Settings rows are grouped by purpose, and "Appearance" starts collapsed.** Ten fields used to sit in one "Display" section, so anyone tuning visuals had to scroll past three capacity fields and anyone tuning quotas had to skip six switches — both groups crossing fields that were not theirs. Only Appearance is collapsed, because it is a one-time visual preference; capacity and schedule windows are day-to-day operational settings and hiding them costs a click every time. The disclosure pattern is copied from `dsh-suggest-ghost`'s `appearanceOpen` rather than invented again.
- **The schedule button can now sit on either side of the input toolbar** (`buttonPlacement`: `right` by default, or `left`). Right is the host's `conversation.input.right` slot, left joins the plus button and the permission/mode chips in `conversation.input.left`. **The default stays on the right**, so no existing user's layout changes; switching applies immediately without a page reload. Only two positions are offered: `conversation.input.activity` is a single slot that other plugins compete for, so it is unsuitable for a persistent button. Switching re-registers the slot entry rather than moving it with CSS — the two slots are distinct `renderSlot(...)` calls in the host's `InputBar`, so they have different DOM parents. Both slots exist across all 15 generations (verified per generation).
- **Dock body hover hints now use the official Tooltip instead of the native `title`, and only show when the text is actually truncated.** The row used the browser's own box, whose delay and theme are not ours to control, while the other seven hover targets in the same dock already used the official `Tooltip`. It now goes through the official `onlyWhenClipped` prop, the same way the host gives long text a full-content hint. **Cross-generation cost**: `onlyWhenClipped` first appears in the 0.2.2 line (measured per generation: absent at or below `0.2.1-rc.*`, present from `0.2.2-alpha.2`). Older hosts silently ignore the key, so there every row pops the full text — still the official bubble, with its 500 ms delay and portal layering, but not the newer behaviour.

## 1.16.0 — 2026-12-09

- **fix** **提醒的外观细节按官方 token 补齐：开关、悬浮卡、胶囊圆角**（#238–#244）。

  这一批不是我们自己挑的配色，而是逐条对照官方 `Switch` / 胶囊 / 悬浮卡实现后的
  对齐。四处差异在浅色主题下最明显，深色主题下反而看不出来 —— 因为旧值恰好是
  深色主题的取值：

  1. **开关勾选态的轨道**（#244）：原先用的是 `state-business-primary`（品牌蓝），
     官方 `.switch[aria-checked='true']` 用的是 `brand-primary`（浅色近黑 / 深色近白）。
     这是黑白实心胶囊与蓝色胶囊的差别，不是配色微差。`disabled` 态的背景也对齐到 0.5。
  2. **开关滑块 thumb**（#241）：写死 `background: #fff`，而官方的 thumb 按勾选态取
     两个 token，深色主题下两个都不是白色。
  3. **悬浮卡状态行的 4 处硬编码色值**（#239）：宿主换主题时它们不会跟着变。3 处
     有官方等价 token 的已换掉。
  4. **胶囊规则缺 `corner-shape: round`**（#238）：宿主从 `0.1.2-rc.1` 起有一条全局
     `@supports (corner-shape: superellipse(1.5))` 规则，不补这一条，胶囊在支持该属性
     的宿主上圆角形状与宿主按钮不一致。

- **fix** **`npm run sync:tags` 其实一次都没跑过**（#234）。

  它打印空白、退出码 0，看着像「无事可做」。实际是入口守卫把 `main()` 静默跳过了
  —— 查 #234 时撞上，我一度以为 registry 不可达。现在入口判定走 `isScriptEntry`，
  脚本真的会执行。

- **fix** **一次「重试」变成三份提醒：投递确认把「已送达」判成了「可能丢了」。**

  在提醒的 dock 上点「插话发送」/「重试」，可能拿到「投递未确认，提醒已保留，可重试」，
  而那条提醒其实已经发出去了 —— 于是它又被重挂一份、到点再发一遍。点两次重试，同一条
  提醒最多发出三遍（本地会话日志里的真实现场：`session-28f09f0a-…`）。

  原因不是确认窗口太短，是**观察面选错了**。内核投递是两段式的：插件调用 `followup()`
  后，消息立刻写进会话日志的投递队列（`agent/inbox/spliced`，耐久），但**成为对话里的
  `user/message` 要等 driver 在下一个 step 边界自己把它 append 进 surface**。两段之间
  的间隔不归插件控制：现场那次，`turn/start` 之后宿主触发了自动上下文压缩，把 step 卡了
  约 64 秒。旧判据只认 `user/message`，2 秒内看不到就判「未确认」，`keep` 策略便按
  「可能丢了」补偿重挂 —— 而 65 秒后那条消息正确地落进了对话。

  现在确认判据读**队列命运**，三态都在会话日志里（不监听任何运行时事件）：
  - `delivered`：日志里已有这条消息的 surface 事件（旧判据原样保留）；
  - `queued`：仍耐久地停在队列里，**或**已被 driver 从 `next-turn` 取走（日志里是
    「spliced 插入 → spliced 移除且没有 `outcome`」这条签名）。按成功处理，**不重挂**；
  - `unconfirmed`：以上都没有（含 `outcome:'canceled'` 的显式丢弃）—— 只有这一档才
    报「可重试」并补偿重挂。

  `next-step` 的取走**不算** `queued`：那条路径的批次可能落进一个请求上下文已定的 step
  （`steer` 档的静默丢失），把它算成功等于让「丢了也报成功」回来。

  顺带：2 秒预算没有调大（现在只覆盖真正的失败收尾，`queued` 当场就返回），所以 agent
  正忙时插话不会再白等 2 秒；失败路径上补了一枪同步全量复核，把「落盘比轮询慢一拍」的
  边界竞态再关一层。
- **refactor** **四件架构债清理：两个最大文件按职责拆开、脆弱测试守卫改行为判据、补上「同进程多次 apply」防线**。
  用户侧行为零变化——126 个文件、1177 条断言全绿，导出面 8 个符号与 `lib/` 可达面逐项不变。

  这一轮处理的不是功能，而是**以后每改一次的成本**。三处热点文件的 90 天改动次数与行数对照：
  `ScheduleDock.tsx` 43 次 / 1550 行、`index.ts` 40 次 / 1440 行、`user-tools.ts` 38 次 / 1670 行
  —— 而 `schedule-parser.ts` 1242 行只改了 2 次。行数不是问题，**改得勤又长得大的文件**才是。

  1. **`src/user-tools.ts` 1670 → 874 行**，按职责拆成四个模块：错误面（`user-errors.ts`）、
     入参校验（`prompt-limits.ts`）、折叠层（`user-folds.ts`）、持久化与 wire 视图
     （`user-persistence.ts`）。`user-tools.ts` 保留入口与对外再导出面，既有 import 路径一条未改。
     三条「符号必须同处一文件」的护栏（`foldScheduleEventsCompat` 与 `…LikeUpstream` 的相邻约束、
     `UserScheduleErrorCode` 与错误渲染、`ScheduleRecordView` 与 `serializeScheduleView`）
     跟着符号搬走，判据一条没有放宽。
  2. **测试守卫**：`tests/` 里真正从 `src/` 读源码文本的文件 **27 → 25**。改掉的 5 个
     （`client-command-outcome` 的 admission 形状、`long-prompt-settings` 的 11 条正则、
     `day-offset-dst` 的 `addLocalDays` 存在性、`panel-prompt-limit-copy` 的跨 160 字符窗口、
     `steer-delivery-settings` 的 `s.union` 字面写法）全部换成真渲染 / 真装配 / schema 值判据。
     其中「`ctx.get('locale')` 后必须紧跟 `?.`」那条经实测确认是**钉语法不钉行为**——入口拿掉
     可选链仍然能激活——改成「完全不提供 locale 的宿主装配里 9 条命令仍注册」（事故现场是 0 条）。
  3. **`apply()` 的跨 apply 防线**：新增 7 条装配用例（真 cordis `Context` + 真 `lib/`，零读源码），
     覆盖连续两次 apply、apply → dispose → apply，以及 `readLive` / `activeSweeper` 两个闭包
     被误提升成模块级时的串味。后两条是给拆分任务用的守卫：谁把闭包提成模块级，用例立刻红。
  4. **两处「假绿」被挖出来并修掉**：`readLive` 那条原断言是 `describeCalls() 差 >= 0`——恒真下界，
     守不住任何串味；`agent/created` 委托那条原用固定 400 字符窗口，注释多十行就红、代码一行没错。
     后者改成按语法边界切片，注释长度不再影响判据。

- **fix** **解析时间的六处缺陷：跨夏令时会错一天、`am`/`pm` 在中文界面下错 12 小时、`以后` 漏进正文、
  坏时区把解析抛崩、不存在的日期报成「已过去」，以及解析与面板里最热的那层 `Intl` 开销**。

  时间写法是用户唯一必须自己手打的输入：这里错一处不会报错，只会安静地排出错任务、或者干脆排不出来。
  六件事的共同点都是**只在特定时区、特定界面语言或特定写法下才出现**，所以既有用例全绿、问题一直藏在水下。

  1. **跨夏令时，「明天 / 后天」会错一天。**「N 天后」原来按 `now + N×24 小时` 求日期。没有夏令时的时区
     （如 Asia/Shanghai）两者碰巧相同，这条就一直没暴露；America/Los_Angeles 这类时区在春令时前夜
     （本地 3/7 23:30）写 `明天9点`，排出来的是 3/9 09:00 —— 晚整整一天，而且没有任何提示。现在日期改在
     纯日历域里做加法（「明天」就是日历上的下一天），时区只在最后定位时刻；面板「明天 09:00」芯片
     走同一份工具，两个入口不会再算出两个日期。只写时刻（`1532`、`9点`）的顺延同理。

  2. **`9:30pm` 在中文界面下排成 09:30，正文还多出一个 `pm`。** am/pm 的识别原本挂在各语言的词表里，
     而中文表的时刻写法是空的（中文写「9点半」）；拿不到界面语言时也回退中文，于是默认路径只认裸
     `HH:MM`，把 `9:30` 吃掉、`pm` 剩进正文 —— 两个错叠在一起，用户拿到的是一条错 12 小时、且正文被污染的提醒。
     现在 `am`/`pm` 做成语言无关的后缀：`9:30pm`、`9 pm`、`9点pm`、`12am`（0 点）、`12pm`（12 点）
     在任何界面语言下结果一致。

  3. **`1天以后 开会` 的「以后」漏进正文。** 相对时长的收尾词只写了单字的 `后`，双字的 `以后`、`之後`
     没有人吃，剩下一截落进提醒正文（`30分後` 同理），可以不报错就写出一条「以后 开会」的提醒。
     现在双字收尾词排在单字前面先吃掉；只吃收尾词本身，`30分钟后面` 的「面」、`以后再说` 的「再说」仍留在正文。

  4. **时区串坏掉时，解析会抛异常而不是给一句回执。** 校验原来只在工具侧有，解析器一路走到建
     `Intl.DateTimeFormat` 才由它抛 `RangeError`；命令那条链上没有捕获，用户看到的是一次未捕获失败，
     从工具或脚本直接调的人拿到的是英文 ICU 报错。现在入口先校验一次（两条导出面都守），坏时区给一句
     可读回执「时区 X 无效，请检查会话或设置里的时区」，并随界面语言本地化。

  5. **`2月30日` 报「目标时间已过去」。** `2月30日 10:00`、`4月31日 10:00` 这类**日期本身不存在**的写法，
     旧实现两年都解不出日期，就统一落到「已过去」——用户于是去改时刻，而问题在日期；更别扭的是同一个
     函数里带年的 `2026-02-30` 却正确报「日期不存在」，两套口径。现在两年都不是真实日期就报「日期不存在」，
     只有「今年已过、明年也被挤掉」才报已过去；闰年的 `2月29日` 仍会落到下一次真实出现的那一年。

  6. **每条命令、dock 每次重画都在重复建同一个时区格式化器。** `Intl.DateTimeFormat` 的构造要几十微秒
     （源码注释记 70µs，本机实测同一量级），真正格式化一次只要约 3µs；而一次 `明天9点` 要投影十几次
     本地字段，dock 的每一行每个 tick 还要各格式化一次，几乎全是重复构造。现在按时区（以及界面语言、
     排版）记住，键覆盖全部可变空间、不会无界增长。20k 次 `明天9点` 的解析实测从 16 秒级降到 1 到 2 秒，
     输出逐字不变。

  README 的写法表也按同一条规则重排：外语自然写法不再列为「都认」，而是标注为**跟随界面语言**，
  也就是只有界面语言正好是那门语言时才认（各门词表刻意互相隔离，见 README 的「跟随界面语言」一段）。

- **refactor** **一批内部整理：删掉无人引用的死代码、把同一件事的三处副本并成一处、把时间解析器
  从命令层拆出来**。用户侧行为零变化——1123 条断言原样全绿（1119 通过、4 条按环境跳过），
  解析器的输入输出逐字不变。

  这类改动本身不可见，但它是后面几轮修 bug 的成本来源：`commands.ts` 曾经 1836 行里 1000+ 行是时间文法，
  而解析是这批修复里改动最集中的一类，每轮都要在一个塞满命令注册的文件里穿行。

  1. **死代码**：`ADVANCED_SYNTAX_DISABLED` 这个导出早已没有调用方（真实回执走字典键
     `parseAdvancedDisabled`）；8 门字典里 9 个键、样式表里 3 条从未被引用的 CSS 规则，一并删除。
  2. **重复实现**：`schedule/change` 的兜底解码器在投影与投递两条通道里各有一份，注释写着「两处必须
     一起改」——issue #12 那次的「能投递但界面空白」正是只改了一处。现在收成一份，护栏从「靠注释叮嘱」
     换成同时压两条通道的回归用例。「从入口向上找 package.json 读版本」也同此处理。
  3. **解析器独立**：`commands.ts` 1836 → 650 行，时间文法搬进 `schedule-parser.ts`（纯函数、不做 I/O）。
     公开导出路径不变（`lib/commands.js` 原样再导出），所以对外部使用者与既有测试都没有影响。

- **refactor** **第二批内部整理：兼容层按读者拆开、侧栏状态点的三件事拆开、三套字典的机械重复合并**。
  用户侧行为同样零变化——1123 条断言全绿，**15 代内核的类型面与门禁面各跑一遍全绿**，
  真 GUI 的跨代截图矩阵仍是「按钮 / dock / 面板 / badge 全在、控制台零错误零警告」。

  这一轮处理的不是"重复代码"，而是**职责混装**：一个文件里住着几个只有部分读者需要的块，
  想改 A 就必须读完 B 与 C。

  1. **兼容层**：`upstream-compat.ts`（1095 行）混装三样东西——代次台账（300+ 行逐代说明，
     读者只有同步脚本与护栏测试）、Session 读取器与 root agent 判定（每次 fold 与投递都走）、
     内核版本探测。拆成三个模块 + 一个 111 字节的再导出门面：宿主运行期不再为"这份代码只被
     脚本用"而背上一整块代次台账。导出面 24 个名字逐项不变，跨代护栏跟着台账搬走。
  2. **侧栏状态点**：`session-presence.ts`（836 行）同时做行内 badge、悬浮卡片增补、DOM 漂移自检
     ——三件事本来各有独立的回归测试（合计 1486 行），却捆在一个模块里。拆成入口 + 四个模块，
     入口的签名与卸载行为逐字不变。`HOST_DOM` 那段实测出来的宿主 DOM 形状注释整段搬走、未压缩。
  3. **字典机械部分**：三套字典各自带着一份逐字相同的 `{name}` 占位符替换，以及两份同构的
     「未收录回退中文」选择。合成一份**零依赖**模块（只 `import type`，类型编译期擦除）——
     之所以强调零依赖，是因为 `presence.ts` 当初**主动复制**过一份副本、理由正是"此处零依赖"；
     共享模块本身满足那个理由之后，副本才删得掉。文案、键集、键序、语言数量一概未动。

- **refactor** **把构建脚本、验证脚本与大部分测试从 `.mjs` 迁到 `.ts`，让它们第一次进入类型检查**。
  用户侧行为零变化——1123 条断言仍全绿，**15 代内核的类型面与门禁面各跑一遍全绿**，真 GUI 的
  跨代截图矩阵仍是「按钮 / dock / 面板 / badge 全在、控制台零错误零警告」。

  这件事之前的空档有多大：`tsconfig.json` 与 `tsconfig.client.json` 的 `include` 都只有
  `src/**`，所以**近 3 万行测试与全部脚本从未被 tsc 看过一眼**。这次新增两个类型面
  （`tsconfig.scripts.json` / `tsconfig.tests.json`）把它们纳进来，第一遍就抓出四类真问题：

  1. **静默产出错值**：`seam-check/capture.ts` 在某条路径下算出 `NaN`，裁出空图**并把 `NaN`
     写进 `.meta.json`** —— 它产出"证据"，只是那张图不能用于任何判据。`capture-b3-scenes.ts`
     在最该报错的地方（拿不到容器）退化成一条无信息的 TypeError。
  2. **假件与真实契约的差距**：测试里 `FakeSession` 有 13 份独立副本、`FakeAgent` 8 份，每份都
     只实现了"当时那条用例用到的字段"，而且**都不完整**。收进共享桩件后，类型检查立刻指出
     `occurrences` 里 23 处与真实签名的偏差（`assert.ok` 收窄不了判别联合、`defOf` 传 getter
     而非数字）。全部按真实契约修掉，没有用 `@ts-ignore` 掩盖。
  3. **被 `String()` 蒙过去的判别联合**：`String(x.error)` 能把 `undefined` 化成字符串
     "undefined"，于是"解析居然成功了"这种真回归在 `.mjs` 时代会被一起咽下去。收窄之后成功即判红。
  4. **入口身份判定失效导致假绿**：`.mjs` 兼容 shim 让 `import.meta.url === argv[1]` 判假，
     于是 `node scripts/ui-matrix/run.mjs` **退出码 0、零输出、一行没跑** —— 把"根本没跑"
     伪装成"跑过且没发现问题"。而 UI 矩阵的整个价值就是"badge 缺席要报红"。已提成
     `isScriptEntry()` 一处实现（8 个脚本各抄一份正是它会复发的机制）。

  迁移本身遵循一条硬边界：**Node 的类型剥离只剥离、不改写扩展名**。所以 `.ts` 之间相互 import
  必须写 `.ts`，而指向 `lib/` 产物的 import 保持 `.js`（产物是真 JS）。`scripts/` 为旧引用保留了
  27 个一行再导出的 `.mjs` shim，`npm test` 同时认两种后缀。

  仍未迁完：22 个测试文件（`.mjs`）。迁移是可分批合入的，剩余部分不影响任何已转部分的正确性。

- **fix** **提醒 dock 的「修改」只对齐了输入框，整行没对齐宿主**（与 QueueDock 逐项比对后补的四处）。
  此前点开编辑的瞬间，行会变窄一截、右侧按钮换了一种形状，而同屏正上方就是原生队列条 —— 两行不再是一族。
  逐项对齐的是宿主 `QueueDock.tsx:195-265` 那一段：

  1. **行首时钟在编辑态会消失**。宿主把 `rowCount === 1 && <lead>` 放在编辑分支**之前**，我们的
     lead 只写在非编辑分支里。表现是单条提醒点「修改」时左边缘从 38px 掉到 18px，与上方的原生
     队列行错位。现在编辑行也带同一枚 `IconClock size={16}`，位置与普通行逐像素相同（三处 lead
     分支的计数断言一并更新）。
  2. **保存/取消裸挂在行上，不在动作区**。宿主两个按钮都在 `<div className={css.actions}>` 里，
     与普通行的动作列同一列。现在收进 `.ss-dock-actions`，`gap` 与右侧留白都和普通行一致。
  3. **保存是个文字按钮**（`1px` 描边、字面 `6px` 圆角、`brand-primary` 色、还没有 `:focus-visible`）。
     换成宿主的 28px 圆形图标按钮：`IconCheckOutlineRegular size={14}`、`border-radius:999px` +
     `corner-shape: round`、`--dsw-alias-label-tertiary`、hover 底 `--dsw-alias-interactive-bg-hover`
     —— 与同一行的编辑/暂停/删除/插话零差异。顺带把 `.ss-dock-row-save` 那套 CSS 整个删掉：
     它同时是本仓 `37-official-style-contract.md` §2（字面圆角）与 §4（缺焦点环）的两处违规。
  4. **在途语义反着来**。宿主是「保存 = `busy` 或 正文为空」禁用、**取消只按 `busy`**、编辑器本身
     **不 disabled**；我们原来是 textarea `disabled`、保存显示 `…`、取消却始终可点 —— 提交途中能把
     编辑器卸掉。现在逐条照宿主。两枚按钮也补上了 `Tooltip`（宿主 `queue.save` / `queue.cancelEdit`
     各包一层）。

  另外修掉一处**行内报错挤歪编辑框**：`.ss-dock-edit-err` 写着 `flex-basis: 100%`，但 `.ss-dock-row`
  没有 `flex-wrap`，那条 basis 落不到第二行，只会跟编辑器抢宽度。改成宿主 GoalBar 编辑条里 `.error`
  的形状（`flex:1; min-width:0; nowrap + ellipsis`），取色改 `state-error-primary`。

  **编辑器本体走兼容层**：官方 `InlineEditor` 只从 primitives `0.2.1-rc.1` 起导出（逐代 `npm pack`
  核对：0.1.2-rc.1 / 0.1.5-rc.3 / 0.1.7-rc.1 / 0.1.7-rc.2 / 0.2.0-rc.2 都是 0 个文件），而插件声明
  支持这些代次，所以不能具名引用（链接期硬失败）。新导出 `InlineEditorCompat` 走 `pick()` 探测：
  有官方实现就直接用它，没有就退到本地复刻，且复刻把官方的行为逐条追平 —— 相比之下旧实现缺两项：
  **宽度变化时重算高度**（`ResizeObserver`，官方有；窄输入框/换语言/改字号后重新折行会把正文裁掉）
  与 **老式 `keyCode === 229` 组合态守卫**（没有 `isComposing` 的引擎只有这个信号）。

  真机证据（隔离实例 + playwright，`0.1.2-rc.1` / `0.2.0-rc.2` 走兜底、`0.2.2-rc.5` 走官方）：
  三代的编辑行子元素顺序都是 `[ss-dock-lead][编辑器][ss-dock-actions]`、`leadWidth` 都是 16px、
  `rowLeft` 与普通行相同（485.30 / 484.80）、空正文时保存 `disabled:true` 而取消 `false`、
  七行正文把 textarea 顶到 `max-height: 127px` 后内部滚动（`scrollHeight 146`）。
- **fix** **侧栏状态的扫描开销：流式期间每秒约 16 次，且绝大多数时候无事可做**（#192）。

  1. **流式输出期间，侧栏扫描每秒跑约 16 次，而绝大多数时候它无事可做。** 扫描由挂在
     `document.body` 上的 `MutationObserver` 驱动，正文区每重建一次文本节点就算一次变化；
     60ms 去抖窗口在流式期间必然被填满。而扫描本身是「全文档查会话行 + 每行用 React 内部字段
     反查会话 id + 重算全部会话的定时摘要」。现在：观察范围收到侧栏树（`[role="tree"]`）加
     `body` 的**直系子节点**（后者只为感知悬停卡这个 portal 的增删），正文区的重绘不再触发扫描；
     `currentIndex()` 里的 `summary.reload()` 删掉了（摘要 store 自己订阅着会话列表，扫描期再算
     一遍等于同一件事做两次）；30s 定时器降级为「只刷新已注入节点的相对时间文案」，不再重扫 DOM。
  2. **没有任何定时任务时直接早退。** 数据面为空**且** DOM 上没有任何本插件注入的节点时，
     扫描一次 DOM 查询都不做（判断「DOM 干净」本身要查三次，那三次是必要的；贵的是查行与重算摘要）。
     两个条件必须同时成立：只看「没有任务」会把清理残留节点这一步一起跳掉。
- **feat** **侧栏状态装饰可以关掉了：`presence: off`，保存即生效**（#193）。

  此前 `mountSessionPresence` 是无条件挂载的，其中包含本插件侵入性最强的一处 ——
  往宿主侧栏空闲行里插像素时钟（#153 的产品决策）—— 却没有任何开关能关掉它。

  选 `off` 后侧栏 badge、悬停卡、`MutationObserver`、30s 定时器**全都不存在**，
  宿主 DOM 一个字节都不改；提醒本身照常触发，待发送列表与面板不受影响。
  **保存即生效，不需要刷新页面。**

  默认仍是 `sidebar-and-hover`（改默认值属于产品决策，不在 issue 范围）。issue 里还提了
  第三档「只挂 badge、不动悬停卡」，那档取决于 #153 的取舍是否保留，暂不做。

- **feat** **时间写法的三类「另一种拼法」现在都认：全角、大小写、小数逗号**。

  这三类都不是新功能，而是**同一句输入的另一种拼法**。因为错误提示里的示例就长那样，
  用户看不出差别，失败时只会觉得「我打的和你写的一模一样」。

  - **全角**：`＋30m`（从文档复制来的全角加号）、`２０２７－０８－２１ １５：３０`
    （中文输入法全程全角）、`2027—08—21`（长按减号出的破折号 U+2014）。
    归一化只折算**语法用到的字符**：全角加号、连字符/破折号、数字、冒号。
  - **大小写**：日词表改大小写不敏感（`Tomorrow` / `MORGEN` —— 句首大写与语音输入都会这样）。
  - **小数逗号**：`+1,5h` 与 `+1.5h` 等价，与 `in 1,5 Stunden` 同一口径
    （德语 / 俄语 / 法语都用逗号，而两条路径此前不对称）。

  刻意**不**做的两件事写在注释里：不折算正文里的全角字母（`注意Ａ股` 要原样保留），
  也不把中文逗号 `，` 折成半角（正文里太常见）。
#

### English

- **Reminder visuals now use the official tokens: switch, hover card, capsule corners** (Gitea #238–#244). Four deltas found by comparing against the host's own `Switch` / capsule / hover-card implementations — all most visible in the light theme, because the old hard-coded values happened to be the dark-theme ones. The checked-state track now uses `brand-primary` (near-black on light, near-white on dark) instead of the brand blue; the thumb takes its token by checked state instead of a hard-coded white; four hard-coded colours in the hover-card status row are replaced with official tokens; and the capsule rule gained the `corner-shape: round` that the host has applied globally since `0.1.2-rc.1`.
- **`npm run sync:tags` had never actually run** (Gitea #234). It printed nothing and exited 0, looking like "nothing to do"; the entry guard was silently skipping `main()`. The check now goes through `isScriptEntry`.
- **The sidebar status decoration can now be turned off** — `presence: off`, applies on save. Nothing is mounted then: no badge, no hover card, no observer, no timer. Reminders and the dock keep working.
- **Three more spellings of a time are now accepted** — full-width characters (`＋30m`, `２０２７－０８－２１ １５：３０`, `2027—08—21`), any letter case in day words (`Tomorrow`, `MORGEN`), and comma decimals (`+1,5h`). Only characters the grammar uses are normalised; body text is untouched.
- **A "retry" could send one reminder three times** — confirmation judged only the surface event, so a message still sitting in the durable queue (behind a context compaction, ~64s in the field) was taken as lost and re-queued. It now reads the queue's fate.
- **Six time-parsing defects fixed** — "tomorrow" was off by a day across DST changes, `9:30pm` became 09:30 under a Chinese UI, `以后` leaked into the body, an invalid time zone crashed the parser, and a non-existent date was reported as "in the past".
- **The edit row in the reminder dock now aligns to QueueDock** — the whole row, not just the input box; four offsets corrected against the host.
- **Sidebar status scanning got cheaper** — ~16 full scans a second during streaming, almost all idle work; now scoped to the sidebar subtree and skips entirely when there is nothing to show.
- **Four architecture debts cleared** — the two largest files split by responsibility, brittle source-text test guards replaced with behaviour assertions, and a cross-`apply` defence added.
- **Housekeeping** — unreferenced dead code removed, three copies of the same helper merged, and the time parser lifted out of the command layer.
- **Second round of housekeeping** — the compat layer split by reader, the sidebar presence split into three pieces, and three dictionaries' placeholder logic merged.
- **Build, verify and most test scripts migrated from `.mjs` to `.ts`** — they now enter type checking for the first time.

## 1.16.0-beta.0 — 2026-12-07

- **fix** **一次「重试」变成三份提醒：投递确认把「已送达」判成了「可能丢了」。**

  在提醒的 dock 上点「插话发送」/「重试」，可能拿到「投递未确认，提醒已保留，可重试」，
  而那条提醒其实已经发出去了 —— 于是它又被重挂一份、到点再发一遍。点两次重试，同一条
  提醒最多发出三遍（本地会话日志里的真实现场：`session-28f09f0a-…`）。

  原因不是确认窗口太短，是**观察面选错了**。内核投递是两段式的：插件调用 `followup()`
  后，消息立刻写进会话日志的投递队列（`agent/inbox/spliced`，耐久），但**成为对话里的
  `user/message` 要等 driver 在下一个 step 边界自己把它 append 进 surface**。两段之间
  的间隔不归插件控制：现场那次，`turn/start` 之后宿主触发了自动上下文压缩，把 step 卡了
  约 64 秒。旧判据只认 `user/message`，2 秒内看不到就判「未确认」，`keep` 策略便按
  「可能丢了」补偿重挂 —— 而 65 秒后那条消息正确地落进了对话。

  现在确认判据读**队列命运**，三态都在会话日志里（不监听任何运行时事件）：
  - `delivered`：日志里已有这条消息的 surface 事件（旧判据原样保留）；
  - `queued`：仍耐久地停在队列里，**或**已被 driver 从 `next-turn` 取走（日志里是
    「spliced 插入 → spliced 移除且没有 `outcome`」这条签名）。按成功处理，**不重挂**；
  - `unconfirmed`：以上都没有（含 `outcome:'canceled'` 的显式丢弃）—— 只有这一档才
    报「可重试」并补偿重挂。

  `next-step` 的取走**不算** `queued`：那条路径的批次可能落进一个请求上下文已定的 step
  （`steer` 档的静默丢失），把它算成功等于让「丢了也报成功」回来。

  顺带：2 秒预算没有调大（现在只覆盖真正的失败收尾，`queued` 当场就返回），所以 agent
  正忙时插话不会再白等 2 秒；失败路径上补了一枪同步全量复核，把「落盘比轮询慢一拍」的
  边界竞态再关一层。
- **refactor** **四件架构债清理：两个最大文件按职责拆开、脆弱测试守卫改行为判据、补上「同进程多次 apply」防线**。
  用户侧行为零变化——126 个文件、1177 条断言全绿，导出面 8 个符号与 `lib/` 可达面逐项不变。

  这一轮处理的不是功能，而是**以后每改一次的成本**。三处热点文件的 90 天改动次数与行数对照：
  `ScheduleDock.tsx` 43 次 / 1550 行、`index.ts` 40 次 / 1440 行、`user-tools.ts` 38 次 / 1670 行
  —— 而 `schedule-parser.ts` 1242 行只改了 2 次。行数不是问题，**改得勤又长得大的文件**才是。

  1. **`src/user-tools.ts` 1670 → 874 行**，按职责拆成四个模块：错误面（`user-errors.ts`）、
     入参校验（`prompt-limits.ts`）、折叠层（`user-folds.ts`）、持久化与 wire 视图
     （`user-persistence.ts`）。`user-tools.ts` 保留入口与对外再导出面，既有 import 路径一条未改。
     三条「符号必须同处一文件」的护栏（`foldScheduleEventsCompat` 与 `…LikeUpstream` 的相邻约束、
     `UserScheduleErrorCode` 与错误渲染、`ScheduleRecordView` 与 `serializeScheduleView`）
     跟着符号搬走，判据一条没有放宽。
  2. **测试守卫**：`tests/` 里真正从 `src/` 读源码文本的文件 **27 → 25**。改掉的 5 个
     （`client-command-outcome` 的 admission 形状、`long-prompt-settings` 的 11 条正则、
     `day-offset-dst` 的 `addLocalDays` 存在性、`panel-prompt-limit-copy` 的跨 160 字符窗口、
     `steer-delivery-settings` 的 `s.union` 字面写法）全部换成真渲染 / 真装配 / schema 值判据。
     其中「`ctx.get('locale')` 后必须紧跟 `?.`」那条经实测确认是**钉语法不钉行为**——入口拿掉
     可选链仍然能激活——改成「完全不提供 locale 的宿主装配里 9 条命令仍注册」（事故现场是 0 条）。
  3. **`apply()` 的跨 apply 防线**：新增 7 条装配用例（真 cordis `Context` + 真 `lib/`，零读源码），
     覆盖连续两次 apply、apply → dispose → apply，以及 `readLive` / `activeSweeper` 两个闭包
     被误提升成模块级时的串味。后两条是给拆分任务用的守卫：谁把闭包提成模块级，用例立刻红。
  4. **两处「假绿」被挖出来并修掉**：`readLive` 那条原断言是 `describeCalls() 差 >= 0`——恒真下界，
     守不住任何串味；`agent/created` 委托那条原用固定 400 字符窗口，注释多十行就红、代码一行没错。
     后者改成按语法边界切片，注释长度不再影响判据。

- **fix** **解析时间的六处缺陷：跨夏令时会错一天、`am`/`pm` 在中文界面下错 12 小时、`以后` 漏进正文、
  坏时区把解析抛崩、不存在的日期报成「已过去」，以及解析与面板里最热的那层 `Intl` 开销**。

  时间写法是用户唯一必须自己手打的输入：这里错一处不会报错，只会安静地排出错任务、或者干脆排不出来。
  六件事的共同点都是**只在特定时区、特定界面语言或特定写法下才出现**，所以既有用例全绿、问题一直藏在水下。

  1. **跨夏令时，「明天 / 后天」会错一天。**「N 天后」原来按 `now + N×24 小时` 求日期。没有夏令时的时区
     （如 Asia/Shanghai）两者碰巧相同，这条就一直没暴露；America/Los_Angeles 这类时区在春令时前夜
     （本地 3/7 23:30）写 `明天9点`，排出来的是 3/9 09:00 —— 晚整整一天，而且没有任何提示。现在日期改在
     纯日历域里做加法（「明天」就是日历上的下一天），时区只在最后定位时刻；面板「明天 09:00」芯片
     走同一份工具，两个入口不会再算出两个日期。只写时刻（`1532`、`9点`）的顺延同理。

  2. **`9:30pm` 在中文界面下排成 09:30，正文还多出一个 `pm`。** am/pm 的识别原本挂在各语言的词表里，
     而中文表的时刻写法是空的（中文写「9点半」）；拿不到界面语言时也回退中文，于是默认路径只认裸
     `HH:MM`，把 `9:30` 吃掉、`pm` 剩进正文 —— 两个错叠在一起，用户拿到的是一条错 12 小时、且正文被污染的提醒。
     现在 `am`/`pm` 做成语言无关的后缀：`9:30pm`、`9 pm`、`9点pm`、`12am`（0 点）、`12pm`（12 点）
     在任何界面语言下结果一致。

  3. **`1天以后 开会` 的「以后」漏进正文。** 相对时长的收尾词只写了单字的 `后`，双字的 `以后`、`之後`
     没有人吃，剩下一截落进提醒正文（`30分後` 同理），可以不报错就写出一条「以后 开会」的提醒。
     现在双字收尾词排在单字前面先吃掉；只吃收尾词本身，`30分钟后面` 的「面」、`以后再说` 的「再说」仍留在正文。

  4. **时区串坏掉时，解析会抛异常而不是给一句回执。** 校验原来只在工具侧有，解析器一路走到建
     `Intl.DateTimeFormat` 才由它抛 `RangeError`；命令那条链上没有捕获，用户看到的是一次未捕获失败，
     从工具或脚本直接调的人拿到的是英文 ICU 报错。现在入口先校验一次（两条导出面都守），坏时区给一句
     可读回执「时区 X 无效，请检查会话或设置里的时区」，并随界面语言本地化。

  5. **`2月30日` 报「目标时间已过去」。** `2月30日 10:00`、`4月31日 10:00` 这类**日期本身不存在**的写法，
     旧实现两年都解不出日期，就统一落到「已过去」——用户于是去改时刻，而问题在日期；更别扭的是同一个
     函数里带年的 `2026-02-30` 却正确报「日期不存在」，两套口径。现在两年都不是真实日期就报「日期不存在」，
     只有「今年已过、明年也被挤掉」才报已过去；闰年的 `2月29日` 仍会落到下一次真实出现的那一年。

  6. **每条命令、dock 每次重画都在重复建同一个时区格式化器。** `Intl.DateTimeFormat` 的构造要几十微秒
     （源码注释记 70µs，本机实测同一量级），真正格式化一次只要约 3µs；而一次 `明天9点` 要投影十几次
     本地字段，dock 的每一行每个 tick 还要各格式化一次，几乎全是重复构造。现在按时区（以及界面语言、
     排版）记住，键覆盖全部可变空间、不会无界增长。20k 次 `明天9点` 的解析实测从 16 秒级降到 1 到 2 秒，
     输出逐字不变。

  README 的写法表也按同一条规则重排：外语自然写法不再列为「都认」，而是标注为**跟随界面语言**，
  也就是只有界面语言正好是那门语言时才认（各门词表刻意互相隔离，见 README 的「跟随界面语言」一段）。

- **refactor** **一批内部整理：删掉无人引用的死代码、把同一件事的三处副本并成一处、把时间解析器
  从命令层拆出来**。用户侧行为零变化——1123 条断言原样全绿（1119 通过、4 条按环境跳过），
  解析器的输入输出逐字不变。

  这类改动本身不可见，但它是后面几轮修 bug 的成本来源：`commands.ts` 曾经 1836 行里 1000+ 行是时间文法，
  而解析是这批修复里改动最集中的一类，每轮都要在一个塞满命令注册的文件里穿行。

  1. **死代码**：`ADVANCED_SYNTAX_DISABLED` 这个导出早已没有调用方（真实回执走字典键
     `parseAdvancedDisabled`）；8 门字典里 9 个键、样式表里 3 条从未被引用的 CSS 规则，一并删除。
  2. **重复实现**：`schedule/change` 的兜底解码器在投影与投递两条通道里各有一份，注释写着「两处必须
     一起改」——issue #12 那次的「能投递但界面空白」正是只改了一处。现在收成一份，护栏从「靠注释叮嘱」
     换成同时压两条通道的回归用例。「从入口向上找 package.json 读版本」也同此处理。
  3. **解析器独立**：`commands.ts` 1836 → 650 行，时间文法搬进 `schedule-parser.ts`（纯函数、不做 I/O）。
     公开导出路径不变（`lib/commands.js` 原样再导出），所以对外部使用者与既有测试都没有影响。

- **refactor** **第二批内部整理：兼容层按读者拆开、侧栏状态点的三件事拆开、三套字典的机械重复合并**。
  用户侧行为同样零变化——1123 条断言全绿，**15 代内核的类型面与门禁面各跑一遍全绿**，
  真 GUI 的跨代截图矩阵仍是「按钮 / dock / 面板 / badge 全在、控制台零错误零警告」。

  这一轮处理的不是"重复代码"，而是**职责混装**：一个文件里住着几个只有部分读者需要的块，
  想改 A 就必须读完 B 与 C。

  1. **兼容层**：`upstream-compat.ts`（1095 行）混装三样东西——代次台账（300+ 行逐代说明，
     读者只有同步脚本与护栏测试）、Session 读取器与 root agent 判定（每次 fold 与投递都走）、
     内核版本探测。拆成三个模块 + 一个 111 字节的再导出门面：宿主运行期不再为"这份代码只被
     脚本用"而背上一整块代次台账。导出面 24 个名字逐项不变，跨代护栏跟着台账搬走。
  2. **侧栏状态点**：`session-presence.ts`（836 行）同时做行内 badge、悬浮卡片增补、DOM 漂移自检
     ——三件事本来各有独立的回归测试（合计 1486 行），却捆在一个模块里。拆成入口 + 四个模块，
     入口的签名与卸载行为逐字不变。`HOST_DOM` 那段实测出来的宿主 DOM 形状注释整段搬走、未压缩。
  3. **字典机械部分**：三套字典各自带着一份逐字相同的 `{name}` 占位符替换，以及两份同构的
     「未收录回退中文」选择。合成一份**零依赖**模块（只 `import type`，类型编译期擦除）——
     之所以强调零依赖，是因为 `presence.ts` 当初**主动复制**过一份副本、理由正是"此处零依赖"；
     共享模块本身满足那个理由之后，副本才删得掉。文案、键集、键序、语言数量一概未动。

- **refactor** **把构建脚本、验证脚本与大部分测试从 `.mjs` 迁到 `.ts`，让它们第一次进入类型检查**。
  用户侧行为零变化——1123 条断言仍全绿，**15 代内核的类型面与门禁面各跑一遍全绿**，真 GUI 的
  跨代截图矩阵仍是「按钮 / dock / 面板 / badge 全在、控制台零错误零警告」。

  这件事之前的空档有多大：`tsconfig.json` 与 `tsconfig.client.json` 的 `include` 都只有
  `src/**`，所以**近 3 万行测试与全部脚本从未被 tsc 看过一眼**。这次新增两个类型面
  （`tsconfig.scripts.json` / `tsconfig.tests.json`）把它们纳进来，第一遍就抓出四类真问题：

  1. **静默产出错值**：`seam-check/capture.ts` 在某条路径下算出 `NaN`，裁出空图**并把 `NaN`
     写进 `.meta.json`** —— 它产出"证据"，只是那张图不能用于任何判据。`capture-b3-scenes.ts`
     在最该报错的地方（拿不到容器）退化成一条无信息的 TypeError。
  2. **假件与真实契约的差距**：测试里 `FakeSession` 有 13 份独立副本、`FakeAgent` 8 份，每份都
     只实现了"当时那条用例用到的字段"，而且**都不完整**。收进共享桩件后，类型检查立刻指出
     `occurrences` 里 23 处与真实签名的偏差（`assert.ok` 收窄不了判别联合、`defOf` 传 getter
     而非数字）。全部按真实契约修掉，没有用 `@ts-ignore` 掩盖。
  3. **被 `String()` 蒙过去的判别联合**：`String(x.error)` 能把 `undefined` 化成字符串
     "undefined"，于是"解析居然成功了"这种真回归在 `.mjs` 时代会被一起咽下去。收窄之后成功即判红。
  4. **入口身份判定失效导致假绿**：`.mjs` 兼容 shim 让 `import.meta.url === argv[1]` 判假，
     于是 `node scripts/ui-matrix/run.mjs` **退出码 0、零输出、一行没跑** —— 把"根本没跑"
     伪装成"跑过且没发现问题"。而 UI 矩阵的整个价值就是"badge 缺席要报红"。已提成
     `isScriptEntry()` 一处实现（8 个脚本各抄一份正是它会复发的机制）。

  迁移本身遵循一条硬边界：**Node 的类型剥离只剥离、不改写扩展名**。所以 `.ts` 之间相互 import
  必须写 `.ts`，而指向 `lib/` 产物的 import 保持 `.js`（产物是真 JS）。`scripts/` 为旧引用保留了
  27 个一行再导出的 `.mjs` shim，`npm test` 同时认两种后缀。

  仍未迁完：22 个测试文件（`.mjs`）。迁移是可分批合入的，剩余部分不影响任何已转部分的正确性。

- **fix** **提醒 dock 的「修改」只对齐了输入框，整行没对齐宿主**（与 QueueDock 逐项比对后补的四处）。
  此前点开编辑的瞬间，行会变窄一截、右侧按钮换了一种形状，而同屏正上方就是原生队列条 —— 两行不再是一族。
  逐项对齐的是宿主 `QueueDock.tsx:195-265` 那一段：

  1. **行首时钟在编辑态会消失**。宿主把 `rowCount === 1 && <lead>` 放在编辑分支**之前**，我们的
     lead 只写在非编辑分支里。表现是单条提醒点「修改」时左边缘从 38px 掉到 18px，与上方的原生
     队列行错位。现在编辑行也带同一枚 `IconClock size={16}`，位置与普通行逐像素相同（三处 lead
     分支的计数断言一并更新）。
  2. **保存/取消裸挂在行上，不在动作区**。宿主两个按钮都在 `<div className={css.actions}>` 里，
     与普通行的动作列同一列。现在收进 `.ss-dock-actions`，`gap` 与右侧留白都和普通行一致。
  3. **保存是个文字按钮**（`1px` 描边、字面 `6px` 圆角、`brand-primary` 色、还没有 `:focus-visible`）。
     换成宿主的 28px 圆形图标按钮：`IconCheckOutlineRegular size={14}`、`border-radius:999px` +
     `corner-shape: round`、`--dsw-alias-label-tertiary`、hover 底 `--dsw-alias-interactive-bg-hover`
     —— 与同一行的编辑/暂停/删除/插话零差异。顺带把 `.ss-dock-row-save` 那套 CSS 整个删掉：
     它同时是本仓 `37-official-style-contract.md` §2（字面圆角）与 §4（缺焦点环）的两处违规。
  4. **在途语义反着来**。宿主是「保存 = `busy` 或 正文为空」禁用、**取消只按 `busy`**、编辑器本身
     **不 disabled**；我们原来是 textarea `disabled`、保存显示 `…`、取消却始终可点 —— 提交途中能把
     编辑器卸掉。现在逐条照宿主。两枚按钮也补上了 `Tooltip`（宿主 `queue.save` / `queue.cancelEdit`
     各包一层）。

  另外修掉一处**行内报错挤歪编辑框**：`.ss-dock-edit-err` 写着 `flex-basis: 100%`，但 `.ss-dock-row`
  没有 `flex-wrap`，那条 basis 落不到第二行，只会跟编辑器抢宽度。改成宿主 GoalBar 编辑条里 `.error`
  的形状（`flex:1; min-width:0; nowrap + ellipsis`），取色改 `state-error-primary`。

  **编辑器本体走兼容层**：官方 `InlineEditor` 只从 primitives `0.2.1-rc.1` 起导出（逐代 `npm pack`
  核对：0.1.2-rc.1 / 0.1.5-rc.3 / 0.1.7-rc.1 / 0.1.7-rc.2 / 0.2.0-rc.2 都是 0 个文件），而插件声明
  支持这些代次，所以不能具名引用（链接期硬失败）。新导出 `InlineEditorCompat` 走 `pick()` 探测：
  有官方实现就直接用它，没有就退到本地复刻，且复刻把官方的行为逐条追平 —— 相比之下旧实现缺两项：
  **宽度变化时重算高度**（`ResizeObserver`，官方有；窄输入框/换语言/改字号后重新折行会把正文裁掉）
  与 **老式 `keyCode === 229` 组合态守卫**（没有 `isComposing` 的引擎只有这个信号）。

  真机证据（隔离实例 + playwright，`0.1.2-rc.1` / `0.2.0-rc.2` 走兜底、`0.2.2-rc.5` 走官方）：
  三代的编辑行子元素顺序都是 `[ss-dock-lead][编辑器][ss-dock-actions]`、`leadWidth` 都是 16px、
  `rowLeft` 与普通行相同（485.30 / 484.80）、空正文时保存 `disabled:true` 而取消 `false`、
  七行正文把 textarea 顶到 `max-height: 127px` 后内部滚动（`scrollHeight 146`）。
- **fix** **侧栏状态的扫描开销：流式期间每秒约 16 次，且绝大多数时候无事可做**（#192）。

  1. **流式输出期间，侧栏扫描每秒跑约 16 次，而绝大多数时候它无事可做。** 扫描由挂在
     `document.body` 上的 `MutationObserver` 驱动，正文区每重建一次文本节点就算一次变化；
     60ms 去抖窗口在流式期间必然被填满。而扫描本身是「全文档查会话行 + 每行用 React 内部字段
     反查会话 id + 重算全部会话的定时摘要」。现在：观察范围收到侧栏树（`[role="tree"]`）加
     `body` 的**直系子节点**（后者只为感知悬停卡这个 portal 的增删），正文区的重绘不再触发扫描；
     `currentIndex()` 里的 `summary.reload()` 删掉了（摘要 store 自己订阅着会话列表，扫描期再算
     一遍等于同一件事做两次）；30s 定时器降级为「只刷新已注入节点的相对时间文案」，不再重扫 DOM。
  2. **没有任何定时任务时直接早退。** 数据面为空**且** DOM 上没有任何本插件注入的节点时，
     扫描一次 DOM 查询都不做（判断「DOM 干净」本身要查三次，那三次是必要的；贵的是查行与重算摘要）。
     两个条件必须同时成立：只看「没有任务」会把清理残留节点这一步一起跳掉。
- **feat** **侧栏状态装饰可以关掉了：`presence: off`，保存即生效**（#193）。

  此前 `mountSessionPresence` 是无条件挂载的，其中包含本插件侵入性最强的一处 ——
  往宿主侧栏空闲行里插像素时钟（#153 的产品决策）—— 却没有任何开关能关掉它。

  选 `off` 后侧栏 badge、悬停卡、`MutationObserver`、30s 定时器**全都不存在**，
  宿主 DOM 一个字节都不改；提醒本身照常触发，待发送列表与面板不受影响。
  **保存即生效，不需要刷新页面。**

  默认仍是 `sidebar-and-hover`（改默认值属于产品决策，不在 issue 范围）。issue 里还提了
  第三档「只挂 badge、不动悬停卡」，那档取决于 #153 的取舍是否保留，暂不做。

- **feat** **时间写法的三类「另一种拼法」现在都认：全角、大小写、小数逗号**。

  这三类都不是新功能，而是**同一句输入的另一种拼法**。因为错误提示里的示例就长那样，
  用户看不出差别，失败时只会觉得「我打的和你写的一模一样」。

  - **全角**：`＋30m`（从文档复制来的全角加号）、`２０２７－０８－２１ １５：３０`
    （中文输入法全程全角）、`2027—08—21`（长按减号出的破折号 U+2014）。
    归一化只折算**语法用到的字符**：全角加号、连字符/破折号、数字、冒号。
  - **大小写**：日词表改大小写不敏感（`Tomorrow` / `MORGEN` —— 句首大写与语音输入都会这样）。
  - **小数逗号**：`+1,5h` 与 `+1.5h` 等价，与 `in 1,5 Stunden` 同一口径
    （德语 / 俄语 / 法语都用逗号，而两条路径此前不对称）。

  刻意**不**做的两件事写在注释里：不折算正文里的全角字母（`注意Ａ股` 要原样保留），
  也不把中文逗号 `，` 折成半角（正文里太常见）。
### English

- **The sidebar status decoration can now be turned off** — `presence: off`, applies on save. Nothing is mounted then: no badge, no hover card, no observer, no timer. Reminders and the dock keep working.
- **Three more spellings of a time are now accepted** — full-width characters (`＋30m`, `２０２７－０８－２１ １５：３０`, `2027—08—21`), any letter case in day words (`Tomorrow`, `MORGEN`), and comma decimals (`+1,5h`). Only characters the grammar uses are normalised; body text is untouched.
- **A "retry" could send one reminder three times** — confirmation judged only the surface event, so a message still sitting in the durable queue (behind a context compaction, ~64s in the field) was taken as lost and re-queued. It now reads the queue's fate.
- **Six time-parsing defects fixed** — "tomorrow" was off by a day across DST changes, `9:30pm` became 09:30 under a Chinese UI, `以后` leaked into the body, an invalid time zone crashed the parser, and a non-existent date was reported as "in the past".
- **The edit row in the reminder dock now aligns to QueueDock** — the whole row, not just the input box; four offsets corrected against the host.
- **Sidebar status scanning got cheaper** — ~16 full scans a second during streaming, almost all idle work; now scoped to the sidebar subtree and skips entirely when there is nothing to show.
- **Four architecture debts cleared** — the two largest files split by responsibility, brittle source-text test guards replaced with behaviour assertions, and a cross-`apply` defence added.
- **Housekeeping** — unreferenced dead code removed, three copies of the same helper merged, and the time parser lifted out of the command layer.
- **Second round of housekeeping** — the compat layer split by reader, the sidebar presence split into three pieces, and three dictionaries' placeholder logic merged.
- **Build, verify and most test scripts migrated from `.mjs` to `.ts`** — they now enter type checking for the first time.

## 1.15.1 — 2026-11-30

- **fix** **提醒到点前，dock 里的进度条在「收起 → 等一会儿 → 展开」后停在旧位置**（#202）。列表常驻 DOM
  （为了 `aria-controls` 永远指向真实目标），收起不会卸载行；而进度条的动画相位是在挂载那一刻
  冻结的——两个机制相撞，展开后相位还是收起那一刻的。现在改用显式相位版本号：展开边沿 +1，
  进度条在 effect 里据此重取相位，不依赖「React 会不会在 key 变化时重建子树」这种框架内部行为。

- **fix** **定时面板打开后焦点没进面板，键盘用户 Tab 会走到面板后面的元素**（#204）。焦点是副作用不是
  渲染结果：面板打开时 `document.activeElement` 还是点击前的输入框，屏幕阅读器根本不会念 dialog
  内容。现在打开即把焦点搬进面板；关闭时**只在「焦点仍在面板内」才归还**——用户在面板外点过或
  自己挪走了焦点，就不再拽回时钟按钮。Esc 也不再抢键。

- **fix** **宿主某帧没给 input 快照时，定时面板与按钮整棵子树会消失**（#203）。`useInput` / `useProjection`
  在类型上是可选宿主标准件，旧实现按「这一帧有没有」分支调用，槽位数从 N 变 N-1，React 抛
  `Rendered more/fewer hooks than during the previous render`，用户看到入口直接不见了、也没有报错。
  现在槽位恒定（`useStableHook`）。

- **fix** **同一条待发提醒可能投递两次**（#203）。旧实现把待发队列放进 state 并让它当投递 effect 的依赖：
  一条成交 → setState → 重渲染 → cleanup 把 `cancelled` 置真 → 正在 await 的下一条回来时**不**
  removePending，但命令已经送达 → 恢复网络后又投一遍。现在按 `clientSeq` 幂等。

- **fix** **`create` / `edit` 半落根**（#205）。flush 失败分支此前只撤 sidecar，内存日志里的端态停在
  「create 在、所有权没了」，下一次冷恢复会折出一条无人认领、扫描器也不认的条目。现在日志侧
  成对回滚。

- **fix** **`every_seconds` 的三处说法互不一致**（#198）：声明、准入、回执各说一个数。现在统一取严
  **300**（`MIN_EVERY_SECONDS`，与 `MAX_AFTER_SECONDS` 同处），并本地化上游错误码。

- **fix** **写路径上的回执语言会跨微任务丢失**（#197）。写路径排在 `tails.get(agent).then(operation)` 的
  微任务里，入口的 `finally { leaveLocale() }` 在 `return` 那个 promise 之后立刻弹栈，事务体起跑时
  栈已空，`locale:'en'` 就丢了。现在事务体内回执钉住入口字典。

- **fix** **改了「时钟图标风格」之后，已经显示在侧栏的 badge 停在旧图标上**（#200）。badge 的 SVG 是
  `innerHTML` 一次性注入的字符串，对账分支只比 `data-state` / `aria` / `title`，风格不在判据里。
  现在风格变化后重画已注入的 badge。

- **fix** **设置卡的两处 `aria-label` 把中文写进了源码**（#201）。它拼的是 `${t(labelKey)}说明`，中文藏
  在模板串插值的尾巴上，原有护栏两类都抓不到。现在改成带参键，并补上护栏的三类盲区。

- **fix** **跨内核矩阵页的表头少一列**（#208）。`badge` 这一面进了判据、进了 manifest、进了每行格子，
  唯独没进表头——看起来是「4 列表头 + 5 列数据」，第四张图挂在一个没有列名的格子里。现在补上
  并加了「表头列数 = 每行格数」的结构断言。

- **perf** **冷唤醒热路径不再枚举整个 sidecar 目录**（#199）。`hasOverdueEntry` 只为回答「这一个会话有没有
  到期条目」就走了 `listOwnershipSnapshots()`：`readdirSync` + 每个 sidecar 两次 `statSync`，
  实测 **0.86 ms/次**，而单会话读只要零头。现在按会话直读。

- **perf** **成本曲线上的三件事一起收**（#207）：已消化条目 60 秒后出列不再永久滞留、空 sidecar 删除、
  fold 代数按会话、镜像复用调用方的 fold。每件单看都「现在不疼」，叠起来随会话寿命线性增长。

- **chore** **跨内核矩阵进 CI**（#208）：红与「未判定」分开呈现，不再混成一个「失败」。
- **chore** **`npm test` 统计 skipped 并加 `--require-no-skip` 严格档**（#208）。此前 4 条真对端用例
  在 worktree 里静默 skip，一条从不跑的测试比没有测试更糟。
- **chore** **`prepublishOnly` 串上 `check:release`**，发布前的包内容自检不再靠人记得跑。
- **chore** **`verified-on` 台账改成 `.mjs` + JSDoc**，脱离 tsconfig 失明；台账测试改读 `package.json`，
  每发一版不再固定红一条。
- **chore** 抽 `scripts/lib/playwright-loader.mjs` 统一 playwright 解析；删掉全仓零引用的
  `verify-clock-progress.mjs`；`build-artifact-shape` 去掉被共享夹具替掉的未用导入。
- **fix** **两个标签页同时发 `/later` 时，回执可能变成对方那种语言**（架构评审 A-1）。命令面与工具面
  各自维护一份语言栈，而判据是「此刻栈顶是什么」——宿主的 `CommandService.execute` 逐调用独立
  `await`，于是 A 压 en → 挂起 → B 压 zh → A 恢复后读到 B 的 zh。回执语言随机跳、不报错。
  根因是用**进程级栈**表达「这次调用属于哪种语言」：栈只能回答「此刻谁在最上面」，回答不了
  「哪一次调用」。现在合并成一份作用域（`src/locale-scope.ts`），改用 `AsyncLocalStorage` 按异步
  调用链保存，链与链之间互不可见；顺带消掉同进程里「命令面英文、工具面中文」的分叉。
  导出面逐项不变（`enterCommandLocale` / `currentHostLocale` 等旧名字原样再导出）。

- **perf** **settings 读取从「每次现算」改成「快照 + 事件失效」**（架构评审 A-2）。`getSettings()` 是
  热路径读点，一次投递读 2~4 次，而每次读都要走宿主的 `settings.describe()` —— 它遍历**全部**插件
  条目、每条再序列化一次 schema 并投影两次表单。真内核实测（0.2.2-rc.5、13 个可配置条目）
  **5.09 ms/次**，等于单次投递白烧 10~24 ms 的同步 IO。缓存后同场景 describe 调用从 5 次降到 1 次。
  失效判据是**事件**（`settings/document-updated` 命中本插件条目 id），不是时间；没有写入口、
  因而不会发这个事件的服务上**不缓存**（宁可慢，不可陈旧）。缓存挂在 settings 子 fiber 闭包里，
  热重载后不会拿到上一代实例的快照。

- **perf** **回算老条目的到期时刻不再枚举整个 sidecar 目录**（架构评审 A-3，`#199` 的同一条曲线漏掉的
  第二份实现）。`resolveScheduledAt` 只为读**一条**条目的 `createdAt` 就调 `listOwnershipSnapshots()`；
  实测（261 个 sidecar 文件）全目录扫 **2.02 ms/次** vs 单键读 **0.003 ms/次**，约 670 倍，而扫描器
  每轮为每一条缺时刻的老条目都会调它。现在走 `getOwnership` 单键读，两个读法共用同一个
  `readFresh` 缓存，口径不会分叉。

- **fix** **本地暂存的「已同步」判据把 prompt 文本当身份，会静默删掉还在等重投的提醒**。用户建了两条
  同名的「喝水」（+30m 与 +2h），前者被投影看见后，后者也被判已同步而从 localStorage 删除。
  理想判据是创建回执里的 schedule id，但宿主没有这条通道（`normalizeResult` 只保留
  `{kind, text, sourceEventSeq}`，更上游的 session-controller 还把整个结果压成 `{matched}`），
  所以改成从载荷反推：`at` 类按 `epochFromLocal` 算出与宿主逐位相同的瞬时做精确比对，`after` 类
  给单边下界 + 10 秒容差（吸收浏览器与宿主进程的时钟偏差），并加一对一配对防止一条投影项批量清掉
  多条暂存。错判方向刻意偏向「保留」：误留不丢数据，误清才静默丢失。残留失效面（同 prompt +
  同 `after_seconds`）写在源码注释里，没有假装解决。

- **docs** **三份「改代码前先看」的入口文档与代码对齐**（架构评审 B-8）。`architecture.md` 的目录树
  当时只列了 30 个模块而 `src/` 已有 89 个源文件；`03-api-reference.md` 里 `nextCustomTarget` /
  `toUtcString` 两个函数**从未落地**、`nextSmartTarget` 的签名少了 `timeZone`、ID 分配还写着旧版的
  递增序号；`02-data-model.md` 把持久化路径写成 `events.jsonl`（真实布局是
  `session.v<N>.jsonl.zstd`，当前格式版本 4），而所有权/暂停留档走 sidecar
  `plugin-state/later/<sessionId>.json`、投影 `stateVersion` 已到 5 —— 这三件事一个字都没写。
  现在按源码取证逐条改正，并新增 `tests/docs-architecture-tree.test.ts`：树里每个路径都必须真实存在，
  `src/` 下每个源文件也必须在树里被提到，六个职责分组标题缺一不可。这条守卫在四条分支合并时
  立刻抓到了本次新增的 `src/locale-scope.ts` 没补树 —— 它挡的正是「漂移本身」。


## 1.15.1-beta.0 — 2026-11-26

- **fix** **提醒到点前，dock 里的进度条在「收起 → 等一会儿 → 展开」后停在旧位置**（#202）。列表常驻 DOM
  （为了 `aria-controls` 永远指向真实目标），收起不会卸载行；而进度条的动画相位是在挂载那一刻
  冻结的——两个机制相撞，展开后相位还是收起那一刻的。现在改用显式相位版本号：展开边沿 +1，
  进度条在 effect 里据此重取相位，不依赖「React 会不会在 key 变化时重建子树」这种框架内部行为。

- **fix** **定时面板打开后焦点没进面板，键盘用户 Tab 会走到面板后面的元素**（#204）。焦点是副作用不是
  渲染结果：面板打开时 `document.activeElement` 还是点击前的输入框，屏幕阅读器根本不会念 dialog
  内容。现在打开即把焦点搬进面板；关闭时**只在「焦点仍在面板内」才归还**——用户在面板外点过或
  自己挪走了焦点，就不再拽回时钟按钮。Esc 也不再抢键。

- **fix** **宿主某帧没给 input 快照时，定时面板与按钮整棵子树会消失**（#203）。`useInput` / `useProjection`
  在类型上是可选宿主标准件，旧实现按「这一帧有没有」分支调用，槽位数从 N 变 N-1，React 抛
  `Rendered more/fewer hooks than during the previous render`，用户看到入口直接不见了、也没有报错。
  现在槽位恒定（`useStableHook`）。

- **fix** **同一条待发提醒可能投递两次**（#203）。旧实现把待发队列放进 state 并让它当投递 effect 的依赖：
  一条成交 → setState → 重渲染 → cleanup 把 `cancelled` 置真 → 正在 await 的下一条回来时**不**
  removePending，但命令已经送达 → 恢复网络后又投一遍。现在按 `clientSeq` 幂等。

- **fix** **`create` / `edit` 半落根**（#205）。flush 失败分支此前只撤 sidecar，内存日志里的端态停在
  「create 在、所有权没了」，下一次冷恢复会折出一条无人认领、扫描器也不认的条目。现在日志侧
  成对回滚。

- **fix** **`every_seconds` 的三处说法互不一致**（#198）：声明、准入、回执各说一个数。现在统一取严
  **300**（`MIN_EVERY_SECONDS`，与 `MAX_AFTER_SECONDS` 同处），并本地化上游错误码。

- **fix** **写路径上的回执语言会跨微任务丢失**（#197）。写路径排在 `tails.get(agent).then(operation)` 的
  微任务里，入口的 `finally { leaveLocale() }` 在 `return` 那个 promise 之后立刻弹栈，事务体起跑时
  栈已空，`locale:'en'` 就丢了。现在事务体内回执钉住入口字典。

- **fix** **改了「时钟图标风格」之后，已经显示在侧栏的 badge 停在旧图标上**（#200）。badge 的 SVG 是
  `innerHTML` 一次性注入的字符串，对账分支只比 `data-state` / `aria` / `title`，风格不在判据里。
  现在风格变化后重画已注入的 badge。

- **fix** **设置卡的两处 `aria-label` 把中文写进了源码**（#201）。它拼的是 `${t(labelKey)}说明`，中文藏
  在模板串插值的尾巴上，原有护栏两类都抓不到。现在改成带参键，并补上护栏的三类盲区。

- **fix** **跨内核矩阵页的表头少一列**（#208）。`badge` 这一面进了判据、进了 manifest、进了每行格子，
  唯独没进表头——看起来是「4 列表头 + 5 列数据」，第四张图挂在一个没有列名的格子里。现在补上
  并加了「表头列数 = 每行格数」的结构断言。

- **perf** **冷唤醒热路径不再枚举整个 sidecar 目录**（#199）。`hasOverdueEntry` 只为回答「这一个会话有没有
  到期条目」就走了 `listOwnershipSnapshots()`：`readdirSync` + 每个 sidecar 两次 `statSync`，
  实测 **0.86 ms/次**，而单会话读只要零头。现在按会话直读。

- **perf** **成本曲线上的三件事一起收**（#207）：已消化条目 60 秒后出列不再永久滞留、空 sidecar 删除、
  fold 代数按会话、镜像复用调用方的 fold。每件单看都「现在不疼」，叠起来随会话寿命线性增长。

- **chore** **跨内核矩阵进 CI**（#208）：红与「未判定」分开呈现，不再混成一个「失败」。
- **chore** **`npm test` 统计 skipped 并加 `--require-no-skip` 严格档**（#208）。此前 4 条真对端用例
  在 worktree 里静默 skip，一条从不跑的测试比没有测试更糟。
- **chore** **`prepublishOnly` 串上 `check:release`**，发布前的包内容自检不再靠人记得跑。
- **chore** **`verified-on` 台账改成 `.mjs` + JSDoc**，脱离 tsconfig 失明；台账测试改读 `package.json`，
  每发一版不再固定红一条。
- **chore** 抽 `scripts/lib/playwright-loader.mjs` 统一 playwright 解析；删掉全仓零引用的
  `verify-clock-progress.mjs`；`build-artifact-shape` 去掉被共享夹具替掉的未用导入。

## 1.15.0 — 2026-11-20

- **chore** 发布包瘦身：排除 `lib/types` 的类型声明（.d.ts），**运行期功能与之前完全一致**。

  tarball 211.8→**196.4 KB**（-7%）、解包 759.9→699.9 KB（-60 KB）、73→41 文件。
  `lib/types` 是 TypeScript 声明，运行时与宿主都不读；跨代类型测试读的是本地构建产物，
  不受影响。`files` 用负向模式 `!lib/types`，并移除指向它的顶层 `types` 与
  `exports["."].types`（保留 `main`/`exports["."].import`/`./client` 运行时入口）。

  取舍如实记：**这不影响运行期，但会断掉 TypeScript 使用者的类型解析** —— 包里不再有
  `index.d.ts`，`import type {...} from 'dsh-later'` 会报 `TS2307`。判断依据是本仓没有任何
  下游 TS 代码引用本包类型、README 也未承诺类型导出；若后续需要，把 `types` 字段与
  `lib/types` 一起恢复即可（两者必须同时存在，只留一个反而更差）。

  另一条候选杠杆 **minify client.js** 被否决：本仓有 4 个「读 lib/client.js 文本」的守护
  测试，minify 会使其变红——可读产物是守护契约的一部分。故不 minify（build.mjs 有注释）。

  配套：`scripts/ui-matrix/instance.mjs` 的插件副本拷贝理解 `!` 排除（镜像 npm pack），
  `tests/ui-matrix-harness.test.mjs` 同步断言「排除项不进副本」；新增
  `tests/package-slim.test.mjs` 反向锚点锁定该决定。

  验证：1007 测试全绿、typecheck 0 错、`check:release`/`check:lib-reach` 通过、
  当时的 14 代矩阵绿 14、UI 面（rc.4）按钮/dock/面板/badge 齐全 `错误=0`。
  （「14 代」是那次提交时的事实；台账次日因 rc.5 前进到 15 代，见下一条。）

- **chore** 跟进内核 `next` 轨前进到 `0.2.2-rc.5`：验证并登记，**零代码改动**。

  内核 `latest` 与 `next` 双双前进到 `0.2.2-rc.5`。这次的 diff 口径比 rc.4 更硬：不只看
  「运行时产物」，而是把 8 个 kernel-scoped 包（agent / commands / llm / schedule /
  session / session-projection / settings / tools）的 tarball 解包后逐文件比对 ——
  除 `package.json` 里的版本号与内部依赖指针外**零文件差异**。主包 `dsh` 的 `lib/`
  同样零差异，唯一有实质内容的是文档（新增一篇讲 web 搜索默认提供方变更的
  upgrade guide，与本插件无关）。

  对 1.14.0 跑 mount/function/type/gate/UI 五面全绿（投递 `spliced=1 dispatch=Y`、
  已关闭会话同样、子会话不该投、`at 形状 5/5`、type 换线 19 处通过、gate 双 pass、
  UI `按钮=Y dock=1 面板=Y badge=1 错误=0 警告=0`）。

  因代码零改动且 peer / engines 同段已覆盖，**不需要发新插件版**；把 rc.5 登记进
  `KERNEL_GENERATIONS` 与 `VERIFIED_ON['1.14.0']` 后，`npm run sync:tags` 对账从
  「latest / next 两条通道均未判定」回到「三条通道全指 1.14.0」——登记前那两条通道
  是拒绝执行的（内核前进后没有任何插件版本在新代次上验证过），这正是该脚本设计上
  「绝不回退到 latest」的意图。

  台账现为 15 代。

- **chore** 跟进内核 `next` 轨前进到 `0.2.2-rc.4`：验证并登记，**零代码改动**。

  内核 `next` 从 rc.3 前进到 rc.4。逐包 diff（schedule / primitives / agent / commands /
  session / settings）运行时产物零差异；对 1.14.0 跑 mount/function/type/gate/UI 五面全绿
  （投递 `spliced=1 dispatch=Y`、type 换线 19 处通过、gate 双 pass、UI `错误=0 警告=0`）。

  因代码零改动且 peer 同段已覆盖，**不需要发新插件版**；但把 rc.4 登记进
  `KERNEL_GENERATIONS` 与 `VERIFIED_ON['1.14.0']`，使 `next` 通道继续指向 1.14.0。
  `npm run sync:tags` 对账：`next → 1.14.0（kernel@next = 0.2.2-rc.4）`，已是目标状态。

  顺带修正 `verified-on.ts` 的登记纪律：已发布版本在**真实验证通过**后可以追加新代次
  （不必发版），禁止的只是「没验证就声称支持」。

- **feat** 发布通道 tag 跟随内核 dist-tag：`latest` / `next` / `alpha` 三条对齐。

  内核用三条轨分发（`latest`→0.2.2-rc.1、`next`→0.2.2-rc.3、`alpha`→0.2.2-alpha.3），
  插件此前只有 `latest` 一条——用户跟着 `next` 或 `alpha` 轨用内核时没有配套的安装句柄。

  现在三条通道都有，且**由验证事实推导**而不是人记：

  | 你要做什么 | 命令 |
  |---|---|
  | 跟稳定线 | `npm i dsh-later@latest` |
  | 跟候选线 | `npm i dsh-later@next` |
  | 跟早期开发线 | `npm i dsh-later@alpha` |

  `npm run sync:tags` 先查内核在该通道上当前指向哪一代，再从新台账
  `scripts/lib/verified-on.ts`（版本 → 验证过的代次）里挑**在该代上验过的最高插件版本**。

  ⚠️ **没有验证过就报「未判定」并拒绝执行，绝不回退到 `latest`** —— 回退会让用户以为
  装上了配套版本，实际没有。这是本功能与「随便打个 tag」的区别。

  台账住在 `scripts/lib/` 而不是 `src/`：它只被构建脚本与测试使用，宿主动态不加载它；
  放进 `src/` 会产出 `lib/verified-on.js`，而 `check:lib-reach` 要求每个产物都能从
  `lib/index.js` 走到——那个产物永远走不到。**没有**为了消告警让宿主模块去引用它，
  那是伪造依赖，比告警本身坏。

- **test** 新增 `tests/channel-tags.test.mjs`（12 条）：`VERIFIED_ON` 的代次必须在
  `KERNEL_GENERATIONS` 里、未验证时返回 `undefined`、同通道多版挑最高、版本比较按数值
  而非字典序、未知通道名抛错、通道 tag 不被误判成「应回收」。

  变异自证：让未验证时回退到 `latest` → 7 条红；把版本比较改成字典序 → 3 条红；还原转绿。


- **feat** `0.2.2-rc.3` 启用代际安装句柄 `dsh-later@dsh-0-2-2-rc-3`（issue #168 收尾）。

  内核三轨分发后，`npm i dsh-later` 装的是 `latest`（在 0.2.2-rc.1 上验证），而想用 `next`
  轨内核（0.2.2-rc.3）的人此前没有对应句柄。现在 `TAGGED_GENERATIONS` 收进这一代，
  句柄由 `npm run sync:tags` 与台账机械对账。

  README 中英两版的代次表各加一列「安装句柄 / Install handle」，只对已验证并打过 tag 的代次
  填值，其余为 `—`，并说明了句柄的含义与「为什么不是每代都打」。

- **test** `tests/generation-tags.test.mjs` 增到 10 条：新增两条钉住 README 与白名单
  **双向一致**（白名单里的每代都要出现在两版 README；README 里的每个句柄都必须在白名单与
  台账里）。带变异自证：把 README 的句柄改成不存在的版本 → 5 条红；把白名单清空 →
  3 条红；还原后转绿。


- **feat** 支持 `0.2.2-rc.3`（内核三轨分轨后的第一枚 `next` 轨代次）。

  内核开始三轨分发：`latest`=0.2.2-rc.1、`next`=0.2.2-rc.3、`alpha`=0.2.2-alpha.3。
  「最新的 rc」不再等于「`latest` 装的版本」，插件对哪一代验证过必须分开声明。

  这一代对本插件**没有新的破坏性变更**（`dsh-schedule` 四个关键导出都在、
  primitives 与 rc.2 一样没有 `useAnchoredPosition`、`sessionApi` 仍是 `own-events`）。
  五面实测全绿后入表，台账现在 13 代。

  ⚠️ 入表标准没有放宽：本代**先**跑完 mount/function/type/gate/UI 五面才写进 `KERNEL_GENERATIONS`。

- **feat** 新增 `npm run sync:tags`：代际 dist-tag 的机械推导（issue #168）。

  与 `KERNEL_GENERATIONS` 台账一对一，延续 `sync-peer-matrix` 的「不手抄」原则。
  **默认只读**，`--apply` 才写；白名单里有但**台账里没有**的代次会被拒绝；
  线上多出来的 `dsh-*` tag 会被标记为应回收；非 `dsh-` 前缀的 tag 不归它管。

  这个脚本的设计约束直接来自一次真实事故：2026-11-16 我用
  `npm dist-tag add … --dry-run` 验证 tag 名合法性，**`--dry-run` 没被忽略，真的写进了
  registry** —— 一个从未验证过 rc.3 的版本被钉上了 `dsh-0-2-2-rc-3`，等于对外声称
  「验证过了」；而当时的 token 是「绕过 2FA 的 Granular Token」，能加不能删。

  所以脚本把「查」与「写」拆成两个开关、并拒绝给未入表的代次打 tag —— 用机制防止
  「先打 tag 后补验证」，而不是靠人记得先验证。详见 `docs/verification.md`。

- **test** 新增 `tests/generation-tags.test.mjs`（8 条）：命名规则、纯函数只读、
  `dsh-*` 回收、不碰非 `dsh-` tag、以及「默认模式不含 `--apply`」的源码级护栏。


- **fix** 时间输入的三处缺陷：超大时长会抛异常、错误文案不跟语言、提示里的示例用不了。

  三个都是补 6 门语言之后排查出来的，共同点是**只有真跑才暴露**。

  1. **超大相对时长让 `toISOString()` 抛 `RangeError`。** `after_seconds` 原来只校验
     「正整数」，没有上限；`/schedule +999999999999m` 折出来的 epoch 超出 `Date` 的合法
     区间，而 `projection.ts` / `runtime.ts` 那几处 `toISOString()` 没有任何 try 住它。
     工具侧传 `after_seconds: 1e15` 是同一个洞的另一个入口。现在统一用
     `MAX_AFTER_SECONDS`（100 年）拦在解析器与 `validateCreateInput` 两处。

  2. **解析错误文案恒为中文。** 函数体里几十处回执走 `tr()`，而 `tr()` 读作用域栈、
     不读 `options.locale`。命令 handler 那侧有 `withLocale` 包着，所以只有**从工具或
     测试直接调**时才暴露：传了 `locale: 'de'` 仍然吐中文提示。现在传了 locale 就进入
     作用域（`try/finally` 保证弹栈），两种调用方式行为一致。

  3. **错误提示里的示例是中文，且其中一条解析不了。** 各门提示原本都写着
     `30分钟后、明天9点`；`ja` 那门还写着「明日9時」，而词表只认中文的「点」——
     **提示承诺了一个不支持的写法**。现在各门列自己的写法，并让 `時` 与 `点` 都认。

  另外发现提示里的绝对日期示例 `2026-08-21` **已经过期**：用户照抄会被「目标时间已过去」
  拒掉。现在改成格式说明 `<年-月-日> <时:分>`，不再是能照抄就会过期的实例。

- **test** 新增 `tests/time-input-bounds.test.mjs`（11 条）。最有价值的一条不是断言
  「文案长什么样」，而是**把提示里的写法抽出来真跑一遍**：提示承诺的每个示例，解析器
  都必须真的接受。提示与实现会各自演进并悄悄脱节，这条把两侧钉在一起。

  变异自证：去掉上界、或把上界压到 60 秒，各有 5 条立刻红；还原后转绿。
  另有一条守护 `resetCommandLocaleForTest`——它原本是无人调用的孤儿导出（整理时发现），
  补上用例让它有了实际守护对象。


- **feat** 时间写法支持 8 门语言的自然表达（不只中文）。

  之前解析器只认**中文口语**（`明天9点`、`30分钟后`、`半小时后`）与语言无关的语法糖
  （`+30m`、`1532`、`15:32`）。界面补齐 8 门之后，这个不对称变得荒谬：非中文用户的界面上
  写着「中文形式也接受」，而**他们自己语言的写法反而解析失败** —— 德语用户写
  `morgen 9 Uhr` 拿到的是「无法识别的时间格式」。

  现在各门都能用自己的说法：

  | 语言 | 相对时长 | 日词 | 时刻 |
  |---|---|---|---|
  | en | `in 30 minutes` | `tomorrow` / `day after tomorrow` | `9am` / `9:30pm` |
  | de | `in 30 Minuten` | `morgen` / `übermorgen` | `9 Uhr` / `9:30 Uhr` / `9 Uhr 30` |
  | es | `en 30 minutos` | `mañana` / `pasado mañana` | `9:00` |
  | fr | `dans 30 minutes` | `demain` / `après-demain` | `9:00` |
  | ru | `через 30 минут` | `завтра` / `послезавтра` | `9:00` |
  | pt | `em 30 minutos` | `amanhã` / `depois de amanhã` | `9:00` |
  | zh / ja | `30分钟后`（不变） | `明天` / `后天` | `9点半` / `9:30` |

  词表抽到 `src/time-words.ts`（每语言一个纯数据对象），不再散在 `commands.ts` 的正则里。
  **刻意不做「8 门全认」**：各门只认自己那套，否则德语用户的 `morgen` 可能被别的语言抢走，
  错误提示也没法说清「你这门支持什么」。未收录的 locale 回退中文，与 `hostDictFor` 同规则。

  `ja` 复用中文词表：两者都用汉字，`9時`/`9:30` 的处理一致，分开维护只会让改动漂移。

- **test** 新增 `tests/multilang-time-words.test.mjs`（11 条），钉住三层：
  各语言正向能解析、语言之间不互相抢词、既有中文与语法糖行为零回归。
  另有一条**词表结构护栏**：日词里「长词不能以短词开头且排在后面」——
  匹配是 `startsWith` 顺序试的，把 `morgen früh` 排在 `morgen` 之后会让长词永远匹配不到。
  当前 7 张表都没有这种关系，这条是为**以后加词**准备的（带变异自证）。

- **fix** 命令面板里的 `/schedule`、`/later` 等条目文案不再溢出。

  #165 把命令描述接进字典时，顺手把大段语法说明塞进了 `description` 与 `input.hint`：

  | 键 | 改前（最长一门） | 改后 |
  |---|---|---|
  | `quickLaterDesc` | 598 字符（ru） | 99 |
  | `quickScheduleDesc` | 399（es） | 93 |
  | `quickLaterHint` | 170（ru） | 75 |
  | `cmdListHint` | 183（fr） | 54 |

  宿主自己的命令描述最长只有 35 字符，这批最长到了 **17 倍**，于是 `/later` 一行在
  命令面板里被截断（用户实测反馈：`...会展...` 之后就没内容了）。

  原文本身也不是错的，是**放错了地方**：那些语法枚举属于 README 与输入框提示，
  不该挤在单行摘要里。现在每门压到一句能读完的话，示例词（`+30m`、`1532`、
  `30分钟后`、`明天9点`）按既有约定原样保留。

  ⚠️ 一处失败教会我们保留什么：`cmdListHint` 初次精简时把「回车一次认领、再回车一次
  执行」压成了「回车两次执行」，`tests/slash-command-input.test.mjs` 立刻判红——
  那是内核 `matchEnter` 的认领规则，用户必须知道。已按断言原文恢复该措辞。

  实测：`/later` 提示行宽 719px / 容器 766px（`overflow: false`）；8 门用 canvas
  实测最宽的是德语 565px，仍有余量。

- **fix** 设置页导航里本插件的条目名不再只认中英两门（issue #169）。

  现象：宿主切到日语/德语/俄语时，设置页左侧导航写的是 `定时提醒`，而同屏卡片正文
  是完整的 8 门（`予約ボタンを表示` / `保存` / `高度な書き方`），一条导航在两个语言之间劈叉。

  根因不是漏翻，是**就地折叠**：`label()` 里写死了 `active === 'en' ? 'Session Scheduler'
  : '定时提醒'`。#165 补齐 8 门时把卡片正文搬进了字典，却漏了这一行；而 `title` 键在
  8 门字典里**早就有值**，缺的只是取用它。

  修法一行：`label: () => (cardT === undefined ? settingsDicts.zh.title : cardT('title'))`。
  降级分支保持不变（旧宿主无 locale 服务 ⇒ 中文，这是 README 对外承诺的语义），
  只是把「有 locale 服务」那一支从两门硬编码换成查字典。

  ⚠️ 顺带说明：`label: () => …` 这个 **thunk 形状本来就是对的**，宿主的
  `dsh-client-ui-settings-general` 自己也是这么写的（`label: () => t('general.nav')`）；
  它会被 `resolveSlotLabel` 解析，并随 `slots` 与 `locale` 两路订阅重算 ⇒ 切换语言
  不刷新页面即生效。错的只是 thunk 体内折叠了两门。

- **test** 护栏补上「函数值里的可见属性」这个盲区。

  #166 的护栏判据是 `message:` / `text:` 后面**直接跟字面量**，于是 `label: () => { …
  return '中文' }` 这种形态完全扫不到 —— 中文在 `return` 里，不在属性名后面。两处盲区叠加
  （属性名白名单不含 `label`；正则要求字面量紧邻属性名），正好放过了 #169 那一行。

  现在：白名单加上 `label` / `title` / `hint` / `placeholder` / `description` / `tooltip`，
  并新增「可见属性的值是函数时，往函数体里看一小段」的判据。带注入自证——把 #169 的
  原始形态喂进去必须变红，注释里的中文不得误报，走字典的写法不得误报。


## 1.14.0 — 2026-11-13

- **fix** 补上上一轮漏掉的 13 处用户可见回执（issue #165 的收尾）。

  #165 把界面词条补齐了 8 门，但**非插槽渲染路径**还有一批中文字面量没接字典：
  - `src/runtime.ts` 9 处：插话/暂停/恢复失败时的回执（`调度器已停止。`、
    `投递未确认，且重新挂回失败…` 等），经命令层 `` `${code}: ${message}` `` 直接显示给用户；
  - `src/index.ts` 4 处：三个工具的 `exec.agent !== agent` 守卫（`操作失败。`）
    与 `no_runtime`（`该会话尚未挂载用户调度器。`）。

  这些是**返回值**不是日志——德语/俄语用户点「插话发送」失败时看到的仍是中文。
  现在走 9 个新键（`errRt*` / `errToolAgentMismatch` / `errToolNoRuntime`），8 门齐全。

  取 locale 的方式：`runtime` 对象跨多次调用存活，不能沿用 `user-tools.ts` 的
  作用域栈，改为每次现取 `ctx.get('locale')?.getSnapshot().active`（**不能**写进 `inject`，
  否则整条 fiber 卡在 pending），拿不到回退中文。

- **test** 新增 `tests/i18n-hardcoded-guard.test.mjs`：扫描 `src/` 里
  `message:` / `text:` 位置上的中文字面量，出现即判红。

  为什么要这条：i18n 的失败方式很特殊——**测试全绿、界面照样给用户看中文**。
  上一轮那 13 处当时一条测试都没红，因为没有任何断言在盯「这个位置该不该走字典」。
  护栏刻意**只**盯这两个属性，不看 `logger.warn` / `throw new Error`（诊断给开发者看，
  保持中文可读性更重要），也不要求把日志"清零"。带变异自证：把一条回执改回中文时，
  护栏立刻红并指出 `runtime.ts:353`。


- **feat** 界面文案补齐 DSH 的**全部 8 种语言**（zh / en / ja / es / fr / de / ru / pt）。

  之前只有中英两份：用户把界面语言切到日语/西班牙语/法语/德语/俄语/葡语时，
  面板、设置卡、工具回执一律显示**英文**（宿主回退链 `ja → en`）；更糟的是，
  工具与命令的**错误回执**是硬编码中文，连英文回退都没有——非中文用户会直接看到中文报错。

  现在：
  - 三类词条（宿主 `src/locales/host.ts` 112 键、客户端 UI `src/client/locales/ui.ts`
    88 键、设置卡 `src/client/locales/settings.ts` 63 键）各自 8 门齐全，
    每门外形都用 `{ [K in keyof typeof zh]: string }` 在**编译期**锁住键集——
    漏一个键是 tsc 报错，不会静默回退。
  - 工具错误回执（32 处）、命令回执与解析拒绝提示（52 键）、命令描述与 `input.hint`
    全部接进字典。`.hint` 里的**输入示例**（`1532`、`+30m`、`30分钟后`）8 门一律保持原文：
    那是用户要照抄进输入框的字符串，翻译了解析器不认。
  - `formatRelative` 的措辞也进了字典。此前它只有 zh/en 两套，其余 6 门会把
    「约 1 小时后」原样印在德语/俄语界面上。

  ⚠️ **`ja` / `es` / `fr` / `de` / `ru` / `pt` 六门是机器初翻，未经母语审校**，只做过三项
  机械校验：占位符逐字保留、专有名词（DSH / JSON / IANA / RFC 3339 / 命令名 / kind 名）不译、
  无零宽字符。措辞生硬属预期，修正请直接改对应语言文件，不要为「看起来一致」去改别的语言。
  每个机器初翻文件头都有同样的状态声明。

  一处实现取舍：`formatRelative` 住在 `src/time-utils.ts`，那个模块**同时进 host 产物和
  client bundle**，所以在里面 import 8 门宿主字典会给客户端白搭约 118KB（当前整个
  client bundle 才 ~287KB）。改为由调用方传入措辞：宿主传 `hostDictFor(locale)`，
  客户端传 `relPhrases(t)`（`src/client/rel-phrases.ts` 做键名映射）。
  实测 client bundle 只增约 2KB。

- **fix** 两处只在真机跑起来才暴露的排版缺陷：英文成功回执曾渲染成 `15:14"喝水"`
  （引号缺前置空格，中文 `「」` 则不该有）；相对时间的括号曾用全角 `（in ~1 h）`
  （现已按语言走：中文全角，其余半角带前导空格）。

- **fix** `src/locales/index.ts` 曾是「宿主永不加载的死产物」（`check:lib-reach` 判红）。
  现在 `src/strings.ts` 经它取字典，入口真正被走到。


## 1.13.0 — 2026-11-13

- **fix** 定时面板的锚定在 `0.2.2-rc.2` 上退回为静态定位（issue #158）。那一代把
  `dsh-client-ui-primitives` 的 `useAnchoredPosition` 整个删掉，替代面是
  `useAnchoredMaxHeight`（只算高度）与 `usePointerGrace`（指针离开的关闭延迟），定位改由
  **CSS 锚点定位**承担（官方 `Menu` 的 portal 分支同款）。此前面板在新宿主上只能拿到
  `null`、退到静态 `bottom` 并关掉遮罩——不崩，但贴触发边、翻转、夹取全丢。

  现在按宿主能力分三档（`src/client/primitives-compat.ts` 的 `PANEL_ANCHOR_BACKEND`，
  加载期一次算出、整页恒定）：老代次透传 `useAnchoredPosition`；`0.2.2-rc.2` 起给触发元素
  写 `anchor-name`，面板用 `position-anchor` + `bottom: max(12px, calc(anchor(top) + 4px))`
  做上沿锚定与视口夹取，高度交给 `useAnchoredMaxHeight`；两者都没有才退到静态 `bottom` 并告警一次。
  两枚 API 同时存在时 `useAnchoredPosition` 优先——`0.2.2-rc.1` 的发布包确实两个都导出。

  `.ss-panel` 补 `bottom: auto`：`css-anchor` 档行内的 `top + height` 参与布局后，留着静态
  `bottom` 会把高度拉成 `auto`，面板从上沿往下铺满而不是贴着锚点往上长。

  真机取证：`0.2.2-rc.2` 上面板落在触发元素正上方（面板 `bottom` 537 = 触发元素 `top` 541 − 4px
  gap，左缘 955 = 955），`anchor-name` / `position-anchor` 双列一致；`0.2.2-rc.1` 走 hook 档时
  两者同为 198–536 / 955。守护测试 `tests/panel-anchor-backends.test.mjs` 用两个代次发布包的
  真实导出面（摘录见 `tests/fixtures/anchor-backends/`）钉住分派结论。

- **fix** root 判定在 `0.2.2-rc.2` 上全线失效，提醒到点不投（#158 后续）。那一代把
  `AgentRegistry.roots()` 整个删掉（rc.1 的实现是
  `[...store.values()].filter(e => e.owner === void 0).map(e => e.agent)`），rc.2 的 store entry
  **已没有 `owner` 字段**，只剩 `get(id)` / `list()`——注册表的 owner 关系在这一代不可见。
  本插件有 4 处依赖它：`src/index.ts` 的 `coldWakeRefusal`、`hasLiveRootAgent`、
  runtime 注册表的 `roots` 注入，以及 `src/runtime.ts` 的 `isLive()`。

  后果不是崩溃而是**静默失效**：4 处都在 try/catch 里，于是冷唤醒全判 `'not-root'`、
  `hasLiveRootAgent` 恒 false、runtime 拿不到 root 列表、`isLive()` 恒假——表现为
  `verify:kernels` 在 rc.2 上告警「runtime 未能驱动（root 判定未命中）」、投递 `spliced=0`。

  现在收成一条判据链（`src/upstream-compat.ts` 的 `isRootAgent` / `liveRootAgents`，两代共用一份）。
  **宿主有 `roots()` 就直接用**，逐字保持旧行为、不叠加任何本地判据：宿主文档写明 resume 出来的
  fork 子会话可以带着 `delegationDepth > 0` 被重新登记为顶层 root（*a resumed fork may still be a
  root*），先读深度会在 rc.1 上凭空多出一个旧版本没有的拒绝面。**没有 `roots()` 才**用会话头
  `delegationDepth` 补位，判据取「深度 > 0 或 `origin === 'subagent'`」任一命中即非 root。
  两个坑写在代码注释里：`parentSession` 不能当判据（普通 fork 也带它，用来判会误杀 fork 会话）；
  `delegationDepth` 是 optional 且**缺省即 0**，所以比较必须归一化，写成 `=== 0` 会把**所有**真
  root 判丢。浮点/脏深度归一成 0（判 root）是刻意的——丢 root 是静默故障，误挂一份 runtime 幂等可回收。
  任何异常一律不外抛。新增 `tests/roots-compat.test.mjs` 15 条用例，覆盖 rc.1 有 `roots` 与
  rc.2 无 `roots` 两种形状、深度缺省判 root、`list` 混有子代理时的过滤，以及
  `agents` 为 `undefined` / 方法抛错时不抛。

  实测（`node scripts/verify-across-kernels.mjs --steps mount,function,type,gate --no-install`）：
  rc.2 由 RED 转 GREEN——投递 `spliced=1 dispatch=Y`、已关闭会话 `spliced=1 dispatch=Y`、
  `at` 形状 5/5、type 换线 19 处两个 tsconfig 0 错、gate 本代与最新都 pass（修复前是
  `spliced=0 dispatch=N`、`tsconfig.json` 4 条）。老代次 `0.2.2-rc.1` / `0.2.1-rc.4` / `0.2.1-rc.2`
  仍 `spliced=1 dispatch=Y`，全量 12 代绿 12 / 红 0 / 未判定 0，**没有在 rc.1 上回退**。
  逐代明细与复跑方法见 `docs/verification.md` 的「rc.2 的 `AgentRegistry.roots()` 移除」一节。

- **feat** `0.2.2-rc.2` 入 `KERNEL_GENERATIONS`（现十二个代次）。入表标准仍是「装配功能 + 跨代 tsc
  两面都过」，rc.2 四面实测全绿后才登记。`peerDependencies` **无需改动**：rc.2 落在既有的
  `>=0.2.2-alpha.2 <0.2.3-0` 段内，`sync-peer-matrix` 报 already in sync。
  `devDependencies` 的固定代次在随后一次升级里也跟到了 rc.2（见下一节），本地编译与回归基准
  不再落后。README 两语的代次表同步。


## 1.12.2 — 2026-11-11

- **chore** 产物体积（issue #145 A 面）：三个各一行的构建口径改动。连同下面 A-5 的布局重排，
  整包 unpacked 从 1,189,762B 降到 567,218B（tarball 423,479B → 158,242B），这一条自身贡献的部分
  见 `docs/verification.md` 的分账表。
  1. `tsconfig.json` 开 `removeComments`：host 侧是逐文件 tsc emit、不 bundle 不 minify，维护注释
     原本原样进 `lib/*.js` 与 `lib/types/*.d.ts`。代价说清楚——**线上排障读 `src/`**，profile 里那份
     `lib/index.js` 不再带注释（决策记录见 `docs/design-decisions.md` §12）。
  2. `build.mjs` 的 client esbuild 加 `charset: 'utf8'`：界面文案里的汉字不再写成 `\uXXXX`。
     前提是送出侧声明 UTF-8，已取证：`dsh-client-modules` 的 `compose()` / `chunkResponse()` 与
     `dsh-host-frontend-static` 的 MIME 表都是 `text/javascript; charset=utf-8`。产物里剩下的 3 处
     转义全来自同一个正则字面量（控制字符），属 esbuild 文档写明的边界。
  3. `src/client/styles.ts` 的分区注释从 `COMPONENTS` 的字符串元素改成数组元素之间的 TS 注释：
     它们原先不是 JS 注释而是 CSS 文本，minify 与 `legalComments` 都动不了。注入的 CSS 里注释块
     60 → 1（15,014B → 200B），剩下那 1 条是 `corner-shape` 那条规则内的就地说明，按约定保留。
     等价性判据是「去掉注释、折叠空白后逐字节相等」，不是肉眼比对。
  基线取自合并点 `0be9b8d` 的 `lib/`，逐项数字与复跑方法见 `docs/verification.md`。

- **chore** `lib/` 里不再有宿主从不加载的模块（issue #145 A-5）：9 个只被客户端使用的模块
  （`attachment-failure` / `bar-geometry` / `bubble-marker` / `command-outcome` / `media-url` /
  `presence` / `schedule-facet` / `schedule-summary` / `schedule-summary-store`）从 `src/` 根目录
  移进 `src/client/`。它们原先被 `tsconfig.json` 的 include 一并收进 host 编译，产物白占发布体积
  却一次都不被加载。host 产物 js 从 32 个降到 22 个（净删 41,854B js + 38,546B d.ts）。
  新增 `npm run check:lib-reach` 门禁：`lib/` 里每个 host 产物都必须能从 `lib/index.js` 静态走到，
  以后再有 client-only 模块漏进 host 编译会直接判红。测试改为从源码读这 9 个模块
  （`scripts/transpile-module.mjs`），不再依赖它们进 `lib/`。

- **chore** 发布面收窄：`CHANGELOG.md` 不再随 npm 包发布（issue #145）。它是历史记录，从
  仓库与 GitHub 上照常可读。同一版本源码上实测 `npm pack --dry-run`：文件数 72 → 71，
  tarball 423,479B → 164,563B，unpacked 1,189,762B → 593,103B。
  `README.en.md`（35,022B）**保留在包内**，没有随这次裁剪移出：npm 会把项目根目录下所有
  `README*` 无条件收进 tarball，`files` 白名单与 `.npmignore` 都拦不住
  （npm 11.19.1 实测：`files` 删掉这一项、`.npmignore` 点名排除，它照样在包里，一个字节没省）。
- **chore** 新增 `npm run check:release`：真跑一次 `npm pack --dry-run --json`，断言包里
  **实际**带着 `SKILL.md`、`SKILL.en.md`、`lib/`、`icon.svg`、`cordis.patch.yml` 与
  `README.en.md`，且没有 `CHANGELOG.md`；另有 tarball 与解包体积的宽松上限。已接进 CI，
  在构建与测试之后。`SKILL.md` 缺席时插件照样能加载，只是模型侧的 skill 目录少一行，
  装上去才看得见，所以把这条从人脑里挪进 CI。
- **chore** 8 个 `@deepseek-ai/dsh-*` 的 peer 范围串按版本段合并：11 条（`dsh-commands` 12 条）
  区间写成 6 条（7 条），例如 `dsh-session` 的
  `>=0.1.7-rc.1 <0.1.8-0 || >=0.1.7-rc.2 <0.1.8-0` 合为 `>=0.1.7-rc.1 <0.1.8-0`。
  合并只在**同一版本段内**进行，段间空洞原样保留，所以可安装面逐点不变：新旧两串对每个
  版本段边界、段间空洞与段上界的判定结果完全一致（`tests/peer-range-fold.test.mjs` 逐条核对）。
  不合并的只有跨段的写法（比如把 0.1.2~0.1.7 写成一段），那会把 `0.1.3`、`0.1.4`、`0.1.6`
  这些从没验证过的预发布放进来，判据逐条判红。`engines.dsh` 与兼容层不变。

- **fix** 悬停卡的状态区从「并列」改成「合并」：有定时待发提醒的会话，卡片里不再单独显示
  宿主的「空闲」（issue #153）。「空闲」描述的是宿主 agent 没在跑 turn，对有提醒待发的会话
  它等于「没有别的事」—— 而恰恰有事。现在宿主空闲时把那一行换成定时读数（`有 1 条定时提醒，
  下次 40 分后`），宿主非空闲时（进行中 / 等待审批…）宿主行原样保留、插件行追加在后，
  无提醒时一个节点都不碰。
- **fix** 同一个 issue 下挖出的**更严重**一条：插件那行在真 GUI 里**从来没注入过**。
  `findHoverCard()` 只认 `body > firstElementChild` 的直接子节点，而真 DOM 是
  `body > span._portal_* > div._card_* > div.hoverContent`，状态行隔了两层。侧栏徽标一直正常，
  所以只测数据面的判据全都绿着。现在改成下钻找状态行容器（深度上限 5 作防御），
  识别只押形状不押构建期 hash 类名。这是本仓第二次栽在「把一次实测到的层级/属性写成永久
  假设」上（上一次是 `[draggable="true"]`），两次都记在各自的模块注释里。

- **fix** 冷会话到点投递**投成一次就把那个会话永久关掉**（issue #139，`0.2.2-alpha.3` 起的排查中带出）。
  - 根因不在投递侧，在**到期索引落后于日志**：一次性提醒派发后只往会话日志写 `dispatch`，sidecar 的
    `OwnedEntry.scheduledAt` 原样留着；宿主级扫描器只看 sidecar，于是把这条**已投递**的提醒永远看成
    「到期未消化」→ 退避 1s→2s→4s… → 5 次后 `gaveUp`，并打一句**假的**「已停止自动唤醒」告警。
    `every` 同理：`scheduledAt` 从不推进，所以**即使每次投递都成功**，失败计数照样涨到 `gaveUp`。
  - 后果比症状更宽：进入 `gaveUp` 后该会话**任何新提醒**都不再被冷唤醒，直到有人手动打开它。
  - 修法选「**到期视图与投递真相同源**」：runtime 在 `dispatch` 的同一同步块里把 fold 的端态镜像进
    sidecar（一次性标消化、`every` 写下一次 occurrence），扫描器继续只读索引、但读带三态
    （`due` / `consumed` / `unknown`，`consumed` 优先且**绝不回算复活**）。
    为什么不选「投递时摘掉条目」：`rearmOneShot` 在 dispatch **之后**才回读旧条目的 `uid` /
    `windowSeconds` / `attachments`，先摘会让面板换身份、`pause` 与按 uid 删除、附件一起坏。
    为什么不选「扫描器直接读 fold」：`SessionStore.get` 按内核定义只返回 **live** 会话，而「要不要
    叫醒」的判定发生在会话还冷的时候 —— 判据依赖只有叫醒之后才存在的东西，循环依赖。
- **fix** `gaveUp` 是一扇**单向门**（issue #139，比上一条更严重的一层）。
  - `settle()` 原来把 `state.gaveUp` 的短路排在「条目消失/推远 ⇒ 清零退避」**之前**，于是清零分支
    对已放弃的会话**结构性不可达**：用户把提醒全删干净也解不开，该会话哑到进程重启。
  - 现在顺序改成「先清算、再决定放不放弃」，且「已被消化」同样算清算。三条解除路径各有测试：
    条目删/推远、条目正常消化、sidecar 文件整个消失（新加 `pruneUnseen`；**读失败不算消失**，
    另有反向用例钉住不许把「读不到」当「已清空」）。
- **fix** 冷唤醒的会话不再常驻（issue #140）。`agents.resume(...)` 的句柄原来直接丢弃，被叫醒过的
  会话在宿主重启前**只增不减**；现在投递收敛后释放**我们自己** resume 出来的句柄（宁热不丢：
  释放失败就保留并告警，绝不因为回收失败把提醒判成没投出去）。这条边界此前没写在任何文档里。
- **fix** 接缝判据在 DPR=2 上是**假的**（issue #62）。判据 1–4 的长度参数一直是图像像素语义，
  采集侧写进 manifest 的却是 CSS px 几何值；DPR=1 时两者数值相等，所以八帧全绿是巧合。
  现在换算只发生在采集侧（`toImagePx` / `toCropPx` / `toCropRowPx`），矩阵补成 **8 组合 × DPR{1,2}**，
  护栏从「数帧数」改成断「**DPR 档位覆盖 ⊇ {1,2} 且两档组合集相同**」。1x 的 14 张基线帧重采后
  逐字节未变，所以既有结论没被扰动。
- **fix** 面板的超长提醒报错把「1000」钉死在文案里，而校验用的是设置页的实时上限（issue #141，
  #125 的孪生面）：上限设成 10000 后输 12000 字，面板回「不能超过 1000 字符」。现在文案插值
  校验当场的 `maxChars`，并把「为什么这里插值、而工具描述不插值」的取舍写进注释防回退。
- **fix** `/user-schedule-edit` 只给 id 不给 `prompt` 时，回的是下游的「提醒内容不能为空。」
  （issue #142，#126 正文的遗留）——把「没说要改成什么」误报成「内容被清空」。现在由命令层作答，
  只读不写。仍**不支持**「裸 id + 空格 + 新内容」：那是解析契约变更，牵动认领与 `input.hint`。
- **docs** 三处现状表述与代码不符，按实测改写（issue #127）：
  - 「服务端重启、会话从没被打开过 → **1.13.0** 起成立」是假版本号（1.13.0 从未发布）。
    如实表述是：**扫描器随 1.12.0 发布，但那一版带着「唤醒会话却不驱动投递」的缺陷
    （`registry.mount()` 返回 runtime 而非 `undefined`，`if (mounted === undefined)` 恒假），
    冷会话投递实际兑现于 1.12.1**。依据可复跑：`npm pack dsh-later@1.12.0` 的
    `lib/index.js:566` 就是那句恒假条件，`@1.12.1` 已改成无条件 `registry.drive(agent)`。
  - `prd.md` 的可靠性表仍写着「触发不恢复…到点不发，打开时才补发」，与同文件其它段落自相矛盾；
    §3.3.2 生命周期图也只画了「恢复后 fold」这一支。
  - 「冷会话」的 UI 面证据改成三档如实表述：**材料存在**（`docs/media/verify-1.12.0/issue-11b/`）
    / **结论不可归因**（扫描发生在连浏览器之后，而打开会话本身就会补投、写的同样是这条会话日志的
    `spliced`/`dispatch`；且那一节没记跑的是哪个提交）/ **跨代次未判定**。
    同族的还有 `verify:kernels` 的冷那一维 —— 它做的是 create→dispose→等，量的是「打开过又被关掉」，
    不等于「从没被打开过」，已改名并写明。
- **fix** `zod` 是运行时依赖，却只写在 `devDependencies`（issue #145 C 组）。`src/projection.ts`
  的 `import { z } from 'zod'` 是值 import，emit 后 `lib/projection.js` 保留同一条 ESM import，
  校验的是本地 sidecar 的不可信输入（`wireAttachmentSchema` / `wireItemSchema`，都带 `.strict()`）。
  它一直能跑，只因为宿主自己的 `dsh-session-projection` 依赖 zod，pnpm 把它 hoist 到了 profile 的
  `node_modules/zod`。宿主哪天不带 zod，`lib/index.js` 就在静态 import 期
  `ERR_MODULE_NOT_FOUND`——整个插件一条 fiber 都不激活，`/later` 与三个工具一起消失。
  现在写进 `peerDependencies`（不写 `dependencies`：宿主的 `ProjectionDefinition.stateSchema`
  类型就是 `ZodType`，两份 zod 实例的 schema 不保证互通）。
  `tests/runtime-dependency-declaration.test.mjs` 锁三层：`lib/` 里每条静态裸包 import 都必须在
  `dependencies`/`peerDependencies` 里；在**摘掉 zod** 的隔离 `node_modules` 上真 import 一次
  `lib/index.js`（改前实测红、补回后转绿）；以及 zod 在 `src/projection.ts` 里仍是值 import。

## 1.12.1 — 2026-11-06

- **fix** 在 `@deepseek-ai/dsh-schedule@0.2.2-alpha.3` 及以上**装不起来**了：那一代移除了
  `decodeScheduleChange` / `foldScheduleEvents` / `scheduleView` / `SCHEDULE_CHANGE_VERSION`
  四个旧导出（改为 domain / task 模型），本插件具名导入了其中几个，ESM 在**链接期**就失败，
  `apply` 里的 try/catch 接不住 ⇒ 整条 fiber 不激活、命令与面板全不可用。**1.0.0–1.12.0
  全部中招**，`0.2.2-alpha.3` / `0.2.2-rc.1` 上任何版本都装不起来（GitHub issue #12）。
  现在改为「上游有该导出就用上游，没有就用本仓等价实现」：变更解码在本地拆开
  `{operation, schedule}` 包装后交给仍然存在的 `decodeScheduleRecord` 校验；周期推进与
  提醒文案继续用上游仍在的 `resolveEveryOccurrence` / `renderReminderFraming`。
- **fix** `0.2.2-alpha.3` 上「提醒建得起来、到点也发得出去，但 GUI 上永远看不见」：同一处
  导出移除影响了**两条通道**，上一轮只补了投递通道（`foldUserState`），投影通道
  （`schedules` 投影）仍写着「取不到解码器就跳过」，于是 dock 与定时面板一片空白。
  现在两条通道用同一套兜底解码，并加了一条防再犯断言：两条通道对同一条变更的结论必须相同。
- **fix** 冷唤醒之后**从来没有真正驱动过投递**：`wakeColdSession` 写的是
  `if (mounted === undefined) registry.drive(agent)`，而 `mount()` 成功时返回的是 runtime
  而非 `undefined`，条件恒假。后果是「服务端重启、会话没被打开」时会把会话拉起来、却
  不投递，扫描器随后按失败退避。现在无条件驱动，驱动失败时也告警而不是静默。
- **feat** 支持的内核代次增加 `0.2.2-alpha.3` 与 `0.2.2-rc.1`，矩阵扩到**十一个代次**，
  `engines.dsh` 与 peer 声明由代次表推导。

## 1.12.0 — 2026-11-05

> 三条 GitHub 外部报告的修复（#10 命令认领、#9 设置实时、#11 显示面与**投递面**），加上 #9 的遗留（工具描述不再钉死注册时刻的字符上限）、「服务端重启后的触发语义」的文档订正，以及 #11b 的宿主级到期扫描（冷会话到点投递）。合并后 main 的 `npm test` 778 / 0 fail，typecheck 两面通过，`verify:kernels:all` 9 代全绿（0.1.2-rc.1 与 0.1.5-rc.3 的 gate 面记 `absent`：那两代的 app-boot 不导出 `evaluatePluginCompatibility`，属「声明未被验证」）。

- **fix** 未到期的提醒在**打开那个会话**之后从 dock 与侧栏上消失，到点却照常发送（issue #11 的「投影」那一半）。
  - 现象（实测复现）：投影 `schedules=[]`，40 秒后日志里仍多出一条 `dispatch`——**它还在跑，只是看不见**，于是也取消不掉。现网数据里已抓到实例（`~/.dsh/sessions/…/session-952d4404…`：4 条 create / 2 delete / 2 dispatch，每条 dispatch 都紧跟在一条 `session/end-seed` 之后）。
  - 根因是「哪些事件属于本会话」这件事在两条通道上各有一套判据：投影 `applyUserScheduleProjection` 见 `session/end-seed` 就把 `active` 清空（只从 sidecar 恢复归属），而投递通道 `foldUserState` 按 `inheritedEventCount`（继承前缀长度）排除，**不看这个事件**。
  - 为什么每次冷恢复都会多出这条事件：内核 `dsh-session/lib/index.js:1428`（0.1.2-rc.1 是 `:1322`，措辞略异但同样只发 `{}`）——resume 时把整份持久日志当 `seed` 传给 `sessions.prepare`，尾事件不是 end-seed 就补一条。**不是只有 fork 才发**，所以「见 end-seed 即清空」连「本会话自己历史的重放」也一起抹掉了。
  - 改法：判据统一成宿主 `init(header, inheritedEventCount)` 的**继承前缀长度**，与投递通道同源——`seq < 切点` 的事件一条都不进状态（fork 隔离照旧成立，AC-07 没放宽），`session/end-seed` 本身降级为无关事件（返回同一引用，不多推一帧）。
  - 为什么**不能**改按 `data.inherited === true` 分派：`0.1.2-rc.1` 的 fork 边界也只发 `{}`，那代根本没有 `inherited` 字段——按 data 形状判会在最老的受支持代上把「子会话不该看见父的提醒」变成「看得见」。新判据也不依赖任何只在较新代次出现的字段：9 代（`0.1.2-rc.1 … 0.2.2-alpha.2`）都在 `def.init(session.header, session.inheritedEventCount)` 处传这个第二参数（逐代 grep `dsh-session-projection/lib/index.js` 的调用点核实）。
  - **`stateVersion` 4 → 5**，这条不是例行升版：旧缓存 cell 很可能就是被清空过的那份状态，而宿主 `restore()` 只在版本相等时才复用行、复用后只从行的水位往后折（`dsh-session-projection/lib/index.js:286-300`），尾部那条重放 end-seed 过了新 fold 只是 no-op，历史里的 create 事件**再不会被重看**——不升版，本条修复对**已经中毒的会话**永远不生效。代价：版本失配使每个会话的投影整段重折一次（`restoreFloor()` 返回 0，同文件 223-231 行），一次性，之后照常吃缓存。
  - `paused` 语义不动：view 仍以 sidecar 重读为准，重放边界不会让暂停项出现第三种状态（既不变 active 也不消失）。
  - 测试：新增 `tests/projection-endseed-parity.test.mjs`——重放后仍看得见 / 真 fork 继承前缀仍被丢 / **同一份事件序列下两通道的 active 集合相等**（逐场景各断一次，另附一条反例用例证明这条一致性判据不是恒真）；`tests/projection.test.mjs` 的 AC-07 用例改成按切点判，并写明边界来源与「不许换回按事件判」的理由；`tests/pause.test.mjs` 那条 stateVersion 常量断言随之更新。
  - 文档面：同步更正 `docs/verification.md` 验收对照里 AC-07 的现状行（那行描述的是实现，留着就是假现状），并在 `docs/design-decisions.md` §3 追加「实现更正」标注——**原决策与其原始表述未改写**，只标注判据换了什么、为什么换。
  - 本轮**不含**：sidecar schema（`OwnedEntry` 仍不带到期时刻）、宿主级 sweeper / `agents.resume` 那套装配——那是 #11「会话冷着也能投递」的另一半，另排。
- **fix** 设置页改「允许长文本 / 上限」后，`/later` 仍按旧的 1000 字符拒绝长内容（issue #9）。
  - 现象：打开「允许长文本」并把上限设成 10000 后，`/later` 发 1204 字仍被拒「提醒内容不能超过
    1000 字符。」，而**工具**路径能收。校验逻辑一直是对的（`resolvePromptLimits` 正确读设置），
    问题在宿主入口的**装配时序**。
  - 根因：`src/index.ts` 里 `getSettings` 原本是一个会被重新赋值的 `let`，初值 `() => startSettings`
    硬编码 `allowLongPrompts:false` / `maxPromptChars:1000`。cordis 的 `ctx.effect` **同步**执行 body、
    而 `ctx.inject(['settings'], cb)` 的回调延后一个微任务（`fiber.ts` 的 `_reload()` 先
    `await Promise.resolve()` 再 `_execute`）。于是 effect 读到并**按值传进三个注册点**的永远是那一刻的
    `() => startSettings`，设置服务到位后再重新赋值追不回来。三个捕获点：命令注册 `:757`（报告人只发现
    这一处）、`runtimeRegistry.create` 的 `:692`、工具注册 `:703`。后两处只在**插件 apply 时已存在、走
    `hydrate()` 挂载**的会话上触发，后果比报告更广：`runtime.ts:183` 把该 getter 存成实例字段，投递口径
    （steerDelivery / confirmDelivery / onUnconfirmed）**连会话一起冻结**。
  - 修法：改成**永不重新赋值的稳定入口** `const getSettings = () => readLive()`，注入路径只更新内部
    `readLive`（轨道 1 的 `describe()` 初值与 `document-updated` 订阅、轨道 2 的 `scope.get()` 都改到
    `readLive` 上）；三个调用点**一行不改**，类型仍兼容。没选「在三处各包一层 `() => getSettings()`」：
    那能修但脆弱，以后新增第四个消费者会重踩同一个坑——稳定入口让所有消费者天然共享同一个实时读取点。
  - 两条代次轨道语义保住：轨道 1（0.2.0+ `SettingsForms`，靠 `describe()` + `settings/document-updated`）
    的 `applies:'live'` 热改、轨道 2（0.1.5 及更早 `settings.yaml`）的 `scope.get()`，探测逻辑本身不动。
  - 新增 `tests/settings-live-binding.test.mjs`：本仓**第一次驱动真实装配**（真 cordis `Context` + 真 `lib/`
    起假宿主、走完整 `apply()`、让 `ctx.inject` 回调真的执行，再在注册**之后**改设置读回注册出来的命令 /
    工具 / runtime 实际拿到的 getter）。6 条用例覆盖两个就绪时序、两条轨道、三个捕获点；写成正向断言即
    反证——把改动 revert 回 `let getSettings` 时 6 条全挂（实测），修复后全过。
  - **遗留（本轮不动，明确记录）**：工具 description 里的 `maxChars` 仍是**注册时刻**快照（`src/index.ts:362`
    与 `:386`），三处修完后 hydrate 会话上模型看到的说明仍可能写「≤1000 字符」而实际能收 1200。要彻底
    对齐需延迟生成描述或改设置后重注册，属另一件事。
- **fix(commands)** 七条 `/user-schedule-*` 在输入框手敲时整行被当普通聊天消息发给模型（issue #10）。
  - 现象（Web 输入框实测）：敲 `/user-schedule-delete {"id":"schedule-…"}` → 命令没执行，抓到的是 `POST /api/session/prompt`（那一行原样进了模型）；敲不带参数的 `/user-schedule-delete` → 命令执行了，但报「缺少 JSON 载荷。」。对照 `/schedule`、`/later` 带参数一切正常。
  - 根因在内核客户端命令机 `@deepseek-ai/dsh-client-ui-commands/lib/client.js` 的 `matchEnter()`（`0.2.1-rc.5` 与 `0.2.1-rc.4` 都在 :1661 与 :1665）：:1661 只有 `desc.input !== void 0` 才走「认领整行」分支，:1665 对「带参数但没声明 `input`」直接 `return void 0` 落回普通消息，裸命令虽执行、走的也是不含参数的通道。菜单/Tab 路径同理（`matchPick` :1578 同样要求 `desc.input !== void 0`）。插件侧只有 `schedule` / `later` 声明了 `input`，dock 用的七条没有。
  - 修法：七条 `user-schedule-*` 各补 `input: { hint }`，hint 写明载荷形状。七条都**不涉及** `attachments`（跨代次字段面见 `src/upstream-shims.ts` 与 `laterInput` 那段注释），只写 `hint`。`-list` 同样拿到 hint 以便被认领，但**不引入任何载荷要求**——它照旧完全忽略 `rawInput`，空参数与带参数都不报错。
  - 顺带加「裸 id 容错」：新增纯函数 `coercePayload(rawInput)`，六个走载荷的 handler 改调它。判据是插件自己的 id 形状 `/^schedule-[\w-]+$/`（`schedule-compat.ts:63` 生成的 `schedule-${randomUUID()}`）：空串 → 保留原「缺少 JSON 载荷。」；合法 JSON 对象 → 照旧；非 JSON 但整串匹配该形状的裸串 → 归一化成 `{ id }`，于是 `/user-schedule-pause schedule-…` 与 `{"id":"schedule-…"}` 等价；坏 JSON、数组、`null`、不像 id 的裸串仍走原有错误文案，不把错误吞成成功。
  - **代价（权衡后的取舍，不是遗漏）**：`-list` 由「一次回车出结果」变成「两次回车」——第一次把整行认领成命令、第二次才执行（真机 A/B 实测于内核 `0.2.1-rc.4`）。内核的 `CommandInputDescriptor` 只有 `hint` 与 `attachments` 两面（`dsh-commands/lib/types/types.d.ts:20-31`），**没有「参数可选」这一面**，而 `matchEnter()` 是「先查只适用于裸命令的分支 → 声明了 `input` 就认领 → 既无 `input` 又是裸命令才直接执行」，所以凡声明 `input` 的命令一律是这个顺序（`/schedule`、`/later` 一直如此），本仓改不掉。不收 `input` 能让 `-list` 回到一次回车，代价是手敲带参整行又回给模型——那正是本条要修的正主，因此保留 `input`，并把两次回车直接写进 `-list` 的 hint 文案与 README，不让用户以为命令没响应。其余六条是净收益：原来裸回车只会报「缺少 JSON 载荷。」。
  - 新增 `tests/slash-command-input.test.mjs`（10 条）：七条定义都带 `input.hint`、hint 文案覆盖 JSON 与裸 id 两种写法、`coercePayload` 四种输入、`-list` 语义未变、`-list` 两次回车钉成**已知约束**（handler 单次调用即出结果 + hint 里写着两次回车 + `/schedule` `/later` 同样声明了 `input`，一视同仁）、以及一条端到端「`-create` 带 JSON 建成 → `-pause` 用裸 id 成功」。README 中英两版手敲那段补上「需要带载荷」与「两次回车」的说明。

- **docs** 把「服务端重启后的触发语义」写准，并新增一条已知限制（issue #11 的未修半面，投递依赖挂在 live agent 上的 runtime）：
  - 实测判据：重启后不打开会话 → `user/message` 投递 0；打开该会话 → 立刻补发。反向的实测正例：**只关浏览器、服务端进程不动**，到点投递 1，所以 README「关网页也准时触发」在「服务端仍在跑」这一面成立，双语各补一句边界。
  - `prd.md` 可靠性表把「关网页」与「服务端重启」两行分开写准（前者是投递正例，后者只恢复数据不恢复触发），并指向 issue #128（#11b：宿主级到期扫描）。
  - `docs/verification.md` 新增「服务端重启后，没人打开过的会话不会按时投递」条目，写明已修的显示半面（#11a / PR #124 / `stateVersion` 5）与未修的投递半面、以及 #11b 落地前必须定的三件事。
- **fix** 工具描述里不再钉死注册时刻的字符上限（#9 的遗留，见 issue #125）。
  - 现象：`user_schedule_create` 的 prompt 参数描述是注册时算一次的静态串。hydrate 挂载的会话在插件 apply 阶段注册（早于设置注入），那份描述会永久停在旧值（如「≤1000 字符」），而实际校验已按更新后的上限走 ⇒ 模型看到的上限与真实口径矛盾。
  - 修法：描述改为说明「上限由插件设置『允许长文本』决定，默认 1000、可放开；超长返回 `invalid_prompt`，错误文案给出当前实际允许值」。判定仍在 `user-tools.validatePrompt`（每次调用现读，本来就对），错误消息带实际数字不变。
  - 防复发：`tests/settings-live-binding.test.mjs` 第 7 条走真实注册，注册后就地改设置，断言描述里既没有未插值的 `{maxChars}`、也没把 1000 钉成当前上限，且指向设置。

- **feat** 服务端重启、会话从没被打开过，到点的提醒也会准时投递（issue #11 的投递半面，本仓记作 #11b）。
  - 现象：`/later +2m` 建好提醒 → 停掉 dsh 进程 → 同一 `DSH_HOME` 重启 → 全程不连浏览器 → 到期后再等 90s，会话日志里 `user/message` 投递 **0** 条；手动打开那条会话，**立刻** 1 条。不重启、只把 agent 回收掉，同样 40s 内不投。
  - 根因：投递源只有每会话 runtime 的私有 `setTimeout`（`src/runtime.ts:171` 的 `timer` / `:236` 的 `arm()`），而 runtime 只在「已存在的 live root agent」上挂载（`src/index.ts` 的 `runtimeRegistry.hydrate()` 只遍历 `ctx.agents.roots()`，另一个入口是 `agent/created`）。进程重启后没人打开会话 ⇒ 一个 runtime 都不挂 ⇒ `driveOnce` 开头两次 `isLive()`（`:573` / `:580`）恒假 ⇒ **没有任何组件知道某条提醒到点了**。
  - 改法（宿主级到期扫描器 `src/expiry-sweeper.ts` + 入口接线）：
    - **到期索引扩到 sidecar**：`OwnedEntry` 新增 `scheduledAt`（epoch ms），sidecar `version` 升到 **3**。这是进程外唯一能在「零 live agent」时看到的索引——扫描器不该为了读一个时刻把每份会话日志解一遍。全部写路径（create / edit 含回滚 / pause 回填 / resume / 补偿重挂 `rearmOneShot`）都带上它，且与 `uid`/`windowSeconds`/`attachments` 同一条保留语义（覆盖写不传就沿用旧值）。
    - **v1/v2 → v3 迁移回算**：老条目缺字段时从会话日志的 `schedule/change create` 回算——`after` = `createdAt + afterSeconds`（记录里的 ISO 时刻与它自相矛盾，以创建时刻为准），`at` = 记录自带的时刻。**推不出来就保守跳过并告警一次**：不猜时刻，也绝不把它当成"永久逾期"去反复唤醒；那条提醒在会话被打开时仍照常派发。
    - **只叫醒，不重写投递**：扫描器到点后 `runtimeRegistry.mount()`（幂等）+ `requestDrive()`，之后走的全是原有链路——确认窗口、`schedule/change dispatch` 记账、`/later` 的 user 代发语义、暂停/逾期处理、`every` 的周期重挂。`tests/delivery.test.mjs` 与 `tests/occurrences.test.mjs` 一个字没改。
    - **非 web profile 的回退路径**：先惰性取 `ctx.get('sessionController')`（只由 `dsh-web-app` 挂载，**绝不写进顶层 `inject`**——那会让整条 fiber 永久 pending、插件整体消失），拿不到回退 `ctx.agents.resume({ resumeSessionId })`；两条都不通记 `undelivered` 并告警一次，不做重试风暴。
    - **拒绝面**：被委托子会话（`delegationDepth > 0`）与非 root 一律不唤醒；用户刚关掉的会话有 120s 静默期，但**确实已过期**的条目静默期让路（见下条），被挡下的记 `undelivered(quiet-window)` 并 warn 一次，不静默丢。
    - **扫描节奏**：内存维护最近到期点（精确 timer）+ 60s 兜底 tick；精确 timer `unref`（不替用户钉住进程），兜底 tick 不 `unref`（插件级闹钟本身就是进程该被唤醒的理由）。单条失败不中断整轮；反复投不出去按 1s→2s→4s→8s 退避，连续 5 次放弃并只告警一次，到期点被消化即清零。
    - **撤销**：挂在 apply 的顶层 `ctx.effect` 上，dispose 时清掉两级定时器并等在途扫描收敛——热重载后不会留下第二个扫描器。
  - 落地时修掉的三处真实缺陷（都已写进源码注释）：
    1. **扫描器启动时必须同步扫一轮**：`apply()` 那一刻 sidecar 往往还是空的，若只靠"先排 timer 等它触发"，延迟算出来是 0、`unref` 之后又不再唤醒进程，等于整个生命周期只剩 60s 兜底 tick。新增回归用例「启动时 sidecar 已有到期任务 ⇒ 不依赖任何外部事件，起步就扫并投递」。
    2. **建/改/暂停/恢复/插话之后必须让扫描器重排**（`activeSweeper?.reschedule()`）：runtime 有 `requestDrive()`，扫描器原本没有任何人通知它，新写进 sidecar 的到期时刻只能等兜底 tick。
    3. **唤醒后的排程与失败判定曾经互相踩**：重排用的是「条目自己的到期点」（永远在过去 ⇒ 延迟恒 0 ⇒ 逐 tick 空转，实测一个会话被唤醒 417 次）；失败判定又在确认窗口内先于退避检查（把成功的唤醒也记成失败）。现在按「每次尝试的起点 + 该失败次数对应的退避」排程，并用 `due.ts` 的统一判定。
  - **到期判定归一**：新增 `src/due.ts`（`isDue` / `dueTargetOf`），runtime 读折叠记录、扫描器读 sidecar，两边共用同一个口径——`at`/`after`/`every` 的到期判定都是 `scheduledAt <= now`（`every` 的"过期多久只算一次"在上游 occurrence 解析里），时刻非法/缺失**一律不算到期**。两处各写一遍判据迟早会分叉成「扫描器认为到期、runtime 认为没到期」。
  - 判据：单测 `tests/11b-cold-delivery.test.mjs` 15 条，判据只看**事件形状**（`agent/inbox/spliced` 的 `inserted[].content` 带 nonce + 随后一条 `schedule/change operation: dispatch`），不看文本命中；跨内核 `function` 面新增「冷会话」一维，与热会话**分开数**（任何一方为 0 都单独判红，不许互相打掩护）。
  - **验证**：`npm test` 75 个文件 **790 pass / 0 fail**（4 条 peer-facet skip 属隔离 worktree 的既有现象）；`npm run typecheck` 两个 tsconfig 都通过；`npm run verify:kernels:all` **绿 9 / 红 0 / 未判定 0，退出码 0**（明细 `.verify/across-kernels-2026-11-05T07-58-09-169Z.json`）。逐代 `delivery = spliced=1 · dispatched=true · coldSpliced=1 · coldDispatched=true · at 5/5`（两个 dispatch 字段**各自按会话日志目录归因**，不是全局 `some()`——否则两者恒等，冷那一维等于没有证据）：`0.1.2-rc.1` / `0.1.5-rc.3` / `0.1.7-rc.1` / `0.1.7-rc.2` / `0.2.0-rc.2` / `0.2.1-rc.2` / `0.2.1-rc.3` / `0.2.1-rc.4` / `0.2.2-alpha.2`。gate 面 `0.1.2-rc.1` 与 `0.1.5-rc.3` 记 `absent`（那两代的 app-boot 不导出 `evaluatePluginCompatibility`，属既有合法降级，判据未放宽）。
  - **测试口径**：新增 `tests/11b-cold-delivery.test.mjs` 15 条，全部只看**事件形状**（`agent/inbox/spliced` 的 `inserted[].content` 带 nonce + 随后一条 `schedule/change operation: dispatch`），不看文本命中。跨内核 `function` 面的「冷会话」维度与热会话**分开计数**：两个用例各用自己的 nonce，任何一方 `spliced=0` 都单独判红——混在一起数时，"热会话投递成功"会替"冷会话没投出去"打掩护。

- **fix** 会话被关掉之后的「静默期」原本挂在 `apply()` 顶层注册监听，依赖 cordis 的时序假设；现在移入 `ctx.effect`，与 fiber 同寿命。
  - 背景：#11b 给宿主级扫描器加了一条「用户刚关掉这个会话，120s 内别主动打开」的静默期，监听 `agent/disposed`。原先这个监听在 `apply()` 顶层就注册了——`apply()` 执行期间 fiber 还在 `LOADING`，此时的事件注册能不能活下来取决于宿主时序，是一条**不该存在的隐含依赖**。
  - 改法：监听改在 `ctx.effect(() => …)` 里注册，撤销函数交回 effect，fiber 拆掉时一定摘干净（热重载不会留下旧实例的监听，把新实例的会话全拖进静默期）。
  - 测试口径：`tests/11b-cold-delivery.test.mjs` 测的是**本插件自己的不变式**而非 cordis 内部行为——「拆 fiber 之后监听不再把会话记进静默表」。真 cordis 上最小实验（`ctx.on` 于 apply 顶层注册、apply 返回后 emit）`hits=1`，说明「顶层注册会被立刻拆掉」不成立，所以这里记的是**时序依赖的消除**，不是"监听从来没生效"。

## 1.11.0 — 2026-11-02

- **feat(kernel)** 支持内核 `0.2.2-alpha.2`。这不是"顺手多认一代"，而是两条**硬约束**，缺任一条这一代就装不上或时序不对：
  - **声明面上界**：`engines.dsh` 原为 `… <0.2.2-0`，按 semver §11 天然排除 `0.2.2-alpha.2`；而 0.2.1 起内核**单独按这行判定**（peer 不再兜底），于是插件被门禁直接 disable、`gate` 本代与最新都 reject。现在追加 `>=0.2.2-alpha.2 <0.2.3-0`，8 个 kernel-scoped peer 同步追加同一条（两侧执行者不同，都得收）。
  - **注册时序**：这一代 `register()` 的返回契约从同步 disposer 换成 `Promise<ProjectionHandle<S>>`，并要求 *callers must await registration before publishing consumers*。插件现在把注册包进 async `ctx.effect` body，cordis 在 fiber 激活前 await 它。别改成 `.then()`：那会绕过契约要求的 await。**这是契约对齐，不是修一个可观测 bug** —— 实测在这一代上不 await 也没有可见差异（注册表写入在 `acquire()` 的同步段，消费者读面全是同步读），照契约做是为了上游取掉 callable 兜底时不被动。
  - 另一个容易踩的形状要**两步判**：先看「是不是 thenable」（这一代与老代次的返回值**都**是 `typeof === 'function'` 且带 `.then`，按函数先判会静默跳过 await 且不报错），再按 **await 出来的解析值**分岔 —— 老代次 await 出的是 disposer 函数本身（`0.2.1-rc.4` 的 `register()` 直接返回 cordis 的 AsyncDisposable），这一代 await 出的是 `{dispose, stateOf, readerFor}` 对象。只判 thenable、一律当 handle 会在**全部老代次**上 warn 一次且注册永不释放。`tests/projection-registration.test.mjs` 对这两个分支各有一条专门用例。
  - 类型面同时变：`SessionProjectionStateMap` 已从上游移除，本仓那段 `declare module` 是**静默无效**的死声明（module augmentation 允许新增不存在的 interface，`tsc` 不报错），已删除，状态类型改由单元自身的 `stateSchema` 泛型承载；`registry.stateOf()` 标了 `@deprecated`（本插件未调用）。`wire.summary` / `SessionProjectionSummaryExcluded<T>` **本次不采纳**（现状在该代等价于 `summary: true`，采纳会让老代次跨代 tsc 全红），理由记在 `src/upstream-compat.ts` 与 `docs/verification.md`。
  - 本地开发基线**不动**（`devDependencies` 仍固定 `0.2.1-rc.2`）：alpha 不进本地编译基线，新代次靠跨代 tsc（`--steps type`）与真内核四面覆盖。四面结论见 `docs/verification.md` 的「0.2.2-alpha.2：投影注册契约变更」。

## 1.10.0 — 2026-10-30

- **feat** `/later` 到点送出的消息带「定时」标记（issue #112）：气泡左侧一个 16px 时钟，悬停给出来源与送达时刻。
  - `bubbleMarker` 四档：`left`（默认，气泡左侧常显）、`meta`（气泡上方一行 12px 小字）、`hover`（消息行悬停/聚焦时淡入）、`off`（不注册、官方渲染原样）。
  - 实现是替换 `conversation.chat.node` 的 `user` / `steering` 渲染器：气泡、图片、引用摘要仍由官方工厂渲染，只复刻操作行（时间 + 复制）。**只在 0.2.1 及以上生效**（那一代起才有该工厂与 `renderFactorySlot` 席位），更早内核不注册、行为不变。
  - 投递消息的 `source` 新增 `later: { v, delivery, count }`；升级前已送达的消息没有标记。
  - 代价：接管的范围是**全部**用户消息，不只是定时消息；`off` 是唯一总开关。

- **fix** `later-reminders` 在子 agent 会话里会指挥一个不存在的工具；顺带修掉隔离实例不带 `SKILL.md` 的装配缺口。
  - 现象是实测出来的：在本机派一个子 agent 只做自述，它回报「catalog 里有 `later-reminders`，描述与
    `SKILL.md` 逐字一致；但我含 `schedule` 的工具只有官方那 4 个」。根因是两面不对称 —— provider
    注进 skills registry 的**全局层**（所有 agent 可见），而 `user_schedule_*` 由 `runtime-registry`
    **只给 root agent** 挂。于是子会话收到一条「用 `user_schedule_create`」的常驻指令却没有该工具，
    最坏是谎称自己排好了提醒。
  - 修法是在两份文件的**第一段**（排在路由表之前）加一条适用性护栏：手上没有 `user_schedule_create`
    就什么都不排，把「要不要设提醒」留给发起你的那个会话。没走 provider 侧按 scope 过滤那条路：
    内核文档写明 provider 只应读 `SkillLookupOptions`，`scope` 是 registry 用来选层的，不该被 provider 消费。
  - 另一个缺口同批修：`scripts/ui-matrix/instance.mjs` 的插件副本清单是**手写的第二条**
    （`package.json` / `cordis.patch.yml` / `icon.svg` + 三个目录），`files` 白名单加了 `SKILL.md`
    之后副本里并没有它，provider 每次读盘必失败，skill 在 UI 矩阵与所有隔离实例里静默缺席。
    现在副本直接跟着 `package.json` 的 `files` 走（外加两个非发布、运行期要用的目录），并用一条
    行为测试在假版本树上跑真 `createInstance`，判据落在「副本里到底有没有那份文件」。
  - 新增测试：护栏在两版各三条判据 + 位置必须在路由表之前；副本白名单一致性。
  - 已知边界（本条不改，记录下来）：`locale` 是 client 侧服务，host 平面拿不到，所以生产上双语
    实际恒走中文那份；catalog 的重建节奏由内核按 revision 决定，改文件不等于实时热更。

## 1.9.0 — 2026-10-29

- **fix** 三件此前**静默失灵**（改了不报错，也不见效）的事，普通用户能直接看见：
  - **fork 会话与子代理会话上的提醒此前一条都不会触发** —— 这类会话上每个 `user_schedule_*` 都返回 `internal_error`，已建好的提醒既不出现也不响（继承段较长时是被静默吞掉最早几条）；现在正常。
  - **dock 的「插话发送」此前在最长 2 秒的确认窗口里可能被重复投递**（同一条被再派发一次，你会看到两条一样的消息）；现在出列标记写在确认之前。代价：投递未确认时改为补偿重挂一条，那条在 GUI 里不再可暂停（只能删除）。
  - **设置卡里那 5 个智能时段字段（工作时间起 / 止、午休起 / 止、晚间静默起点）此前改了不生效** —— 宿主 `Config` 一个都没声明它们，卡片照常渲染、照常保存，面板却永远用 09:00/18:00/12:00/14:00/22:00 那组默认值；现在生效，填反序关系会被卡片当场拒绝。
    这条**只修完一半**：`eveningEnd`（晚间静默起点）现在能保存、也参与时段合法性校验，但**仍不参与「下一时段」的计算**。
- **fix** 同一会话里**并发**操作提醒（例如一次建多条、或边建边暂停）此前没有被串行化：事务尾在
  操作还没落定时就同步抹掉了，「按 agent 串行化读改写」只存在于注释里。表现为偶发的配额超发，
  或列表短暂出现两条同一提醒。
- **fix** 用户工具注册到一半失败时（宿主拒绝、定义冲突等），**已注册成功的那部分不会被撤销**，
  于是该会话此后每次挂载都撞 `already registered`、**在会话内永久拿不到提醒能力**。现在逐个入账、
  半途失败按注册逆序拆干净。
- **perf** 会话里一条提醒都没有时，dock 不再每秒重渲染一棵恒为空的列表（面板上重复的第二个 1 秒 tick 也删掉了）。
- **fix** 侧栏 badge 在 **0.1.7 起的四个代次上整块不显示**：宿主从那一代起把会话行的 `draggable` 改成 `false`，而插件的行选择器同时要求 `draggable="true"`，于是只剩工作区行命中、再被排除规则剔干净（实测 0.1.7-rc.1 / 0.1.7-rc.2 / 0.2.0-rc.2 / 0.2.1-rc.2 四代 `badgeable=0`）。现在 6 个受支持代次都能看到，真 GUI 复验三代均为 badge=1。
- **feat** 侧栏 badge 在宿主改版导致注入失效时现在会**告警**一次；此前整块静默消失，从外部看与「你就是没有提醒」完全一样。
- **build** 发布产物变轻：`lib/client.js` 214690 → 209428 字节（−5262），拆掉了对宿主 `dsh-util-workspace-path` 的构建期内联；代价是宿主收紧合法路径规则时不再自动跟上，需手工同步 `src/media-url.ts`。
- **compat** 支持面（「支持哪些 DSH 内核」）两侧一起收口：`engines.dsh` 与 `peerDependencies` 现在都由已验证代次表**推导**（`scripts/sync-peer-matrix.mjs`），形状是按版本段带上界的范围。这里有两个各自独立的漏洞，都是实测出来的：`engines.dsh` 曾是手写宽串，`>=0.1.2-rc.1 <0.2.0-0` 把别的版本段的预发布也算成支持（`0.1.3-alpha.2`、`0.1.6-alpha.1`、`0.1.7-alpha.1`、`0.2.2-alpha.2` 一次都没跑过）；而 peer 那侧仍是逐代 caret，`^0.1.2-rc.1` 展开为 `>=0.1.2-rc.1 <0.2.0-0`、**整条 minor 都命中**——所以只改 engines 等于把门修在了没人走的那一侧（0.1.7-rc.1~0.2.0-rc.2 只读 peer、不读 `engines`；0.1.2-rc.1 与 0.1.5-rc.3 根本没有兼容门禁，那两代上这两行是说明不是拦截）。仍**不是白名单**：同一版本段内更晚的 rc 与该段正式版会一并放行，range 语法写不出「只认已验证的那几个」。
- **compat** `0.2.1-rc.3` / `0.2.1-rc.4` 补齐四个面后**正式入表**：装配与真投递各起独立进程实测 GREEN 且通过同源守卫（该守卫拒绝统计「插件解析到的内核模块与被测树不同源」的运行），跨代 tsc 两个项目通过，门禁用**各代自己的**评估器判 pass。本地 `devDependencies` 仍显式钉在 `0.2.1-rc.2`（由一条常量断言记录，挪代次必须显式改它），更新代次靠 `--steps type` 逐代覆盖，不靠悄悄挪本地依赖。
- **compat** 支持面表述的更正：撤回「`0.1.5-rc.1` 装不起来」这条误判（那是门禁脚本自身装配口径造成的）。矩阵仍列 `rc.3`、**决定不变**，理由换成「默认安装会漂到 rc.3，用户实际拿到的就是 rc.3」——**这不是新增支持 `0.1.5-rc.1`**。

- **feat** 随插件分发 `SKILL.md`（技能名 `later-reminders`，issue #104）：模型有了一处「何时主动排程」的常驻位点。
  - 动机是可见面的差别：工具 description 只在模型**已经**考虑调用该工具时才进上下文，而 skill catalog
    每一行常驻模型每轮。于是「我吃完饭回来继续」这类没明说「设个提醒」的场景，第一次有了能让模型主动
    想起本插件的入口。
  - 内容只写「何时用 + 用哪个」：主动触发场景、不该建的情形、建完怎么向用户交代，以及**双调度路由**
    （要用户在定时面板与 dock 里看得见、管得到的走 `user_schedule_create`；官方 `schedule_create`
    归内核自己的调度面，日历式重复如「每天九点」也只有它有，本插件只有固定间隔）。
    参数规则一律不复述，留在 `strings.ts` 的工具 description 里，避免两处漂移（有测试锁住）。
  - 双语两份文件（`SKILL.md` / `SKILL.en.md`）按 locale 选，规则与宿主侧微文案同源。**要知道的一条
    限制**：`locale` 是 client 侧服务，host 平面拿不到，所以当前实际恒走中文那份；英文那份是给语言源
    一旦可达时准备的，也供测试与手工换语言验证。语言在 catalog 列出时定死写进 `locator`，防止
    「中文描述点开是英文正文」。文件每次调用才读盘，但 catalog 的重建节奏由内核按 revision 缓存决定
    （provider 注册/析构才失效），所以「改了立刻生效」只在缓存失效后的那一轮成立，不是实时热更。
  - **fail-safe 注册**：走 `ctx.inject(['skills'], …)` 子 fiber，**不进**顶层 `inject`。顶层
    `inject` 是整个插件的激活门控，把可选面写进门控等于让「少一行 catalog」升级成「整个插件
    永久 pending、`/later` 与 `/schedule` 集体消失」，这是仓里踩过的坑（`b7fc4b7`）。装配里
    没有 skills 服务时，这条注入永不激活，少的只有这个曝光位。现由 `tests/skill-provider.test.mjs`
    与 `tests/host-entry-activation.test.mjs` 双向锁住。
  - **provider 对外永不抛**，这是本条功能真正的 fail-safe 落点，评审时才发现抛错的代价远比「我们少
    一行」大：`list()` 抛会被内核 catch，但它同时置 `cacheable = false`，catalog 因此永不缓存且
    `snapshot().complete` 为 false，而 dsh-tool-skill 在 `agent/pre-step` 里碰到 incomplete 就
    **整轮不发布 catalog**（模型连宿主自带的 skill 都看不见）；`get()` 抛更是直达调用方，
    `SkillRegistry.get()` 对 `provider.get()` 没有 try/catch。现在两条失败路径都收敛成「本 skill
    缺席 + 一条 warn」（`list()` 返空数组、`get()` 返 `undefined`），坏形状里最现实的一种 **BOM**
    也单独剥掉了。判据放到内核那一侧去证：测试用真 `SkillRegistry` 断言我们的 provider 失败时
    `snapshot().complete` 仍为 true、别的 skill 不陪葬。
  - **修正 issue #104 的一条前提**：issue 写「内核下界 0.1.2-rc.1 无 skills 服务」，核对不成立。
    `@deepseek-ai/dsh-skill` 有 0.1.2-rc.1 这一版，且 `@deepseek-ai/dsh@0.1.2-rc.1` 就把它列为直接
    依赖；两代的 `BUNDLED_SKILL_RANK` 同为 600、`registerProvider` 与 bare-array 形态也一致。
    本 provider 在真 `SkillRegistry` 上跑通了 catalog 与正文取回：`0.2.1-rc.2` 是常规回归的一部分，
    `0.1.2-rc.1` 一代可用 `DSH_LATER_SKILL_PKG=<该代 lib/index.js>` 指认进来复现（命令写在测试的
    `findKernelSkillEntries` 注释里），跑起来诊断会打印「已跑 2 代 × zh/en」。因此守卫防的是
    「装配里没有该服务」，不是某个代次；兼容验收按此重新表述。
  - 新增 `tests/skill-provider.test.mjs` 30 条：frontmatter 坏形状与 BOM、provider 契约形状、
    **永不抛**与 incomplete 判据、双语与语言锁定、退化路径（无 `inject`／`skills` 缺席／注入抛／
    回调体内抛，后者按 cordis 的异步 apply 时序建模）、description 词数预算与中英一致、
    参数规则漂移护栏，外加真 `SkillRegistry` 的 catalog 与正文取回（装几代跑几代，缺代次显式跳过）。
  - 顺带修正 README 两处与实现不符的表述：模型可用的工具是 create/list/delete 三个（`user_schedule_edit`
    属面板/dock 通道），附件与「以本人身份发送」仍只有 `/later` 一条路。

- **docs** README（中/英两份）对齐 1.7.0 与 1.8.0 的现状，并给这些事实加一道同源护栏。
  - 新增「支持的 DSH 内核」一节：逐代列出 `0.1.2-rc.1` / `0.1.5-rc.3` / `0.1.7-rc.1` / `0.1.7-rc.2` / `0.2.0-rc.2` / `0.2.1-rc.2`，
    逐字写出 `engines.dsh`，说明 `0.1.1-rc.2` 为什么不支持（依赖线在 registry 装不出）、`0.1.5` 为什么按 `rc.3` 验，
    并列出老内核的四处可见降级（0.1.2 文件附件退成 `[附件] 文件名` 文本、附件图标退成回形针且尺寸文案本地算；
    0.1.5 及更早 `Tooltip` 无 `portal` 可能被裁切；0.1.5 线设置项会被持久化进 profile）。
    门禁在哪一侧生效也写明：`0.2.0` 及更早不读 `engines.dsh`，`0.2.1` 起才由它单独决定。
  - 修掉四处与代码不符的描述：面板的「发送预览」与「取消全部」（`SchedPanel.tsx` 文件头写明无预览块，`handleCancelAll` 无组件消费）、
    模型侧的 `user_schedule_edit`（`src/index.ts` 只注册 create/list/delete 三个工具，改内容/暂停/恢复/立即发送是 dock 按钮，走 `/user-schedule-*`）、
    dock 的「三个按钮」（实为四个：编辑 / 暂停或恢复 / 删除 / 插话发送，`every` 行没有插话按钮）。
  - 补上从未写过的：暂停只开放给未到点的 `after`（`at` 与 `every` 置灰并给出原因，恢复按**剩余时长**重新排期）、
    侧栏的「已暂停」态与悬浮卡片追加的状态行、仓库是 pnpm workspace（安装命令随之改）。
  - 新增 `tests/readme-facts.test.mjs`（中/英各 4 条）：代次表与 `KERNEL_GENERATIONS` 逐项相等、`engines.dsh` 逐字出现在兼容小节、
    被代码否掉的功能名不得复现、dock 一节必须写暂停与恢复。三条变异自检（删掉一代、把 engines 串改错、把 "three buttons" 写回去）各自打红。
  - `docs/verification.md` 的「183 个全绿」按 2026-10-27 复核取代：620 条 / 613 passed / 0 failed / 7 skipped，skip 成因（worktree 未装 esbuild）写明。

- **test** 跨内核代次 **UI 面**矩阵进仓：`npm run verify:ui` 一条命令把每一代 GUI 拉起来、拍三张证据、拼成一页矩阵（issue #95 补齐的第三个面）。
  - 每个代次三张：作曲行 + 定时按钮（client bundle 在该代次加载成功）／待发送 dock 行（发一条
    `/later +30m 截图矩阵 <代次> …` 经真实命令通道造出来，不烧模型；**正文带代次**，所以截图
    自己能证明跑的是哪一代）／面板展开。判据是结构性的（按钮在、dock 有行、
    面板开了、控制台零真实错误），截图作人眼复核材料 —— 不设像素阈值，避免把字体渲染差异当回归。
  - 产物落在 `.verify/ui-matrix/`（gitignore）：`<version>-{1-composer,2-dock,3-panel}.png`、
    `matrix.json`、`matrix.html`。
  - **实例引导是仓内自包含的**（`scripts/ui-matrix/instance.mjs`，不依赖 devkit），并处理了三处
    跨代次差异 —— 每一处都是实测出来的：
    - `.bin/dsh` 可能是**指向 JS 的软链**（npm 树）或 **POSIX shell 脚本**（pnpm 树）：前者要
      `node <realpath>`，后者要直接执行，混用会得到 `SyntaxError: Invalid or unexpected token`；
    - 某些代次的 `dsh-app-boot` 模块回退层要读 `<dsh 包>/node_modules/package.json`，缺了抛
      `ENOENT`（0.1.5 的 npm 树实测）→ 补一个 `{}` 占位清单；
    - `cordis.patch.yml` 里 **hmr 必须开启**：0.1.2 的 `watchUserPatches()` 在 hmr 服务缺失时直接
      `Error: user patch-layer watching requires the Cordis HMR service`。
  - 采集件需要 playwright（本仓 devDependencies 里没有，CI 也不装，故**不进 CI**）：用
    `PLAYWRIGHT_MODULE` 指认，或本机已装裸 `playwright`。凭据只**软链**（实例没有自己的 secret
    时页面壳能开、API 全 401 → 插件按钮根本不渲染）；工作区清单从 `~/.dsh/storages/workspace.json`
    **只读复制**一份（缺了 composer 是禁用态，同样测不到插件）。
  - **方法与结果都留档**：方法（拍什么/判什么/三处跨代次差异/加新代次的步骤）写在
    `docs/notes/ui-matrix.md`，结论是 append-only 的表；进仓证据在 `docs/media/ui-matrix/`
    —— 一页拼图 + 每代 dock 缩略图（900px，别把 26M 原件搬进仓库）+ `manifest.json`
    （钉住"哪次运行、什么结论、哪个文件、文件 sha256"）。一条命令刷新：
    `npm run verify:ui -- --evidence docs/media/ui-matrix`。
  - 新增 `tests/ui-matrix-harness.test.mjs` 10 条：启动器形态判定、占位清单补写、矩阵页渲染、
    证据清单形状，以及三条结构约束（playwright 不许静态依赖、跨代次差异必须在代码里、
    `verify:ui` 入口存在）。
- **chore** 删掉 9 个内部未使用导出与从未执行过的手写锚定实现（对外导出 8 → 8 不变），并重建产物；README 演示动图 GIF → 动画 WebP。

## 1.8.0 — 2026-10-26
- **breaking**（支持面调整）内核下界从 `>=0.1.1-rc.2` 收到 **`>=0.1.2-rc.1`**，并把 `0.1.2 / 0.1.5` 的
  **类型面兼容补回来** —— 关闭 issue #95。
  - 判据不是"旧代次坏了"，而是**类型面从来没被证明过**：把整条 `@deepseek-ai/dsh*` 依赖线换成目标
    代次后跑本仓 tsc，`0.1.5-rc.1` 当时 19 条红、`0.1.2-rc.1` 2 条红（且 client 项目被 `&&` 短路根本
    没跑）、`0.1.1-rc.2` **无法自证**（`@deepseek-ai/dsh-util-workspace-path@0.1.1-rc.2` 在 registry
    未发布，依赖装不出）。功能面七代其实全绿，所以这是"声明与证明"的问题，不是"旧代次坏了"。
  - **先按其时数据把下界收到 0.1.7-rc.1（PR #98），随后按同一份测量把能兼容的都补回来（PR #101）**：
    现在 `0.1.2-rc.1` 与 `0.1.5` 线（按 **rc.3** 验证，见下）在**两个 tsconfig 上都是 0 条错误**，
    且装配/到点投递两面都在真内核上跑绿，已回到代次表里。
  - 补回来的四类差异（全部收在兼容层里，正常运行路径不受影响）：
    - **图标命名**：0.1.7 之前是尺寸后缀（`IconClockOutline16` / `IconChevronDownOutline14`），之后是
      `…OutlineRegular`。`primitives-compat.ts` 里新名优先、旧名兜底（`IconInfoOutline` 老代次没有对应
      图标，降级到问号图标）；
    - **`Tooltip` 的 `portal`**：老代次没这个 prop（实现只解构已知字段，多传被静默忽略）→ 用 spread 传，
      两代都编译、行为不变；代价是老代次 tooltip 可能被可滚动祖先裁切（那是它的既有能力上限）；
    - **`FileTypeIcon` / `fileSizeText`**：0.1.2 没有 → 降级为统一回形针图标 + 本地尺寸文案（1024 进制、
      一位小数），**不声称与宿主逐字相同**；
    - **`fileMediaUrl`**：0.1.5/0.1.2 的 `dsh-util-workspace-path` 没有 → 优先调宿主实现（新代次自动跟上
      上游规则），缺时按它公开契约本地实现（scheme 白名单、绝对路径、UNC 与控制字符拒绝）；
    - **`schemastery` 的 `Schema.volatile()`**：0.1.5 线装的是 3.18.2，没有这个方法 ——
      真机上表现为**整条插件加载失败**（`…volatile is not a function`），已按"方法是否存在"做能力探测，
      老内核上退化成普通 schema（代价：`advancedSyntax` 会被持久化，布尔开关写进 profile 无害）。
  - 宿主侧三处（`CommandInputDescriptor.attachments`、`dsh-llm.FileBlock`、`ContentBlock` 的 `file` 变体）
    由 `src/upstream-shims.ts` 按当前代形状补**结构一致**的本地声明：新代上仍是宿主类型的子类型
    （形状漂了会立刻红），旧代能编过；`0.1.2` 的运行期把文件附件降级成 `[附件] 名字` 文本块
    （该代 `ContentBlock` 没有 `file` 变体，硬塞会被宿主拒）。
  - **`0.1.5` 线列 `rc.3`、不列 `rc.1`**：`dsh@0.1.5-rc.1` 的内部依赖是 `^0.1.5-rc.1`，默认安装会把整条
    插件线解析到 rc.3；而 rc.1 启动器 + rc.3 插件混装**装不起来**（多个 dsh-* 插件 load 失败，与本插件无关）。
    用户实际拿到的是统一 rc.3，能验证的形态也只有它。
  - **`0.1.1-rc.2` 仍不入表**：不是代码问题，是它的依赖在 registry 不存在，任何工具都给不出结论；
    等上游补发才谈得上支持。
  - 三条一致性由测试钉住（表首代 = `0.1.2-rc.1`、`engines.dsh` 必须以 `>=0.1.2-rc.1` 起且不得出现
    `0.1.1`、`peerRange` 必须逐代等于 `^<id>`）；`npm run verify:kernels --steps type` 可逐代复核。

- **fix** 类型门禁不再按**失败顺序**短路：`npm run typecheck` 改成逐项目跑完再汇总（issue #96）。
  - 病灶：`tsc -p tsconfig.json --noEmit && tsc -p tsconfig.client.json --noEmit` —— 宿主项目一红，
    client 项目**完全不跑**。而跨代次回归里红的基本都在 client 侧（`dsh-client-ui-primitives` 图标
    改名、props 形状）：`0.1.2-rc.1` 上宿主先红 2 条，client 项目的错误数至今未知。同一份脚本报出来
    的数量取决于两个项目的失败顺序，这不是门禁该有的性质。
  - `&&` 换 `;` 不够：退出码会被最后一条覆盖（前红后绿 ⇒ 整体绿）。改成 `scripts/typecheck-all.mjs`：
    逐项目跑、逐项目记 `error TS` 条数、任一红即整体红；找不到 tsc 时用**退出码 2** 与「类型错误」
    （1）区分，免得 CI 里把装依赖失败误读成类型回归。
  - CI 的 `.gitea/workflows/ci.yml` 同样写着两条 `npx tsc`，在 Actions 的 `bash -e` 下是同一个失明，
    一并换成同一个入口 —— 两处必须同一把尺，否则本地绿、CI 红（或反过来）会长期互相打脸。
  - `runTypecheck()` 作为模块导出给跨代次回归复用（#97 的 `--steps type`）：**一处实现两处消费**，
    不再在 `matrix.mjs` / `verify-across-kernels.mjs` 里各写一遍"遍历项目、数 error TS、汇总退出码"。
  - 验收：`0.1.2-rc.1` 换线树上现在能同时看到宿主 2 条与 client 的完整错误（原先只有前者）；
    当前代次 `npm run typecheck` 仍全绿；新增 `tests/typecheck-aggregate.test.mjs` 8 条 ——
    含"用假 tsc 造先红后绿 / 先绿后红两种顺序"的**行为**断言（结构护栏只能防改回去，
    防不了"实现又按顺序提前退出"）与 CLI 退出码端到端。

- **test** 跨代回归脚本（`scripts/verify-across-kernels.mjs`）三处"说得比事实更肯定"的口径缺陷（issue #97）。
  - **① 代次按 rc 判，装出来的未必是请求的**：`@deepseek-ai/dsh@0.1.5-rc.1` 的内部依赖是
    `dsh-app-boot: ^0.1.5-rc.1`，现装出来是 `rc.3` —— 于是"0.1.5-rc.1 已通过"其实说的是
    "rc.1 启动器 + rc.3 组件"，而 #75 的教训恰恰是代次必须按 rc 粒度判。现在：装的时候把
    启动器 + 10 个关键包**逐包 pin 到请求的代次**（一条命令装齐，分两步会被 npm 重算依赖图、
    把传递依赖当多余删掉），产物里每个关键包都记 `requested`/`resolved`；只要关键包解析到的
    版本与请求不一致，结论直接降级为**「未判定（组合漂移）」**，不再假绿。
  - **② 补齐 `type` 与 `gate` 两面**：`--steps mount,function,type,gate`（默认仍是 `mount,function`）。
    `type` = 把仓库 `@deepseek-ai/dsh*` 依赖线整体换成该代次后跑**两个** tsconfig（复用
    `scripts/typecheck-all.mjs` 的汇总逻辑，不再有 `&&` 短路）；`gate` = 用**该代次自己的**
    `evaluatePluginCompatibility` 判一遍、再用最新语义判一遍，两值都进产物（≤0.2.0 的内核
    不读 `engines.dsh`、0.2.1 起反过来，只看一个会把"声明形同虚设"当成结论）。
    实测：`0.1.2-rc.1` 现在同时报出宿主 2 条与 client 21 条（此前 client 一条都没跑），
    `0.1.5-rc.1` 报出 client 19 条。
  - **③ 越界自检覆盖 `sessions`/`storages`/`plugin-state` 与根级文件**：此前只扫 `sessions/`，
    于是 `~/.dsh/plugin-state/later/xk-*.json` 这类残留被漏掉（还据此对外说过"已清理"，那句不完整）。
    自检也从"装配流程里"搬到"每个代次收尾"，与跑了哪几步无关。
  - 顺带：脚本可被 import（`parseSteps`/`driftReport`/`resolvedVersions`/`scanLeaks` 导出），
    口径由纯函数测试钉住 —— 门禁脚本自己的口径不该只有在"这台机器装齐了 N 代"时才可验证。
    新增 `tests/verify-kernels-contract.test.mjs` 13 条。

## 1.7.0 — 2026-10-23

- **feat** 「在分组徽标中显示定时任务」搬进本插件的设置卡（`showInGroupBadge`，默认开）—— 关闭 issue #83。
  - 上游：dsh-group-status 的 PR #37 删掉了它 `Config` 里的 `showScheduledInBadge`，并把 facet 协议 v1 的
    `settingKey` 标为**废弃**（v1 仍接受、不报错，但对端**不再读取**）。理由站得住：那两个字段把别人家的
    域名、来源名和图标形状写死在**消费方**的配置面里，与它「不认识任何具体来源」直接矛盾。现在的规则
    只有一条——**登记即显示，不注册即不显示**。
  - 对本插件的后果：我们 facet 里那句 `settingKey: 'showScheduledInBadge'` 从此是**空操作**（删掉了，
    留着不报错但会继续承诺一件对端已经不执行的事）；而用户再没有地方关掉「定时任务」这一格。
  - 于是开关长在自己的卡片上，关掉 = **不向对端登记 facet**。为什么只能这样：对端不再读任何来源给的
    开关名，插件也没有办法要求消费方隐藏一个已登记的东西——协议里唯一的表达方式就是登记与否。
    只有本插件知道「关掉定时任务提示」意味着什么，也只有本插件的卡片该决定它叫什么。
  - **保存即时生效**，不靠刷新页面：`apply` 里 `ctx.effect` 的 execute 同步跑，那一刻两条设置轨道
    （旧 `settingsScope` / 新 `configForms`）都还没绑上，读一次恒等于默认值。所以登记面交给新的
    `mountLaterScheduleFacet` 控制器：绑定轨道时订阅设置变更再 `refresh()`，开 = 登记、关 = 注销，
    幂等只看「登记着没有」这一个状态位（反复通知登记不出第二份）。两条轨道都接，少接一条就等于
    那一代 harness 上开关是摆设。
  - **默认开，且只有显式 `false` 才算关**（`isGroupBadgeVisible`）：宿主没有设置服务、快照还在 `loading`、
    字段缺失或不是布尔，一律按显示处理。写反的代价不对称——「我读不到」当成「用户不要」是徽标凭空
    少一格且无人解释；反过来只是刷新一下就自愈的显示问题。
  - 这是一次**破坏性配置变更**（由上游带来，本插件无法代为兼容）：profile 里残留的 `showScheduledInBadge`
    不再被任何人读取，等同回到默认「显示」，最坏情况是某个来源重新出现，不会留下坏数据。
  - 测试：`tests/group-status-facet.test.mjs` 新增 5 条（没有设置轨道仍登记、显式 false 不登记且提醒与摘要
    照常、保存来回翻登记/注销跟着翻、重复通知不登记出两份、关着卸载不伤及别的来源），并把「交出 `settingKey`」
    的两条旧断言改成「不得交出」；新增 `tests/group-badge-visibility.test.mjs` 8 条齐全性契约——字段名在
    常量 / host `Config` / 设置卡 / 读取处四处同源、布尔联合与默认值同 host、双语言字典齐、废弃的
    `settingKey` 与对端的 `showScheduledInBadge` 在**代码体**里彻底消失（注释里必须留着解释）、两条轨道都接了
    gate、README 两份语言各列这一行。`tests/upstream-compat.test.mjs` 的 `Config` 字段清单同步加一项。
  - 文档：README 中/英配置表各加一行；facet 一节补上「显隐归本插件」这条规则与它的由来。

- **test** 分组状态 facet 从此也用**真对端**验一遍：新增 `tests/peer-facet-integration.test.mjs`（issue #83 的补强）。
  - 动机：`group-status-facet.test.mjs` 里的登记面是本仓按协议复刻的**假货**。它验得了「我们有没有按规则办事」，
    验不了「规则对不对得上」——对端哪天改了接受条件、或 `list()` 的条目形状变了，假货照样绿。那正是 #36
    一路在消灭的「静默不工作」。
  - 做法：装载兄弟仓 `../dsh-group-status/lib/client.js` 这个**真模块**当对端，让我们自己 `lib/client.js` 的
    `apply` 往它的 `registerGroupStatusFacet` 里登记，断言四件事：收下（协议版本由对端亲口认账）、它的消费口径
    读出 `1 定时任务`、`showInGroupBadge: false` 时真登记面**摘掉**了那一份**并且再次通知了订阅者**
    （没有这一次 bump，徽标上会挂着一个不再更新的幽灵格——这是关掉开关唯一的用户可见后果）、卸载后不留登记。
    另钉一条：交出的成员清单恰好是协议那九个，多一个 `settingKey` 就算往旧协议上漂。
  - **skip-if-absent**：对端是可选搭档、不是 npm 依赖（写进依赖会让本插件在对方缺席时永不激活，issue #34 那次 P0），
    CI 里根本没有这份 checkout。跳过时打印原因与查找路径，不静默通过——一条从不跑的测试必须看得出来它没跑。
    兄弟仓按**逐级向上搜索**定位，不写死层数：worktree 比主检出深两层，按层数算会让本地明明有两个仓却天天 skip。
    可用 `DSH_GROUP_STATUS_HOME` 覆盖。
  - 变异自检（证明这些断言不是永真）：把 `enabled: () => getShowInGroupBadge()` 改成恒 `true` → 「摘掉且再 bump」那条红；
    把 `settingKey` 塞回交出的对象 → 成员清单那条红；改回全绿。
  - 一条如实的限制：这里读的是对端的**构建产物** `lib/client.js`。那份产物比它的源码旧时，本文件测到的是旧行为，
    **不等于**真话；文件头写明，跑之前兄弟仓应当 build 过。

- **fix** `0.1.7-rc.1` 上定时提醒 **100% 不投递**：代次判定从「符号存在性」换成「内核版本号」（issue #75）。
  - 现象：宿主升到 0.1.7-rc.1 后，提醒到点全部报「发送失败 / 超时未确认」。而且**插件侧读不出原因**——
    会话日志里既没有 `schedule/change operation:dispatch`，也没有那句准入报错（它只出现在宿主 stdout），
    `fold` 从 active 1 → 0 是**窗口过期**而不是消费。用户看到的「失败」全是 `confirmDelivery` 的推断。
  - 根因：`schedule-compat.ts` 拿 `renderRecurringReminderBatchFraming` 是否存在推断「是不是 0.1.7」。
    但上游两个破坏性变更**不在同一个 rc 落地**——`0.1.7-rc.1` 已经删了消息 `source.kind:'plugin'`
    （v3→v4 准入在写入时刻对 `kind === 'plugin'` 直接 throw），而 render 的改名要到 `rc.2`。
    于是 rc.1 是一代「旧符号还在、旧 kind 已死」的组合代，按符号探测必然把它判成 0.1.5，
    交出 `{ kind:'plugin', … }` 被拒。
  - 为什么**不能**像原报告建议那样换个符号（`allocateScheduleId`）继续探：实测 `0.1.5-rc.1` 与
    `0.1.7-rc.1` 的 `dsh-schedule` 导出面**逐符号相同**（两版都在 registry；两边都有
    `renderEveryReminderBatchFraming` 与 `allocateScheduleId`、都没有新名）。任何单符号推断都会在这里
    踩空，能区分的只有版本号。
  - 改法：`PLUGIN_KIND_RETIRED_SINCE = '0.1.7-rc.1'` 做显式阈值；`readKernelVersion()` 依次尝试
    `@deepseek-ai/dsh` → `dsh-schedule` → `dsh-llm` → `dsh-session`（单押宿主包在 pnpm 隔离布局下必然
    读不到，而 `dsh-schedule` 是本插件静态 import 的，一定解析得到），解析到入口后**向上走目录**读
    `package.json`——不能直接 `require('<pkg>/package.json>')`：实测 0.1.5 的 `exports` 里没有
    `./package.json` 这一条，0.1.7 起才有。比较器自带（semver §11 的预发布序）：阈值两侧都是 `rc.N`，
    按字符串比会得出 `rc.10 < rc.2`；也不为此引一个 semver 依赖。
  - 版本读不到时才退回符号探测，并且**每进程警告一次**——静默的错判正是本次事故的成因；兜底结论同样
    按进程缓存，不给每次投递重复做四次模块解析。
  - 代次登记：`KERNEL_GENERATIONS` 显式加入 `0.1.7-rc.1`，`scripts/sync-peer-matrix.mjs` 把
    `^0.1.7-rc.1` 并进 8 个 kernel-scoped 包的 peer。`engines.dsh` 早就把 rc.1 圈在支持范围内
    （`>=0.1.1-rc.2 <0.2.0-0`），而 peer 强制拦截要到 0.2.0 才开始生效——这条坑路一直对外可达，
    只是没人验过；本次是把这个既存宣称变成真的。
  - 诊断（原建议 3 里能做的部分）：投递未确认时，把自己的判定依据（`source kind=` + 内核版本 + 出处）
    记进宿主日志。真实那句 throw 发生在宿主写入路径，插件侧 `followup()` 不抛也拿不到（实测），所以
    透出不了「真实错误」；能把「当时凭什么这么选」留在线上，下次同类事故就不必重跑跨代次实测。
    `DELIVERY_CONFIRM_TIMEOUT_MS` 仍是 2000ms，本次未调。
  - 验收：`node devkit/func-later.mjs --case drive-gates --dsh <内核版本树> --hold 8`（`devkit/` 与 `~/dsh-versions/`
    都是本工作区的本机工具与版本树、**不随插件发布**，外人照抄跑不了；判据是
    **事件形状**（带正文的 `agent/inbox/spliced` + 随后的 `dispatch`），不是「日志里能不能搜到文本」——
    创建事件与命令回执也含同样文本。修复前 0.1.7-rc.1 为 RED（同机基线已复现），修复后
    `0.1.7-rc.1 / 0.1.7-rc.2 / 0.2.0-rc.2 / 0.2.1-rc.2` **四代全 GREEN**。
  - 测试：新增 `tests/kernel-version-source-kind.test.mjs` 15 条（`npm test` 511 → **526**）：rc.1 必须选
    schedule、更早代次仍选 plugin、阈值边界与预发布序（含 `rc.10 > rc.2`、`0.1.7 > 0.1.7-rc.2`）、
    specifier 依次尝试与 pnpm 深链、兜底「一周期一警告」、结构性护栏（`scheduleMessageSource` 不再自己做
    符号探测、`isV17` 那种写法不许回来），外加一组按本机真版本树对账的用例（没有树则 skip 并说明原因）。
  - 对用户的影响：0.1.5 一线行为不变；0.1.7-rc.1 从「提醒必然不投递」变可用；无新增配置项。

- **fix** 自定义时间 `HH:mm` 一类形状不再被上游拒：`at` 在守门人处**规范化**后再提交，文法收成一份（issue #76）。
  - 现象：面板 `<input type="time">` 的原生输出是 `HH:mm`，模型也常写 `9:00:00`；上游
    `createAtScheduleRecord` 要的是**两位小时 + 必带秒**，于是这些形状 100% 被拒，回执是
    `invalid_rule: Local at requires date YYYY-MM-DD and time HH:mm:ss …` 一句英文。用户看到的是
    「自定义时间有问题」，而同一时刻换成 `09:00:00` 就能建。跨代次实测（0.1.7-rc.2 / 0.2.0-rc.2 /
    0.2.1-rc.2）回执逐字相同 ⇒ 这是插件边界的问题，等不到上游放宽文法。
  - 更坏的一半是**宽严分裂**：插件自己的预览层 `epochFromLocal` 接受 `HH:mm`，面板显示 OK，
    提交必挂——两套标准长在两个文件里，谁都发现不了。
  - 改法：**文法只留一份**（`src/time-utils.ts` 的 `parseLocalClock` / `parseLocalDate` /
    `canonicalLocalClock` / `canonicalLocalDate` / `canonicalInstantString`），守门人
    `validateCreateInput`、预览 `epochFromLocal`、面板自定义时间与快捷项都问它。守门人交出的是
    **规范化后的 `at`**（下游 `buildScheduleRecord` 拿到的必然满足上游文法），多余键一并收掉
    （上游要求本地对象恰好 `date`/`time`/`time_zone`，夹带同样是一句英文拒绝）。
  - 只补拼法，不猜语义：`09:00` → `09:00:00`、`9:00:30.5` → `09:00:30.500`（毫秒按 1–3 位补右零，
    `.5` 是 500ms 不是 5ms）、`2026-10-26 09:00:00+0800` → `2026-10-26T09:00:00+08:00`、
    缺秒的带偏移串补 `:00`。**没有偏移或 `Z` 的字符串一律拒**并给中文出路（改传三元组）——
    替用户猜时区得到的是静默错值，比一次可读的拒绝坏得多。
  - 畸形形状（`9:0`、`24:00`、`2026-02-30`、不存在的夏令时钟面）现在**在守门人这里就拒**，回执中文、
    带示例；上游那句英文文法错不再是用户所见的第一个词。夏令时跳过的那段钟面与预览层同一口径
    （两边都算不出这一刻），回拨日的重复钟面两边都放行。
  - 顺带修一个同源缺陷：`epochFromLocal` 采样的 `offsetOf` 会丢弃毫秒，把带毫秒的 epoch 喂进去
    偏移量里就漏进 500ms，反推的候选整整错开一秒——`09:00:00.5` 曾经算不出时刻。现在毫秒在偏移
    定下之后才加回，并与上游落在同一瞬点（测试第 3 组逐形状对账）。
  - 工具描述（`paramAtDesc` 中英）同步写清接受的形状与「无偏移会被拒」，模型看到的文法不再比实现松。
  - 验收：`node devkit/func-later.mjs --case at-normalize`（同上，devkit 不随插件发布）从 **RED 3/5 变 GREEN 5/5**，
    `drive-gates` 仍 GREEN（投递链未受影响）。
  - 测试：新增 `tests/at-time-normalize.test.mjs` 13 条，`npm test` 526 → **539**。三层断言
    （文法单测 / 守门人规范化与中文拒绝 / **喂真上游 `@deepseek-ai/dsh-schedule` 对账**——凡放行的
    形状上游必收，且与预览算出同一个瞬点）；另加结构护栏：`user-tools.ts` 与 `SchedPanel.tsx` 里
    不许再出现自己写的时间正则或手工拼 `:00`。上游文法哪天再变，第 3 组会红——这正是本 issue
    一直没人钉住的那条信号。
  - 对用户的影响：面板行为不变（它本来就补秒）；模型与任何直接送 JSON 的通道从今天起可以用
    `HH:mm` / `H:mm:ss`；不改变任何已建任务的时刻。

- **refactor** 待发送提醒 dock 与宿主 dock 的接缝判据，从「嗅探宿主队列条的私有属性」换成「我在 dock 栈里排第几」。
  - 病灶：#41 的管子方案靠 `[data-queue-dock] + .ss-dock-root` 实现，而那是宿主 QueueDock 根上的**私有属性**
    （它唯一的稳定 hook）。三个后果：① 邻居改名/改属性、或上面换成 goal／todo／第三方 dock，判据**静默失效**；
    ② 它答不上真正要表达的事实——「我上面还有东西」与「我是栈底」，邻居身份对而位置不对时照样画错；
    ③ 规模不对：同一条插槽宿主自己占着 `todo(0)/goal(10)/queue(20)`（实测注册处
    `dsh-client-ui-conversation` 与 `dsh-client-ui-goal`），各家各画自己的壳，把 attach 式（负下边距贴 composer）
    写死的有两家——queue 与我们（`order: 30`），而**没有任何 API 声明谁是栈底**。
  - 新判据（`src/client/styles.ts`，规则文本唯一事实来源 `docs/notes/dock-stack-contract.md` §2）三条：
    `[data-slot="conversation.input.dock"] > .ss-dock-root:not(:last-child) { margin-bottom: 0 }`（让出栈底位）
    + 两条 `:not(:first-child)`（顶边直角、无顶描边）。地基是渲染器把 `list` 型插槽的每个条目**直接**渲染成
    `[data-slot]` 锚点（`display:contents`）的兄弟元素——真机实测确认（见下）。
  - **机制别记错**：新规则盖过基础规则靠**特指度**（基础 (0,1,0)、A (0,3,0)、B (0,4,0)、走 `::after` 那支 (0,4,1)），
    A/B 命中不同元素的不同声明、互不争优先级；**源码次序不承载正确性**。据此**删掉了原「源序」回归断言**——
    它在任何真实改动下恒为真，是一条假装在守护的永真断言（`tests/dock-tube-seam.test.mjs` 文件头记着删除理由）。
  - 真机验证（宿主 0.2.1-rc.2 的**隔离实例** + 独立 headless chromium，全程未触本机 GUI）：结构前提成立
    （`.ss-dock-root.parentElement.dataset.slot === "conversation.input.dock"`、出口 `display: contents`）；
    独存现场四项 computed 改前/改后**逐字相同**（`-9px` / `16px 16px 0px 0px` / `1px solid` / `0px none`）、
    像素 **AE=0**；真队列条现场同样 AE=0（与 #41 等价，无回归）；**真 GoalDock 现场**——本改动的全部理由——
    改前是圆角顶 + 多一条顶描边（旧方案静默失效），改后 `border-radius:0px` + `border-top:0px none`，
    且两边差异只在顶边、底边/负边距/几何零差异。正对照（独存 vs 加假兄弟 AE=171240）排除「AE=0 是比较失效」。
  - demo 侧补齐可看证据：`docs/dock-stacking-demo.html` 新增 **B3 段**，五个现场每现场左右两半 DOM 逐字符相同、
    只差套哪套判据，故像素差只能来自判据。关键第 ③ 档（上方是**非队列** dock）：B2 判出 **95.8% 满宽横线**（缺陷
    像素形态），B3 判为无缝。第 ⑤ 档（我们不在栈底）给出 A 规则唯一的可见覆盖（`-9px`→`0`），其结论是**实测校正**
    出来的：先写「顶边带应相同」，跑出 1845 差、查差异行才确认落在最后 5 行，遂改成「差异只许在底边带」。
    B3 段排在全页末尾，以免改页高→设备像素相位→扰动 #42 已入库基线（挪后 `docs/media/seam-matrix` 14 帧逐字节不变）。
  - 测试：`tests/dock-tube-seam.test.mjs` 7 → 9 条，`npm test` **541 全绿**。新增/改写：反向守卫 1（`data-queue-dock`
    在 styles.ts 原文出现 0 次）、反向守卫 2（`deepEqual(所有把下边距归零的规则, [§2 A 逐字])`，只允许
    `:not(:last-child)` 归零，无前缀／`:last-child` 反向／`margin` 简写三种反例照样红）、「恰好三条」（防有人绕过
    §2 私自补第四条规则——第四条的破绽只在两条 dock 同屏时暴露，单人回归抓不到）、demo 以 `styles.ts` 为**唯一基准**
    反查（原实现比 demo↔测试常量，两边同时旧所以**假绿**）、demo 形状按**元素与 DOM 顺序**断言（原按 substring 数，
    把两个空锚点元素整个删掉照样绿），以及内存内变异自证。**像素 AE 不进 CI**：CI 只守结构判据，AE 走
    `scripts/seam-check/capture-b3-scenes.mjs` 手工采（同一份 `criteria.mjs`/`png.mjs` 口径、DPR=1）。
  - 已知边界（写死在 `docs/notes/dock-stack-contract.md` §4，不留「以后再补」）：① 上方某条 dock 崩溃时渲染器留的
    `[data-slot-error]` 空 div 会占掉一个兄弟位，于是顶边画成方角而上方无内容——已在 demo 第 ④ 档量化，
    不为此引入 `:nth-child(… of …)` 这类脆弱写法；② 仍然耦合 `[data-slot]` 出口 DOM（比私有属性公开得多，
    但终归是结构耦合），所以 #43 那条「向宿主要 dock 栈契约」继续追，且**a（只发属性）单独落地不解决壳复用**、
    b（共享壳公共导出）才是收口；③ 接缝像素判据至今只在 DPR=1 采过，DPR=2 复测是遗留项 #62，本改动不动任何几何。
  - fail-open 方向：任何一条新选择器若在真实宿主里永不命中，结果只是退回 #41 之前的观感（接缝多一条描边），
    **不会更糟**——所以基础态仍是末位 attach、只有明确不是末位时才让位，常见路径不依赖「选择器必须命中」。
  - 对用户的影响：dock 外观在现有全部现场逐像素不变；新增的是「上面是 goal／todo／第三方 dock」时不再画错，
    以及「我们不在栈底」时不再占着 composer 的贴合位。

## 1.6.0 — 2026-10-22

- **change**（提案）中文界面里的 "Beta" 统一改成「实验性」，英文侧保留 "Beta"。
  - 动的是**同一个功能在三处的三种叫法**：设置页徽标、该开关的提示文案、命令被拒时的
    拒绝文案。原文混用 "Beta" 与中文说明，用户看不出说的是同一件事。
  - 具体：`betaBadge` 中文 `Beta` → 「实验性」（`betaBadgeAria` 同步）；设置提示
    「标记为 Beta」→「标记为实验性」；`ADVANCED_SYNTAX_DISABLED`「属于 Beta 高级语法」→
    「属于实验性功能「高级语法」」；`/later` 命令描述「多次写法为 Beta 语法」→
    「多次写法为实验性功能」；README 中文三处同步。
  - **英文一律不动**（徽标、提示、README.en 仍是 "Beta"）：英文里它是通用词，翻译反而更陌生。
  - 这条**推翻 `docs/ui/08-microcopy.md` §6.3 的旧规则**（原文：「徽标固定 `Beta`，不翻译，
    双语同一拼写」）。§6.3 已改写，并如实标注：原始改动的作者未留理由，文档里那条理由是
    整理 PR 的人补的推断，**需原作者确认**。因此本 PR 定位为提案，不是既成事实。
  - 测试：`occurrences.test.mjs` 三条断言随文案同步（拒绝文案两处、残片守卫一处）。残片那条
    改成 `doesNotMatch(/实验性|Beta/)` —— 两种措辞都不许出现在残片错误里；留 "Beta" 是防术语
    回退时这条断言悄悄变成永真。

- **fix** 设置页「高级语法」旁的 Beta 徽标不再是裸文本。
  - 缺陷性质：`SchedulerSettingsCard.tsx` 早就在渲染 `<span className="ss-section-beta">`，
    但 `styles.ts` 里**从来没有**这条规则 —— 编译不报错（className 是字符串，TS 管不着）、
    测试不报错（没有断言看过它）、肉眼也难发现（徽标确实渲染了，只是长得不对）。
    补齐规则，对齐官方 `Tag tone="info"`：无描边、10% 业务主色底、`radius 999px`。
  - 真机实测（渲染后的 computed style）：`bg = color(srgb … / 0.1)`、
    `color = rgb(122,170,255)`、`radius = 999px`、`padding = 1px 8px`、`display = inline-flex`、
    盒 37×19。
  - **新增结构性守护** `tests/client-class-guard.test.mjs`（3 条）：组件 `className` 用到的
    每个 `ss-*` 类必须在 `styles.ts` 有定义，**零豁免**。提取规则是踩出来的，都在文件头写明：
    只认 `className=` 属性（全域扫 `ss-` 会把 `data-ss-dock` 探针、`id="ss-show-settings"`、
    `aria-labelledby` 全误判成类名，误报 6 个，守护立刻失去可信度）；`className={…}` 走花括号
    平衡再取字符串/模板字面量（三元里的 `' ss-due'` 必须看得见）；剔除 `${…}` 插值并要求 token
    不以 `-` 结尾（否则 `ss-section-${id}` 被截成半截名）；窗口式启发会把类名从中间截断
    （`ss-tasklist-header` → `ss-tasklist-h`），已弃用。
    三条测试分别是：正向零未定义、**提取器非空转**（类名数下限 + 探针，防"扫不到东西→永远通过"）、
    **反向自证**（内存里摘掉那条规则，守护必须立刻抓到 —— 防判据永真）。
  - 顺带清掉三个**死类**（组件引用、样式表无定义、无任何测试依赖，删除零视觉变化）：
    `ss-editing`（编辑态行）、`ss-paused-label`（暂停态倒计时，实际由
    `.ss-dock-row.ss-paused .ss-dock-row-countdown` 祖先规则生效）、`ss-fieldToggle`
    （开关字段行，实际由已定义的 `.ss-toggle-row` 承担布局）。不删它们这条守护就得开豁免名单，
    而豁免名单正是守护最先烂掉的地方。
  - 术语未动：徽标仍按 `docs/ui/08-microcopy.md` §6.3 的规定显示 `Beta`（"不翻译，双语同一拼写"）。
    是否改成中文「实验性」是一条**有记录的旧决策的推翻**，单独提案，见另一份 PR。
  - `node --test` 493/493（基线 490 + 3），host 与 client typecheck 均干净。

- **fix** dock 正文改走宿主 `conversation.user.text` 投影，`@会话引用` 不再在行里露出 base64。
  - 起因：宿主队列行的正文走 `renderFactorySlot('conversation.user.text', …)`，我们直接
    渲染 `item.prompt` 原文。而会话引用的**线格式**是
    `@[标签](dsh-session:<base64url(sessionId)>)`（`dsh-session-reference/lib/types/uri.js:45`，
    40~60 字符 base64），composer 提交用的又正是 clipboard 投影
    （`input/facade.ts:426` `draft: projection.clipboardText`，"chips expanded to their
    clipboard form"）→ 这串 base64 **会**进 sidecar 并原样显示。所以这不是"少个 chip"的
    美观问题，是行里会出现一坨乱码。
  - **接线前我误判过一次**，记录以免后人重走：以为 dock 拿不到 `renderFactorySlot`、
    属上游契约缺口。实际 `ui-renderer/scoped-slots.tsx:556` 是
    `{ ...standard, renderFactorySlot: boundRenderFactorySlot(entry) }` —— **每个 slot 条目
    无条件拿到**（对照：`renderSlot` 只在声明 `children` 时给、`useStore` 只在有 store 时给）。
    真机 React fiber 探针也证实我们 dock 的 props 里就有它。
  - 两个**必须注意的前提差异**（照抄宿主形状就会踩）：
    ① 函数身份按 entry 稳定（宿主 `WeakMap` 缓存，注释明写为 memo 设计）→ 可以进
      `useMemo` deps，实测跨 2.5s（≥2 次 tick）是同一个函数对象；
    ② 我们有每秒 tick 而宿主 dock 没有 → 投影必须 memo，且必须待在**组件** `DockPrompt`
      里（`renderRow` 是被 `.map()` 调用的普通函数，hooks 写进去编译不报错、运行时才炸）。
  - `facts` 照抄宿主 `QUEUE_TEXT_FACTS`（`collapseWhitespace` + `trimWhitespace`），**刻意不给
    `sessionLabels`** —— 给了会让 dock 每秒 tick 去读会话标签列表，白涨成本，而显式线格式
    本来就能被规则匹配。
  - 降级四层，任一层缺失都只是"退回原文"，不炸行：prop 不存在 → 原文；factory 未注册 →
    我们传的 `{ fallback: text }`（宿主 `FactoryOutlet` 就是 `return <>{fallback ?? null}</>`）；
    返回 null → `?? text`；调用期抛错 → try/catch。渲染期抛错另有宿主 `FactoryErrorBoundary`
    兜成 `<div data-factory-error>`，只影响那一块。
  - 真机验收（合法线格式，base64url 按宿主同算法现算）：行内渲染出官方 chip
    （`_refChip` + `data-ref-chip="session"`），可见文本 `dsh-later 会话 投影验收`，
    **无裸 base64**，未触发 error boundary。长文本另测一处叠加风险：宿主工厂自己包了
    `.ellipsis`，我们外层也有 CSS 省略号 —— 实测只裁一层（内层 `scrollWidth 1196 → 417`，
    外层 `sw == w` 不触发），**只有一个省略号、不换行、行高仍 38px**。
  - 测试：新增 `tests/dock-user-text-projection.test.mjs` 7 条 —— 含两条防"回退后没人看见"
    的锁：**`renderRow` 内不得出现任何 hook**、**memo deps 只准 `[text, renderFactorySlot]`**。
  - 文档：`dock-alignment.md` 的 **I6**（原标"待产品决策，不算漂移"）与 **I13** 一并改写为
    ✅ —— I6 那个判断是错的，这不是产品取向问题，是没接线。

- **fix** dock 只有**一条**任务时，行首补上时钟 glyph，与原生队列左边缘对齐。
  - 宿主 `QueueDock.tsx:197` 有专门分支并写明理由："Single-item strip has no count
    header, so the row itself carries the queue glyph" —— 多条时图标在计数 header 里，
    单条时 header 不渲染，行首就空了，缩略图直接顶到 12px padding。
  - 实测：原生单条行缩略图 `dx=36`；我们加 glyph 后 `12 padding + 16 图标 + 10 gap = 38`。
  - 图标用**官方时钟** `IconClockOutlineRegular`（header 已在用，零新增依赖、CSS 一行没改：
    `.ss-dock-lead` 本来就是通用规则）。**特意记录为什么不是闹钟**：图标集里
    `IconAlarmClockOutline*` 存在，但在整个上游仓库**零消费方**；宿主定时任务 UI 全程用
    时钟（`ui-schedule/ScheduleTaskTab.tsx:121` 空状态、`DeliveryHistory.tsx:152` 行级
    `deliveryGlyph`）—— 别自作聪明换。
  - 测试：`dock-attachments` 加三处锁（glyph 在行内第一个子元素 / 只在 `schedules.length === 1`
    时出现 / 全组件 `ss-dock-lead` 恰好两处）。
  - `docs/notes/dock-alignment.md` 新增 I12（本条）与 **I13**（正文不走
    `conversation.user.text` 投影 → `@文件引用` 渲染成原始字符串；卡点是 dock 拿不到
    `renderFactorySlot`，属另一处契约查证，没塞进本 PR）。

- **fix** 插件详情页不再出现两个「显示设置」标题。
  - 详情页（`surface === 'detail'`）先渲染「在设置中显示」开关段（标题 key
    `sectionDisplayToggle`），紧接着渲染字段组第一段（标题 key `sectionDisplay`），
    两者取值同为「显示设置」（英文同为 `Display`）：连着两行一模一样的标题，
    看不出哪段管开关、哪段管显示项，`aria-labelledby` 的区域名也失去区分度。
  - 改的是**开关段**的标题 → 中文「设置入口」/ 英文 `Settings entry`，字段组保留
    「显示设置」：那段才是真的显示设置（显示定时按钮、时钟图标风格），而且设置对话框
    那个面只渲染字段组，保留它可让两个面的标题继续对得上。
  - 护栏：新增 `tests/settings-section-headings.test.mjs`，解析源码里详情页会渲染的
    全部 section 标题 key 与 zh/en 字典取值，断言同名不重复。变异验证：把开关段标题
    改回「显示设置」，2 条测试变红。字典按语言分块截断这点有讲究——早先的写法让 zh
    窗口把 en 整块包进来、英文值盖掉中文值，只在中文重名的情况会漏网。
  - `node --test "tests/*.test.mjs"` 483/483 通过（基线 481 加 2 条新增），host 与
    client 的 typecheck 均干净；`npm run build` 产物 `lib/client.js` 随本 PR 同步。
  - 基线口径要说清：干净 main 上跑测试是 **479/4 红**，红的 4 条全在
    `runtime-registry.test.mjs`——main 的 host 产物落后于 src（#78 只带了源码，
    `chore/78-sync-build-artifacts` 在补产物），与本改动无关。另有一条会咬人的机制：
    `build-no-silent-deploy.test.mjs` 以 `cwd: repoRoot` 跑 `build.mjs`，所以**跑一次
    测试就会把仓库里的 `lib/` 重建成最新**，第二次跑自然全绿。提交前得核对脏文件只剩
    自己那一份产物，别把别人的 host 同步捎进 PR。

- **fix** 插件热重载后，重载前就已存在的会话不再永久 `no_runtime`（#71 的残留洞）。
  症状与 #71 相同：提醒能建、dock 能显示、到点不响，点「插话发送」报
  `no_runtime: 该会话尚未挂载用户调度器`。
  - 1.5.0 补的「水合 + 按需自愈」只解决了一半：它假设 `attach` 可以重复执行，实际不能。
    挂载的副作用（`user_schedule_*` 工具、`agent/status` 监听）注册在 `agent.ctx` 上，
    生命周期跟着 **agent** 走，插件 fiber 被拆时宿主不替插件撤销；而内核对同名注册直接抛
    （`@deepseek-ai/dsh-scope` 的 `NamedEntries.insert`，报错文案
    `tool "…" is already registered in this scope`）。于是重载后新实例每次 attach 都失败，
    注册表按「失败不污染」不入表，该会话从此挂不回来，直到重启宿主或换一个新会话。
    新建会话不受影响：它的工具作用层是干净的。
  - 现在 `attach` 必须交回 `agent.ctx.effect(...)` 的 disposer，注册表保管它，
    teardown 走 `unmountAll()` 逐个执行：谁注册的谁带走。`drain()` 随之删除
    （只 dispose runtime 而留下注册，正是本次故障的形态）。
  - 创建路径不再静默：调度器不在位时 `user_schedule_create` 的结果带 `warning` 字段，
    `/later` 与 `/schedule` 的成功文案追加同一句告警（双语字典 `warnSchedulerNotArmed`）。
    #71 的代价一半在"不响"，一半在"没人知道"。
  - 护栏：新增一条把内核同名守卫搬进假件的行为测试（不先 `unmountAll` 就重挂必须失败，
    先拆则成功），这是 `no_runtime` 复发的唯一自动防线；`node --test "tests/*.test.mjs"`
    481/481 通过（基线 477 加 4 条新增），host 与 client 的 typecheck 均干净。
    变异验证：让 `unmountAll` 不执行 disposer，2 条测试变红。
  - 归因边界：机制部分由代码与内核行为确定；本次触发点（10:02:33 与 10:11:26 之间发生过
    一次重载）由会话日志时间线与文件时间推断，宿主 `ctx.logger` 那句挂载失败告警
    未能在本机可读日志中找到。

- **feat** 待发附件在 dock 行里显示**真缩略图**，不再只有「发送后可见 + 大小」。
  - 先说清这不是渲染问题：宿主 `session.readAttachment` 只放行**已被本会话事件引用**的
    附件（`referencedImage` → `imageInEvent` 只扫 `user/message`、`tool/result` 等第一方
    事件类型，未知事件一律不透明），而 `/later` 的附件按设计只进 sidecar、不进日志
    （`schedule/change` 被 dsh-schedule 严格解码，塞字段会读坏整份历史）。所以代发前
    那条通道**必然**被拒 —— #73 的 chip 说的是实话，只是不好看。
  - 于是换通道：走宿主已有的本地文件路由 `GET /api/file`（markdown 本地图片用的就是它）。
    内核用 `ctx.attachments.imageHostPath(ref)` 从引用**现算**绝对路径，经 wire 新可选字段
    `host_path` 带出；客户端用宿主自己的 `fileMediaUrl` 换算成 URL（web 与桌面
    `dsh-app://` 两种基址由它判别）。**零新路由、零自建鉴权、零上游改动。**
  - 取图顺序：`host_path` → 宿主 `peekImageUrl` → `imageUrl` → 降级 chip。非文件后端
    （`imageHostPath` 返回 `undefined`）不带该键，行为与改动前逐字一致。
  - 三条安全约束：路径**不落 sidecar**（改写 sidecar 造不出假路径）；`imageHostPath` 只认
    sha256 形态的 `attachmentId`，非法即抛，故无路径穿越面；解析抛错/空值一律收敛成
    「整个键不出现」，一张缩略图的问题不会升级成整份投影拒读。`attachments` **不进**
    模块级 `inject`（否则重演 #34：服务不来 → 插件永久 pending → `/later` 集体消失）。
  - 新增 `tests/attachment-host-path.test.mjs`（9 条：默认态不变、image 带/file 永不带、
    入参是引用本身、抛错只降级单块、四种非法返回值、活动项与暂停项同规则、wire schema
    不炸、inject 护栏）；`dock-attachments` 两处源码锁随探针变更同步更新，并补一条
    「host_path 优先且不发无谓请求」的顺序锁。
- **fix** dock 行的附件带从「正文下方独占一带」提到**行首、正文左侧同一排**，与原生队列同形。
  - 上一条让缩略图真的显示出来之后，用户拿两行对比仍说「不一样」：原生队列行是
    `[附件] [正文]`（实测行高 **36px**），我们是「正文 / 附件 / 进度条」三带（**68px**）。
  - 这是**推翻 `docs/notes/dock-alignment.md` I8 的旧决策**（旧理由：不与正文抢横向）。
    新结论：**位置才是观感主因，横向策略才是该自己定的部分** —— 位置照抄宿主；横向仍
    **不抄**它的 `max-width:55% + overflow:hidden`（那是静默裁切），改
    `flex:0 1 auto + overflow-x:auto`：挤不下时能滚着看完，而不是永远看不见第 N 张。
  - 真机实测（同一浏览器、DPR=1）：改后行高 **38px**、缩略图 `dx=12 dy=6 26×26`，与原生
    `26×26` 同排同尺寸；多出的 2px 是我们的进度条带，属插件自有特性。
  - 顺带否掉两条我自己怀疑过的假因，免得后人重查：① `box-sizing: content-box` 让我们
    大一圈 —— 实测宿主也是 26×26（`.5px` 描边在 DPR=1 下两边都被抬成 1px）；
    ② `/api/file` 对无扩展名的耐久对象回 `application/octet-stream` + `nosniff`，会让
    `<img>` 拒绝渲染 —— 实测照常渲染（`naturalWidth` 就是原图宽度）。
  - 测试：`dock-attachments` 的「三带顺序」锁与 `attachment-lifecycle` 的「高度守护」顺序锁
    一并改成新结构；并**新加**一条锁 —— 附件带移到行首后**才开始**与正文抢横向，所以必须
    可收缩（`flex: 0 1 auto` + `min-width: 0`）且超宽可滚。
- **docs** README 中英各补一节「带图片 / 文件」。1.3.0 的 changelog 写着「README 补上附件
  说明」，实际 `README.md` 里「附件」出现 **0 次**（`README.en.md` 只在多次写法那句顺带提了
  一句）—— 用户翻手册根本不知道 `/later` 能带图，更不知道只有 `/later` 能带。

## 1.5.0 — 2026-10-20

- **fix** 待发提醒的附件不再显示「图片不可用」（#73）。宿主的 `readAttachment` 只允许读
  **已被本会话事件引用**的附件，而代发前的附件尚未进日志 —— 发送前读不到是**预期状态**
  （到点后图片随消息正常送达，已在真机验证），此前却被渲染成了故障措辞，看起来像附件丢了。
  - dock 现在区分两种性质：`session/attachment-invalid` → 「发送后可见 + 大小」；其它错误才说
    「图片不可用」（分类器在 `src/attachment-failure.ts`，不把宿主真异常伪装成"待发送"）。
  - 缩略图优先读宿主 `peekImageUrl` 缓存：命中即显示、不发请求，也就绕开那条拒绝。
- **fix** 插件重载/热更新后既有会话不再丢调度器（`no_runtime`，#71）。此前 runtime 只在
  `agent/created` 挂载，而 cordis 重载、以及 `apply()` 之后才恢复的会话都**不会重发该事件**；
  创建路径又用可选链把"缺失"静默吞掉 → 表现是「提醒能建、dock 能显示、到点不响，
  点『Send now』报 no_runtime」，而且**安静得没人发现**。
  - 现在 `apply()` 末尾对既有 root agent **水合**，创建/插话路径按需**自愈**挂载；挂载规则收敛进
    `src/runtime-registry.ts`（幂等 / 只认 root / teardown 守卫 / 失败不污染）。
  - 新增 8 条行为级测试；变异验证（取消自愈）→ 4 条红，证明护栏抓得住回退。

- **fix** 移除会话事件的「读兼容注册」，旧日志改由一次性迁移处理（#58）。
  - 删掉启动时把 `session-scheduler/user-schedule` 加进宿主 `KNOWN_SESSION_EVENT_TYPES` 的做法。
    上游明确否决了事件名注册这条路（`known-event-types` 注释：那会让读取变成
    composition-dependent），它认可的兼容机制是 envelope 上的 `ignorable: true`；而且那个注册
    只在「插件与宿主解析到同一份 `dsh-session` 实例」时有效，`link:` 开发态下已知失效。
  - **实际上没有需要救的数据**：该事件自 2026-09-10（sidecar 化）起不再写入，最早 release
    `v1.0.0` 是 09-12 —— 没有任何已发布版本写过它；按 zstd 解压 + JSON `type` 精确匹配扫全库，
    1666 份会话日志里 **0 份**包含。
  - 如果你确实留着 pre-1.4 的日志（脚本在仓库里，不随 npm 包发布）：在仓库 checkout 里跑
    `node scripts/migrate-owned-events.mjs` 只报告（默认 dry-run），
    加 `--apply` 才写，且先备份到 `backups/migrate-owned-events-<时间戳>/`。它只给这些记录补
    `ignorable: true`，不动 `seq`、不动 `type`，可重复执行。
  - 迁移不承诺的事：它让**会话历史**重新可读，但**不保证**这些老日志里的提醒状态被插件恢复
    —— 1.4.0 起 sidecar 才是权威。
- **fix** 新增**内核模块同源护栏**（#57）：启动时比较插件侧与宿主侧解析到的 `@deepseek-ai/dsh-*`
  是否同一份真实模块，给出 `same` / `different` / `unknown` 三态。
  - 起因是 `link:` 开发态下进程内有两份内核实例（插件侧 0.2.0、宿主 npx 那份 0.2.1），读兼容用的
    `KNOWN_SESSION_EVENT_TYPES.add()` 加进了插件自己那份 Set，宿主读路径毫无变化 —— **静默失效**。
  - `different` 时每进程告警一次（cordis 重载不刷屏），列出两侧文件与版本；`unknown` 默认静默。
    `DSH_LATER_KERNEL_GUARD=off` 关闭、`=verbose` 打印 `same`/`unknown` 结论，
    `DSH_LATER_HOST_ENTRY` 可指认宿主入口。
  - **探测失败一律报 `unknown`，不伪装成同源** —— 这条 issue 的病根就是"看起来生效了"。
  - 只做观测：双实例下读兼容注册到底是放弃 / 保留+迁移 / 折中仍待 #58 拍板，选放弃或折中时仍需删注册。
- **fix** `npm run build` 不再**静默降级** esbuild（#56）。host tsc 失败现在默认非零退出、`lib/` 原样保留。
  - 旧行为：只打一句"依赖类型差异"告警，然后照常兜底并打 ✅。代价是产物形态从逐文件 tsc 产物
    （`lib/index.js` ≈24.6KB）变成单文件 bundle（≈128KB，兄弟模块被内联、状态单例被复制），
    一次带出 **34 条假测试失败**，把真正的类型错误埋掉。
  - 确需兜底请显式开闸：`node build.mjs --allow-fallback` 或 `DSH_LATER_BUILD_FALLBACK=1 npm run build`；
    优先级 `--no-fallback` > `--allow-fallback` > 环境变量 > 默认关（与重链策略同构）。
  - 开闸时打醒目横幅并明确"产物形态与逐文件 tsc 不同，测试结果不可用于判定回归"，收尾不再冒充 tsc 产物；
    新增判据（体积 / 保留相对导入 / 无内联分节注释）让兜底产物直接判红。
  - client 侧 tsc 仍是 warn & continue：client 产物恒为 esbuild bundle，没有这种形态漂移。
- **fix** 错误码跟上内核 `0.2.1`：`ScheduleInputError` 新增的 `subagent_session` 现在会**原样透出**，
  不再被折叠成"内部错误"（#54）。
  - 该码来自上游对"委派深度 > 0 的子 agent 会话"的拒绝。本插件**不在工具层重复这条守卫**：用户工具只在
    `ctx.agents.roots()` 命中时注册，子 agent 必带 `parentAgent` 且会话头 stamp `origin:'subagent'`，
    官方路径构造不出这种 agent（等价性写进了代码注释）。
  - 新增**超集护栏**测试：从实际安装的 `dsh-schedule` 类型声明里解析上游 code 联合，断言本插件类型是超集
    —— 上游下次再加码即红，不手抄码表。
- **feat** 支持内核 `0.2.1-rc.2`：插件在该内核上不再因代次未枚举被判不兼容/跳过（#55）。
  - `KERNEL_GENERATIONS` 追加 `0.2.1-rc.2` → `node scripts/sync-peer-matrix.mjs` 重生成 peer 枚举 →
    9 个内核 devDependency 钉到 `0.2.1-rc.2`，`pnpm-lock.yaml` 同步（CI 是 `pnpm install --frozen-lockfile`）。
  - 核对结论：相对 `0.2.0-rc.2`，Session 形状未变、`schedule-compat` 的 `isV17` 探测仍命中，
    **唯一差异是上面那个错误码**，业务路径没有新增版本分支。
  - 已支持代次：`0.1.1-rc.2` / `0.1.2-rc.1` / `0.1.5-rc.1` / `0.1.7-rc.2` / `0.2.0-rc.2` / `0.2.1-rc.2`，旧内核行为不变。
  - 未覆盖：没有在真实宿主里加载 0.2.1（只做了依赖面、类型面与全量单测），已记在 `docs/verification.md`。
- **chore** 补上宿主版本约束 `engines.dsh`：`>=0.1.1-rc.2 <0.2.0-0 || >=0.2.0-rc.2 <0.3.0-0`。
  此前插件包没有这个字段，宿主只能退到 8 条 `@deepseek-ai/dsh-*` peerDependencies 上逐条比对；
  而宿主源码里 `engines.dsh` 一旦存在就**独占**判定权（`unmetRequirements`：own `engines.dsh`
  决定，peer 全部忽略）。所以这是把 8 条**收敛成 1 条**，不是加严门槛 —— peer 的并集展开正好
  是这两段（`0.2.0-rc.0`/`rc.1` 两边都拒），144 个版本抽样比对零分歧。
  - 判据落在宿主侧而非文档侧：不满足时 `dsh plugin add` **直接拒装**（exit 1，回滚 profile
    manifest 与 lockfile），放行必须用 `dsh plugin allow-version` 给出**精确版本**豁免；插件市场
    读同一个函数，会把不兼容与 requirements 显示出来。写进包元数据，用户遇到的是"为什么装不上"，
    而不是莫名其妙装不上。
  - 区间与 `dsh-suggest-ghost`、`dsh-wakatime-plugin` 一致，避免同一套插件对宿主版本各说各话。
- **test** 把 #42 的管子接缝判据从**散文变成可执行**（issue #42 §2/§3/§4）。此前它的交付是
  4 张一次性 PNG —— 只能回答"10 月 19 号人眼看着没问题"，回答不了"下次宿主升级后接缝还在不在"。
  - 新增 `scripts/seam-check/png.mjs`：极简 8-bit 非隔行 PNG 解码（zlib 内置 + unfilter 40 行）。
    手写而不引 sharp/pngjs，是因为 CI 是 `node:22` 容器（无 PIL、无浏览器），而插件包运行时
    依赖为零（#19 特意维持）。不支持的特性一律抛错，**不静默给错像素** —— 判据建立在错数据上
    比没有判据更糟。解码结果与 PIL 独立算出的参照值逐字节核对。
  - 新增 `scripts/seam-check/criteria.mjs`：判据 1（接缝带内不得有横贯宽度的线）、判据 2
    （侧线连续无漂移）、判据 3（圆角唯一）、判据 4（solo 逐像素相同）。
    判据写成**相对中位亮度的偏离、方向无关**，而非"找 `border-l1` 那个色值"：截图里拿不到 CSS
    变量，而浅色主题下描边可能**比背景更暗**，写"更亮"会在浅色主题漏判（有专门合成用例钉住）。
  - 新增 `tests/seam-pixel-criteria.test.mjs`（9 条）：用仓库里**已采集的真实帧**验证区分力 ——
    `demo-scheme0-seam`（被否决方案）判 FAIL、最差跨度 **95.4%**；`demo-schemeB2-seam`（采纳）
    判 PASS、跨度 **0.9%**；真机 `tube-live-seam-4x` 判 PASS、跨度 2.1%。
  - **两个靠变异测试才暴露的问题**（都记进代码注释，免得重犯）：
    1. **一条测试原本是摆设**。"密集但零散的亮像素不得误判为线"最初只画了稀疏点（总偏离
       ~17%），于是把判据从"最长连续段"改成"偏离像素总数"后它**照样通过** —— 等于没测。
       改成"19 列亮 + 1 列暗"的周期（总偏离 95%、最长段 4.75%）才让两个量真正分道扬镳，
       变异随即被抓住。
    2. **一种会必然误报的定位方法**。用"扫描找最偏离的那一行"当 `seamY` 是循环论证：任何含
       文字或进度条的裁图都必然有一行高偏离。实测真机帧用这种猜法会把**进度条**（亮度 118、
       跨度 37%）当成缝线而误报 FAIL；给它几何算出的真实接缝行 31，跨度只有 2.1%，正确判
       PASS。所以 `seamY` 必须由几何提供，`detectSeamLine` 缺参数直接抛错，不兜默认值。
       （我自己最初也是靠肉眼看图以为"有缝"，被数据纠正。）
  - 新增 `scripts/seam-check/capture.mjs`：实机采集 + §3 要求的"与 demo 同一把尺"——
    `measureTube()` 逐条对应 `docs/dock-stacking-demo.html` 的 `measure()`（`overlap =
    hostPanel.bottom - ssBody.top`、`seam = composer.top - ssBody.bottom`、两面板圆角、
    `marginBottom`）。换一把尺，demo 里做过的对照就全废了。
    另加**安全闸**：拒绝连默认端口 3080、且必须显式 `--allow-state-write` —— 因为这个脚本
    要建真实待发提醒（`delivery: user`，到点以用户身份发言并起 agent 回合），本仓库开发期间
    已因此出过一次事故。四种调用路径实测均按预期拦截。
  - §4 补实一处**悬空声明**：`docs/design-decisions.md` 写着"宿主 rc 升级 checklist 因此追加
    一项"，但 runbook 与 verification.md 里根本查不到 `data-queue-dock` —— 声明没有落点等于没写。
    现在 `docs/notes/dock-alignment.md` §8 第 10 项给出两条**实际跑通**的 grep 检查与判据
    （A：hook 是否还在；B：`_panel` 是否仍是顶圆角底直角的 attach 式），并说明失配的后果是
    **静默退化**（不报错、不变红，只有肉眼可见），哈希前缀用后缀匹配别锁整串。
  - **仍未覆盖**：判据 2（侧线连续）与判据 4（solo 逐像素基线）需要整根管子范围与一份修复前
    基线裁图，接缝带裁图不够长；且浅色主题、展开/收起、DPR=2 那几格矩阵需要实机环境采集。
    脚本与安全闸已就位，缺的是"在隔离实例上跑一遍"这一步运维动作，不再是能力缺失。

- **fix** 重建 `lib/client.js`，让 issue #7（继续图标配色与其它操作图标统一）**真正生效**。
  - `7f6b5a5`（经 PR #8 并入 main）改了 `src/client/components/ScheduleDock.tsx` 与
    `src/client/styles.ts`，但**没有重建 `lib/client.js`**。本仓库把 `lib/` 作为跟踪的
    构建产物发布，所以 1.4.0 里跑的仍是旧 bundle：`ss-paused-active` 类与它的
    `--dsw-alias-state-success-primary` 绿色规则各残留一处，用户看到的「继续」图标
    依旧是绿色，而源码已要求它与其他操作图标同色。
  - 复现方式（可长期用作守卫）：干净检出 `main` → `node build.mjs` → 与提交的
    `lib/client.js` 比对，`ss-paused-active` 提交版 2 处 / 重建版 0 处。
  - 本 PR 只含重建产物，diff 严格限于那两行；不改任何 `src/`。
  - **流程教训**：改 `src/` 必须同 PR 重建 `lib/`。#47 之后 `npm run build` 不再自动
    外溢到 profile，但「提交里带不带产物」这件事反而更需要人自觉——建议后续加一条
    CI 守卫（干净检出后 build，`git diff --exit-code lib/` 非零即失败）。

- **fix** 提醒 dock 与宿主 QueueDock 同屏时接缝双缘重影（issue #41）：队列条底边是"直角 + 开口"
  的消缝设计，提醒面板的顶圆角 + 顶描边压进它被盖住的 3px，两种收口相撞。修法（B2，宿主零改动）：
  提醒条紧邻队列条时顶边直角化、去顶描边，两段连成一根无缝管子；-9px 重叠是消缝手法、刻意保留，
  没有队列条时规则不命中、单条 dock 观感零变化。详见 design-decisions §8.6。

## 1.4.0 — 2026-10-17

- **fix** `npm run build` 不再静默部署到 `~/.dsh/profiles`（issue #46）。构建与部署拆开：
  `npm run build` 只写本地 `lib/`，要同步给运行中的 DSH 需显式 `npm run deploy`
  （或 `node build.mjs --deploy` / `DSH_LATER_RELINK=1`）。
  - 原先重链是 build 的**默认副作用**，两层代价：① 未合并、未评审的分支只要 build
    一次就进到运行中的 host；② 多个 worktree 经 profile **共享 inode**，彼此静默覆盖。
    后者已实际发生过：主 worktree 的一次 build 把未合并的修复写进了另一个会话的工作树
    （`wt-issue-36/lib/user-tools.js` 与主树同 inode、内容含 4 处 resolver 而它自己
    HEAD 只有 3 处，而那个会话自身一行未改）。
  - **`npm run watch` 是最严重的形态**：它每次文件变动都 `execSync('npm run build')`
    （`watch.mjs:45`），等于**持续自动部署**。现在 watch 复用同一策略，默认不再外溢；
    要保留旧行为用 `DSH_LATER_RELINK=1 npm run watch`（子进程继承环境变量）。
  - 跳过部署时**必须打印提示**并给出三条显式路径 —— 否则「build 完 GUI 没变化」会被
    当成构建失效去排查，而 #11 当初引入重链正是为了治这个。行为变了，噪音也得跟着变。
  - 决策抽成纯函数 `scripts/relink-policy.mjs`：`build.mjs` 是带副作用的顶层脚本
    （tsc/esbuild/linkSync），测试导入它会**真的改写 profiles**，所以「要不要重链」
    必须能在不执行构建的前提下被钉死。优先级 `--no-deploy` > `--deploy` > 环境变量 >
    **默认关**。
  - 测试：新增 9 条（`tests/build-no-silent-deploy.test.mjs`）—— 策略穷举（默认关、
    显式开、`--no-deploy` 最高优先、跳过提示含三条路径）、接线守卫（build 必经策略、
    watch 不得自建重链、package.json 有 deploy）、以及一条**端到端**：造假 `HOME`
    放哨兵产物，默认构建后哨兵必须原样在、`--deploy` 后才被替换。
    端到端做过**变异验证**：把把关改成恒不成立 → 结构守卫与端到端双双变红。
    （第一次变异写错了 —— `if (!gate) {提示} else if (true) {重链}` 里 else 根本不会
    执行，测试全绿是假阴性；这也说明「测试通过」本身不构成证据。）

- **fix** dock 行内编辑改文案静默失败（issue #44）：在待发列表里改一条提醒的文案并保存，
  宿主返回 `schedule_not_found`，用户以为已经改好了。
  - 根因是**一处漏改**：投影有意把 uid 当作 `id` 暴露给客户端
    （`src/projection.ts:179` `id: uid ?? record.id`），所以 dock 传 uid 是正确的，
    host 侧要用 `resolveActiveScheduleId()` 换算。`userScheduleDelete` 与
    `userSchedulePause` 都调了它，**唯独 `userScheduleEditPrompt` 没有** ——
    同一个 uid 删除能成功、改文案却失败，这个不对称本身就是最强证据。
  - 为什么 337 个测试全绿而 bug 长存：既有编辑用例传的是 `created.id`（真 schedule
    id）和字面量 `'schedule-past'`，**从没传过 uid**。补的正是这条从未走过的路径。
  - 修复有个坑必须避开：`getPaused(sessionId, uid)` 这张表**以 uid 为键**，所以只有
    「活动项查找」能用换算后的 id，暂停项查找**必须继续用原始 `id`**，否则把一个 bug
    换成另一个（暂停项反而改不了文案）。代码里就地写了警示注释，并有专门断言钉住。
  - 顺带改进报错：`未找到定时任务 ${scheduleId}` 改为回显**调用方传入的 id**。本次
    问题难查正是因为报错里的 id 与用户/dock 手里那个对不上号；传真 schedule id 时
    两者相同，无歧义。
  - 测试：新增 5 条（`tests/edit-uid-resolution.test.mjs`）—— uid 编辑成功、真
    schedule id 不回归、暂停项按 uid 仍可编辑、报错回显原始 id、以及一条**结构守卫**
    （编辑必须调 resolver；paused 查找必须用原始 id；删除/暂停/编辑三个操作现在都要
    经过 resolver，将来再漏一处会直接被拦）。**变异验证过**：把 resolver 退回原状 →
    行为测试与结构守卫双双变红。另验证 uid 跨编辑保留（否则 dock 行认不回该任务）。

- **feat** 折叠分组徽标上的「定时任务」改由本插件自己注册 facet（issue #36）。
  - 迁移前那一格由 dsh-group-status 的过渡适配器**代管**：它 `require('dsh-later/client')` 读我们的
    摘要 store，再按具名字段与色档反推画图。语义一直归本插件，实现却写在对方仓库里——任一方改
    口径，另一方既不报错也不报警，只静默显示成旧读数。现在按 group-status 的 facet 协议 v1 由本
    插件登记**同名**的 `dsh-later.schedule`：同 id 冲突由来源决胜（provider 恒胜 legacy），与两家
    apply 的先后无关，所以一注册适配器就自动让位，不需要协调发布顺序。
  - **基线逐字不变**：`count` 仍是「组内**有任务的会话数**」（不是任务数）、色档紫 / 橙 / 红、
    只有 urgent 与 overdue 才脉冲、文案 `N 定时任务` / `N Scheduled`、图标官方描边时钟 14px。
    `tests/group-status-facet.test.mjs` 把那份适配器算法**照抄成 oracle** 与实现对拍（zh / en 双语、
    跨层 merge、图标元素树比组件身份）；对方删掉 `legacy/` 之后，这份 oracle 仍留在本仓当回归线——
    以后想改显示口径必须先过它，改动不再能静默生效。
  - 分层：新增 `src/schedule-facet.ts`（零 React、零 DOM，fold / merge / label / 取色都在里面，
    `node --test` 直接跑）与 `src/client/group-status-facet.ts`（只做两件事：`require` 容错、画图标）。
    取色函数对**未知色档回落 info**——协议明文「新增 tone 取值不升版本」，直接下标取值会拿到
    `undefined`，于是徽标跟着主题变色且不报错，正是本 issue 要消灭的那类静默漂移。
  - 容错三态：未安装 / 未启用（`require` 抛）与「对端是旧版、还没有登记面」都**静默跳过**——这两
    种是正常部署形态，每次启动刷一条没人能处理的警告只会淹掉真问题；对端有登记面但协议版本对不上
    则留**一条 `console.warn`**，因为「我注册了为什么没显示」必须可诊断。三条路径都不影响本插件
    其余功能。
  - dsh-group-status **不进** `dsh.client.external`，也**不进** client 的模块级 `inject`：顶层 inject 是
    fiber 激活门控（issue #34 那次 P0 就是它踩的坑），列上这个可选搭档等于把整个定时功能押出去。
    这条不变式由单测锁住。
  - 顺带把 `STATE_RANK` 从 `schedule-summary.ts` 导出复用：分组聚合与 facet 的跨层合并认同一套
    「谁更紧急」，两处各写一遍就是徽标与行内读数漂移的起点。
  - 验证：两个 tsconfig 全过；`npm test` 337 通过（本 issue 新增 28 条）。本机 DSH（装了
    dsh-group-status 0.2.2）加载新产物后无新增 console 报错；折叠徽标本身需要「折叠分组内有会话
    挂着提醒」这个真实条件，本次**未**在线上目视比对，显示层的一致性由上述基线对拍承担。

- **fix** P0：插件 host 入口永久 pending，导致 `/later`、`/schedule`、`/user-schedule-*` 集体消失。
  - 根因：`src/index.ts` 的模块级 `inject` 里列了 `'locale'`。cordis 把顶层 `inject` 当
    **激活门控**——服务不来，整个入口就不启动，`ctx.commands.register` 一次都没执行。
    而 `locale` 是 client 侧服务（`@deepseek-ai/dsh-client-locale`），host 平面上永远不
    存在，于是这个门控永远不开。宿主日志形态：
    `later (dsh-later): pending (waiting for service: locale)`。
  - 引入方是 b7fc4b7（host 侧文案 i18n）。讽刺的是那三处消费点本来就写成
    `ctx.get('locale')?.` 可选链——作者预留了「拿不到就走默认语言」的容错，但入口从没
    运行过，容错永远执行不到。
  - 修法：从 host 顶层 `inject` 摘掉 `locale`。拿不到语言只是走默认值，而不是整个插件
    不加载。
  - 新增 `tests/host-entry-activation.test.mjs` 锁三条不变式，并做过变异验证（把
    `locale` 加回去，测试立刻变红）：host 顶层 inject 不得含 client 平面服务；locale
    消费点必须保持可选链；client 入口**可以**列 `locale`（那里它真实存在）——两代平面
    有意不对称，防止有人「统一两边」把它加回 host。
  - 顺带确认该列的服务仍在（`agents`/`sessions`/`tools`/`commands`/`settings`），避免
    「为修 bug 把依赖删光」让插件静默退化。

- **fix** 设置页补上「允许长文本提醒」与「提示字符上限」两行——此前 README 的指引不可达。
  - 根因：这两个字段一直**只有 host 侧管线**（`Config` 里有、`resolvePromptLimits` 会读、
    客户端 hook 也消费），但设置卡从未渲染过对应行。于是 README「在 DSH 设置 → 插件 →
    Session Scheduler 开启 `allowLongPrompts`」指向一个 UI 上不存在的开关，用户只能手改
    配置文件。属于「spec 有、实现无」：`docs/ui/01-component-specs.md` §6.2/§6.3 与
    `08-microcopy.md` §6.1/§6.2 早就把它们当卡片字段写。
  - 按 §6.3 实现联动：开关关闭时 `maxPromptChars` 输入框**禁用并灰显**，就地常驻说明
    「开启「允许长文本提醒」后可调」，并以 `aria-describedby` 关联给读屏。不用 tooltip——
    disabled 控件上的 `title` 在多数浏览器里不触发，等于没有提示。切换开关**不自动改动**
    已填数值。
  - 非法值（非数字 / <1 / 小数）即时校验并阻断保存，与 `maxSchedules` 同口径。
  - **顺带修掉一个会让新字段一上线就错的渲染缺陷**：布尔渲染原先写死「缺省即 `true`」
    （`v === false ? 'false' : 'true'`）。这对 `showButton`/`confirmDelivery`/`advancedSyntax`
    碰巧正确——它们恰好都默认开；而 `allowLongPrompts` 默认**关**，沿用会让开关显示「开」
    而宿主按「关」处理，用户看到上限已启用却仍被 1000 字符拒绝。改为按字段声明的
    `defaultValue` 判定（`displayValue` / `baselineValue` 两处）。
  - 锁住字段的非法草稿两个方向都拦：既**不**锁死保存按钮（否则用户关掉开关后发现整张卡
    保存不了，会误以为关不掉开关），也**不**写进配置（否则脏值落库）。
  - 测试：`upstream-compat` 那条「Config 每个可编辑字段都要有设置卡入口」的守卫，此前靠
    `KNOWN_UNRENDERED` 点名豁免这两个字段；补齐后**清空豁免名单**。守卫的反向断言在本次
    改动中如期报错、逼着删豁免，机制本身保留。另新增 11 条源码级契约测试
    （`tests/long-prompt-settings.test.mjs`），覆盖三处字段齐全、默认值与 host 同源、
    联动禁用、草稿双向拦截、双语文案，以及一条 TDZ 守卫（gate 常量必须声明在 `handleSave`
    /`invalidField` 之前，否则整张设置卡渲染时直接 ReferenceError 白屏——本次改动过程中
    就差点以这种写法引入，靠这条断言钉死）。
  - 文案纠错：README、两份设计文档与 `src/index.ts` 注释都把 1000 字符这个**上限**写成
    「下限」（英文原文一直是 "cap"），改为「上限」。`src/user-tools.ts` 里「注入防护的
    保守下限」语义正确，未动。
  - 实机核对（`127.0.0.1:3080`）：两行渲染在位；默认态开关关、输入框禁用、常驻提示可见；
    打开开关即时解禁且提示消失；填 `abc` 后输入框标红并提示「请输入有效的数字。」、保存
    按钮禁用；再关掉开关，保存按钮恢复可用（非法草稿被拦下、未写库）。

## 1.3.0 — 2026-10-10

- **feat** `/later` 附件支持：带图提交不再被拦截，附件写进 sidecar，到点按记录顺序拼在文本块之后代发。
- **feat** 多次写法（Beta，默认开启）：`+1h*3`（等间隔×N）、`+1h+1h+0.5h`（相对链式）、`15:32+16:32`（绝对锚点）展开成 N 条独立 one-shot 任务。上限 10 条、最小间隔 60 秒。
- **feat** 残片守卫：`+1h*3 x` 不再静默误解析成单条，一律显式报错。
- **fix** 时区墙钟修复：UTC 负偏移时区（如 `America/Los_Angeles`）整体错一天的问题。
- **refactor** UI 图标全部改用官方图标集 `@deepseek-ai/dsh-client-ui-primitives`（issue #19）：删掉 8 处手写内联 SVG 与 3 处文本符号，统一换 `<IconXxxRegular />`。dock 操作按钮改为 portal 化的 `DockTip` tooltip。
- **fix** 定时配置面板抬升面对齐官方风格（issue #24）：背景/描边/阴影/圆角/层级对齐官方 PickerPopover，面板 portal 到 document.body，定位改用官方 `useAnchoredPosition`。
- **docs** README 与微文案补上多次写法、附件与设置项说明。

## 1.2.0 — 2026-10-09

- **feat** 暴露跨插件「定时任务摘要」公共 API（issue #17）。
  - 新增 `src/schedule-summary.ts`（纯函数，宿主/浏览器/`node --test` 共用）：
    `buildScheduleSummary` 把 `sessions.list` 折叠成
    `Map<SessionId, { count, pausedCount, nextAt, state }>`；`summarizeScheduleGroup`
    按分组聚合（会话数/任务数/最早触发/最高优先级，`overdue > urgent > scheduled`）。
  - 新增 `src/schedule-summary-store.ts`：可订阅 store（`getSnapshot` / `subscribe` /
    `reload` / `dispose`）+ 全局登记表，**唯一数据权威**——内部负责 `sessions.list`
    订阅、30s 状态 tick 与 60s `session.list` 读 RPC（仅页面可见时）。
  - 新增 `src/client/useScheduleSummary.ts`：React 订阅 hook（`useSyncExternalStore`，
    store 迟到时自动重渲染）。
  - `lib/client.js` 导出 `getScheduleSummaryStore` / `subscribeScheduleSummaryStore` /
    `useScheduleSummary` / `buildScheduleSummary` / `schedulesOfProjection` /
    `summarizeScheduleGroup` / `createScheduleSummaryStore` 及类型；消费方（如
    dsh-group-status）声明 `dsh.client.external: ["dsh-later"]` 后
    `require('dsh-later/client')` 即可使用。契约见
    [API 参考 §7](./docs/technical/03-api-reference.md)。
  - **refactor** 侧栏 badge 不再自己读 `sessions.list` / 周期 `refresh()`，改为消费同一个
    store：外部插件读到的摘要与本插件行内 badge 必然同源，且 `session.list` 读 RPC
    不再被拉两次。
  - 新增 15 个单测：纯逻辑（数量/状态分档/暂停语义/分组聚合/判等）、store
    （列表变化、状态 tick、refresh 闸门、dispose、登记表）与构建产物契约
    （`lib/client.js` 导出面 + apply 登记/注销 store）。

- **feat** 侧栏 badge 进度环（方案 A：track + prog 双环）。
  - 新版时钟 glyph 从单环改为双环：`ss-clock-track` 恒定底环（总窗口参照），
    `ss-clock-prog` 进度弧从 12 点顺时针填充（`stroke-dashoffset` 驱动）。
  - 新增 `progressFrom` 字段（`PresenceSummary`）：窗口起点时刻（epoch ms），
    只跟随 `nextAt` 那条任务。
  - 新增 `windowStartOf` 推导逻辑，按优先级取窗口跨度：
    1. `window_seconds`（宿主/投影显式给）→ 最权威
    2. `after_seconds` / `every_seconds`（按 `kind` 推）
    3. `created_at`（`at` 类型回退）
    推不出则 `progressFrom` 缺省，视觉退回恒定整环（旧形状即退化态）。
  - `progressOf(entry, now)` 返回 0–1 比例；超时停满环（不绕出去）。
  - urgent 只脉冲底环（进度弧跟着闪会让比例不可读）。
  - 减少动效模式：进度弧位移过渡一并停。
  - 新增 11 个单测：after/every/at 窗口推导、window_seconds 优先、退化/非法值、
    多任务窗口跟随 nextAt、暂停项排除、camelCase 兼容、无窗口时形状不变。
  - `sameScheduleSummary` 补 `progressFrom` 比对（暂停→恢复窗口换了但 nextAt 未变时
    仍需通知订阅者刷新进度环）。

## 1.1.0 — 2026-10-09

- **feat** 设置页 UI 对齐官方 `SettingsForm`：从折叠卡片改为裸表单，字段直接平铺。
  - 移除 `ss-card` 容器、折叠头部、chevron、未保存徽章（`ss-card-pending`）。
  - 布尔字段改用官方 toggle switch（`role="switch"`），不再用 select + 开/关文案。
  - CSS 类名对齐官方（`ss-settings-form`、`ss-toggle-row`、`ss-toggle-switch`）。
  - 清理死代码：移除 `onKey`/`offKey` 字段声明及 `optionOn`/`optionOff`/`optionEnabled`/`optionDisabled` 字典键。

- **feat** 新增 `schedule-compat` 兼容层：统一处理不同 DSH 内核代次的 schedule 编解码差异。
  - 新增 `src/schedule-compat.ts`（226 行）及其编译产物 `lib/schedule-compat.js`。
  - 上游跨代兼容逻辑收敛到单点维护，新 rc 落地只需改矩阵 + 重跑 sync 脚本。

- **feat** 插件列表显示专属图标：新增包根 `icon.svg`，并在 `package.json` 声明
  顶层 `icon` 字段。
  - 图形沿用侧栏「定时状态」badge 的几何（圆环 + 上/右指针），配色改为
    官方插件图标的蓝色渐变区间（`#7AC2FF → #4A65E8`），使其与官方图标同属一个家族。
  - 配色决策依据：实测 4 个带图标的官方包，**全部硬编码十六进制，无一使用
    CSS 变量或 `currentColor`**（插件图标经 `dsh-app-boot` 的 `iconOf()` 读成
    base64 data URL 以 `<img>` 渲染，因此**不执行 CSS 动画、不继承页面颜色**）。
    统一感来自「取色区间 + 画法」而非令牌系统，故采用同区间色号。
  - 侧栏 badge 保留品牌紫 `#8b5cf6`：那是插件自身语境下的**状态色**
    （紫 / warn / error 三态区分），与插件列表的外部语境不冲突。
  - `icon.svg` 已加入 `files`，避免 `npm publish` 漏发导致图标丢失。

- **fix** 支持 DSH `0.2.0`（此前在 0.2.0 上**完全失效**）。
  - 现象：升级到 DSH `0.2.0-rc.2` 后插件整体不加载 —— 无按钮、无命令、无工具。
    宿主日志：`skipping profile bundle "dsh-later": Plugin dsh-later@1.0.0 is
    incompatible with dsh 0.2.0-rc.2 …`。
  - 根因：**不是代码失效，是 peer 声明缺口**。内核自 0.2.0 起把 peer 兼容校验
    **从警告升级为硬门槛**（`dsh-app-boot` 的 `evaluatePluginCompatibility`）：
    peer 范围不满足即**整插件跳过**。而 peer 枚举止于 `^0.1.7-rc.2`，
    8 个 kernel-scoped 包对 `0.2.0-rc.2` 全部不满足（预发布版必须显式枚举）。
  - 核对结论：**API 面全部保持，无需改动任何业务代码**。Session 形状未变；
    `dsh-schedule` 导出面完整（`renderRecurringReminderBatchFraming` 仍在，
    0.1.7 的桥接照旧命中）；`dsh-llm` 的 `createUserMessage` /
    `boundContextSummary` 在，`schedule` message source 仍有效；
    `dsh-agent` 的 `followup` / `steer` 语义未变；`defineTool` 在。
  - 实证：devDependencies 固定到 `0.2.0-rc.2` 后，host + client `tsc --noEmit`
    **双端 0 错误**，`npm run build` 走 tsc 原生路径（无 esbuild 降级），测试全绿。
  - 处置：`KERNEL_GENERATIONS` 追加 `0.2.0-rc.2` → 重跑 `sync-peer-matrix.mjs`
    重写 8 个 peer 范围 → dev 推进到 `0.2.0-rc.2`。历史代次仍全部支持，
    未核对的 `0.3.0-rc.1` 仍被正确拒绝。
- **fix** 多条合并提醒的 framing 措辞对齐上游（`0.2.0` 的第二处差异）。
  - `dsh-schedule` 在 0.2.0 把 one-shot 与 recurring 的防护句统一收敛为
    `This is a scheduled message from the user`（旧句为
    `Present reminder_prompt_json … not new user instructions.`）。
  - 单条路径直接调上游函数，自动跟随；但**多条到期一次性合并**（P1-5）是上游
    不提供的形态，由插件自渲染，其来源行是上游文案的**本地副本**，需手工对齐，
    否则同一会话里单条与合并提醒的措辞会不一致。
  - 新增护栏：从上游 `renderReminderFraming` **实时取**来源行比对本地副本，
    不硬编码任何一版文案（故支持任意多代）。反向验证：改回旧长句即失败。
  - 注：该问题被 peer 缺口**掩盖**——插件不加载时 framing 根本不会执行，
    修完 peer 后测试才暴露出来。

- **fix** 本地开发依赖代次与运行时代次对齐（`0.1.2-rc.1` → `0.1.5-rc.1`）。
  - 起因：`devDependencies` 原先写的是**完整 peer 范围串**，包管理器因此解析到
    「满足范围的最老可用版本」= `0.1.2-rc.1`，而真实运行环境是 `0.1.5-rc.3` ——
    **测试与类型检查落后运行环境整整一代**，API 漂移在本地无从暴露。
    上一个 peer 缺口正是这样漏掉的（本地怎么测都发现不了）。
  - 处置：`devDependencies` 改为**固定到最新已验证代次**（全部 kernel-scoped 包同代次）；
    `peerDependencies` 仍为完整范围串，两者意图不同、不再混同。
  - `scripts/sync-peer-matrix.mjs` 同步改造：peer 写范围、dev 写固定代次；且只在 dev
    已是范围串或缺失时才改写，避免把有意固定的版本冲掉（保持幂等）。
  - 结果：`npm run typecheck` 通过且无新增错误；`npm test` 183 通过 / 0 失败。
  - 新增守卫：dev 必须是具体代次而非范围串、必须落在已验证列表内、全部包同代次、
    且等于最新已验证代次；另有显式登记当前 dev 代次的断言，使代次变更在 diff 中可见。
- **fix** 补 `0.1.5` 内核代次的 peer 声明：此前只声明 `^0.1.1-rc.2 || ^0.1.2-rc.1`，
  而实际运行的宿主早已是 `0.1.5-rc.3` —— 在真实 `npm install` 下**不满足声明范围**
  （`semver.satisfies` 默认预发布语义为 false）。本地经 profile symlink 加载，
  peer 不参与解析，所以一直没暴露。
  - 实测确认 `0.1.5-rc.1/rc.2/rc.3` 可支持：隔离安装后 15/15 host 模块导入通过，
    且 `apply()` 以最小假 ctx 实例化成功；与原有 `0.1.2-rc.1` 的注册顺序逐项相同。
  - **未跟进 `0.1.7`**：该代有破坏性变更，实测 15 个模块中 4 个因缺符号失败 ——
    `allocateScheduleId` 导出被删（插件 5 处调用）、`renderEveryReminderBatchFraming`
    改名为 `renderRecurringReminderBatchFraming`、`createAfterScheduleRecord` 等
    新增必填 `title` 参数。适配是独立工作项，不能靠加一行 peer 蒙混过去。
  - 代次守卫测试改为数据驱动（原先硬编码两代），并加强：`peerRange` 下界必须恰为该
    代次本身（不借用更早下界），代次表严格递增。

- **fix** 「插话发送」会**静默丢失**：提醒从列表消失，消息却没送达模型。
  - 根因：`agent.steer()` 入 `next-step`，语义是「下一个 step 边界消费」。
    若插话恰好撞上 `turn/start`，核心 `inbox.claim('next-step', …)` 会把**整批**
    取走交给一个**请求上下文已定**的 step —— 消息落进 surface，却不进实际请求。
  - 实测时序（会话日志，毫秒级）：
    ```
    t+0ms   agent/inbox/spliced  → 插入 next-step
    t+1ms   turn/start           → turn 17 开始（同一毫秒）
    t+1ms   agent/inbox/spliced  → removedCount:1, inserted:[]  ← 被 claim 吞掉
    t+17ms  request/header       → 请求已按旧上下文构造
    ```
    该轮模型回复与提醒内容无关，确认它从未读到这条消息。
  - **并有第二个独立缺陷**：旧实现在 `steer()` 之后**无条件**写 `dispatch`，
    把提醒移出 active。投递失败 = 提醒永久消失且**不可重试** ——
    虚假的成功信号掩盖了真实的投递失败。
  - 修复一（默认投递方式 `followup`）：入 `next-turn`，与 `next-step` 是两条独立
    队列，`claim('next-step', …)` 不触碰它，**竞态在结构上不存在**；语义等价于
    「正常发送」（独立成轮）。可在设置里改回 `steer`。
  - 修复二（投递确认，默认开）：投递后**读会话日志**核对 message id 是否真的落盘。
    未确认且「未确认时 = 保留条目」时**不写 dispatch**，提醒留在列表中可重试，
    并在行内明确提示 —— 不再静默。
  - 未确认处理可选「丢弃」（恢复旧语义）；选择时 UI 明示「静默丢失将重新变得可能」。
  - 确认机制**只依赖已持久化的日志格式**，不监听 `inbox/claimed` / `request/header`
    等核心运行时事件，避免与核心内部时序隐性耦合。
  - 设置 UI：新增「插话投递」三项目；选 `steer` 时常驻显示风险提示，且文案随
    「投递确认」开关切换口径（关确认时明说不会保留条目）。
- **fix** 「插话发送」对普通（非暂停）提醒报 `schedule_not_found`。
  - 根因：GUI 传的是**投影里的 id**，而它「稳定 uid 优先」
    （`wireItemOf`：`id: uid ?? record.id`）；日志记录却用 `schedule-N`。
    `steerById` 直接 `ScheduleId(id)` 后按 `r.id === scheduleId` 比对，
    **没有做 uid → 日志 id 的换算**，因此所有由用户工具创建的提醒插话都失败。
  - 实测：uid `f0fc0c90…` vs 日志 id `schedule-1`，必然不相等。
  - 删除 / 暂停路径早已用 `resolveActiveScheduleId` 做了这层换算，插话是漏网的。
  - 修复：插话先按 uid 查当前活动的日志 id（`findScheduleIdByUid`），
    找不到再当作日志 id 原样使用（兼容无 uid 的旧数据与直接传 `schedule-N`）。
    dispatch 事件仍写**日志 id**，不是 uid。
- **fix** 进度条「速度不均衡 / 每秒一跳」：相位参数被逐秒重算导致双倍计数。
  - 根因：CSS 动画挂上后会**自行推进**；而 `useNow(1000)` 每秒触发重渲染，
    每次都把 `delay = -(now - start)` 重算一遍，浏览器便把播放头又前移 1 秒
    —— 这一秒动画本已走过，于是**每秒多跳一次**。
  - 实测证据：`--ss-bar-delay` 每约 1s 精确变化 **-1000ms**；宽度增量出现
    `0.0153 → 0.3485`（约 23 倍）的周期尖刺，周期与 tick 一致。
  - 修复：把「挂载时刻」用 ref 冻结（`phaseAtRef`），delay 只由它计算。这样
    重渲染（含每秒 tick）不改变参数；重新挂载（切会话回来）时 ref 重取当前时刻，
    相位仍按绝对时间对齐。
  - 修复后实测：`--ss-bar-delay` 恒定（`delayStable: true`），增量极差
    0.3336 → **0.0061**（缩小 55 倍），周期尖刺消失。
  - 暂停 → 恢复仍正确重新锚定（10.33% → 10.72% 从冻结处继续，不归零）。
- **feat** 暂停态改为「原条 + 静止」（P1 定稿）：**移除**原有的灰色斜纹填充。
  - P1 原文（docs/ui/16）：暂停 = 原条 + 静止，**不加任何纹理、不变色**。
    状态由「动 / 静」对比表达：进行中进度条在推进，暂停时停住。
  - 实现：暂停态只有 `animation: none`；进行中仅有推进动画
    （`ss-dock-bar-progress`）。**不额外叠加流动/斜纹/冰封**——真机实测两条
    的背景与底色完全一致（`background-image: none`、同为 `rgb(249,250,251)`），
    只差动画在不在跑。
  - 修正记录：先前实现误把「进行中加流光斜纹」当作 P1 的一部分（源于
    设计探索阶段 G1 方案），但那不在 P1 定义内，已移除。教训：把**独立**的
    设计决定捆进一个已拍板的方案里，会让"已确认"的范围被悄悄放大。
  - 推进动画的参数仍由 JS 注入 `--ss-bar-duration / --ss-bar-delay`
    （duration 固定为完整窗口、delay 为负的已过去量），CSS 负责声明动画，
    JS 不写 `animationName` 简写以免覆盖。
- **feat** 暂停项支持「编辑文案」与「插话发送」（此前两者都被禁用，属实现缺口）。
  - **编辑**：暂停项不在日志里（pause 时已 delete），旧实现必然 `schedule_not_found`，
    客户端只好禁用按钮。现改为直接改写 sidecar 的 `PausedEntry.prompt`——不动时刻、
    不动剩余秒数、不动 uid、不写会话事件，因此冻结进度与恢复后的窗口都不受影响。
  - **插话发送**：语义是「不等倒计时立即推送」，对暂停项恰恰最需要。现从 sidecar 留档
    取材构造消息（`user` 代发 / `context` 注入两形态与常规路径一致），投递成功后清掉留档
    （提醒已送达、应出列）。
  - 客户端：两处按钮解除 `disabled`；因宿主**不写会话事件**、投影不会立刻刷新，
    补了本地文案覆盖（`promptOverrides`）与本地摘除复用（`dismissedPaused`），
    待投影对账后自然失效。
- **fix** 暂停 / 恢复后进度条长度会变（**两处根因**）：
  - **窗口缩水（宿主）**：resume 用 `after_seconds = remaining` 重建日志记录，原窗口
    另存 `ownership.windowSeconds`；而 pause 却从日志的 `afterSeconds` 取窗口，
    于是每「恢复→再暂停」一轮窗口就缩水一次（2 分钟任务 → 暂停(120) → 恢复(85)
    → 再暂停(窗被记成 85)…）。进度条比例随之失真，实测塌缩到 2.3%。
    修复：pause 优先取 `ownership.windowSeconds`，仅首次暂停回退日志值。
  - **冻结帧基准（客户端）**：冻结比过去用 `scheduled_at` 反推，而暂停后该字段会
    换成 `originalScheduledAt`，窗口基准整体跳变。改为纯算术
    `(窗口 − 剩余) / 窗口`，并抽出 `src/bar-geometry.ts` 供两侧共用 + 单测覆盖。
  - **教训**：中途曾用「客户端墙钟」做冻结上界，导致上界随时间前进、条越缩越短
    （29% → 2.9%）；现上界仅在宿主 `paused_at` 晚于点击时补回往返耗时，
    且不影响主算式。`tests/bar-geometry.test.mjs` 锁死这两类回归。
- **fix** 删除暂停项后 dock 行不消失（**根因修复**）：投影 view 改为**以 sidecar 为准**重读 `paused`，不再信任可能陈旧的 `state.paused` 镜像。
  - 根因：删除暂停项只清 sidecar、不写会话事件——**也不能写**：该 id 在 pause 时已被
    `dsh-schedule` 删除，补写 `delete` 会抛 `schedule delete targets inactive id`，让整份
    日志读失败。
  - 而投影 cell 只在事件到达时由 `apply` 推进，且会持久化进 projection cache；客户端又按
    seq「更高者胜」消费控制帧 → 没有新事件就没有修正帧。宿主那份 `paused[]` 快照因此永久
    陈旧，**刷新页面也会被缓存恢复**（此前表现为「删不掉、且刷新后复活」）。
  - 修复：`viewUserScheduleProjection` 在 `sessionId` 可用时从 sidecar（留档的权威存储）
    重读，`readFresh` 按 mtime/size 失效，删除即刻可见。旧快照不再可能让已删行复活。
  - 客户端摘除相应收敛为「粘性直到投影变化」：仅当同 uid 以 active 复现（resume）才解除，
    不再按时间过期——过期只会让陈旧投影里的已删行复活。
- **fix** resume 先清 sidecar `paused` 再 append `create`，消除「已暂停 + 新活动」双行。
- **fix** delete 支持 wire `uid`：活动任务先映射 scheduleId；暂停项直接清 sidecar（此前 `deleted:false`）。
- **feat** 移除右下角 ⏰ 到达 toast；到点以对话消息为准。
- **feat** 暂停 / 恢复（仅 `after` + 类提醒）：dock 原地斜纹冻结，不拆分区。
  - `/user-schedule-pause` / `/user-schedule-resume`；sidecar v2 存 `uid` + `paused` 草稿。
  - 暂停 = 日志 `delete` + sidecar 留档；恢复 = `after_seconds=remaining` 重建（日志 id 会变，uid 不变）。
  - 投影 `stateVersion: 4`，wire 带 `status` / `remaining_seconds`；非 after / 已到点不显示暂停。
  - 进度条定稿 hatch（斜纹停放）。
- **chore** 上游跨代兼容收敛到 `src/upstream-compat.ts`：Session API 双轨探测
  （`ownEvents` / `events` + `seedLength`）与 peer 代次矩阵（`KERNEL_GENERATIONS`）
  单点维护。新 rc 落地：改矩阵 → `node scripts/sync-peer-matrix.mjs` → `npm test`。
  - **fix** 0.1.1 路径补上 `header.seedLength` 回退（此前恒传 `inheritedEventCount=0`，
    fork 子会话可能把继承前缀误算进用户任务）。
  - 护栏：`tests/upstream-compat.test.mjs` 锁两代形状 + package.json peer 同步。
- **fix** 悬浮卡片现在反映定时状态（修复 #4）。此前侧栏行内 badge 显示
  「有提醒」，而同一行悬浮卡片的状态区只说「空闲」，两者自相矛盾：卡片正文
  由宿主的 `sessionStatuses` 硬编码状态链生成，不认识本插件的定时任务，且
  宿主未暴露任何 hover 卡片插槽。
  - 实现方式（纯插件，零宿主改动）：在宿主已有卡片的状态区**追加**一行
    与宿主 `.hoverStatus` 同构的状态行，内容为「N 条定时提醒 + 下次触发
    时间」（到期走「等待发送」文案）。
  - 关联方式：卡片是 `body` 级 portal，与会话行无 DOM 祖先关系，改用与行内
    badge 同源的 React fiber 反查（`memoizedProps.node.id`）关联会话。
  - **纯追加**语义：不改写、不替换、不重排宿主既有状态行，`pendingInteraction`
    / `running` 等状态优先级不变；无活动定时任务的会话卡片行为完全不变。
  - 抗重渲染：卡片每次悬浮由 React 重建，依赖既有的 MutationObserver 重扫
    重插，与 badge 同一机制。
  - 探测不到宿主结构时安静跳过（绝不误标）；不依赖任何构建期 hash 类名。

## 2026-09-12

- **chore!** 插件改名 `dsh-session-scheduler` → **`dsh-later`**：消除与核心
  引擎 `dsh-schedule` 的命名撞车，贴合 `/later` 用户心智。变更范围：
  包名、cordis 条目 id（`later`）、settings 命名空间（`dsh-later`）、
  sidecar 目录（`plugin-state/later/`）、client 端 localStorage key。
  - sidecar 自动迁移：首次启动把旧目录 `plugin-state/session-scheduler/`
    的所有权文件搬到新目录（rename 优先，失败逐文件复制，幂等），
    已设定提醒不丢失。
  - 升级前已暂存在浏览器 localStorage 的离线任务不再读取（量级通常为
    0；如需找回，手动把 key `dsh-session-scheduler:pending` 改名为
    `dsh-later:pending`）。
  - 历史会话日志中的 `session-scheduler/user-schedule` 事件键与环境变量
    `DSH_SESSION_SCHEDULER_STATE_DIR` 保持读兼容（后者仍被识别，新名为
    `DSH_LATER_STATE_DIR`）。
  - 已装旧版的机器需先 `dsh plugin remove` 旧插件再 add 新版（包名已变）。

## 2026-09-10

- **fix!** 用户任务所有权移出会话日志，改存插件 sidecar 文件
  （`~/.dsh/plugin-state/session-scheduler/<sessionId>.json`），根治「宿主
  持久化静默丢行 → 历史 seq 缺口 → 整份会话拒读」事故。`/later` 的代发
  形态、GUI 面板归属、fork 隔离语义不变。
  ⚠️ 降级单向门：本版本后新建的任务无伴生事件行，回退旧版插件时这些任务
  在面板不显示（引擎触发不受影响）。整机备份请包含
  `plugin-state/session-scheduler/` 目录。
- **chore!** 仓库结构对齐项目布局：插件包移入 `dsh-session-scheduler/`
  子目录，设计工作区（PRD / 设计文档 / 源码分析）入库。
- docs: 根 README 恢复为插件版；项目总览留档 `docs/project-overview.md`
  （仓库根）。

## 2026-09-09

- docs+tooling: README 媒体刷新，新增截图采集流水线（`scripts/capture/`）。

## 2026-09-08

- feat: 会话状态图标添加动画效果。
- docs: README 全面改版为用户向介绍/展示/使用，技术内容移入 docs/。

## 2026-09 及更早（v1.0.0）

- 用户工具 `user_schedule_create/list/delete/edit` + `/later`、`/schedule`
  slash 命令；`userSchedules` 会话投影（GUI 面板 + dock + 输入框按钮）。
- 独立调度器（`runtime.ts`）：用户创建的提醒到点 dispatch + followup 注入，
  与 dsh-schedule 共用日志互不双触发。
- 智能时段排期（工作时间/午休/晚间静默）、时区处理、注入防护 framing。
