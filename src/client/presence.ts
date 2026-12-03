/**
 * 侧栏「定时状态」badge 的纯逻辑（宿主与客户端共享）。
 *
 * 数据源说明（路线 B 的关键事实）：本插件的 `userSchedules` 投影是
 * client-visible 单元，宿主在 `session.list` 基线里为**每个**会话携带
 * projections 块（live 会话走注册表现值，冷会话走持久化投影缓存，零日志
 * 加载）；客户端把每行的块喂进 per-session 投影 store，并合入
 * `SessionSummary.projectionValues`。因此客户端从 `sessions.list` 就能拿到
 * 跨会话的任务概要，**无需宿主新增任何数据通道**。
 *
 * 本模块不触碰 DOM / React，全部函数可在 node --test 下运行。
 * @module dsh-later/client/presence
 */
import { formatPlaceholders } from '../locale-format.js';

/** badge 状态：正常排期 / 紧急（≤5min）/ 到期未派发（瞬时，等会话空闲）。 */
export type PresenceBadgeState = 'scheduled' | 'urgent' | 'overdue';

/** 紧急窗口：下次触发在该窗口内时，badge 从 scheduled 升级为 urgent。 */
export const PRESENCE_URGENT_WINDOW_MS = 5 * 60_000;

/** 参与归纳的最小任务形状（投影 wire 项 / runtime 记录的超集）。 */
export interface PresenceScheduleLike {
  readonly scheduled_at?: string;
  readonly scheduledAt?: string;
  /** `'paused'` 时该任务**没有排定的触发时刻**（冻结剩余秒数，等待恢复）。 */
  readonly status?: string;
  /** 暂停冻结的剩余秒数；仅在 `status === 'paused'` 时有意义。 */
  readonly remaining_seconds?: number;
  /** 任务类型。决定进度窗口起点按哪个口径推导（见 {@link windowStartOf}）。 */
  readonly kind?: string;
  /** `after` 类型的总倒计时秒数（进度起点 = 触发时刻 − 该值）。 */
  readonly after_seconds?: number;
  readonly afterSeconds?: number;
  /** `every` 类型的周期间隔秒数（进度起点 = 触发时刻 − 该值，即本周期起点）。 */
  readonly every_seconds?: number;
  readonly everySeconds?: number;
  /** 宿主/投影直接给的显式总窗口秒数；给了就优先于按 kind 推导。 */
  readonly window_seconds?: number;
  readonly windowSeconds?: number;
  /** `at` 类型的进度起点（任务创建时刻，ISO）。`at` 没有天然周期，只能用它。 */
  readonly created_at?: string;
  readonly createdAt?: number;
}

/** 由一组活动任务归纳的 badge 概要。 */
export interface PresenceSummary {
  /** 计入提醒数量的任务数（**含**暂停项）。 */
  readonly count: number;
  /** 最早触发时刻（epoch ms）；没有任何"会触发"的任务时缺省。 */
  readonly nextAt?: number;
  /** 暂停中的任务数（用于文案区分「已冻结」与「等待发送」）。 */
  readonly pausedCount: number;
  /**
   * 进度环起点（epoch ms）：`nextAt` 那条任务的窗口开始时刻。
   *
   * **只跟随 `nextAt` 那条**：环表达的是"距离最近一次触发还剩多少"，若取别条
   * 任务的窗口就与 `nextAt` 对不上了。无从推导时缺省，此时调用方应退回恒定
   * 整环（{@link progressOf} 返回 `undefined`）。
   */
  readonly progressFrom?: number;
}

/**
 * 归纳：取最早触发时刻 + 任务数量。
 *
 * ⚠️ **暂停项不得参与 `nextAt`**（这是一个真实缺陷的根因）。暂停 = 日志 delete +
 * sidecar 留档；wire 里的 `scheduled_at` 是 `originalScheduledAt`（**原目标时刻**），
 * 而该时刻在暂停时通常已成过去。若照常参与取最小值，侧栏会算出 `nextAt <= now`
 * → 显示「有 N 条定时提醒已到期，等待发送」，但这其实是一条**已冻结、不会触发**的
 * 提醒，用户看到的是自相矛盾的状态（实测复现）。
 *
 * 正确语义：暂停项**计入 `count`**（它确实是待办提醒），但**不参与 `nextAt`**
 * ——它没有排定的触发时刻，只在恢复后才重新拥有。
 *
 * 全部都是暂停项时 `nextAt` 为 undefined：调用方据此显示中性的「已暂停」而非
 * 「已到期」或"下次 X 分后"。
 */
