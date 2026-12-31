export const STYLE_ID = 'dsh-later-styles';

const COMPONENTS = [
/* ==================== 输入行容器 ==================== */
'.ss-sched-row { display: inline-flex; align-items: center; gap: 4px; flex: none; }',
'',
/* 胶囊成对（契约 §5 / #238）：宿主从 0.1.2-rc.1 起有一条全局规则
   `@supports (corner-shape: superellipse(1.5)) { *, *::before, *::after { corner-shape: var(--dsw-corner-shape) } }`，
   它把所有圆角改成 1.5 超椭圆 —— 有效半径无上限的胶囊两端会被压成方角。
   `corner-shape` 不继承，所以每条这样的规则都要在**自己块内**写 `corner-shape: round`
   退出那条全局规则（写块外等于没写）。round 本就是该属性的初始值：不支持的引擎忽略它，
   支持的引擎回到圆角，即逐字对齐而非视觉修复。 */
/* ==================== ⏰ 按钮（输入框右侧工具按钮） ==================== */
/* 对齐官方 `ScheduleCatalogAction.module.css:.trigger`：28×28、静止 tertiary、
   悬停升 secondary + interactive-bg-hover（官方那颗的 hover 也包在媒体查询里）。 */
'.ss-sched-btn {',
'  display: inline-grid; place-items: center; width: 28px; height: 28px;',
'  border: none; border-radius: 999px; corner-shape: round; cursor: pointer; padding: 0;',
'  color: var(--dsw-alias-label-tertiary); background: transparent;',
'  transition: background var(--ds-transition-duration-fast) var(--ds-ease-in-out);',
'}',
'@media (hover: hover) {',
'  .ss-sched-btn:hover:not(:disabled) { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-interactive-bg-hover); }',
'}',
'.ss-sched-btn:focus-visible {',
'  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px;',
'}',
'.ss-sched-btn:disabled {',
'  cursor: default; color: var(--dsw-alias-label-dimmed); opacity: 0.4;',
'}',
'.ss-sched-btn.ss-active {',
'  background: var(--dsw-alias-interactive-bg-active);',
'}',
'',
/* ==================== 待发送提醒 dock（像素级对齐 QueueDock；行内保留 boss 进度条） ==================== */
/* 外壳几何与 QueueDock .dock 一致（含负下边距贴住 composer 栈）。 */
'.ss-dock-root {',
'  box-sizing: border-box; flex: none;',
'  width: calc(100% - var(--dsh-composer-side-clearance) - var(--dsh-composer-side-clearance)',
'    - var(--dsh-composer-dock-inset) - var(--dsh-composer-dock-inset));',
'  max-width: calc(var(--dsh-composer-card-max-width) - var(--dsh-composer-dock-inset) - var(--dsh-composer-dock-inset));',
'  margin: 0 auto calc(0px - var(--dsh-composer-stack-gap) - 3px);',
'  padding: 0 var(--dsh-composer-dock-inset);',
'}',
/* 面板与 QueueDock .panel 一致：顶部圆角 + 两层伪元素——::before 铺 menu 底（含毛玻璃），
   ::after 画描边并留底边开口，与宿主 panel:before / panel:after 一一对应（issue #32）。 */
'.ss-dock-body {',
'  position: relative; overflow: hidden; width: 100%; padding: 2px 0;',
'  isolation: isolate;',
'  border-radius: var(--dsw-radius-lg, 16px) var(--dsw-radius-lg, 16px) 0 0;',
'  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);',
'  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);',
'}',
'.ss-dock-body::before {',
"  z-index: -1; border-radius: inherit; background: var(--dsw-specific-menu);",
"  backdrop-filter: var(--dsw-menu-backdrop-filter); content: '';",
"  position: absolute; inset: 0; pointer-events: none;",
'}',
/* 描边独立一层（宿主同款拆法）：粗细用 .5px，与宿主的 alias-border-l1 hairline 对齐；
   留底边开口，让面板与 composer 卡片视觉上接成一体。 */
'.ss-dock-body::after {',
"  border: .5px solid var(--dsw-alias-border-l1); border-bottom: none;",
"  border-radius: inherit; content: '';",
'  pointer-events: none;',
'  position: absolute; inset: 0;',
'}',
/* 管子接缝：判据从「上面那条是不是宿主队列条」（#41 嗅探宿主 QueueDock 的私有属性）换成「我在
   dock 栈里排第几」。选择器只依赖 [data-slot]（渲染器给每个插槽出口的公开标记）与我们自己的
   .ss-dock-root，与邻居是谁无关。唯一事实来源 docs/notes/dock-stack-contract.md §2：下面三条逐字照抄。
   次序只是 A→B 的阅读因果、不承载优先级：A 改 .ss-dock-root 的 margin-bottom、B 改 .ss-dock-body 的顶边，
   两者命中不同元素的不同声明、互不争优先级；能盖过基础规则靠的是特指度本身（基础规则 (0,1,0)、
   A (0,3,0)、B (0,4,0)，走 ::after 的那支 (0,4,1)）。机制没变：上段底边本就是「直角 + 开口」（panel
   的 :after 无 bottom 边），两段的侧描边在同一 x 上首尾相接、底色同为 --dsw-specific-menu，接缝处
   不存在任何一条线；-9px 重叠保留（与接 composer 同款消缝手法，勿"修平"）。solo 时
   attach-above 与 has-below 两个类都不挂，三条全不命中，单条 dock 逐像素不变。 */
/* 为什么「位置」优于「邻居身份」（§1 三条理由）：① 耦合邻居身份——绑死在队列条一家的类名/属性上，
   它改属性、或上面换成 goal／todo／第三方 dock，判据就静默失效；② 答不上真正的问题——要表达的从来
   是「我上面还有东西」与「我是栈底」，邻居身份对了而位置不对时（上面是别的 dock）该方角仍是圆角，
   观感照样错；③ 规模不对——同一条插槽宿主自己占着 todo(0)/goal(10)/queue(20)，各家各画自己的壳：
   实测只有 queue 是 attach 式（margin:0 auto calc(0px - var(--dsh-composer-stack-gap) - 3px)），
   todo/goal 是 margin:0 auto 的浮卡。把「我是栈底」当隐含前提的是 queue 与我们（order: 30）两家，
   而没有任何 API 说谁是栈底 —— 上面多一条 dock 就悄悄翻转，补特例收不了口。回归矩阵见 #42；
   向宿主要 dock 栈契约（data-dock-attach 或共享壳导出）是上游那一半，另追 #43。 */
/* 0.3.0 的条目包装层：渲染器给 list 插槽的每个条目套了
   <div data-slot-item style="display:contents">，我们的根不再是 [data-slot] 锚点的直接子元素，
   旧的 `> .ss-dock-root` 直接子代选择器与 `:first-child` / `:last-child` 全都静默失效。
   因此位置结论不再由 CSS 的兄弟伪类算，改由 `src/client/dock-stack.ts` 运行时在锚点下找
   包含我们的条目、跳过空包装层与 [data-slot-error] 崩溃锚点后测几何，落到两个类上：
   `.ss-dock-attach-above`（上方最近可见条目的 margin-bottom < 0）与 `.ss-dock-has-below`
   （下方还有可见条目）。选择器只用后代组合，旧代次直接子元素与新代次包装层都命中。 */
/* fail-open 方向（刻意如此）：探测不到锚点或没有可见邻居时两个类都不挂，退回基础态（圆角顶 + 贴
   composer 的负边距，#41 之前的观感，接缝多一条描边），不会更糟——常见路径不依赖「选择器必须命中」。
   已知边界（§4）：① 上方条目渲染崩了（渲染器留 [data-slot-error] 空 div）时按不可见跳过，
   不再把方角顶硬接在空处（旧实现的已降级场景）；② 仍然耦合 [data-slot] 这一手出口 DOM——它比
   私有属性公开得多，但终归是结构耦合，真正的收口在宿主侧（#43）。另：接缝像素判据目前只在
   DPR=1 实测过，DPR=2 视网膜屏下的复测是遗留项 #62；本改动不动任何几何，对它既不利也不弊。 */
/* A. 不是栈底 → 不再占「贴 composer」那个位置（负下边距收回 0） */
'[data-slot="conversation.input.dock"] .ss-dock-root.ss-dock-has-below { margin-bottom: 0; }',
/* B. 上面那条**确实是 attach 式**（负边距压上来）→ 本段才当管子的下段：顶边直角 + 无顶描边。
   issue #250：判据从 `:not(:first-child)`（只看「上面有没有东西」）改成 `.ss-dock-attach-above`
   —— 那个类由组件**运行时测出来**（上方最近可见条目的 margin-bottom < 0 ⇒ attach 式），理由与
   真机实测数据见 `ScheduleDock.tsx` 里 `dockStack` 那段注释。宿主同一个插槽上有 attach 式
   （queue，-9px）与浮卡（goal/todo，0px）两种壳，只看「有兄弟」会把浮卡也接成半根管子。 */
'[data-slot="conversation.input.dock"] .ss-dock-root.ss-dock-attach-above .ss-dock-body { border-radius: 0; }',
'[data-slot="conversation.input.dock"] .ss-dock-root.ss-dock-attach-above .ss-dock-body::after { border-top: none; }',
'.ss-dock-header {',
'  box-sizing: border-box; display: flex; align-items: center; gap: 10px;',
'  width: 100%; height: 36px; padding: 4px 12px;',
'  background: none; border: none; border-radius: var(--dsw-radius-md, 12px); cursor: pointer; text-align: left;',
'  color: var(--dsw-alias-label-primary);',
'}',
'.ss-dock-header:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }',
/* 交互期禁用态（issue #225）：宿主 `.header:disabled { cursor: default }` 逐字同形。
   折叠头在「正在编辑 / 命令在途」时被 `disabled={interactionActive}` 禁用，缺这条时游标仍是
   pointer —— 而那一瞬间游标恰好停在用户刚点的按钮上，形状不变会被读成「没点上」。 */
'.ss-dock-header:disabled { cursor: default; }',
'.ss-dock-lead { display: grid; place-items: center; color: var(--dsw-alias-label-tertiary); flex: none; }',
'.ss-dock-count {',
'  flex: auto; min-width: 0;',
'  font-family: Inter, var(--dsw-font-family);',
'  font-size: 13px; font-weight: 500; line-height: 24px;',
'}',
'.ss-dock-chevron { display: grid; place-items: center; width: 14px; height: 14px; color: var(--dsw-alias-label-tertiary); flex: none; }',
/* 折叠态状态摘要（#31）：逐值对齐宿主 QueueDock 的 .status ——
   color/tertiary + --dsw-font-xs-13 + nowrap + flex:none。缺了它，摘要会按继承样式渲染，
   并在窄输入框下换行把 36px 的 header 顶高。 */
'.ss-dock-status {',
'  color: var(--dsw-alias-label-tertiary);',
'  font: var(--dsw-font-xs-13);',
'  white-space: nowrap; flex: none;',
'}',
/* P5 结论（集成核对表 §1 要求登记）：**已追平宿主的换图标**（issue #223）。
   这里原先写着「有意保留 rotate，chevron 上下对称、两种做法在展开态视觉一致，故属实现差异」
   —— 那个判断是错的。方向相反不等于对称：宿主折叠态画 Up、展开态画 Down
   （`QueueDock.tsx:185-187`），而插件恒用 Down + rotate(180deg) 翻出 Up，两个状态与宿主
   **都相反**。现改为条件图标（折叠 Up / 展开 Down），`.ss-dock-chevron.ss-open` 的
   `transform: rotate(180deg)` 随之删除，`.ss-dock-chevron` 只留容器几何。 */
'.ss-dock-list {',
'  margin: 0; padding: 0; list-style: none;',
'  max-height: 180px; overflow-y: auto;',
'}',
/* 行几何：两行内容（时间/倒计时/正文 20px + gap 4px + 进度条 8px = 32px）要保持与宿主单行
   `.row` 相同的 36px 总高。竖直内边距是**上 0 / 下 4**：进度条是行的最后一个孩子，它下面
   只有 2px 呼吸位时看着「贴底边」（#42），把 36px 预算重新分配——上 0 + 32 + 下 4 = 36，
   行高与轨道高都不动，呼吸位回到 4px。classic 档条高 6px 时内容 30px + 4px = 34px，
   仍由 min-height: 36px 托住。横向 padding/gap 照宿主不变。 */
'.ss-dock-row {',
'  box-sizing: border-box; display: flex; align-items: center; gap: 10px;',
'  width: 100%; min-height: 36px; padding: 0 5px 4px 12px; border-radius: var(--dsw-radius-md, 12px);',
'}',
'.ss-dock-row + .ss-dock-row { box-shadow: inset 0 1px 0 var(--dsw-alias-border-l1); }',
/* QueueDock 的 preview 是单行文本；同位放「时间 · 倒计时 · 内容」+ boss 进度条（保留插件特性）。 */
'.ss-dock-preview {',
'  flex: auto; min-width: 0; display: flex; flex-direction: column; gap: 4px;',
'  font: var(--dsw-font-xs-13); font-family: Inter, var(--dsw-font-family);',
'}',
'.ss-dock-row-line { display: flex; align-items: center; gap: 8px; min-width: 0; }',
'.ss-dock-row-time { flex: none; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }',
'.ss-dock-row-countdown { flex: none; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }',
'.ss-dock-row-countdown.ss-due { color: var(--dsw-alias-state-warn-secondary); }',
'.ss-dock-row-prompt {',
'  flex: 1; min-width: 0; color: var(--dsw-alias-label-primary-dimmed);',
'  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;',
'}',
/* ==================== 行首附件带（issue #38）====================
   取值逐条照抄宿主 QueueDock.module.css 的 .attachments / .thumb / .file /
   .fileIcon / .fileName / .fileSize。**位置也与宿主一致**：附件带是 .ss-dock-row
   的第一个子元素，在正文左侧同一行（原先独占正文下方一带，与头顶上的原生队列
   叠在一起时观感明显不是一族，故改回行首）。
   唯一保留的有意偏离：不抄宿主的 max-width:55% + overflow:hidden —— 那是给它
   单行正文让路的折中，代价是超出就**静默裁切**；我们改成可收缩 + 横向滚动，
   挤不下时用户能滚着看完，而不是永远看不见第 N 张。
   滚动条外观不用额外声明：.ss-dock-body 上已设 --dsh-scrollbar-thumb，子级继承。 */
'.ss-dock-attachments {',
'  display: flex; gap: 4px; min-width: 0; flex: 0 1 auto; flex-wrap: nowrap; overflow-x: auto;',
'}',
'.ss-dock-thumb {',
'  flex: none; width: 24px; height: 24px; object-fit: cover;',
'  border: .5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-xs, 4px);',
'  background: var(--dsw-alias-bg-base);',
'}',
'.ss-dock-file {',
'  box-sizing: border-box; display: inline-flex; align-items: center; gap: 4px;',
'  flex: 0 180px; min-width: 74px; height: 24px; padding: 0 6px; overflow: hidden;',
'  border: .5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-sm, 8px);',
'  background: var(--dsw-alias-bg-base);',
'}',
'.ss-dock-file-icon { flex: none; width: 16px; height: 16px; display: inline-flex; }',
'.ss-dock-file-name {',
'  min-width: 0; color: var(--dsw-alias-label-primary-dimmed); font: var(--dsw-font-xs-13);',
'  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;',
'}',
'.ss-dock-file-size { flex: none; white-space: nowrap; color: var(--dsw-alias-label-tertiary); font-size: 10px; }',
/* 图片字节不可用时的退化 chip：与 .ss-dock-file 同形，只换个色档表明是异常。 */
'.ss-dock-thumb-fallback { flex: 0 auto; max-width: 180px; }',
'.ss-dock-thumb-fallback .ss-dock-file-name { color: var(--dsw-alias-label-tertiary); }',
/* 超出 #37 每任务上限时的「+N」尾巴。 */
'.ss-dock-more {',
'  box-sizing: border-box; flex: none; display: inline-flex; align-items: center;',
'  height: 24px; padding: 0 6px; font-size: 10px; color: var(--dsw-alias-label-tertiary);',
'  border: .5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-sm, 8px);',
'  background: var(--dsw-alias-bg-base);',
'}',
/* boss 血条（保留）：单根长管 + 等比分隔线（每段 1h）。 */
/* 条外边距 -2/0/+2（#42 的定稿形态，docs/ui/42 的 F 档）：把条往上提 2px 吃进
   「文本↔条」的 gap（4→2），条下面补 2px（4→6）。行高 36 与轨道 8 都不动——
   0 + 20 + 2 + 8 + 6 = 36，预算闭合。负上边距不会叠到文本上：gap 还剩 2px。 */
'.ss-dock-bars {',
'  display: block;',
'  margin: -2px 0 2px;',
'}',
'.ss-dock-bar {',
'  position: relative; height: 6px; border-radius: 999px; corner-shape: round; overflow: hidden;',
'  background: var(--dsw-alias-interactive-bg-hover);',
'  --ss-bar-divider: color-mix(in srgb, var(--dsw-alias-label-primary) 35%, transparent);',
'}',
'.ss-dock-bars-compact .ss-dock-bar { height: 4px; }',
'.ss-dock-bar-fill {',
'  position: relative; z-index: 1;',
'  height: 100%; border-radius: 999px; corner-shape: round; background: var(--dsw-alias-brand-primary);',
/* 活动期的推进由 CSS 动画驱动（见 ScheduleDock 的 fillStyle）：
   旧实现是「每秒 tick 改一次宽度 + transition 补间」，1 分钟任务每秒跳约 8px，
   肉眼可见锯齿。改为动画后由合成器逐帧插值，真 60fps 且零重渲染。
   这里**不保留** transition: width —— 它与动画叠加会造成双重补间、反而更抖。 */
  /* 极短任务/早期暂停时进度比接近 0：给最小可见宽度，且 active 与 paused 同一规则，
     避免暂停前后保底阈值不一致导致条长跳变。 */
'  min-width: 10px;',
'}',
/* 进度推进：CSS 动画线性推进（替代「每秒 tick 改宽度 + transition 补间」）。
   参数由 JS 注入 --ss-bar-duration / --ss-bar-delay：
   duration 固定为完整窗口（否则每次 tick 都改变参数、浏览器会重启动画）；
   delay 为 -(已过去) 的负值（把播放头定位到绝对相位，重挂载后不归零）。
   JS 侧只传变量、不写 animationName 简写，避免覆盖这里的声明。
   注意此处**不带** :not(.ss-paused)：暂停态另有 animation: none 覆盖。 */
'.ss-dock-bar-fill {',
'  animation-name: ss-dock-bar-progress;',
'  animation-duration: var(--ss-bar-duration, 3600s);',
'  animation-delay: var(--ss-bar-delay, 0ms);',
'  animation-timing-function: linear;',
'  animation-fill-mode: forwards;',
'  animation-iteration-count: 1;',
'}',
'@keyframes ss-dock-bar-progress { from { width: 0%; } to { width: 100%; } }',
'@media (prefers-reduced-motion: reduce) {',
  /* 无障碍：关掉逐帧推进。此时 animation-fill-mode 会让宽度停在起始值(0)，
     故由 JS 侧改走静态 width 路径（见 ScheduleDock 的 prefersReducedMotion）。 */
'  .ss-dock-bar-fill { animation: none !important; }',
'}',
/* 暂停态（classic 档沿用 P1：不额外加样式；官方同步档的剩余段斜纹见下）。
   暂停 = 原条 + 完全静止：不叠加斜纹/冰封/阻塞头，也不改底色、不变色。
   状态由「动 / 静」对比表达——进行中进度条在推进，暂停时停住。
   注意：**不额外叠流动纹理**。先前误把"进行中加流光"当作 P1 的一部分实现，
   但那不在 P1 定义内（P1 原文：暂停 = 原条 + 静止，不加任何纹理），已移除。
   只保留下面这行防御：万一动画因故残留，暂停时必须停住。
   （几何与保底宽度沿用 .ss-dock-bar-fill 的公共规则，故暂停前后长度一致。） */
'.ss-dock-row.ss-paused .ss-dock-bar-fill {',
'  animation: none;',
'}',
'@media (prefers-reduced-motion: reduce) {',

'  .ss-dock-row:not(.ss-paused) .ss-dock-bar-fill { animation: none; background: var(--dsw-alias-brand-primary); }',
'}',
'.ss-dock-row.ss-paused .ss-dock-row-countdown { color: var(--dsw-alias-label-tertiary); }',
'.ss-dock-row.ss-paused .ss-dock-row-time,',
'.ss-dock-row.ss-paused .ss-dock-row-prompt { color: var(--dsw-alias-label-secondary); }',

/* 分隔线：absolute 跨整个 bar 画 N-1 条等比竖线，渲染在 fill 之前（fill 用 z-index:1 盖住「已填充段」上的刻度）。 */
'.ss-dock-bar-divider {',
'  position: absolute; inset: 0; pointer-events: none;',
'  background-repeat: no-repeat;',
'}',
/* 官方同步档（默认）：轨道几何 / 描边 / 底色与宿主 `.timeline-progress` 同步
   （timeline.css:92 轨道、:168 border-box、:179 dock 内高 8px），非暂停行带官方流光
   （timeline.css:105-106）。上面 classic 原块原样保留，本组只靠根元素
   `data-bar-style="official"` 覆盖，档位由设置 `progressBarStyle` 决定、即时生效。
   官方没有紧凑档：本组选择器特指度 (0,3,0) 压过 `.ss-dock-bars-compact .ss-dock-bar`
   的 (0,2,0)，紧凑 dock 同样画 8px。corner-shape 改回跟随宿主全局 token
   （`--dsw-corner-shape` = superellipse(1.5)），不再由本插件写 round 退出。
   底色取 `bg-base` 而非官方非分段轨道的 `bg-layer-1`：官方 dock 默认分段（timeline.css:98），
   未完成段是 `data-part=pending`，底色正是 `bg-base`（深色下近黑）；我们的剩余段就是轨道本身，
   只有同用 `bg-base` 才与官方那条「黑的部分」一致——`bg-layer-1` 在深色下是灰的（35,35,36），
   与 dock 面几乎同色。 */
'.ss-dock-root[data-bar-style="official"] .ss-dock-bar {',
'  box-sizing: border-box; height: 8px;',
'  border: .5px solid var(--dsw-alias-border-l1); border-radius: 8px;',
'  background: var(--dsw-alias-bg-base);',
'  corner-shape: var(--dsw-corner-shape, round);',
'}',
'.ss-dock-root[data-bar-style="official"] .ss-dock-bar-fill {',
'  border-radius: inherit; corner-shape: var(--dsw-corner-shape, round);',
'}',
/* 流光逐字照抄官方 timeline.css:105-106：100deg 扫光、3s 线性循环；
   只给非暂停行（含 overdue——它在排队等会话空闲，仍属活动阶段），暂停行维持静止。
   reduced-motion 下停掉（官方 timeline.css:354 同口径）。 */
'@keyframes ss-dock-bar-flow { to { transform: translateX(100%); } }',
'.ss-dock-root[data-bar-style="official"] .ss-dock-row:not(.ss-paused) .ss-dock-bar-fill::after {',
"  content: ''; position: absolute; inset: 0;",
'  background: linear-gradient(100deg, transparent 15%, color-mix(in srgb, var(--dsw-alias-bg-base) 35%, transparent) 50%, transparent 85%);',
'  transform: translateX(-100%);',
'  animation: ss-dock-bar-flow 3s linear infinite;',
'}',
'@media (prefers-reduced-motion: reduce) {',
'  .ss-dock-root[data-bar-style="official"] .ss-dock-row:not(.ss-paused) .ss-dock-bar-fill::after { animation: none !important; }',
'}',
/* 暂停行的剩余段（轨道）借用官方分段进度条 `data-part=blocked` 的斜纹纹理
   （timeline.css:99：`repeating-linear-gradient(135deg, color-mix(label-secondary 22%, bg-base)
   0 3px, bg-base 3px 6px)`），静态不滚动，与「暂停 = 停下」的语义一致；填充仍是已过段
   （brand-primary）、暂停动画仍为 none，`prefers-reduced-motion` 下纹路本就不动。
   只作用于官方同步档的轨道：classic 档保持 P1「原条 + 静止」不叠纹理。 */
'.ss-dock-root[data-bar-style="official"] .ss-dock-row.ss-paused .ss-dock-bar {',
'  background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-label-secondary) 22%, var(--dsw-alias-bg-base)) 0 3px, var(--dsw-alias-bg-base) 3px 6px);',
'}',
/* 动作区间距 = 宿主 `.actions` 的 `gap: 8px`（issue #224）。曾写成 10px，与同一行的
   `.ss-dock-row`/`.ss-dock-header` 的 10px 混为一谈 —— 那两处宿主也是 10px，只有动作区是 8px。
   真机量值：插件 `getComputedStyle(actions).gap` 曾为 `10px`，宿主 `QueueDock.module.css` 为 8px。 */
'.ss-dock-actions { display: flex; align-items: center; gap: 8px; flex: none; }',
/* 动作按钮的 tooltip 用 primitives 的 Tooltip（issue #29）：气泡样式与层级由它自带，
   这里不再定义——原先自研气泡的类名、包装层与淡入 keyframes 一并删除。 */
'.ss-dock-action {',
'  corner-shape: round; /* 宿主 .action 显式声明了这条。注意 round 本就是该属性的初始值，',
'   所以这是逐字对齐而非视觉修复：不支持的引擎忽略它，支持的引擎结果不变。 */',
'  display: grid; place-items: center; width: 28px; height: 28px; padding: 0; flex: none;',
'  border: none; border-radius: 999px; background: none; cursor: pointer;',
'  color: var(--dsw-alias-label-tertiary);',
'}',
/* hover 底必须包在 `@media (hover: hover)` 里（issue #228），与宿主 `.action:hover:not(:disabled)`
   同形。裸的 `:hover` 在触屏上会被一次点按同时满足，底色残留到下一次点到别处为止 —— 看起来像
   按钮卡在 hover 态。桌面端看不出差别，所以常规回归与截图都发现不了。
   只包这一条：`.ss-dock-action` 的 `:focus-visible` / `:disabled` 不受影响。 */
'@media (hover: hover) {',
'  .ss-dock-action:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }',
'}',
'.ss-dock-action:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }',
'.ss-dock-action:disabled { cursor: default; opacity: 0.45; }',
/* 插话完成态：QueueDock 无此态，用成功色做轻提示（叠加 disabled 半透明）。 */
'.ss-dock-action-steer.ss-done { color: var(--dsw-alias-state-success-primary); }',
'.ss-dock-steer-err {',
'  color: var(--dsw-alias-state-warn-secondary); font-size: 12px; line-height: 16px;',
'}',
/*
 * 投递未确认提示：条目被宿主保留（未写 dispatch），行仍在台上。
 * 与普通错误（纯文字）区分：它不是一个"失败"，而是"结果未知且可挽回"，
 * 语气应是提示而非报错，故给浅底 + 边框 + 可点的重试。
 */
'.ss-dock-steer-warn {',
'  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;',
'  margin-top: 4px; padding: 4px 8px; border-radius: 6px;',
'  font-size: 12px; line-height: 16px;',
'  color: var(--dsw-alias-state-warn-secondary);',
'  background: color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 12%, transparent);',
'  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 32%, transparent);',
'}',
'.ss-dock-steer-retry {',
'  margin-left: auto; padding: 1px 8px; border-radius: 5px; cursor: pointer;',
'  font: inherit; font-size: 12px;',
'  color: var(--dsw-alias-state-warn-secondary);',
'  background: color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 18%, transparent);',
'  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 38%, transparent);',
'}',
'@media (hover: hover) {',
'  .ss-dock-steer-retry:hover { background: color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 28%, transparent); }',
'}',
/* 行内编辑框：逐条对齐官方 primitives 的 `InlineEditor.module.css` 的 `.editor`
   （0.2.2-rc.5 实测：box-sizing border-box、flex 1 1 auto、min-width 0、margin 0、
   min-height 28px、max-height 127px、padding 3px 8px、.5px 描边 border-l4、
   radius-sm、bg-base、label-primary、font-xs-13、overflow-y auto、resize none）。
   高度**不写死**：官方把 clamp 放在 min/max-height，JS 回填的自适应高度才不会被固定
   值顶死；到 max-height 之后 textarea 自己滚动。
   没有 `:disabled` 规则 —— 官方编辑器从不 disabled，提交在途由动作按钮表达
   （宿主 `QueueDock.tsx:246/257` 同样的分工）。 */
'.ss-dock-edit-input {',
'  box-sizing: border-box; flex: 1 1 auto; min-width: 0; margin: 0;',
'  min-height: 28px; max-height: 127px; padding: 3px 8px; overflow-y: auto;',
'  font: var(--dsw-font-xs-13); font-family: Inter, var(--dsw-font-family);',
'  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);',
'  border: .5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-sm, 8px);',
'  outline: none; resize: none;',
'}',
'.ss-dock-edit-input:focus { border-color: var(--dsw-alias-state-business-primary); }',
/* 行内错误：**不能**用 `flex-basis: 100%` —— `.ss-dock-row` 没有 flex-wrap，
   100% 的 basis 落不到第二行，反而会把编辑器挤歪（旧写法的真实缺陷）。
   改成宿主 GoalBar 编辑条里同位置 `.error` 的形状：占剩余空间、单行省略。
   取色用 `state-error-primary`（GoalBar 同款），不再用 secondary。 */
'.ss-dock-edit-err {',
'  flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;',
'  color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 20px;',
'}',
'',
/* ==================== 面板 ==================== */
/*
 * 抬升面逐项对齐官方 PickerPopover（@deepseek-ai/dsh-client-ui-schedule 的
 * PickerPopover.module.css + primitives MenuSurface.module.css）：
 *   背景 --dsw-menu-surface-fill（带透明度的菜单面）+ blur(40px) 毛玻璃
 *   描边走主题的 --dsw-elevation-stroke（0 0 0 .5px），而不是手写 1px ——
 *     0.5px 描边是高分屏下的正确细线，1px 在 1x 上过重、在 2x 上又发虚。
 *   阴影 --dsw-elevation-prominent（含描边层，不是第二套阴影）。
 *   圆角 16px = --dsw-radius-lg（官方面板同一档；旧的 12px 是 --dsw-radius-md）。
 *   z-index 1100 = 官方浮层档（旧的 101 是自造值，排在 dock 之下）。
 *
 * ⚠️ 勿再引入 --dsw-shadow-lv3 / --dsw-alias-border-inverted：那是更早设计代次的
 *    token，混用会让面板在浅色/深色下都偏离官方观感（issue #24）。
 */
'.ss-backdrop {',
'  position: fixed; inset: 0; z-index: 1099; background: transparent;',
'}',
/*
 * ## 抬升面 token 的分界线：0.1.7-rc.2
 *
 * 两个 token 的出现代次不同（逐代扫宿主前端 css 实测）：
 *
 * | token | 从哪一代开始有 | 谁缺 |
 * |---|---|---|
 * | `--dsw-menu-surface-fill` | **0.1.7-rc.2** | 0.1.2-rc.1 / 0.1.5-rc.3 / 0.1.7-rc.1 |
 * | `--dsw-menu-backdrop-filter` | 0.1.7-rc.1 | 0.1.2-rc.1 / 0.1.5-rc.3 |
 *
 * 缺 token 时 `background: var(--dsw-menu-surface-fill)` 是**无效声明**——不是"取到透明"，
 * 是整条被丢弃，面板连兜底背景都没有，于是**全透明**，底下的 dock 文字直接透上来
 * （0.1.2-rc.1 的 12 代截图里肉眼可见）。缺 backdrop-filter 则无害得多：拿不到毛玻璃而已。
 *
 * 所以三条定位相关声明都给兜底：`background` 是
 * `var(新, var(老, 字面量))` 三级；两个 `backdrop-filter` 用 `none`（它是合法值，
 * 缺 token 时就是"不模糊"，与新一代上有模糊的差异属于该代的观感上限）。
 *
 * 教训记在这里：UI 面的"面板打开了"不等于"面板长得对"。这条是靠 12 代截图逐张看出来的，
 * 判据（`panelOpened === true`）当时是绿的。
 *
 * ## 定位三档（见 src/client/primitives-compat.ts 的 PANEL_ANCHOR_BACKEND）：
 *   · hook（0.2.2-rc.2 之前）：宿主把 left/top 写成行内值，这里的 auto 只为兜住首帧；
 *   · css-anchor（0.2.2-rc.2 起）：anchored 的行内值 top + height 参与布局，**必须**给
 *     height，否则 `top` 是确定的、高度是 auto，两条都满足时 `bottom` 不产生约束，
 *     面板会从 top 往下铺满而不是贴着锚点往上长；
 *   · static（两者皆无）：只有 `bottom` 起作用。
 */
'.ss-panel {',
'  position: fixed; top: auto; left: auto; bottom: auto; z-index: 1100;',
'  box-sizing: border-box; display: flex; flex-direction: column;',
'  width: min(340px, calc(100vw - 24px));',
'  padding: 12px;',
  /* 双层兜底，理由见 `.ss-panel` 规则上方的「抬升面 token 的分界线」。 */
'  background: var(--dsw-menu-surface-fill, var(--dsw-alias-bg-layer-2, #fff));',
'  backdrop-filter: var(--dsw-menu-backdrop-filter, none);',
'  -webkit-backdrop-filter: var(--dsw-menu-backdrop-filter, none);',
'  border: 0; border-radius: var(--dsw-radius-lg, 16px);',
'  box-shadow: var(--dsw-elevation-prominent);',
  /* 描边与阴影同变量：--dsw-elevation-prominent 自身含 --dsw-elevation-stroke，
     这里只需给 stroke 颜色。官方 schedule/input-trigger/subagent 三个包一致取 l1。 */
'  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);',
'  color: var(--dsw-alias-label-secondary);',
'  font-size: 12px; line-height: 20px; font-family: var(--dsw-font-family);',
'}',
/* 上面三档共处一条规则：行内值优先，CSS 只负责「没被行内覆盖时」的缺省。 */
'.ss-panel-header {',
'  display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;',
'}',
'.ss-panel-title {',
'  font-weight: 500; font-size: 13px;',
'  display: inline-flex; align-items: center; gap: 6px;',
'  color: var(--dsw-alias-label-primary);',
'}',
'.ss-panel-close {',
'  width: 24px; height: 24px; border: none; background: transparent;',
'  cursor: pointer; color: var(--dsw-alias-label-tertiary);',
'  border-radius: 999px; corner-shape: round; display: grid; place-items: center; padding: 0;',
'}',
'@media (hover: hover) {',
'  .ss-panel-close:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); }',
'}',
'.ss-panel-close:focus-visible {',
'  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px;',
'}',
'',
/* ==================== 快捷芯片（单视图，无 tab） ==================== */
'.ss-quick-grid {',
'  display: grid; grid-template-columns: 1fr 1fr; gap: 6px;',
'}',
/* 几何对齐官方 `Button.module.css` 的 `.sm` + `.outline`：28px 高、`padding: 0 10px`、
   `radius-sm`；描边走官方那套「0.5px 透明边框 + inset 阴影画线」——fractional 宽度下
   inset 阴影才不断线。选中态（`.ss-active`）是本插件自有语义，官方 outline 没有。 */
'.ss-quick-chip {',
'  height: 28px; padding: 0 10px;',
'  border: 0.5px solid transparent;',
'  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);',
'  border-radius: var(--dsw-radius-sm, 8px);',
'  background: transparent; color: var(--dsw-alias-label-secondary);',
'  cursor: pointer; font-size: 12px; line-height: 18px; font-family: var(--dsw-font-family);',
'  transition: color var(--ds-transition-duration-fast) var(--ds-ease-in-out),',
'              border-color var(--ds-transition-duration-fast) var(--ds-ease-in-out),',
'              background var(--ds-transition-duration-fast) var(--ds-ease-in-out);',
'}',
'@media (hover: hover) {',
'  .ss-quick-chip:hover { color: var(--dsw-alias-label-primary); box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-label-dimmed); }',
'}',
'.ss-quick-chip.ss-active {',
'  background: var(--dsw-alias-interactive-bg-active);',
'  color: var(--dsw-alias-brand-primary);',
'  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-brand-primary);',
'}',
'.ss-quick-chip:focus-visible {',
'  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px;',
'}',
'.ss-custom-row {',
'  display: flex; gap: 6px; margin-top: 8px;',
'}',
'.ss-custom-row .ss-input { flex: 1; min-width: 0; }',
'.ss-tasklist-head { margin-top: 10px; }',
'',
/* ==================== 表单字段 ==================== */
/* 对齐官方 fields.module.css：column 布局、label 在上 13px/500，字段间无分隔线 */
'.ss-field {',
'  display: flex; flex-direction: column; gap: 6px; padding: 12px 0;',
'}',
/* 对齐官方 `fields.module.css:.input`：34px 高、`padding: 0 12px`、`border-l4`、`radius-md`。
   **不写 `flex`**：官方那条也没有。字段容器是纵向 flex，`flex: 1` 等于 `flex-basis: 0%`
   作用在高度上，会把定高压成内容高（实测 19px）—— 之前靠 `min-height: 36px` 挡着才没塌，
   换成 `height` 就露出来了。需要撑满的那一行有自己的 `.ss-custom-row .ss-input { flex: 1 }`。 */
'.ss-input {',
'  height: 34px; padding: 0 12px;',
'  border: .5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md, 12px);',
'  background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary);',
'  font: inherit; font-size: 13px; line-height: 1.5;',
'  flex: none; min-width: 0; width: 100%; box-sizing: border-box;',
'}',
'.ss-input:focus-visible {',
'  outline: none; border-color: var(--dsw-alias-state-business-primary);',
'}',
'.ss-input:disabled { color: var(--dsw-alias-label-tertiary); cursor: default; }',
'.ss-input.ss-inputInvalid { border-color: var(--dsw-alias-state-error-primary); }',
'',
/* 自绘枚举下拉（时钟图标风格：选项里要画图标预览，原生 <option> 放不了 SVG）。 */
'.ss-select { position: relative; }',
'.ss-select-trigger {',
'  display: flex; align-items: center; justify-content: space-between; gap: 8px; text-align: left; cursor: pointer;',
'}',
'.ss-select-trigger:disabled { cursor: default; }',
'.ss-select-value { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }',
'.ss-select-valueText { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
'.ss-select-chevron { flex: none; color: var(--dsw-alias-label-tertiary); transition: transform var(--ds-transition-duration-fast) var(--ds-ease-in-out); }',
'.ss-select-chevronOpen { transform: rotate(180deg); }',
/* 不透明底：菜单紧贴表单字段，透出下面一行的文字会读不清（与 .ss-input 同款底）。 */
/*
 * 卡片材质与放置对齐官方 `Menu.module.css` 的 `.list`（issue #244 第二批，裁决为 B：
 * 只对齐材质与放置，不动 listbox 语义、不牺牲示意图预览）：
 *  - `--dsw-elevation-stroke-color: border-l1` —— 不提就继承 `:root` 的 `l4`，于是这张卡的
 *    描边比 app 里任何菜单都浅，是这一处最明显的「不像同一族」；
 *  - 底色**不跟随**官方的半透明材质（理由见规则里的注释：贴表单字段会透字）；
 *  - 滚动条按官方口径重绑 l2（抬升面上用基面 thumb 会在菜单上显得突兀）；
 *  - `max-height` + `overflow-y`：行数多或视口窄时不再溢出视口（原来完全没有）。
 * 有意保留：`left/right: 0` 的贴触发器宽度（官方是 `min-width: 144px` 的固定下限），
 * 以及 `gap: 2px` 的行距 —— 本卡的行是示意图 + 文字，与纯文字菜单行不同。
 */
/* 位置由组件按触发器矩形现算（portal 到 body + `position: fixed`），这几条规则里
   不再写 absolute 的 top/left/right —— fixed 坐标会被 `right: 0` 拉回触发器右侧。 */
'.ss-select-menu {',
'  z-index: 1100;',
'  display: flex; flex-direction: column; gap: 2px; padding: 4px;',
'  box-sizing: border-box;',
'  max-height: min(240px, calc(100dvh - 24px)); overflow-y: auto;',
'  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);',
'  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2, var(--dsw-alias-interactive-bg-hover));',
'  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2, var(--dsw-alias-interactive-bg-hover));',
/* **底色保持不透明**（有意与官方 `.list` 的半透明材质分开）：
   官方菜单浮在被压暗的面上，半透明只是「透出那层暗底」；本卡紧贴表单字段，底下是密集
   正文与开关，半透明底会把下一行文字透上来叠字（实测截图可见「未确认时」压在选项文字上）。
   而且 `backdrop-filter` 不是哪里都渲染：headless shell 的渲染管线直接跳过它，那时半透明
   剩余的就只有「透字」，`@supports` 判为真也救不回来。
   对齐的是**描边、滚动条、max-height、放置**这几项 —— 它们没有这种副作用。 */
'  background: var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-2, #fff));',
'  border-radius: var(--dsw-radius-md, 12px);',
'  box-shadow: var(--dsw-elevation-prominent);',
'}',
'.ss-select-option {',
'  display: flex; align-items: center; gap: 8px; width: 100%; box-sizing: border-box;',
'  padding: 8px 10px; border: none; background: none; cursor: pointer; text-align: left;',
'  color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 1.5;',
'  border-radius: var(--dsw-radius-sm, 8px);',
'}',
'@media (hover: hover) {',
'  .ss-select-option:hover, .ss-select-option[data-active="true"] { background: var(--dsw-alias-interactive-bg-hover); }',
'}',
'.ss-select-option[aria-selected="true"] { font-weight: 500; }',
'.ss-select-option:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }',
'.ss-select-optionText { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
'.ss-select-check { flex: none; color: var(--dsw-alias-label-primary); }',
'@media (prefers-reduced-motion: reduce) { .ss-select-chevron { transition: none; } }',
/* 下拉选项内的示意图（设置卡其余枚举）：都用宿主 token，不引入新语义色。 */
'.ss-pv-bar {',
'  display: inline-block; flex: none; width: 64px; height: 8px; box-sizing: border-box;',
'  border: .5px solid var(--dsw-alias-border-l1); border-radius: 8px;',
'  background: var(--dsw-alias-bg-base); overflow: hidden;',
'}',
'.ss-pv-barFill { display: block; height: 100%; width: 55%; border-radius: inherit; background: var(--dsw-alias-brand-primary); }',
'.ss-pv-bar[data-bar-style="classic"] {',
'  height: 6px; border: none; border-radius: 999px; corner-shape: round;',
'  background: var(--dsw-alias-interactive-bg-hover);',
'}',
'.ss-pv-bubble {',
'  position: relative; display: inline-flex; flex: none; align-items: center; justify-content: center;',
'  width: 64px; height: 28px; color: var(--dsw-alias-label-tertiary);',
'}',
'.ss-pv-bubbleBody {',
'  width: 36px; height: 14px; box-sizing: border-box; border-radius: 7px;',
'  background: var(--dsw-alias-interactive-bg-hover); border: .5px solid var(--dsw-alias-border-l2);',
'}',
'.ss-pv-bubbleMark { position: absolute; display: inline-flex; top: 50%; transform: translateY(-50%); }',
'.ss-pv-bubble[data-marker="left"] .ss-pv-bubbleMark,',
'.ss-pv-bubble[data-marker="hover"] .ss-pv-bubbleMark { left: 2px; }',
'.ss-pv-bubble[data-marker="hover"] .ss-pv-bubbleMark { opacity: 0.35; }',
'.ss-pv-bubble[data-marker="meta"] .ss-pv-bubbleBody { transform: translateY(4px); }',
'.ss-pv-bubble[data-marker="meta"] .ss-pv-bubbleMark { top: 0; left: 50%; transform: translate(-50%, 0); }',
'.ss-pv-bubble[data-marker="off"] .ss-pv-bubbleMark { display: none; }',
'.ss-pv-composer {',
'  display: inline-flex; flex: none; align-items: center; gap: 4px;',
'  width: 64px; height: 20px; box-sizing: border-box; padding: 0 4px;',
'  border: .5px solid var(--dsw-alias-border-l2); border-radius: 6px;',
'  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-tertiary);',
'}',
'.ss-pv-composerField { flex: 1; height: 8px; border-radius: 4px; background: var(--dsw-alias-interactive-bg-hover); }',
'.ss-pv-composerClock { flex: none; }',
'.ss-pv-composer[data-placement="left"] { flex-direction: row-reverse; }',
'.ss-pv-row {',
'  display: inline-flex; flex: none; align-items: center; gap: 4px;',
'  width: 64px; height: 20px; box-sizing: border-box; padding: 0 4px;',
'  border: .5px solid var(--dsw-alias-border-l2); border-radius: 6px;',
'  background: var(--dsw-alias-bg-base);',
'}',
'.ss-pv-rowDot { flex: none; width: 5px; height: 5px; border-radius: 6px; corner-shape: round; background: var(--dsw-alias-label-dimmed); }',
'.ss-pv-rowLabel { flex: 1; height: 6px; border-radius: 3px; background: var(--dsw-alias-interactive-bg-hover); }',
'.ss-pv-rowBadge { display: inline-flex; flex: none; color: var(--dsw-alias-state-business-primary); }',
'.ss-pv-row[data-presence="off"] .ss-pv-rowBadge { display: none; }',
'',
/* ==================== 任务列表 ==================== */
'.ss-tasks { max-height: 160px; overflow-y: auto; margin-bottom: 8px; }',
'.ss-task {',
'  display: flex; align-items: center; gap: 8px; padding: 5px 6px;',
'  border-radius: 4px; font-size: 12px;',
'  transition: background var(--ds-transition-duration-fast) var(--ds-ease-in-out);',
'}',
'@media (hover: hover) {',
'  .ss-task:hover { background: var(--dsw-alias-interactive-bg-hover); }',
'}',
'.ss-dot { width: 6px; height: 6px; border-radius: 999px; corner-shape: round; flex: none; }',
'.ss-dot.scheduled { background: var(--dsw-alias-brand-primary); }',
'.ss-dot.overdue { background: var(--dsw-alias-label-secondary); }',
'.ss-dot.delivered { background: var(--dsw-alias-state-success-primary); }',
'.ss-dot.cancelled { background: var(--dsw-alias-label-dimmed); }',
'.ss-task-main { flex: 1; min-width: 0; }',
'.ss-task-time { color: var(--dsw-alias-label-tertiary); font-size: 11px; }',
'.ss-task-prompt {',
'  color: var(--dsw-alias-label-primary);',
'  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;',
'}',
'.ss-task.cancelled .ss-task-prompt,',
'.ss-task.cancelled .ss-task-time {',
'  text-decoration: line-through; color: var(--dsw-alias-label-dimmed);',
'}',
'.ss-task-del {',
'  flex: none; width: 20px; height: 20px; border: none; background: transparent;',
'  cursor: pointer; color: var(--dsw-alias-label-tertiary);',
'  border-radius: 6px; display: grid; place-items: center; padding: 0;',
'  opacity: 0;',
'  transition: opacity var(--ds-transition-duration-fast) var(--ds-ease-in-out),',
'              background var(--ds-transition-duration-fast) var(--ds-ease-in-out),',
'              color var(--ds-transition-duration-fast) var(--ds-ease-in-out);',
'}',
'@media (hover: hover) {',
'  .ss-task:hover .ss-task-del { opacity: 1; }',
'  .ss-task-del:hover { background: var(--dsw-alias-interactive-bg-hover-danger); color: var(--dsw-alias-state-error-secondary); }',
'}',
'.ss-task-del:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); opacity: 1; }',
'.ss-empty {',
'  color: var(--dsw-alias-label-tertiary); text-align: center;',
'  padding: 10px 0; font-size: 12px;',
'}',
'',
/* ==================== 底部操作栏 ==================== */
/* 对齐官方按钮规格：radius 8、padding 5px 14px、13px、disabled opacity .4 */
'.ss-footer { display: flex; gap: 8px; align-items: center; }',
'.ss-confirm {',
'  flex: 1; appearance: none; border: 1px solid transparent; border-radius: var(--dsw-radius-md, 12px);',
'  padding: 5px 14px; cursor: pointer;',
'  background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-3);',
'  font-size: 13px; line-height: 1.5;',
'  transition: background var(--ds-transition-duration-fast) var(--ds-ease-in-out);',
'  font-family: var(--dsw-font-family);',
'}',
'@media (hover: hover) {',
'  .ss-confirm:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }',
'}',
'.ss-confirm:disabled { opacity: 0.4; cursor: default; }',
'.ss-confirm:focus-visible {',
'  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px;',
'}',
'',
/* ==================== 错误提示 ==================== */
/* 对齐官方：纯文字色、无背景色块；hint 12px */
'.ss-error {',
'  color: var(--dsw-alias-state-error-primary); font-size: 12px;',
'  line-height: 1.5; margin: 0;',
'}',
'.ss-hint { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 1.5; margin: 0; }',
'',
/* ==================== 侧栏会话行「定时状态」badge（docs/ui/09 路线 B） ==================== */
/* 紫为定时专属（浅深通用，对白/深底对比均 ≥3:1）；urgent/overdue 复用宿主 warn/error 别名。 */
'.ss-presence { display: inline-flex; flex: none; color: #8b5cf6; }',
'.ss-presence-beside { margin-left: 4px; }',
'',
/* ── 旧版点阵时钟（classic） ── */
'.ss-presence rect { fill: currentColor; }',
'.ss-presence .ss-presence-ring { opacity: 0.8; animation: ss-presence-breathe 2.4s var(--ds-ease-in-out, ease-in-out) infinite; }',
'.ss-presence .ss-presence-hand { opacity: 1; }',
'.ss-presence[data-state="urgent"] .ss-presence-ring { animation-name: ss-presence-pulse; animation-duration: 0.9s; }',
'.ss-presence[data-state="overdue"] .ss-presence-ring { animation: none; }',
'',
/*  新版描边时钟（modern）— 对齐 DSH 官方 spinner 样式 ── */
/* 双环：track 恒定为底（给出「总窗口」的视觉参照），prog 是从 12 点起的进度弧。
   无从算进度时 JS 把 prog 置为 display:none —— 此时视觉与改造前的单环完全一致。 */
'.ss-presence .ss-clock-track {',
'  fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round;',
'  opacity: 0.25; animation: ss-clock-breathe 2.4s var(--ds-ease-in-out, ease-in-out) infinite;',
'}',
'.ss-presence .ss-clock-prog {',
'  fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round;',
'  opacity: 1; transition: stroke-dashoffset 0.5s var(--ds-ease-in-out, ease-in-out);',
'}',
'.ss-presence .ss-clock-hand { stroke: currentColor; stroke-width: 2; stroke-linecap: round; }',
'.ss-presence .ss-clock-hand-h { opacity: 1; }',
'.ss-presence .ss-clock-hand-m { opacity: 0.85; }',
/* ── 官方描边时钟（official）— 对齐 DSH 0.3.0 clock-outline 的 16 体系 ── */
/* 通用 .ss-clock-* 规则给的是 modern 的 2 单位圆头描边；official 覆盖为 1px、平头指针，
   进度弧保持圆头（与演示页一致）。描边粗细在 SVG 上另有 vector-effect="non-scaling-stroke"，
   所以 14px 渲染时仍是实打实的 1px。三态颜色与动画沿用上面的通用规则。 */
'.ss-presence[data-icon="official"] .ss-clock-track { stroke-width: 1; stroke-linecap: butt; }',
'.ss-presence[data-icon="official"] .ss-clock-prog { stroke-width: 1; }',
'.ss-presence[data-icon="official"] .ss-clock-hand { stroke-width: 1; stroke-linecap: butt; fill: none; }',
/* urgent 只脉冲底环：进度弧承载确定信息，跟着闪会让比例不可读。 */
'.ss-presence[data-state="urgent"] .ss-clock-track { animation-name: ss-clock-pulse; animation-duration: 0.9s; }',
'.ss-presence[data-state="overdue"] .ss-clock-track { animation: none; opacity: 1; }',
'',
/* ── 三态颜色 ── */
'.ss-presence[data-state="urgent"] { color: var(--dsw-alias-state-warn-secondary); }',
'.ss-presence[data-state="overdue"] { color: var(--dsw-alias-label-secondary); }',
'',
/* ── 动画关键帧 ── */
'@keyframes ss-presence-breathe { 0%, 100% { opacity: 0.65; } 50% { opacity: 1; } }',
'@keyframes ss-presence-pulse { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }',
'@keyframes ss-clock-breathe { 0%, 100% { opacity: 0.65; } 50% { opacity: 1; } }',
'@keyframes ss-clock-pulse { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }',
'@media (prefers-reduced-motion: reduce) {',
'  .ss-presence .ss-presence-ring { animation: none; }',
'  .ss-presence .ss-clock-track { animation: none; }',
  /* 减少动效：进度弧的位移过渡也一并停，避免"进度自己在爬"的观感。 */
'  .ss-presence .ss-clock-prog { transition: none; }',
'}',
'',
/* ==================== 悬浮卡片状态行增补（issue #4） ==================== */
/* 与宿主 .hoverStatus 行严格同构。宿主 StateDot 实测结构（dsh-client-ui-primitives
   的 ._dot_* 运行时样式，10×10 relative + ::before 10px/inset:0 + ::after 6px/inset:2px，
   两层同色 → 视觉直径约 8px）：本插件按下述同样的双层写法自绘，避免复用其构建期 hash
   类名（_dot_xxxxxx_n 不稳定，宿主升级会静默失效）。
   颜色跟随宿主语义色板，不引入插件专属色——文案已说明是定时提醒，点不必再承担
   「区分来源」的职责；混入第五种颜色反而与宿主 warning 语义撞车。

   颜色一律引宿主 token（issue #241 已把此前的硬编码色值全部换掉）：
     - 行文字与状态点基础色 → --dsw-static-neutral-bluish-400（两主题都 = #adb2b8）；
     - urgent → --dsw-alias-state-warn-primary（两主题都 = amber-500 = #f59e0b）；
     - overdue → --dsw-alias-label-secondary（中性灰）：到点只表示「等待当前长轮次或
       会话空闲后发送」，不是失败，不再用 error 红色（长轮次运行中提醒 overdue 数小时
       会把正常等待误报成错误）。

   ⚠️ 四处都写了 `var(--token, #原值)` 的**兜底值**：这些 alias token 在最早几代宿主
   里可能不存在，缺兜底时整条声明会被丢弃、颜色回落到继承正文色（那比色差严重得多）。
   守护断言见 tests/styles-ghost-tokens.test.ts（"只许做兜底值"）。 */
'.ss-hover-status {',
'  display: flex; align-items: center; gap: 8px;',
'  color: var(--dsw-static-neutral-bluish-400, #adb2b8); font-size: 12px; line-height: 20px;',
'}',
/* 状态点：宿主同款双层结构。关键——::before 是 10% 透明度的**光晕**，
   不是实心外环；::after 才是 6px 实心核心。若 ::before 不设 opacity，
   它会盖住核心并渲染成 10px 实心圆（比宿主明显偏大偏实）。 */
'.ss-hover-status-dot {',
'  position: relative; display: block; flex: none;',
'  width: 10px; height: 10px;',
'  color: var(--dsw-static-neutral-bluish-400, #adb2b8);',
'}',
/* 官方 `StateDot.module.css` 只有一层：`::after { inset: 20% }`（10px 盒上等于 2px）。
   早先那圈 `::before { inset: 0; opacity: .1 }` 光晕从 0.1.7-rc.1 起就不在官方壳里了，
   留着等于在**每一代**宿主上都多画一圈。 */
'.ss-hover-status-dot::after {',
'  content: ""; position: absolute; border-radius: 50%; corner-shape: round; background: currentColor;',
'  inset: 2px;',
'}',
/* 语义映射（对齐宿主 done/ongoing/warning/error 四态色值）：
   scheduled → ongoing 灰（中性：已排期，无紧迫性）
   urgent    → warning 琥珀（≤5min 即将触发）
   overdue   → error 红（已到期，等待会话空闲发送） */
'.ss-hover-status[data-state="urgent"] .ss-hover-status-dot { color: var(--dsw-alias-state-warn-primary, #f59e0b); }',
'.ss-hover-status[data-state="overdue"] .ss-hover-status-dot { color: var(--dsw-alias-label-secondary, #adb2b8); }',
'',
/* ==================== 设置页（定时提醒表单） ==================== */
/* 视觉对齐官方 SettingsForm（dsh-client-ui-primitives）：裸表单，无卡片容器，
   字段按 section 分组，每组有标题，底部保存按钮。类名统一 ss- 前缀。 */
'.ss-settings-form {',
'  display: flex; flex-direction: column;',
'}',
/* Section 分组（对齐官方 AZSXYW_section 结构） */
'.ss-section {',
'  padding: 16px 0;',
'}',
'.ss-section-heading {',
'  margin: 0; font-size: 13px; font-weight: 600; line-height: 1.5;',
'  color: var(--dsw-alias-label-primary);',
'}',
'.ss-section-fields {',
'  display: flex; flex-direction: column;',
'}',
/* 可折叠段（`collapsible: true`，目前只有「外观」）。
   它和常开段长得一样的旧形态，收起时只是一行弱化标题、展开后 7 个字段也没有边界，
   用户看不出「这是一组包含多项的折叠段」。现在参照官方 FoldSection（标题 label-primary
   + 下挂字段）与设置卡面（settings-card-fill / stroke，老代次缺 token 时退回
   bg-layer-2 / border-l4）把它围成一层轻卡片：
   - 折叠头与常开段标题同级（13px/600、label-primary），右侧给一项数摘要（12px、
     label-tertiary），收起时也能看出里面有几项；
   - 展开后字段区顶部加一条细线，把「头」与「这一组字段」分成两截；
   - 卡面与折叠头共用 radius token（老代次缺 token 时靠兜底值，不会变直角）；
   - 悬停才给 interactive-bg-hover 底色，触屏上不残留 hover；
   - 箭头默认 opacity .65、悬停到 1、展开 rotate(180deg)。 */
'.ss-sectionCollapsible {',
'  margin: 16px 0; padding: 4px;',
'  border: .5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l4));',
'  border-radius: var(--dsw-radius-md, 12px);',
'  background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-2));',
'}',
'.ss-section-toggle {',
'  appearance: none; width: 100%; font: inherit; background: none; border: 0; text-align: left;',
'  cursor: pointer; display: flex; align-items: center; gap: 8px;',
'  color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 600;',
'  line-height: 24px; padding: 6px 8px; border-radius: var(--dsw-radius-sm, 8px);',
'  transition: background-color 100ms ease;',
'}',
'@media (hover: hover) {',
'  .ss-section-toggle:hover { background: var(--dsw-alias-interactive-bg-hover); }',
'  .ss-section-toggle:hover .ss-section-chevron { opacity: 1; }',
'}',
'.ss-section-toggle:focus-visible {',
'  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));',
'  outline-offset: -2px;',
'}',
'.ss-section-toggleText { min-width: 0; }',
'.ss-section-toggleMeta {',
'  margin-left: auto; flex: none;',
'  color: var(--dsw-alias-label-tertiary); font-size: 12px; font-weight: 400; line-height: 18px;',
'}',
'.ss-section-chevron {',
'  color: inherit; opacity: 0.65; flex: none;',
'  transition: transform 160ms ease, opacity 100ms ease;',
'}',
'.ss-section-chevronOpen { transform: rotate(180deg); }',
/* 展开后的字段区要与折叠头文字左对齐：卡面 4px + 折叠头 8px = 12px，正文补 8px；
   顶部细线把「折叠头」与「这一组字段」在卡内分成两截。 */
'.ss-sectionCollapsible .ss-section-fields { padding: 0 8px 4px; margin-top: 4px; border-top: .5px solid var(--dsw-alias-border-l1); }',
'@media (prefers-reduced-motion: reduce) {',
'  .ss-section-toggle, .ss-section-chevron { transition: none; }',
'}',

/* 紧凑字段并排（对齐官方 hF0LTq_limits 网格：两等宽列、间距 16px） */
/*
 * ⚠️ `[hidden]` 必须**显式**压回 `display: none`。
 *
 * 浏览器对 `[hidden]` 的默认样式是 `display: none`，但它的优先级只是**元素类型选择器**
 * 那一档；上面 `.ss-section-fields { display: flex }` 是类选择器，优先级更高，
 * 于是 `hidden` 属性形同虚设——DOM 上 `body.hidden === true`、视觉上字段全在。
 *
 * 这个坑只在真机暴露：测试断言的是 `props.hidden === true`（属性确实设对了），
 * 而截图里外观段明明是「折叠」态却列出全部 6 个字段。所以规则得补在这里，
 * 而不是靠「记得把 hidden 加进 props」。
 */
'.ss-section-fields[hidden] {',
'  display: none;',
'}',

'.ss-section-fieldsGrid {',
'  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px;',
'}',
/* 帮助按钮（对齐官方 _helpButton_：24×24、radius 8px、12px 圆圈问号图标） */
'.ss-help-btn {',
'  width: 24px; height: 24px; padding: 0; flex: none;',
'  display: inline-flex; align-items: center; justify-content: center;',
'  background: none; border: none; border-radius: 8px; cursor: pointer;',
'  color: var(--dsw-alias-label-tertiary);',
'}',
'@media (hover: hover) {',
'  .ss-help-btn:hover, .ss-help-btnOpen { color: var(--dsw-alias-label-secondary); }',
'}',
'.ss-help-btn:focus-visible {',
'  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px;',
'}',
/* 展开后的说明区（对齐官方 _help_：12px / 1.6 行高、顶部 10px、次级文字色） */
'.ss-help {',
'  margin: 0; padding: 10px 0 0; font-size: 12px; line-height: 1.6;',
'  color: var(--dsw-alias-label-secondary);',
'}',
'.ss-help p { margin: 0; }',
/* Toggle 行（对齐官方子智能体插件的开关行：label 左 + switch 右） */
'.ss-toggle-row {',
'  display: flex; align-items: center; justify-content: space-between;',
'  gap: 16px;',
'}',
'.ss-toggle-label {',
'  flex: 1; min-width: 0; font-size: 13px; font-weight: 500; line-height: 1.5;',
'  color: var(--dsw-alias-label-primary);',
'}',
/* 开关：轨道与 thumb 都按官方 Switch.module.css 取值（issue #241、#244）。
   - 轨道未勾选态是官方 `border-l3`（半透明凹槽），不是模块底色 bg-module-platform；
     勾选态取官方 `brand-primary`：浅色 #0f1115（近黑）/ 深色 #f9fafb（近白），
     即「黑/白实心胶囊」。此前用 state-business-primary 是蓝色胶囊，与官方不是配色微差
     而是两种观感（#244 修掉）。
   - thumb **不是**固定白色：默认（勾选态）取 `label-primary-foreground`，
     未勾选态由 `[aria-checked="false"]` 覆盖取 `switch-thumb`。深色主题下两者
     分别是 #0f1115（近黑）与 #adb2b8（灰），只有浅色主题才都是 #fff。
   各处都带兜底：这些 alias 在最早几代宿主里可能缺失，裸 token 会让整条声明失效。
   兜底一律取浅色主题的值（与其他兜底的取值口径一致）。 */
'.ss-toggle-switch {',
'  position: relative; width: 36px; height: 20px; flex: none;',
'  background: var(--dsw-alias-border-l3, rgba(0, 0, 0, .12)); border-radius: 999px; corner-shape: round;',
'  cursor: pointer; transition: background var(--ds-transition-duration-fast) var(--ds-ease-in-out);',
'  border: none; padding: 0;',
'}',
/* 勾选态轨道：官方 `.switch[aria-checked='true']` 用 brand-primary（近黑/近白实心胶囊）。
   带兜底取浅色值 #0f1115（契约 §2/§7「无裸 token」）。 */
'.ss-toggle-switch[aria-checked="true"] { background: var(--dsw-alias-brand-primary, #0f1115); }',
'.ss-toggle-switch::after {',
'  content: ""; position: absolute; top: 2px; left: 2px;',
'  width: 16px; height: 16px; border-radius: 999px; corner-shape: round;',
'  background: var(--dsw-alias-label-primary-foreground, #fff); transition: transform var(--ds-transition-duration-fast) var(--ds-ease-in-out);',
'}',
/* 顺序与官方一致：基础规则给勾选态，`[aria-checked="false"]` 覆盖未勾选态。 */
'.ss-toggle-switch[aria-checked="false"]::after { background: var(--dsw-alias-switch-thumb, #fff); }',
'.ss-toggle-switch[aria-checked="true"]::after { transform: translateX(16px); }',
/* 禁用态：官方 `.switch:disabled` 是 opacity .5（插件此前为 .4，见 #244）。 */
'.ss-toggle-switch:disabled { opacity: 0.5; cursor: default; }',
'.ss-toggle-switch:focus-visible {',
'  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px;',
'}',
'.ss-toggle-description {',
'  margin: 0; padding: 0 0 12px; font-size: 12px; line-height: 1.6;',
'  color: var(--dsw-alias-label-secondary);',
'}',
'.ss-label-group {',
'  display: flex; align-items: center; gap: 4px; flex: 1; min-width: 0;',
'}',
'.ss-card-fieldHead { align-items: center; gap: 8px; display: flex; }',
'.ss-card-label {',
'  min-width: 0; color: var(--dsw-alias-label-primary); flex: 1;',
'  font-size: 13px; font-weight: 500; line-height: 1.5;',
'}',
'.ss-card-badges { align-items: center; gap: 8px; display: inline-flex; }',
'.ss-card-badge {',
'  white-space: nowrap; background: var(--dsw-alias-bg-module-platform);',
'  color: var(--dsw-alias-label-secondary); border-radius: 999px; corner-shape: round;',
'  padding: 1px 8px; font-size: 11px; font-weight: 500; line-height: 17px;',
'}',
'.ss-card-reset {',
'  font: inherit; color: var(--dsw-alias-label-secondary); cursor: pointer;',
'  background: none; border: none; padding: 0; font-size: 12px; line-height: 1.5;',
'}',
'@media (hover: hover) {',
'  .ss-card-reset:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }',
'}',
'.ss-card-reset:disabled { cursor: default; }',
'.ss-card-invalid { color: var(--dsw-alias-state-error-primary); margin: 0; font-size: 12px; line-height: 1.5; }',
/*
 * 选项风险提示（steer 可能被回合启动吞掉 / discard 会让静默丢失复活）。
 * 常驻显示而非 tooltip：这几项配置的后果是"静默失败"，藏在悬浮提示里等于没有。
 */
'.ss-card-risk {',
'  margin: 6px 0 0; padding: 6px 9px; border-radius: 6px;',
'  font-size: 12px; line-height: 1.55;',
'  color: var(--dsw-alias-state-warn-secondary);',
'  background: color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 12%, transparent);',
'  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-secondary) 30%, transparent);',
'}',
/*
 * 联动锁说明（§6.3：maxPromptChars 因「允许长文本」关闭而不可编辑）。
 * 与 .ss-card-risk 区分：那是**后果警告**（会静默丢数据），故用 warn 色 + 底色框；
 * 这里只是「为什么现在不能改」的中性说明，用次级文字色、无底色，避免把
 * 一个正常状态渲染成像是出错了。常驻而非 tooltip：disabled 控件上的 title
 * 在多数浏览器里不触发，等于没有提示。
 */
'.ss-card-gate {',
'  margin: 0; font-size: 12px; line-height: 1.5;',
'  color: var(--dsw-alias-label-tertiary);',
'}',
'.ss-card-footer {',
'  justify-content: flex-start; align-items: center; gap: 8px;',
'  padding-top: 16px; display: flex;',
'}',
'.ss-card-failed {',
'  min-width: 0; color: var(--dsw-alias-state-error-primary); flex: 1; margin: 0;',
'  font-size: 12px; line-height: 1.5;',
'}',
'.ss-card-discard, .ss-card-save {',
'  appearance: none; font: inherit; cursor: pointer;',
'  border: 1px solid transparent; border-radius: var(--dsw-radius-md, 12px);',
'  padding: 5px 14px; font-size: 13px; line-height: 1.5;',
'}',
'.ss-card-discard { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); background: none; }',
'@media (hover: hover) {',
'  .ss-card-discard:hover:not(:disabled) { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-dimmed); }',
'}',
'.ss-card-save { background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-3); }',
'@media (hover: hover) {',
'  .ss-card-save:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }',
'}',
'.ss-card-discard:disabled, .ss-card-save:disabled { opacity: 0.4; cursor: default; }',
'.ss-card-discard:focus-visible, .ss-card-save:focus-visible {',
'  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px;',
'}',
/* Section Beta 徽标（对齐官方 Tag tone="info" 样式：无 border、10% 背景透明度） */
'.ss-section-beta {',
'  display: inline-flex; align-items: center;',
'  padding: 1px 8px; margin-left: 8px;',
'  font-size: 11px; font-weight: 500; line-height: 17px;',
'  color: var(--dsw-alias-state-business-primary);',
'  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent);',
'  border-radius: 999px; corner-shape: round; white-space: nowrap;',
'}',
/* ==================== 定时消息气泡标记（issue #112） ==================== */
/* issue #19：不再接管整行，只在官方 userRow 的 renderFactorySlot 输出外叠一层。 */
'.ss-later-main { display: flex; align-items: flex-start; justify-content: flex-end; gap: 8px; width: 100%; }',
/* meta：标记文案 + 官方气泡栈纵排；宽度吃满 userRow，官方 userStack 的 82% 上限口径不变。 */
'.ss-later-meta-col { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; width: 100%; }',
/* left / hover：气泡左外侧的钟。margin-top 由组件按附件行高度现算（默认 13px）。 */
'.ss-later-mark { position: relative; flex: none; display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; margin-top: 13px; color: var(--dsw-alias-label-tertiary); }',
'@media (hover: hover) {',
'  .ss-later-mark:hover { color: var(--dsw-alias-label-secondary); }',
'}',
/* meta：气泡上方一行 12px 文案；16px 行高 + 6px 间距 - 4px 负边距 = 总高 +18px。 */
'.ss-later-meta { display: flex; align-items: center; gap: 6px; align-self: flex-end; margin-bottom: -4px; font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-tertiary); }',
'.ss-later-meta svg { width: 13px; height: 13px; }',
/* hover：默认隐形，行悬停 / 聚焦淡入；触屏没有 hover，常显。 */
'.ss-later-mark[data-ss-hover="1"] { opacity: 0; transition: opacity 120ms ease; }',
'@media (hover: hover) {',
'  :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]):hover .ss-later-mark[data-ss-hover="1"], :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]):focus-within .ss-later-mark[data-ss-hover="1"] { opacity: 1; }',
'}',
'@media (hover: none) { .ss-later-mark[data-ss-hover="1"] { opacity: 1; } }',
/* 时钟现在可聚焦（openOnClick 固定气泡要靠 `:focus-within` 维持可见性），
   所以要有契约 §4 那种焦点环，否则点下去没有任何视觉反馈。 */
'.ss-later-mark:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px; border-radius: 4px; }',
'@media (prefers-reduced-motion: reduce) { .ss-later-mark[data-ss-hover="1"] { transition: none; } }',
/* 悬浮说明交给官方 `Tooltip`（issue #244 的第二批）：
   `.ss-later-mark[data-tip]:hover::after` / `::before` 那套自绘气泡已删 —— 它被关在消息行
   的层叠上下文里（`z-index: 3`）、`nowrap` 无 max-width，长文案会跑出可视区；官方 `Tooltip`
   带 portal、翻转、换行与延迟，且 dock 那边本来就在用它。代价是丢箭头与自研投影
   （`docs/ui/37` §6 那条登记随之作废）。 */
/* ==================== 到点提醒的唤醒行（issue #19 问题二） ==================== */
/*
 * 规格对齐官方 `TurnTriggerNodeView` 的 `.root` / `.header` / `.title` / `.time`
 * （issue #20 报的四处不齐已补齐）：
 *  - 边框 0.5px + `border-l1`、圆角 `radius-xl`、背景 `turn-trigger-bg`：本来就同值；
 *  - **颜色档位**：官方常态是 `label-tertiary`、悬停才升 `label-secondary`，且
 *    `.icon { color: inherit }` 让图标与文字同色。旧写法把悬停档写死成常态、图标
 *    又单独定成 tertiary，等于永久停在 hover 态且图文不同色；
 *  - **hover**：官方 `.root:hover` 换 `turn-trigger-bg-hover` + 100ms 过渡，并用
 *    `prefers-reduced-motion` 关掉。缺了它这行就少了「曾是张可展开卡片」的暗示；
 *  - **时刻**：官方把 `HH:mm` 靠右（`margin-left: auto`）并用 `--dsw-font-xxs-12`，
 *    正文占满左侧；旧写法把时刻混进正文、跟正文字号走；
 *  - **行高**：官方 `.title` 不设 `line-height`（继承正文）。硬编 22px 会在用户把
 *    正文字号调大时挤行 —— `calc(Npx + delta)` 那个写法官方只用在 secondary 档。
 *
 * 有意保留的一处偏离：`radius-xl` 带 `20px` 兜底（官方没带）。#227 的口径一样 ——
 * 老代次一个 radius token 都没有，不带兜底就全变直角（见 dock-official-css 看守）。
 */
'.ss-later-reminder { min-width: 0; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-xl, 20px); background: var(--dsw-alias-turn-trigger-bg, var(--dsw-alias-markdown-code-block)); transition: background-color 100ms ease; }',
/* hover 底包在 `@media (hover: hover)` 里（#228：触屏点完底色残留）。 */
'@media (hover: hover) { .ss-later-reminder:hover { background: var(--dsw-alias-turn-trigger-bg-hover, var(--dsw-alias-interactive-bg-hover)); } }',
'@media (prefers-reduced-motion: reduce) { .ss-later-reminder, .ss-later-reminder-header { transition: none; } }',
/**
 * 头部是 `<button>`，与官方 `.header` 逐项同形：`gap: 10px`、`padding: 12px 16px`、
 * 常态 `label-tertiary`、hover 升 `label-secondary`、`user-select: none`。
 * **标题恒为单行**（`nowrap` + 省略号）是这一条的关键：官方的全文只进折叠体，
 * 行内永远不会被长文本撑成多行（早先那版会把图标挤到第二行）。
 */
'.ss-later-reminder-header { display: flex; align-items: center; gap: 10px; width: 100%; padding: 12px 16px; border: 0; background: none; color: var(--dsw-alias-label-tertiary); transition: color 100ms ease; font: inherit; text-align: left; cursor: pointer; -webkit-user-select: none; user-select: none; }',
'@media (hover: hover) { .ss-later-reminder-header:hover { color: var(--dsw-alias-label-secondary); } }',
'.ss-later-reminder-icon { display: inline-flex; flex: none; color: inherit; }',
'.ss-later-reminder-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--dsh-content-font-size, 14px); }',
'.ss-later-reminder-time { flex: none; margin-left: auto; color: inherit; font: var(--dsw-font-xxs-12); }',
'.ss-later-reminder-chevron, .ss-later-reminder-chevronOpen { flex: none; color: inherit; }',
'.ss-later-reminder-chevronOpen { transform: rotate(180deg); }',
/* 展开体与官方 `.body` / `.content` 同值：左内距 40px 对齐图标列，全文区 240px 可滚。 */
'.ss-later-reminder-body { padding: 0 16px 12px 40px; }',
'.ss-later-reminder-content { max-height: 240px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--dsw-alias-label-secondary); font: var(--dsw-font-xxs-12); }',
].join('\n');

export function injectStyles(): () => void {
  if (typeof document === 'undefined') return () => undefined;
  if (document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`) !== null) {
    return () => undefined;
  }
  const tag = document.createElement('style');
  tag.dataset.plugin = 'dsh-later';
  tag.dataset.pluginCss = STYLE_ID;
  tag.textContent = COMPONENTS;
  document.head.appendChild(tag);
  return () => {
    tag.remove();
  };
}
