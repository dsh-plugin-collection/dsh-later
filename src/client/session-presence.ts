/**
 * 侧栏 presence 的**入口**：装配行内 badge、悬浮卡片状态区、DOM 漂移自检三件事。
 *
 * 本模块原先是一个 836 行的单体，同时干三件各有独立回归测试的活。现已按职责拆成
 * `src/client/presence/` 下的四个模块，**本文件只保留装配线与对外契约**：
 *
 *  - `./presence/host-dom.ts` —— `HOST_DOM` 常量块（本模块对宿主实现的全部假设）+
 *    `sessionIdOfRow` / `sessionIdOfHoverCard` / `sessionIdOfNode`（fiber 反查）。
 *  - `./presence/badge.ts` —— 行内 badge 的注入/重画/进度弧/时钟风格。
 *  - `./presence/hover-card.ts` —— 悬浮卡片的定位、档位分叉、接管/还原。
 *  - `./presence/drift.ts` —— `reportSidebarDrift` 的漂移告警与复位。
 *
 * ⚠️ `mountSessionPresence` 的签名、{@link SessionPresenceOptions} 的形状、返回的 dispose
 * 行为**逐字不变**：`src/client/index.tsx` 与三个回归测试按这个名 import。拆模块是内部
 * 结构的事，对外一个字节都没动。
 *
 * ## 数据源（零宿主改动）
 *
 * `sessions.list` 快照里每行 summary 携带 `projectionValues.userSchedules` ——
 * `session.list` 基线为全会话携带 projections 块（live 走注册表现值、冷会话走持久化投影
 * 缓存），当前打开的会话由 `session/projection` mux 帧实时推进并合入同一快照。
 *
 * ⚠️ 本模块**不直接读** `sessions.list`，而是消费 `src/schedule-summary-store.ts` 的摘要
 * store：store 内部订阅列表变化、周期 `sessions.refresh()`（session.list 读 RPC，不写会话
 * 日志）补时效，并在 30s 状态 tick 上重算 `scheduled/urgent/overdue`。这样「外部插件读到的
 * 摘要」与「本插件侧栏 badge」必然同源（issue #17）；本模块只保留 30s 本地 tick 以刷新
 * 相对时间文案（零网络）。
 *
 * @module dsh-later/client/session-presence
 */
import type { ScheduleSummaryEntry, ScheduleSummaryMap } from './schedule-summary.js';
import type { ScheduleSummaryStore } from './schedule-summary-store.js';
import { dictFor, type SchedStrings } from './locales/ui.js';
import { HOST_DOM } from './presence/host-dom.js';
import { applyBadge, BADGE_CLASS, clearBadges } from './presence/badge.js';
import {
  ADOPTED_ROW_SELECTOR,
  applyHoverCard,
  clearHoverCardLayer,
  HOVER_ROW_CLASS,
} from './presence/hover-card.js';
import { reportSidebarDrift, resetSidebarDrift } from './presence/drift.js';
import {
  resolveClockIconStyle,
  type ClockIconStyle,
  type ResolvedClockIconStyle,
} from './clock-icon-style.js';

/**
 * 时钟图标的三份 glyph 对外导出（`components/SchedulerSettingsCard.tsx` 的预览复用线上
 * badge 的**同一份** SVG，绝不另抄一份）。
 */
export { CLOCK_SVG_CLASSIC, CLOCK_SVG_MODERN, CLOCK_SVG_OFFICIAL } from './presence/badge.js';
/** 时钟风格的设置值与解析类型（实现在 `clock-icon-style.ts`，这里转发给现有调用方）。 */
export type { ClockIconStyle, ResolvedClockIconStyle } from './clock-icon-style.js';

/** 宿主 locale 服务的结构化子集。 */
export interface PresenceLocaleLike {
  getSnapshot(): { active: string };
  subscribe(fn: () => void): () => void;
}

