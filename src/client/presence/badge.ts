/**
 * 侧栏会话行「定时状态」badge 的 DOM 注入与对账。
 *
 * ## 数据源（零宿主改动）
 *
 * 本模块**不直接读** `sessions.list`：`index` 由入口 `session-presence.ts` 从
 * `src/schedule-summary-store.ts` 的摘要 store 取来（store 内部订阅列表变化、周期
 * `sessions.refresh()` 补时效，并在 30s 状态 tick 上重算 `scheduled/urgent/overdue`），
 * 这样「外部插件读到的摘要」与「本插件侧栏 badge」必然同源（issue #17）。
 * 本模块自己不持有任何数据，只把 `index` 里的一行画到行元素上。
 *
 * ## 插入策略
 *
 * 行首子元素是状态 slot —— slot 内已有 svg（进行中 orb）时 badge 插在 slot 之后
 * （`.ss-presence-beside`），否则塞进 slot 内（与 orb 同位）。badge 元素带
 * `.ss-presence` 类，全部状态用 data-state 表达；React 重渲染移除注入节点时由入口的
 * MutationObserver 重插。
 *
 * ## 时钟风格（issue #200）
 *
 * badge 的 SVG 是**一次性注入**的字符串（`innerHTML`），风格只在那一次求值。所以插入
 * 时把风格写进 `data-icon`，对账分支发现它变了就重画 —— 入口让 `settings.subscribe`
 * 也走同一条扫描路径。没有这两条，用户改完设置必须刷新页面才看得到新 glyph（badge
 * 不进 React 树，没人会替它重渲染）。
 *
 * @module dsh-later/client/presence/badge
 */
import {
  badgeStateFor,
  progressOf,
  relativeFireLabel,
  type PresenceBadgeState,
  type RelativeFireLabels,
} from '../presence.js';
import { HOST_DOM, sessionIdOfRow } from './host-dom.js';
import type { ScheduleSummaryEntry, ScheduleSummaryMap } from '../schedule-summary.js';
import { format, type SchedStrings } from '../locales/ui.js';

/** badge 类名（本插件命名空间，绝不复用宿主类名）。 */
export const BADGE_CLASS = 'ss-presence';

/** 旧版时钟 glyph（10×10 crispEdges，外圈 8 方块 + 上/右指针，中心留空）。 */
export const CLOCK_SVG_CLASSIC =
  '<svg width="10" height="10" viewBox="0 0 10 10" shape-rendering="crispEdges" aria-hidden="true">' +
  '<g class="ss-presence-ring">' +
  '<rect x="0" y="0" width="2" height="2"/><rect x="4" y="0" width="2" height="2"/>' +
  '<rect x="8" y="0" width="2" height="2"/><rect x="8" y="4" width="2" height="2"/>' +
  '<rect x="8" y="8" width="2" height="2"/><rect x="4" y="8" width="2" height="2"/>' +
  '<rect x="0" y="8" width="2" height="2"/><rect x="0" y="4" width="2" height="2"/>' +
  '</g>' +
  '<g class="ss-presence-hand">' +
  '<rect x="4" y="2" width="2" height="2"/><rect x="6" y="4" width="2" height="2"/>' +
  '</g></svg>';

/** 新版表盘半径（viewBox 24 用户单位）。 */
const CLOCK_FACE_R = 9.5;
/**
 * 表盘周长。进度弧用 `stroke-dasharray = 周长` + 可变 `stroke-dashoffset`
 * 表达"已过比例"：offset = 周长 × (1 − 比例)，写满周长即 0%。
 */
const CLOCK_FACE_CIRCUMFERENCE = 2 * Math.PI * CLOCK_FACE_R;