export function summarizeSchedules(schedules: readonly PresenceScheduleLike[] | undefined): PresenceSummary {
  let nextAt: number | undefined;
  let progressFrom: number | undefined;
  let count = 0;
  let pausedCount = 0;
  for (const item of schedules ?? []) {
    const raw = item.scheduled_at ?? item.scheduledAt;
    if (raw === undefined) continue;
    const epoch = Date.parse(raw);
    if (!Number.isFinite(epoch)) continue;
    count += 1;
    if (item.status === 'paused') {
      pausedCount += 1;
      continue; // 冻结项没有排定的触发时刻，不参与 nextAt
    }
    if (nextAt === undefined || epoch < nextAt) {
      nextAt = epoch;
      // 窗口起点只跟随被选中的那一条；并列最早时保留先出现者的窗口。
      progressFrom = windowStartOf(item, epoch);
    }
  }
  if (count === 0) return { count: 0, pausedCount: 0 };
  // 字段用条件展开：无进度时不产生 `progressFrom: undefined`，保持既有
  // deepEqual 测试与 wire 形状不变。
  return nextAt === undefined
    ? { count, pausedCount }
    : { count, nextAt, pausedCount, ...(progressFrom !== undefined ? { progressFrom } : {}) };
}

/**
 * 推导进度窗口的起点时刻（epoch ms）；无从推导时返回 `undefined`。
 *
 * 口径按优先级：
 *  1. `window_seconds` —— 宿主/投影直接给的总窗口，最权威（暂停项的 wire 正是
 *     用它携带"原 after 间隔"，见 projection.ts 的 `pausedWireItemOf`）。
 *  2. 按 `kind` 推：`after` 用 `after_seconds`，`every` 用 `every_seconds`。
 *     两者都是"从触发时刻往回推一整个窗口"，天然得到本周期起点。
 *  3. `created_at` —— `at` 类型没有周期，只能拿任务创建时刻当起点。
 *
 * **推不出就返回 `undefined`**，绝不拿 `scheduledAt` 兜底：那会让 span 为 0，
 * 进度恒为 100%，把"算不出来"伪装成"已经走完"。
 */
function windowStartOf(item: PresenceScheduleLike, scheduledEpoch: number): number | undefined {
  const explicit = toFiniteSeconds(item.window_seconds ?? item.windowSeconds);
  if (explicit !== undefined) return scheduledEpoch - explicit * 1000;

  const afterSec = toFiniteSeconds(item.after_seconds ?? item.afterSeconds);
  const everySec = toFiniteSeconds(item.every_seconds ?? item.everySeconds);
  const span = item.kind === 'every' ? everySec : (afterSec ?? everySec);
  if (span !== undefined) return scheduledEpoch - span * 1000;

  const created = toEpochMs(item.created_at) ?? toEpochMs(item.createdAt);
  if (created !== null) return created;

  return undefined;
}

/** 秒数归一：只接受有限正数（0 / 负数 / NaN 一律视为"没给"）。 */
function toFiniteSeconds(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

/** epoch ms（number）或 ISO 字符串统一成 epoch ms；无法解析返回 `null`。 */
function toEpochMs(value: string | number | undefined): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.length > 0) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * 进度环比例（0–1）：`now` 在 `[progressFrom, nextAt]` 中的位置。
 *
 * 返回 `undefined` 表示**无从算起**（缺窗口起点，或窗口已退化），调用方此时应
 * 退回「恒定整环」的旧表现，而不是画一个 0% 的空环 —— 后者是错误信息：
 * 0% 是"刚开始"，`undefined` 是"算不出来"。
 *
 * 两端夹住：`overdue` 时 `now > nextAt`，环停在满环而不是绕出去。
 */
export function progressOf(entry: PresenceSummary, now: number): number | undefined {
  const { nextAt, progressFrom } = entry;
  if (nextAt === undefined || progressFrom === undefined) return undefined;
  const span = nextAt - progressFrom;
  if (!(span > 0)) return undefined;
  const ratio = (now - progressFrom) / span;
  if (!Number.isFinite(ratio)) return undefined;
  return ratio <= 0 ? 0 : ratio >= 1 ? 1 : ratio;
}

/** 由当前时刻判定 badge 状态。 */
export function badgeStateFor(nextAt: number | undefined, now: number): PresenceBadgeState {
  if (nextAt === undefined) return 'scheduled';
  const diff = nextAt - now;
  if (diff <= 0) return 'overdue';
  if (diff <= PRESENCE_URGENT_WINDOW_MS) return 'urgent';
  return 'scheduled';
}

/**
 * 悬浮卡片状态行的完整文案（与宿主 `.hoverStatus` 行同构：一个状态点 + 一句
 * 描述）。宿主的状态链对定时任务无感知，本插件**只追加**这样一行，不改写也
 * 不替换宿主已有的 `空闲` / `进行中` 等行，因此既有状态优先级天然不变。
 *
 * @param entry - 该会话的定时概要（调用方保证 count > 0）。
 * @param now - 当前时刻（epoch ms），用于判定 overdue 与相对时间。
 * @param labels - 相对时间文案槽位。
 * @param strings - 当前语言的字典。
 * @param formatHhmm - 时钟面格式化（注入以便单测）。
 * @param formatDate - 日期面格式化（注入以便单测）。
 * @returns 状态文案 + 视觉状态（`done` 为中性信息态，与宿主同款状态点）。
 */