/**
 * 设置面的**订阅子集**（两代轨道形状一致：`settingsScope` 与 `configForms` 都有
 * `getSnapshot` / `subscribe`）。
 *
 * 本模块只订阅、不读快照：风格值经 {@link SessionPresenceOptions.getClockIconStyle}
 * 现读，这里唯一的职责是「设置保存后立刻重扫一次」。
 */
export interface PresenceSettingsLike {
  subscribe(fn: () => void): () => void;
}

/**
 * 侧栏 presence 的档位（issue #193，与 host `Config.presence` 同一个取值域）。
 *
 * - `sidebar-and-hover`：挂载（行内 badge + 悬停卡状态行）。
 * - `off`：**不挂载** —— DOM 上无本插件节点、无 observer、无 30s tick。
 *
 * 由 `index.tsx` 读设置后决定挂不挂，本模块不自己读设置（它与 host 侧的
 * `Config` 是两条轨道，混读会让「谁说了算」变成两处）。
 */
export type PresenceMode = 'sidebar-and-hover' | 'off';

export interface SessionPresenceOptions {
  /**
   * 定时摘要 store（`src/schedule-summary-store.ts`）。本模块**不再**自己读
   * `sessions.list`、也不再自己周期 `refresh()`——数据权威只有一个，外部插件
   * （dsh-group-status）读到的与本插件侧栏 badge 必然一致（issue #17）。
   */
  readonly summary: ScheduleSummaryStore;
  readonly locale?: PresenceLocaleLike;
  /** 获取时钟图标风格的函数（支持动态获取最新设置）。 */
  readonly getClockIconStyle?: () => ClockIconStyle;
  /**
   * 设置保存后的重扫信号（可选）。
   *
   * 时钟风格只影响已注入 badge 的 innerHTML（见 badge 模块的 `applyBadge`），而 badge 是
   * 一次性注入的 DOM，不会因为设置变化自己重画——没有这条订阅时，用户切了风格要刷新
   * 页面才看得到（#200）。`locale` 那条订阅是同一形状的先例：**设置与语言都是
   * 「输入变了、输出要重算」**，归同一条路径。
   */
  readonly settings?: PresenceSettingsLike;
}

/** 扫描去抖（流式输出期间 mutation 密集，合并到每帧级别足够）。 */
const SCAN_DEBOUNCE_MS = 60;
/** badge 状态重算周期（本地时钟，零网络）。 */
const STATE_TICK_MS = 30_000;

/**
 * 取当前摘要索引：先拉最新快照（store 是唯一数据权威），再读缓存。
 */
function currentIndex(summary: ScheduleSummaryStore): ScheduleSummaryMap {
  return summary.getSnapshot();
}

/**
 * 挂载侧栏 badge 层。返回卸载函数（断开 observer、清理定时器/订阅，并移除
 * 已注入的 badge 节点）。
 */