/**
 * 新版时钟 glyph（24×24 stroke 圆头线帽）—— 方案 A：双环。
 *
 * `ss-clock-track` 是恒定底环，给出「总窗口」的视觉参照；`ss-clock-prog` 是
 * 进度弧，从 12 点顺时针填充（`rotate(-90 12 12)` 把 SVG 默认的 3 点起点挪到
 * 12 点）。时针分针原样保留，不动。
 *
 * 初始 `dashoffset` 直接写满周长（= 0%），插入后由 {@link applyProgress} 按真实
 * 比例改写。**无从算进度时那条弧会被隐藏**，于是退回改造前的"恒定整环" ——
 * 旧形状即新形状的退化态，不需要分支渲染。
 */
export const CLOCK_SVG_MODERN =
  '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">' +
  `<circle class="ss-clock-track" cx="12" cy="12" r="${CLOCK_FACE_R}"/>` +
  `<circle class="ss-clock-prog" cx="12" cy="12" r="${CLOCK_FACE_R}" ` +
  `stroke-dasharray="${CLOCK_FACE_CIRCUMFERENCE.toFixed(3)}" ` +
  `stroke-dashoffset="${CLOCK_FACE_CIRCUMFERENCE.toFixed(3)}" ` +
  'transform="rotate(-90 12 12)"/>' +
  '<g class="ss-clock-hand">' +
  '<line class="ss-clock-hand-h" x1="12" y1="12" x2="12" y2="6.5"/>' +
  '<line class="ss-clock-hand-m" x1="12" y1="12" x2="17" y2="12"/>' +
  '</g></svg>';

/** 官方描边表盘半径（viewBox 16 用户单位，对齐 DSH 0.3.0 `clock-outline` 的 `r=6.5`）。 */
const CLOCK_FACE_R_OFFICIAL = 6.5;
/** 官方表盘周长（`r=6.5`）。同样用于 `stroke-dasharray` 与进度计算。 */
const CLOCK_FACE_CIRCUMFERENCE_OFFICIAL = 2 * Math.PI * CLOCK_FACE_R_OFFICIAL;

/**
 * 官方时钟 glyph（16×16，对齐 DSH 0.3.0 `clock-outline`：`r=6.5`、1px 非缩放描边、
 * 指针 path `M8 4V8.5L11 10`、平头默认线帽）。
 *
 * 官方 `IconClockOutlineRegular` 是静态 symbol、无进度、无三态，所以这里按同一几何
 * 自绘：底环 + 从 12 点顺时针的进度弧（叠在同一个 `r=6.5` 圆上）+ 官方指针 path。
 * 进度弧与底环都带 `vector-effect="non-scaling-stroke"`（1px 在 14px 渲染尺寸下不随
 * viewBox 缩放变粗）。无从算进度时由 {@link applyProgress} 隐藏进度弧，退回官方的
 * 单环外观。
 */
export const CLOCK_SVG_OFFICIAL =
  '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">' +
  `<circle class="ss-clock-track" cx="8" cy="8" r="${CLOCK_FACE_R_OFFICIAL}" vector-effect="non-scaling-stroke"/>` +
  `<circle class="ss-clock-prog" cx="8" cy="8" r="${CLOCK_FACE_R_OFFICIAL}" vector-effect="non-scaling-stroke" ` +
  `stroke-dasharray="${CLOCK_FACE_CIRCUMFERENCE_OFFICIAL.toFixed(3)}" ` +
  `stroke-dashoffset="${CLOCK_FACE_CIRCUMFERENCE_OFFICIAL.toFixed(3)}" ` +
  'transform="rotate(-90 8 8)"/>' +
  '<path class="ss-clock-hand" d="M8 4V8.5L11 10" vector-effect="non-scaling-stroke"/>' +
  '</svg>';

/** 实际渲染的时钟风格（`auto` 已在调用方解析成具体值）。 */
export type RenderedClockIconStyle = 'official' | 'modern' | 'classic';

const hhmmFormatter = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
const dateFormatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
export const formatHhmm = (epoch: number): string => hhmmFormatter.format(epoch);
export const formatDate = (epoch: number): string => dateFormatter.format(epoch);

