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
import { applyBadge, clearBadges } from './presence/badge.js';
import { applyHoverCard, clearHoverCardLayer } from './presence/hover-card.js';
import { reportSidebarDrift, resetSidebarDrift } from './presence/drift.js';

/**
 * 时钟图标的两份 glyph 对外导出（`components/SchedulerSettingsCard.tsx` 的预览复用线上
 * badge 的**同一份** SVG，绝不另抄一份）。
 */
export { CLOCK_SVG_CLASSIC, CLOCK_SVG_MODERN } from './presence/badge.js';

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

/** 时钟图标风格的设置取值（`auto` 由宿主代次决定，见 index.tsx 的探测）。 */
export type ClockIconStyle = 'auto' | 'modern' | 'classic';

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
  summary.reload();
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
  const clockStyleOf = (): 'modern' | 'classic' => (getClockIconStyle?.() === 'classic' ? 'classic' : 'modern');

  let index: ScheduleSummaryMap = new Map<string, ScheduleSummaryEntry>();
  let scanTimer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  const dictForNow = (): SchedStrings => dictFor(locale?.getSnapshot().active);

  /** 全量重扫：重建索引 + 按当前 DOM 对账 badge。 */
  const scan = (): void => {
    if (disposed) return;
    index = currentIndex(summary);
    const dict = dictForNow();
    const now = Date.now();
    const rows = Array.from(document.querySelectorAll<HTMLElement>(HOST_DOM.sessionRow));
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
  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.body, { childList: true, subtree: true });

  const stateTick = setInterval(scheduleScan, STATE_TICK_MS);

  scheduleScan();

  return () => {
    disposed = true;
    if (scanTimer !== undefined) clearTimeout(scanTimer);
    clearInterval(stateTick);
    observer.disconnect();
    unsubscribeSummary();
    unsubscribeLocale?.();
    unsubscribeSettings?.();
    clearBadges();
    clearHoverCardLayer();
  };
}