export function mountSessionPresence(options: SessionPresenceOptions): () => void {
  const { summary, locale, getClockIconStyle } = options;
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
    return () => undefined;
  }

  /**
   * 当前渲染用的时钟风格。`auto` 在 index.tsx 里已按宿主代次解析成具体值；这里再兜一次，
   * 让「调用方给了 auto / 没给」都落到新版的旧行为（改造前 auto 就是 modern）。
   */
  const clockStyleOf = (): ResolvedClockIconStyle =>
    resolveClockIconStyle(getClockIconStyle?.());

  let index: ScheduleSummaryMap = new Map<string, ScheduleSummaryEntry>();
  let scanTimer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  const dictForNow = (): SchedStrings => dictFor(locale?.getSnapshot().active);

  /** 全量重扫：重建索引 + 按当前 DOM 对账 badge。 */
  /**
   * 扫描的 DOM 根：侧栏树容器，取不到时退回 `document`。
   *
   * 为什么**退回而不是跳过**：容器探测失败不该让 badge 整块消失（那正是 issue 里
   * 「静默降级」最坏的形态）。退回 `document` 等于行为回到收窄前——扫得宽，但功能在。
   * 低频通道（30s tick / 订阅）本来就不受观察范围影响，所以退回时仍能更新。
   */
  const rowScope = (): ParentNode =>
    document.querySelector<HTMLElement>(HOST_DOM.sidebarTree) ?? document;

  /**
   * 从 badge 反查它所在的会话行。
   *
   * badge 插在行的 slot 内、或 slot 之后（两种都是行的直系子节点，见 {@link applyBadge}
   * 的 `beside` 分支），所以上溯最多两层就够；给到 3 层是给宿主以后多包一层留余量。
   * 判据用「是不是 treeitem」而不是「是不是同一个父节点」：宿主可能改包装层，而
   * `role` 是它自己也要遵守的无障碍语义（与 `HOST_DOM.sessionRow` 同一个假设源）。
   */
  const rowOfBadge = (badge: HTMLElement): HTMLElement | null => {
    let node: HTMLElement | null = badge.parentElement;
    for (let depth = 0; node !== null && depth < 3; depth += 1) {
      if (node.matches?.(HOST_DOM.sessionRow)) return node;
      node = node.parentElement;
    }
    return null;
  };

  /**
   * 扫描的**执行频次上限**判据（issue #192 第 1 条）：
   * 「摘要为空」且「DOM 上没有任何本插件注入的节点」时直接早退。
   *
   * ## 为什么这是收益最大的一条
   *
   * 用户没有任何定时任务时（绝大多数会话、绝大多数时间），扫描的输入是空的，
   * 它却照样每秒跑 16 次全文档查询 + 摘要重算 + 每行 fiber 反查。这三次开销**全是
   * 由宿主渲染节奏驱动的，不是由任何业务需要驱动的**。
   *
   * ## 为什么不能只看 `index.size === 0`
   *
   * 「有残留节点要清理」是扫描的第二个职责：任务全删完之后，DOM 上还留着上一轮注入的
   * badge / 悬停卡行 / 被接管的宿主空闲行。若只看摘要为空就早退，这些节点会**永远留在
   * 那里**（没有任何人会再扫一遍把它们收掉）。所以早退条件是**两个都为真**：
   * 数据面空 + DOM 面干净。
   *
   * `.ss-presence` / `.ss-hover-status` / `[data-ss-adopted]` 三者的并集才是「残留」的完整
   * 定义：badge、悬停卡追加行、以及被改写文案的宿主行（后者必须还原原文案，不只是移除）。
   */
  //
  // ⚠️ 用 `querySelectorAll(...).length > 0` 而**不是** `querySelector(...) !== null`：
  // 本仓的 fake DOM（`tests/hover-card.test.mjs` 的 `createDom`）把 `document.querySelector`
  // 写成了恒 null 的桩，只在 `querySelectorAll` 上委派给了真正的实现。用前者的话，
  // 「DOM 干净吗」在测试里恒为 true ⇒ 早退误判 ⇒ 残留节点永远不清理，而且**测试会红在
  // 别处**（看起来像悬停卡坏了）。两个 API 的真实语义完全等价，选测试里也成立的那个。
  const isInjected = (selector: string): boolean => document.querySelectorAll(selector).length > 0;
  const hasInjectedNodes = (): boolean =>
    isInjected(`.${BADGE_CLASS}`) || isInjected(`.${HOVER_ROW_CLASS}`) || isInjected(ADOPTED_ROW_SELECTOR);

  const scan = (): void => {
    if (disposed) return;
    index = currentIndex(summary);
    // 早退：数据面空 + DOM 干净 ⇒ 这次扫描不可能产生任何效果。
    // 放在取 `dict` / `now` 之前：那两步各有开销，而这一支什么都用不上。
    if (index.size === 0 && !hasInjectedNodes()) return;
    const dict = dictForNow();
    const now = Date.now();
    const rows = Array.from(rowScope().querySelectorAll<HTMLElement>(HOST_DOM.sessionRow));
    /**
     * 排除工作区行之后、真正能挂 badge 的行数。
     *
     * ⚠️ 漂移判据必须看这个数，**不能看排除前的 `rows.length`**。上一版写的是
     * `if (rows.length > 0) 复位`，注释还写着「命中过行 = 结构探测仍然对得上」——
     * 而真漂移的形态恰恰是「还命中一堆（工作区行），排除后一个不剩」。实测后果：
     * badge 自 0.1.7 起在 4 个代次整块不出现，这条自检一条都没告，等于它最该说话的时候
     * 沉默。判据错位比没有判据更糟，因为它提供虚假的安全感。
     */
    const badgeable = rows.filter((row) => !row.hasAttribute(HOST_DOM.workspaceRowAttr));
    // 漂移自检（fail-open，唯一副作用是一条 console.warn，见 drift.ts 的 reportSidebarDrift）。
    if (badgeable.length > 0) {
      // 确实有行可标注 = 结构探测仍然对得上：复位，让下一轮漂移还能告出来。
      resetSidebarDrift();
    } else if (index.size > 0) {
      reportSidebarDrift(index.size, rows.length, badgeable.length);
    }
    const badgeCtx = { index, now, dict, clockStyleOf };
    for (const row of badgeable) {
      applyBadge(row, badgeCtx);
    }
    // 悬浮卡片只有在弹出时才存在于 DOM；未弹出时是零开销的空查询。
    applyHoverCard({ index, now, dict });
  };

  const scheduleScan = (): void => {
    if (disposed || scanTimer !== undefined) return;
    scanTimer = setTimeout(() => {
      scanTimer = undefined;
      scan();
    }, SCAN_DEBOUNCE_MS);
  };

  // 数据/环境触发：摘要变化（含当前会话投影帧与状态 tick）、语言切换、设置保存、DOM 变化。
  // 「其余会话的时效」由 store 负责（周期 session.list 读 RPC + 可见性/online 触发），
  // 本模块不再自己 refresh，避免同一份数据被拉两次。
  //
  // `settings` 与前两条同形，理由也一样：**输入变了、输出就得重算**。这里唯一的输出来自
  // 「时钟风格」，它只影响已注入 badge 的 innerHTML（对账分支比对 `data-icon` 后重画，
  // 见 badge.ts 的 applyBadge）。不订阅的话，用户保存风格后要刷新页面才生效（#200）。
  const unsubscribeSummary = summary.subscribe(scheduleScan);
  const unsubscribeLocale = locale?.subscribe(scheduleScan);
  const unsubscribeSettings = options.settings?.subscribe(scheduleScan);
  /**
   * 结构观察**只挂侧栏树**，不挂 `document.body`（issue #192 第 2 条）。
   *
   * 挂 body 时正文区每一次流式重绘都会把 60ms 去抖窗口填满 ⇒ 每秒 ~16 次全量扫描，
   * 而 badge 只标注侧栏行，正文变化与它无关。收窄之后，观察目标的变化率由「宿主
   * 渲染节奏」变成「侧栏自己变不变」——侧栏在空闲时基本不动，这才是这个 observer
   * 原本该有的频率。
   *
   * 容器取不到时**不注册 observer**：退回 30s tick + 订阅两条低频通道（功能在，
   * 只是不实时）。这与「绝对不挂 body」是同一个决定的另一半——挂 body 是性能洞，
   * 而挂一个探测不到的容器是空转。
   */
  const observed = document.querySelector<HTMLElement>(HOST_DOM.sidebarTree);
  /**
   * ⚠️ **两个 observer，不是一个** —— `MutationObserver` 一个实例只能观察**一个**目标。
   *
   * 这不是洁癖，是实测踩过的坑：一开始写成同一个 `observer` 连续 `observe(tree)` 再
   * `observe(body)`，以为会累加。实际语义是**替换**——第二次调用把第一个目标顶掉，
   * 于是侧栏树**根本没有被观察**（真 GUI 探针读数：body 那条 `subtree:false` 在，
   * 树的 `role:"tree"` 一条都没有，而那一刻 `[role="tree"]` 明明是 1）。
   *
   * 后果是静默的：树里的行重渲染不会触发扫描，badge 会停在旧状态直到 30s tick。
   * 一个「性能优化」把实时性弄丢，且看代码完全看不出来——所以这里分成两个实例，
   * 各自只观察一个目标。
   */
  /**
   * 降级态的回调先试一次「树出现了吗」，出现了就收窄。
   *
   * 这里包一层而不是把 `narrowToTree` 塞进 `scheduleScan`：`scheduleScan` 是**60ms
   * 去抖后**才跑的重活，而收窄是**观察者自身配置**的事——它该在 mutation 到达的那一刻
   * 就完成，不该排在扫描队列后面（排队意味着这段时间里仍在按全量范围观察）。
   *
   * 用函数声明（而不是 `const` 箭头）：`MutationObserver` 的回调在这里构造时就引用了它，
   * 而它引用的 `narrowToTree` / `treeObserver` 都在下面才初始化。回调真正触发时那些绑定
   * 已经就绪，但把「靠时机关联的引用」写成常量会让人以为顺序无关——声明式写法让提升
   * 这件事显式可见。
   */
  function scanOrNarrow(): void {
    narrowToTree();
    scheduleScan();
  }

  const treeObserver = new MutationObserver(scheduleScan);
  const bodyObserver = new MutationObserver(() => scanOrNarrow());
  /**
   * 侧栏树**可能晚于本模块挂载出现**（真 GUI 实测，2026-12-04，0.2.2-rc.5）：
   * presence 在 `t≈700ms` 注册 observer 时 `[role="tree"]` 计数是 **0**，到 `t≈784ms`
   * 侧栏才渲染出来。原先这里只探测**一次**，于是那次会话**全程**走「容器探测不到 ⇒
   * 退回 body 整棵子树」的降级分支——#192 的收窄在冷启动上等于没做，而且没人看得出来
   * （功能正常、只是开销回去）。
   *
   * 所以降级态要**可退出**：只要树出现，就补挂 `treeObserver` 并把 body 那条收窄回
   * `subtree:false`。触发点不用额外轮询——`bodyObserver` 本来就在观察 body 的直系子节点，
   * 侧栏出现正是一次直系子节点变化。
   */
  let narrowed = observed !== null;
  /** 从「body 全量」切到「树 + body 直系」；幂等。 */
  const narrowToTree = (): void => {
    if (narrowed) return;
    const tree = document.querySelector<HTMLElement>(HOST_DOM.sidebarTree);
    if (tree === null) return;
    narrowed = true;
    treeObserver.observe(tree, { childList: true, subtree: true });
    // 换 scope 必须**先断开**再重挂：同一实例连续 observe 是替换，不同语义之间切换时
    // 显式断开一次，才不会留下两条重叠的观察（重叠不会报错，只会让「为什么还在扫正文」
    // 变成又一个看不出来的问题）。
    bodyObserver.disconnect();
    bodyObserver.observe(document.body, { childList: true, subtree: false });
  };

  if (observed !== null) {
    // ① 侧栏树整棵子树 —— 行被重渲染 / 增删 / badge 被 React 擦掉，都在这棵树里。
    treeObserver.observe(observed, { childList: true, subtree: true });
    // ② `document.body` 的**直系子节点**（`subtree: false`）—— 只感知 portal 的增删。
    //
    // 为什么还需要这一条：悬浮卡片是挂在 body 下的 portal，**不在侧栏树里**。只挂树的话，
    // 卡片弹出/收起永远不会触发扫描，悬停卡上的定时状态行就不会出现。
    //
    // 为什么 `subtree: false` 就够：卡片的**内容**变化由宿主自己重渲染，而我们要做的是
    // 「卡片出现时增补一行 / 消失时把宿主行还原」——那是卡片根节点的增删，属于 body 的
    // 直系子节点变化。卡片内部的重绘不改变我们的输出（文案由 30s tick 兜住）。
    // 这一条把「正文区的每一次文本重绘」挡在观察范围之外 —— 正是 #192 要挡的那部分。
    bodyObserver.observe(document.body, { childList: true, subtree: false });
  } else {
    // 容器探测不到 ⇒ 退回**收窄前**的观察范围（body 整棵子树）。
    //
    // 为什么不按 issue 原文「找不到就不注册」：那样会静默失去实时性，而 issue 自己的
    // 判据要求「badge 行为不变」。收窄是性能优化，**不该以功能为代价**；退回全量观察
    // 等于行为回到改动前（只是没拿到优化），且这条降级是显式的、可被测试钉住的。
    bodyObserver.observe(document.body, { childList: true, subtree: true });
  }


  /**
   * 30s tick 降级为「只刷新相对时间文案」，不再重扫 DOM（issue #192 第 4 条）。
   *
   * ## 为什么 tick 不该再扫 DOM
   *
   * DOM 形状的变化只有一个来源：宿主重渲染 —— 而那个变化由 observer 负责（上面）。
   * tick 的存在理由完全不同：`relativeFireLabel` / `badgeStateFor` / `progressOf` 都
   * 依赖 `now`，「3 小时后」会变成「2 小时后」、「已到期」会出现，**这些变化不伴随任何
   * DOM mutation**。所以 tick 只需要拿新的 `now` 重算已注入节点的文案，不需要重新
   * 查询行、也不需要重新做 fiber 反查。
   *
   * ## 为什么仍复用 `applyBadge` / `applyHoverCard`
   *
   * 它们本身是**幂等的对账**（已有节点就改属性、没有就插入）。tick 复用它、observer
   * 也复用它，两条通道共享同一份对账逻辑，就不会出现「tick 认为该显示、observer
   * 认为不该显示」这种分叉。区别只在**谁来提供行**：observer 那条从 DOM 查，
   * tick 这条从「已经注入过节点的行」里取。
   */
  const tickRefresh = (): void => {
    if (disposed) return;
    index = currentIndex(summary);
    if (index.size === 0) return;
    const dict = dictForNow();
    const now = Date.now();
    // 从已注入的 badge 反查它所在的行。
    //
    // ⚠️ 用 `parentElement` 上溯而**不用** `closest()`：本仓的 fake DOM（`tests/*.test.mjs`
    // 里那套零依赖实现）没有 `closest`，而测试是这批改动唯一的护栏。为生产代码挑一个
    // 测试里不存在的 API，等于让护栏静默失效——那种失效比没有护栏更糟，因为它给的是
    // 虚假的安全感。上溯逻辑本身就是这里需要的全部语义（badge 的直系父就是行或行内 slot）。
    //
    // ⚠️ 两个 `apply*` 的入参是**扫描上下文**（index/now/dict/clockStyleOf），不是
    // `(now, dict)`：`main` 把它们拆成独立模块时改成了这一个形状，
    // 让「一轮扫描内所有行看到同一份索引与同一刻」由类型保证。
    // tick 与 observer 共用同一份上下文构造，两条通道才不会各算各的。
    const badgeCtx = { index, now, dict, clockStyleOf };
    for (const badge of Array.from(document.querySelectorAll<HTMLElement>(`.${BADGE_CLASS}`))) {
      const row = rowOfBadge(badge);
      if (row !== null) applyBadge(row, badgeCtx);
    }
    applyHoverCard({ index, now, dict });
  };

  const stateTick = setInterval(tickRefresh, STATE_TICK_MS);

  scheduleScan();

  return () => {
    disposed = true;
    if (scanTimer !== undefined) clearTimeout(scanTimer);
    clearInterval(stateTick);
    treeObserver.disconnect();
    bodyObserver.disconnect();
    unsubscribeSummary();
    unsubscribeLocale?.();
    unsubscribeSettings?.();
    clearBadges();
    clearHoverCardLayer();
  };
}