export function hoverScheduleStatus(
  entry: PresenceSummary,
  now: number,
  labels: RelativeFireLabels,
  strings: {
    readonly hoverScheduleStatus: string;
    readonly hoverScheduleOverdue: string;
    /** 全部任务暂停时的文案；缺省回退到 overdue 文案，保持向后兼容。 */
    readonly hoverSchedulePaused?: string;
  },
  formatHhmm: (epoch: number) => string,
  formatDate: (epoch: number) => string,
): { readonly label: string; readonly tone: PresenceBadgeState } {
  const tone = badgeStateFor(entry.nextAt, now);
  // 全部暂停：没有排定时刻 → 既不是「下次 X」也不是「已到期」（暂停项不会自行触发）。
  if (entry.nextAt === undefined && entry.pausedCount > 0) {
    const paused = strings.hoverSchedulePaused ?? strings.hoverScheduleOverdue;
    return { label: formatTemplate(paused, { n: entry.count }), tone };
  }
  if (tone === 'overdue' || entry.nextAt === undefined) {
    return { label: formatTemplate(strings.hoverScheduleOverdue, { n: entry.count }), tone };
  }
  const time = relativeFireLabel(entry.nextAt, now, labels, formatHhmm, formatDate);
  return { label: formatTemplate(strings.hoverScheduleStatus, { n: entry.count, time }), tone };
}

/**
 * `{name}` 占位符替换 —— **不再是本模块的私有副本**，改为共享 `src/locale-format.ts`。
 *
 * 原先这里内联着一份 `formatTemplate`，注释写着「与 client/strings 的 format 同语义；
 * 此处零依赖」：那份副本是**有意识接受的重复**，为的是本模块（纯逻辑、被
 * `tests/presence.test.mjs` 用 `loadTranspiledTree` 单独转译加载）不去拖宿主那棵
 * 8 语言字典的依赖树。
 *
 * 现在共享模块本身满足了同一个理由，所以副本删掉、约束照旧：`locale-format.ts`
 * **只 `import type`**（类型在编译期擦除），运行时零依赖、产物里不留任何 import，
 * 于是本模块的依赖链仍然是「presence → locale-format → 无」。零依赖是**这条链的性质**，
 * 不是「一个 import 都不许有」——换个说法，本模块依旧不会因此拉进宿主字典。
 *
 * 保留 `formatTemplate` 这个名字（别名，不另写实现）：调用点 {@link hoverScheduleStatus}
 * 读的就是它，本次只动机制不动读法。它历史上也是私有的，不导出。
 */
const formatTemplate = formatPlaceholders;

/** 相对触发时间的文案槽位（由调用方按语言准备；时间串经 formatHhmm 注入）。 */
export interface RelativeFireLabels {
  /** ≤1 分钟：即将发送。 */
  readonly imminent: string;
  /** 1–59 分钟：{m} 分后。 */
  readonly minutes: (m: number) => string;
  /** 今天且 ≥1 小时：{h} 小时后。 */
  readonly hours: (h: number) => string;
  /** 明天：明天 {time}。 */
  readonly tomorrow: (time: string) => string;
  /** 已到期 / 更远日期缺省时钟面。 */
  readonly clock: (time: string) => string;
  /** ≥2 天：{date} {time}。 */
  readonly date: (date: string, time: string) => string;
}

function startOfDay(epoch: number): number {
  const d = new Date(epoch);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * 下次触发的相对时间标签。已到期（≤0）返回绝对时钟面（overdue 态文案由
 * 调用方另行处理），≤1min 返回「即将发送」，其余按 分/小时/明天/日期 分档。
 */
export function relativeFireLabel(
  nextAt: number,
  now: number,
  labels: RelativeFireLabels,
  formatHhmm: (epoch: number) => string,
  formatDate: (epoch: number) => string,
): string {
  const diff = nextAt - now;
  if (diff <= 0) return labels.clock(formatHhmm(nextAt));
  if (diff <= 60_000) return labels.imminent;
  if (diff < 3_600_000) return labels.minutes(Math.max(1, Math.round(diff / 60_000)));
  const dayDiff = Math.round((startOfDay(nextAt) - startOfDay(now)) / 86_400_000);
  const time = formatHhmm(nextAt);
  if (dayDiff <= 0) return labels.hours(Math.max(1, Math.round(diff / 3_600_000)));
  if (dayDiff === 1) return labels.tomorrow(time);
  return labels.date(formatDate(nextAt), time);
}