/** 相对时间文案槽位（按语言组装）。 */
export function labelsFor(dict: SchedStrings): RelativeFireLabels {
  return {
    imminent: dict.dueAnyMoment,
    minutes: (m) => format(dict.relMinutes, { m }),
    hours: (h) => format(dict.relHours, { h }),
    tomorrow: (time) => format(dict.relTomorrow, { time }),
    clock: (time) => format(dict.relClock, { time }),
    date: (date, time) => format(dict.relDate, { date, time }),
  };
}

/** 找行内已注入的 badge（slot 内或 slot 后；不越界到嵌套子行）。 */
export function findBadge(row: HTMLElement): HTMLElement | null {
  for (const child of Array.from(row.children)) {
    if (child.classList.contains(BADGE_CLASS)) return child as HTMLElement;
    const inside = child.querySelector(`:scope > .${BADGE_CLASS}`);
    if (inside !== null) return inside as HTMLElement;
  }
  return null;
}

/**
 * 一次扫描里 badge 侧要用的全部上下文。
 *
 * 做成入参而不是闭包：注入逻辑与「谁驱动扫描、数据从哪来」解耦，入口可以换掉
 * 触发源（mutation / 定时 tick / 设置订阅）而完全不碰这里。
 */
export interface BadgeScanContext {
  /** 本次扫描的摘要索引（sessionId → 条目）。 */
  readonly index: ScheduleSummaryMap;
  /** 本次扫描的**同一刻**：整轮共用，避免逐行取 `Date.now()` 出现跨行不一致。 */
  readonly now: number;
  /** 当前语言字典。 */
  readonly dict: SchedStrings;
  /**
   * 现读时钟风格。**传函数而不是值**：原实现逐行求值一次，保持调用时机逐字不变
   * （设置恰在一轮扫描中途保存时，后半行仍会看到新值）。
   */
  readonly clockStyleOf: () => RenderedClockIconStyle;
}

/** 某风格对应的 SVG 字符串。三种风格是**三份不同的 DOM**，不是同一份加 class。 */
function clockSvgOf(style: RenderedClockIconStyle): string {
  if (style === 'classic') return CLOCK_SVG_CLASSIC;
  if (style === 'official') return CLOCK_SVG_OFFICIAL;
  return CLOCK_SVG_MODERN;
}

/**
 * 对单行插入/更新/移除 badge。
 *
 * 这一档的判定全部留在本模块：它读 `index[sessionId]`，与悬浮卡片互不感知；卡片侧
 * 有自己的档位分叉（见 `./hover-card.ts`）。
 */
export function applyBadge(row: HTMLElement, ctx: BadgeScanContext): void {
  const sessionId = sessionIdOfRow(row);
  if (sessionId === undefined) return;
  const entry: ScheduleSummaryEntry | undefined = ctx.index.get(sessionId);
  const existing = findBadge(row);
  if (entry === undefined) {
    existing?.remove();
    return;
  }
  const { dict, now } = ctx;
  const state: PresenceBadgeState = badgeStateFor(entry.nextAt, now);
  const time =
    entry.nextAt === undefined ? '' : relativeFireLabel(entry.nextAt, now, labelsFor(dict), formatHhmm, formatDate);
  /**
   * 全部任务都暂停时 `nextAt` 为 undefined：此时既不能说「下次 {time}」
   * （没有排定时刻），也不能说「已到期」（暂停项不会自行触发）。改用专门的
   * 「已暂停」文案，避免出现「下次  · 1 条任务」这种残缺句子。
   */
  const allPaused = entry.nextAt === undefined && entry.pausedCount > 0;
  const aria = allPaused
    ? format(dict.presencePausedAria, { n: entry.count })
    : state === 'overdue'
      ? format(dict.presenceOverdueAria, { n: entry.count })
      : format(dict.presenceBadgeAria, { n: entry.count, time });
  const tooltip = allPaused
    ? format(dict.presencePausedTooltip, { n: entry.count })
    : state === 'overdue'
      ? format(dict.presenceOverdueTooltip, { n: entry.count })
      : format(dict.presenceTooltip, { n: entry.count, time });
  /**
   * 进度按 `now` 现算、不缓存：它随时间单调变化，而 scan 每 30s 就会带着新的
   * `now` 重跑一遍，缓存只会多出失效分支。
   */
  const progress = progressOf(entry, now);
  const clockStyle = ctx.clockStyleOf();
  /**
   * 对账分支也要比**图标风格**（#200）。
   *
   * 旧写法只比 data-state / aria / title，而 `badge.innerHTML` 只在插入那一刻求值
   * 一次——于是用户改了「时钟图标风格」后，已注入的 badge 永远停在旧 glyph 上，直到
   * 页面刷新（React 重渲染擦掉节点、下一轮扫描重新插入）。问题的关键不是缺重画分支，
   * 是**少了一份「当前风格」的记忆**：DOM 里除了 SVG 本身没有任何地方写着它是哪一档。
   * `dataset.icon` 就是那份记忆，重画后立刻回写，使它既是对账依据也是重画后的状态。
   */
  if (existing !== null) {
    if (existing.dataset.state !== state) existing.dataset.state = state;
    if (existing.getAttribute('aria-label') !== aria) existing.setAttribute('aria-label', aria);
    if (existing.getAttribute('title') !== tooltip) existing.setAttribute('title', tooltip);
    if (existing.dataset.icon !== clockStyle) {
      existing.dataset.icon = clockStyle;
      existing.innerHTML = clockSvgOf(clockStyle);
    }
    // 重画会换掉整棵 SVG（含进度弧节点），所以 applyProgress 必须在重画**之后**无条件跑：
    // classic 档查询落空即静默跳过，modern 档则把当前比例写回新弧上。
    applyProgress(existing, progress);
    return;
  }
  const slot = row.firstElementChild;
  if (slot === null) return;
  const beside = slot.querySelector(HOST_DOM.slotIcon) !== null;
  const badge = document.createElement('span');
  badge.className = beside ? `${BADGE_CLASS} ${BADGE_CLASS}-beside` : BADGE_CLASS;
  badge.dataset.state = state;
  /**
   * 记下这份 innerHTML 是哪一档风格 —— 对账分支靠它判断要不要重画（见上面的注释）。
   * 不记的话「风格没变」与「风格变了但没察觉」在 DOM 上完全同形。
   */
  badge.dataset.icon = clockStyle;
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', aria);
  badge.setAttribute('title', tooltip);
  badge.innerHTML = clockSvgOf(clockStyle);
  applyProgress(badge, progress);
  if (beside) slot.after(badge);
  else slot.append(badge);
}

/**
 * 把进度写进已注入 badge 的进度弧（`stroke-dashoffset`）。
 *
 * 无从算进度（`undefined`）时**隐藏**弧线、退回恒定整环 —— 比画一个 0% 的空环
 * 诚实：0% 是"刚开始"，`undefined` 是"算不出来"。classic 点阵风格没有这条弧，
 * 查询落空即静默跳过（两套图标共用调用方，不需要分支）。
 */
export function applyProgress(badge: HTMLElement, ratio: number | undefined): void {
  const arc = badge.querySelector<SVGCircleElement>('.ss-clock-prog');
  if (arc === null) return;
  if (ratio === undefined) {
    arc.style.display = 'none';
    return;
  }
  if (arc.style.display === 'none') arc.style.display = '';
  // 周长从弧自身的 r 属性算（而不是写死 modern 的 9.5）：official 是 6.5，
  // 两种带进度弧的风格各按各的表盘尺寸。r 读不到时回退 modern 的周长。
  const radius = Number.parseFloat(arc.getAttribute('r') ?? '');
  const circumference = Number.isFinite(radius) && radius > 0
    ? 2 * Math.PI * radius
    : CLOCK_FACE_CIRCUMFERENCE;
  arc.style.strokeDashoffset = String(circumference * (1 - ratio));
}

/** 卸载：移除页面上所有已注入的 badge（宿主行本身不碰）。 */
export function clearBadges(): void {
  for (const badge of Array.from(document.querySelectorAll(`.${BADGE_CLASS}`))) badge.remove();
}
