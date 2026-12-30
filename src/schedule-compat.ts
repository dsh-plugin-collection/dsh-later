/**
 * dsh-schedule 0.1.5 → 0.1.7 的版本桥接层。
 *
 * 0.1.7 对 `dsh-schedule` 做了三处破坏性变更，本模块把差异收敛为三个函数，
 * 使 `user-tools.ts` / `runtime.ts` 不必写版本分支：
 *
 * 1. `allocateScheduleId(folded)` → 删除。0.1.5 用确定性递增
 *    （`schedule-1`、`schedule-2`…，靠 `seenIds` 避让），0.1.7 内联改为
 *    `ScheduleId(\`schedule-${randomUUID()}\`)`（见 0.1.7 `ScheduleService.create`）。
 *    本插件的 `ownership-store` 把 id 当**不透明字符串**处理（无排序、无数字
 *    解析，见 docs/verification.md），故行为差异对功能无影响。
 *
 * 2. `createAfterScheduleRecord` 新增第 5 个必填参数 `title`。0.1.7 起
 *    `decodeStoredTitle` 会在读取时校验：缺失 / 未 trim / 超长（>120）的
 *    存量记录抛 `ScheduleLogError`——**不是跳过，是整份日志拒读**。
 *
 * 3. `renderEveryReminderBatchFraming` → 改名
 *    `renderRecurringReminderBatchFraming`（语义与参数不变）。
 *
 * @module dsh-later/schedule-compat
 */
import * as sched from '@deepseek-ai/dsh-schedule';
import type { ScheduleRecord } from '@deepseek-ai/dsh-schedule';
import { randomUUID } from 'node:crypto';
import {
  PLUGIN_KIND_RETIRED_SINCE,
  readKernelVersion,
  versionAtLeast,
  type KernelVersion,
} from './upstream-compat.js';
import { withLaterReminderMarker } from './later-message-source.js';

const { ScheduleId } = sched;

/**
 * 标题上限。**自持而不是 import 上游**：`MAX_TITLE_LENGTH` 只在 0.1.7-rc.1 起才有导出，
 * 0.1.2 / 0.1.5 两代没有这个名字，直接 import 会让整条插件在那一代加载失败；而本插件
 * 还要在 0.1.5 上用同一个阈值截断（那代没有 title 概念，这个数是本插件自律的）。
 *
 * 值必须与上游 `MAX_TITLE_LENGTH` 一致（当前同为 120）。漂移由
 * `tests/schedule-title-max-drift.test.ts` 看守：它读已装上游的实际值，两边不等就红 ——
 * 这样既不牺牲跨代加载，也不会悄悄跟上游分家。
 */
export const SCHEDULE_TITLE_MAX = 120;

/**
 * 读取一个**可能不存在**的导出（宿主侧唯一实现）。
 *
 * 必须走 namespace + 属性访问，不能用具名 import：ESM 具名 import 在目标导出
 * 缺失时是**链接期硬失败**（`SyntaxError: does not provide an export named …`），
 * 无法用 `as unknown as` 兜底。0.1.7 删掉 `renderEveryReminderBatchFraming` 后，
 * 具名 import 会让整个插件在 0.1.5 上也无法加载——正好与支持区间相反。
 *
 * 客户端侧 `client/primitives-compat.ts` 的 `pick` 读的是另一个上游包
 * （`@deepseek-ai/dsh-client-ui-primitives`），口径相同但**跨端边界不共用**：
 * 并把这一份引过去会把 `dsh-schedule` 拖进 client bundle。
 */
export function pickUpstreamExport<T>(name: string): T | undefined {
  return (sched as unknown as Record<string, unknown>)[name] as T | undefined;
}

/**
 * 本模块内部的短名。
 *
 * 保留 `pick` 这个调用形状是**结构性护栏的一部分**：`tests/kernel-version-source-kind.test.mjs`
 * 按字面 `pick<…>('renderRecurringReminderBatchFraming') !== undefined` 认「符号探测只做兜底、
 * 排在版本判定之后」。改名成 `pickUpstreamExport<…>` 会让那条断言失去锚点——所以对外导出新名、
 * 对内留一个别名，而不是把调用点逐字改掉。
 */
const pick = pickUpstreamExport;

/**
 * 0.1.7 的 `allocateScheduleId` 等价物。
 *
 * 随机 UUID 而非递增序号：与官方 `ScheduleService.create` 行为一致，且并发
 * 创建时天然无碰撞。0.1.5 下也可用（`ScheduleId` 是纯 brand 校验，任意
 * 非空字符串通过），因此本函数在两个代次上语义相同，无需双轨。
 *
 * @param _folded 仅为**保持调用点不变**而接受 0.1.5 的 `folded` 参数；0.1.7
 *   不再需要它来避让碰撞（UUID 本身唯一），故不使用。
 */
export function allocateScheduleIdCompat(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _folded?: unknown,
): ReturnType<typeof ScheduleId> {
  return ScheduleId(`schedule-${randomUUID()}`);
}

/**
 * 从提醒正文派生 `title`。
 *
 * 0.1.7 要求 title 非空、已 trim、≤120 字符。实测本插件历史 496 条提醒中
 * 最长 575 字符（27 条超限，占 5.4%），故**必须截断**而非直接透传 prompt。
 * 截断在词边界优先，找不到合适边界时按字符硬切并补省略号，保证结果始终
 * 是合法 title（`scheduleTitle` 不会抛）。
 */
export function deriveScheduleTitle(prompt: string): string {
  const normalized = prompt.trim();
  if (normalized.length === 0) return '定时提醒';
  if (normalized.length <= SCHEDULE_TITLE_MAX) return normalized;
  const clipped = normalized.slice(0, SCHEDULE_TITLE_MAX - 1);
  const lastBreak = Math.max(clipped.lastIndexOf(' '), clipped.lastIndexOf('　'));
  const body = lastBreak >= SCHEDULE_TITLE_MAX * 0.6 ? clipped.slice(0, lastBreak) : clipped;
  return `${body.trimEnd()}…`;
}

/**
 * 调用一个 `create*ScheduleRecord`，按目标代次决定是否追加 `title`。
 *
 * 0.1.5 签名为 `(id, prompt, selector, now)`；0.1.7 追加第 5 位必填 `title`。
 * 0.1.7 的 `scheduleTitle` 对空 / 未 trim / >120 字符一律抛错，故 title 必须
 * 由 `deriveScheduleTitle` 保证合法。
 */
function createRecord(
  name: string,
  id: ReturnType<typeof ScheduleId>,
  prompt: string,
  selector: unknown,
  now: number,
): ScheduleRecord {
  const fn = pick<(...args: unknown[]) => ScheduleRecord>(name);
  if (typeof fn !== 'function') {
    throw new Error(`dsh-later: dsh-schedule does not export ${name} — unsupported kernel generation.`);
  }
  // 0.1.7 的 arity 为 5；0.1.5 为 4。按 arity 择一，无需版本号判断。
  return fn.length >= 5
    ? fn(id, prompt, selector, now, deriveScheduleTitle(prompt))
    : fn(id, prompt, selector, now);
}

/** `createAfterScheduleRecord` 的跨版本包装。 */
export function createAfterRecord(
  id: ReturnType<typeof ScheduleId>,
  prompt: string,
  afterSeconds: number,
  now: number,
): ScheduleRecord {
  return createRecord('createAfterScheduleRecord', id, prompt, afterSeconds, now);
}

/** `createAtScheduleRecord` 的跨版本包装。 */
export function createAtRecord(
  id: ReturnType<typeof ScheduleId>,
  prompt: string,
  scheduledAt: string,
  now: number,
): ScheduleRecord {
  return createRecord('createAtScheduleRecord', id, prompt, scheduledAt, now);
}

/** `createEveryScheduleRecord` 的跨版本包装。 */
export function createEveryRecord(
  id: ReturnType<typeof ScheduleId>,
  prompt: string,
  everySeconds: number,
  now: number,
): ScheduleRecord {
  return createRecord('createEveryScheduleRecord', id, prompt, everySeconds, now);
}

/**
 * 周期提醒批次的 framing 渲染。
 *
 * 0.1.5 导出 `renderEveryReminderBatchFraming`，0.1.7 改名为
 * `renderRecurringReminderBatchFraming`（并扩展到 daily/weekly/cron，本插件
 * 只产生 `every` 记录）。两代参数与返回结构一致，按存在性择一。
 */
export function renderRecurringBatchFraming(reminders: readonly unknown[]): string {
  const render =
    pick<(r: readonly unknown[]) => string>('renderEveryReminderBatchFraming') ??
    pick<(r: readonly unknown[]) => string>('renderRecurringReminderBatchFraming');
  if (typeof render !== 'function') {
    throw new Error(
      'dsh-later: dsh-schedule exposes neither renderEveryReminderBatchFraming ' +
        'nor renderRecurringReminderBatchFraming — unsupported kernel generation.',
    );
  }
  return render(reminders);
}

/** 判定结果的出处（诊断文案要说清「凭什么这么选」）。 */
export type MessageSourceVia = 'kernel-version' | 'symbol-probe';

/** 一次 source kind 判定的完整结论。 */
export interface MessageSourceDecision {
  readonly kind: 'schedule' | 'plugin';
  readonly via: MessageSourceVia;
  /** 人类可读的依据，例如 `内核 0.1.7-rc.1（读自 @deepseek-ai/dsh-schedule）`。 */
  readonly detail: string;
}

/** `messageSourceDecision` 的可注入面（测试不依赖真实内核安装）。 */
export interface MessageSourceProbeOptions {
  /** 读内核版本；默认真去解析宿主包。读不到时返回 `undefined`。 */
  readKernel?: () => KernelVersion | undefined;
  /** 符号探测：`renderRecurringReminderBatchFraming` 是否存在（降级路径用）。 */
  hasModernRenderName?: () => boolean;
  /** 降级警告出口（默认 `console.warn`，每进程一次）。 */
  warn?: (message: string) => void;
}

/** 判定缓存：本进程内内核版本不会变，投递却每次都要用这个结论。 */
let decisionCache: MessageSourceDecision | undefined;
/** 降级警告只刷一次（每次都刷会淹掉真问题，同 `group-status-facet` 的克制法）。 */
let warnedFallback = false;

/** 清掉判定缓存与「已警告」状态。只给测试用——生产路径上缓存就该活到进程结束。 */
export function resetMessageSourceDecision(): void {
  decisionCache = undefined;
  warnedFallback = false;
}

/**
 * 提醒注入消息该用哪个 `source.kind`（issue #75 改的就是这里的判定方式）。
 *
 * **版本优先，符号兜底**：
 *
 * 1. 读到内核版本 → 与 {@link PLUGIN_KIND_RETIRED_SINCE} 比（含预发布语义）。
 *    `0.1.7-rc.1` 起 `kind:'plugin'` 被 v4 准入拒绝，官方 `dsh-schedule` 自己在那一代
 *    注入提醒用的就是 `{ kind: 'schedule' }`，所以这一代往后一律 `schedule`；更早一律 `plugin`。
 * 2. 读不到版本 → 退回旧的符号探测，并**警告一次**。
 *
 * 为什么非用版本号不可：这两个破坏性变更**不在同一个 rc 落地**——rc.1 已经删了
 * `plugin` kind，但 `renderEveryReminderBatchFraming` 的改名要到 rc.2。于是 rc.1 是一代
 * 「旧符号还在、旧 kind 已死」的组合代，按符号存在性推断必然选错。而且 0.1.5 与
 * 0.1.7-rc.1 的 `dsh-schedule` 导出面**逐符号相同**（两版都在 registry 里，实测
 * `renderEveryReminderBatchFraming` / `allocateScheduleId` 两边都有），所以连换个符号探测
 * 都救不回来——能区分的只有版本号。原注释写的「`schedule` 与
 * `renderRecurringReminderBatchFraming` 同属 0.1.7 引入，二者同时存在即为 0.1.7+」正是
 * 这个被实测推翻的前提。
 *
 * 后果为什么必须被看见：选错是**静默**的——提醒到点不投递、会话日志里没有 dispatch 也没有
 * 校验报错（那条在宿主 stdout），用户只看到「超时未确认」。
 */
export function messageSourceDecision(options: MessageSourceProbeOptions = {}): MessageSourceDecision {
  if (decisionCache !== undefined) return decisionCache;
  const readKernel = options.readKernel ?? readKernelVersion;
  const kernel = readKernel();
  if (kernel !== undefined) {
    const retired = versionAtLeast(kernel.version, PLUGIN_KIND_RETIRED_SINCE);
    if (retired !== undefined) {
      decisionCache = {
        kind: retired ? 'schedule' : 'plugin',
        via: 'kernel-version',
        detail: `内核 ${kernel.version}（读自 ${kernel.specifier}），plugin kind ${retired ? '已淘汰' : '仍受支持'}（阈值 ${PLUGIN_KIND_RETIRED_SINCE}）`,
      };
      return decisionCache;
    }
  }
  const hasModernRenderName = options.hasModernRenderName
    ?? (() => pick<(r: readonly unknown[]) => string>('renderRecurringReminderBatchFraming') !== undefined);
  const kind: MessageSourceDecision['kind'] = hasModernRenderName() ? 'schedule' : 'plugin';
  if (!warnedFallback) {
    warnedFallback = true;
    const warn = options.warn ?? ((message: string) => console.warn(message));
    warn(
      'dsh-later: 读不到内核版本，退回符号探测判定消息 source kind。在 0.1.7-rc.1 这类'
      + '「旧符号仍在、plugin kind 已淘汰」的组合代上这会选错（issue #75），表现为提醒到点'
      + '不投递且无报错。排查：确认插件的解析根能解析到 @deepseek-ai/dsh 或 dsh-schedule 的 package.json。',
    );
  }
  const decision: MessageSourceDecision = {
    kind,
    via: 'symbol-probe',
    detail: `符号探测（内核版本读不到，阈值 ${PLUGIN_KIND_RETIRED_SINCE} 无法应用）`,
  };
  // 降级结论**同样缓存**：探测一次要解析四个 specifier、每次投递都重跑没有意义，而「读不到版本」
  // 基本是装配现场问题——修好它必然伴随宿主重启，届时本模块重载、缓存自然干净。
  decisionCache = decision;
  return decision;
}

/**
 * 提醒注入消息的 `source`。
 *
 * `form:'notice'` + `summary` 两代都在（`ContextFormed` 未变），保留。
 *
 * `reminder: true` 时再挂 `laterReminder` 标记（issue #19）：客户端据此把自己的
 * 到点提醒与官方 `dsh-schedule` 的提醒分开，给前者一行可读的「定时提醒 · …」。
 * 改动通知（`[SCHEDULE CHANGE]`）与暂停留档的通知不传这个选项——它们不是投递。
 *
 * `prompt` 一并写进标记：`summary` 被 `boundContextSummary` 截到 120 字符，
 * 长提醒（上限 1000 字符）的全文要靠这个字段才能给出出口（issue #20）。
 *
 * 不能用具名类型断言跨代：source 的字面量 union 在两代不同，断言只会把
 * 编译错误推迟到运行期。
 */
export function scheduleMessageSource(
  boundedSummary: string,
  options?: { readonly reminder?: boolean; readonly prompt?: string },
): Record<string, unknown> {
  const plain = { form: 'notice', summary: boundedSummary };
  const base = options?.reminder === true
    ? withLaterReminderMarker(plain, { prompt: options.prompt })
    : plain;
  const { kind } = messageSourceDecision();
  return kind === 'schedule'
    ? { kind, ...base }
    : { kind, plugin: PLUGIN_LABEL, ...base };
}

/**
 * `foldScheduleEvents` 结果的读视图收窄。
 *
 * 0.1.5 的 `FoldedSchedules.active` 是 `ScheduleRecord[]`；0.1.7 改为
 * `LegacyScheduleRecord[]`（title 可选）。本插件只消费 `id` / `kind` /
 * `prompt` / `afterSeconds` / `everySeconds` / `scheduledAt`，这些字段在
 * `Legacy*` 视图中全部存在，故收窄无损。
 */
export function asLegacySchedules(folded: unknown): {
  readonly active: readonly ScheduleRecord[];
  readonly seenIds: ReadonlySet<string>;
} {
  return folded as {
    readonly active: readonly ScheduleRecord[];
    readonly seenIds: ReadonlySet<string>;
  };
}

/**
 * 把一条**读出来**的记录补到本仓的读视图形状（`title` 保证是合法字符串）。
 *
 * 为什么读路径需要这一步：`title` 是 **0.1.7-rc.2** 起才成为存量记录必填项的
 * （0.1.2 / 0.1.5 / 0.1.7-rc.1 写进日志的记录没有该字段），而上游
 * `decodeStoredTitle` / `decodeRecordTitle` 在 0.1.7-rc.2 之后对
 * 「缺失 / trim 后为空 / 未 trim / >120」一律抛 `ScheduleLogError`，
 * 并且**不**从 prompt 派生名字。本仓的读路径（`decodeScheduleChangeCompat`，
 * 投影与投递两条通道共用这一份实现）因此会把 0.1.2 / 0.1.5 时代的历史提醒整条判非法、
 * `catch { continue }` 静默跳过：升级内核后用户打开旧会话，自己的提醒全从 dock 与面板上消失。
 *
 * 只在**上游已经接受**这条记录之后调用（见 `decodeScheduleChangeCompat` 的注释——拒绝的
 * 判据仍是上游的完整字段校验，这里只补一个展示用字段），所以派生不出合法 title 时只能说明
 * 上游那代既不校验 title 也不要求它，此时原样返回（字段缺省）。
 *
 * 不能改写记录里已有的 title（哪怕上游那代没校验它）：那是用户录入的名字，
 * 读路径只做补齐，不做规范化。
 */
export function withScheduleTitle<T extends object>(record: T): T {
  const raw = (record as { title?: unknown }).title;
  if (typeof raw === 'string' && raw.trim().length > 0) return record;
  const prompt = (record as { prompt?: unknown }).prompt;
  return { ...record, title: deriveScheduleTitle(typeof prompt === 'string' ? prompt : '') };
}

/**
 * 上游 title 的三条诊断文案（`dsh-schedule/lib/index.js` 的 `decodeStoredTitle`）。
 *
 * 第一条同时是上游的导出常量 `REQUIRED_TITLE_MESSAGE`，另两条在函数体里是内联字符串，
 * 这里照抄一份。判据要回答的是「这条错误是不是 title 的」，只知道「上游有没有 title
 * 这个概念」不够。三条与 title 校验在同一次发布里引入，且是稳定诊断（上游在自己的
 * 测试里逐字断言），照抄的漂移风险低于把判据放宽成「任何错误都试一次」。
 * 运行时仍优先用上游导出的那份，这里的副本只给「声明了 newer 却没导出常量」的内核兜底。
 */
const REQUIRED_TITLE_MESSAGE = 'title is required and must be non-empty after trimming.';
const TITLE_TOO_LONG = /^title must be at most \d+ characters/;
const TITLE_NOT_TRIMMED = 'title must be a trimmed string';

/**
 * 这次拒读是不是**只**因为 title 这一项。
 *
 * 三个条件缺一不可，前两个是**结构性**的，第三个才是文案：
 *
 *  1. `title` 必须已经是记录的一个键，或者**本来就不该有**（这一代不校验 title）。
 *     另一种可能是键集不精确，那时补 title 要么多出一个键、要么补不上缺的
 *     `id` / `prompt` / `scheduledAt`，重试照样被拒——所以这里放行不等于放行坏记录。
 *  2. `title` 现在的值必须**确实不合法**（缺失 / 非字符串 / trim 后空 / 未 trim /
 *     超长）。它合法却还被拒，说明拒的理由在别处，不补。
 *  3. 上游这次的诊断必须正好是 title 那三条之一。
 *
 * 为什么第 1、2 条不够、还得看文案：上游 `decodeRecordTitle` 是**先**校 title
 * **再**校键集。一条记录同时缺 title 与别的字段时，补完 title 重试会在别处抛——
 * 那一抛必须原样传出去（用户的记录真的坏了），不能被当成「补齐也没用，那就返回
 * 补齐后的脏记录」。所以补齐后**只在**第 3 条仍成立时才接受。
 *
 * 不反过来「只要补齐后不抛就接受」：那正是「try 全部兜住」的写法，等于把所有键
 * 都变成可选。上游每加一个必填键，本仓就会静默接受缺它的记录。
 */
function isTitleRejection(record: Record<string, unknown>, error: unknown): boolean {
  const raw = record['title'];
  const hasTitleKey = 'title' in record;
  const invalid = !hasTitleKey && !upstreamRequiresTitle()
    ? false
    : raw === undefined ||
      typeof raw !== 'string' ||
      raw.trim().length === 0 ||
      raw.length > SCHEDULE_TITLE_MAX ||
      raw.trim() !== raw;
  if (!invalid) return false;
  const message = error instanceof Error ? error.message : '';
  if (message === TITLE_NOT_TRIMMED || TITLE_TOO_LONG.test(message)) return true;
  return message === (pick<string>('REQUIRED_TITLE_MESSAGE') ?? REQUIRED_TITLE_MESSAGE);
}

/**
 * 上游**这一代**是否校验存量记录的 `title`（0.1.7-rc.2 起为真）。
 *
 * 判据走 `pick()`（见本文件顶部的理由）：`REQUIRED_TITLE_MESSAGE` 与
 * `decodeStoredTitle` 在 0.1.7-rc.2 同时引入，而 0.1.2 / 0.1.5 / 0.1.7-rc.1
 * 三个代次都没有它（实测本机 11 代安装树）。这一代不校验时，缺失 title 的记录
 * 本来就能被上游接受，此处无需、也不该替它补——补了反而会让上游的
 * `hasExactKeys` 多出一个不该有的键。
 */
function upstreamRequiresTitle(): boolean {
  return pick<string>('REQUIRED_TITLE_MESSAGE') !== undefined;
}

/**
 * 一次 `decodeScheduleRecord` 的兜底调用：上游因 **title 这一项**拒读时，
 * 补一个合法 title 重试一次；其它任何原因仍然抛。
 *
 * 为什么必须重试而不是「先补后调」：先补后调等于在**写入方向**瞒过上游——创建路径
 * 的 `scheduleTitle` 明确写着「不从 prompt 派生名字」，读路径替创建路径补名字就绕过
 * 了这条规矩。而读路径的诉求恰好相反：记录**已经在日志里**，拒读的代价是用户丢提醒
 * （0.1.2 / 0.1.5 写的历史记录没有 title 字段，升级到 rc.2 后整条被判非法），
 * 不是某个操作被拒。所以兜底只发生在「记录除了名字没别的毛病」这一种情形。
 *
 * 本函数不吞任何异常：唯一的 catch 是「先按原样问一次」，退回的判据见
 * {@link isTitleRejection}；重试那次抛什么就传什么。
 *
 * 三处细节，对应三个「这里能不能偷懒」的自问：
 *  - **非对象不试**：`decodeScheduleRecord` 的第一件事就是 `isRecord`，那种输入连
 *    「键集」都谈不上，重试只会把同一条错误再抛一遍，不如原样抛；
 *  - **不替旧代补**：`upstreamRequiresTitle()` 为假的时代，上游压根不校验 title，
 *    缺 title 的记录本来就能过。此时还补，反而让 `hasExactKeys` 多出一个不该有的键，
 *    把一条合法旧记录判成非法——兜底成了退步；
 *  - **重试后只认「还怪 title」**：补齐后若仍在 title 上报错，说明派生出的名字也不
 *    合法（prompt 为空串等），记录确实不可读；若改为抱怨键集，说明毛病在别处。
 *    两种都原样传出去。
 */
export function decodeRecordTolerant(value: unknown): unknown {
  const decode = pick<(v: unknown) => unknown>('decodeScheduleRecord');
  if (typeof decode !== 'function') return value;
  try {
    return decode(value);
  } catch (error) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw error;
    const record = value as Record<string, unknown>;
    if (!isTitleRejection(record, error)) throw error;
    const patched = withScheduleTitle(record);
    // 补完再问一次上游，**不**看它这次抛什么就接受：补齐后若改为抱怨键集，说明这条
    // 记录除了 title 还有别的毛病，那一抛必须原样传出去（下面的 catch 就是为此而写）。
    return decode(patched);
  }
}

/** 本插件在 0.1.5 时代的 source 标签（0.1.7 已无 plugin kind，仅作回退标识）。 */
const PLUGIN_LABEL = '定时提醒';

/**
 * `schedule/change` 事件解出的三种操作（本仓的**读视图**）。
 *
 * 上游 `0.2.2-alpha.3` 起类型面不再导出 `ScheduleChange`（GitHub issue #12），本仓按
 * 旧版语义自行声明，因此跨代时上游删了它、本仓仍要用。
 *
 * `create.schedule` 用 `ScheduleRecord`：载荷是「写进日志的记录」，语义就是上游那个类型
 * （0.1.2 / 0.1.5 写的历史记录缺 `title`，读路径由 `decodeRecordTolerant` 补齐，见该处注释）。
 * 消费方向各自收窄（`projection.ts` 收成 `StoredScheduleRecord`、`user-tools.ts` 直接用）。
 */
export type ScheduleChange =
  | { readonly operation: 'create'; readonly schedule: ScheduleRecord }
  | { readonly operation: 'delete'; readonly id: string }
  | { readonly operation: 'dispatch'; readonly id: string; readonly acceptedAt?: string };

/**
 * 旧代次的变更解码器；`0.2.2-alpha.3` 起不存在（返回 `undefined`）。
 *
 * 但**不能就此跳过**：alpha.3 保留了 `decodeScheduleRecord`（只解记录、不解
 * `{operation, schedule}` 包装），而载荷形状两代一致。取不到旧解码器时在本仓库
 * 拆开包装、把 `schedule` 交给 `decodeScheduleRecord` 校验——语义与旧解码器一致。
 *
 * 「拆包装」这个坑只写一份：以前 `projection.ts` 与 `user-tools.ts` 各有一份，而
 * 两处都必须有、只改一处就会出现「fold 通了、投影还是空」的半残状态（0.2.2-alpha.3
 * 上真实发生过：提醒能建、能投递，GUI 上什么都看不见，issue #12 第二段）。
 * 两份合成一份后这类「只改一处」在结构上不可能再发生——护栏换成
 * `tests/schedule-change-decode-parity.test.mjs`，它同时压投影（`apply`）与投递
 * （`foldUserState`）两条通道，并直接测本文件的兜底分支。
 */
const upstreamScheduleChangeDecode = pickUpstreamExport<(data: unknown) => ScheduleChange>(
  'decodeScheduleChange',
);

/** 兜底解码器（见上方 `upstreamScheduleChangeDecode` 的注释）。 */
export function decodeScheduleChangeCompat(data: unknown): ScheduleChange {
  const upstream = upstreamScheduleChangeDecode;
  if (upstream !== undefined) return upstream(data);
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new TypeError('schedule change must be an object');
  }
  const payload = data as Record<string, unknown>;
  const operation = payload['operation'];
  if (operation === 'create') {
    const raw = payload['schedule'];
    // 记录解码走 `decodeRecordTolerant`：上游拒读**只因 title** 时补一个派生名字
    // 重试，其它拒读理由照旧抛给调用方的 `catch { continue; }`。原因是历史记录
    // （0.1.2 / 0.1.5 写的）没有 title 字段，而上游 0.1.7-rc.2 起把它变成必填——
    // 不补齐的话，升级内核后用户自己的旧提醒会被静默跳过，连列表都看不见。
    const record = decodeRecordTolerant(raw) as ScheduleRecord;
    if (typeof (record as { id?: unknown })?.id !== 'string') {
      throw new TypeError('schedule change create requires a record with a string id');
    }
    return { operation: 'create', schedule: record };
  }
  if (operation === 'delete') {
    const id = payload['id'];
    if (typeof id !== 'string') throw new TypeError('schedule change delete requires a string id');
    return { operation: 'delete', id };
  }
  if (operation === 'dispatch') {
    const id = payload['id'];
    if (typeof id !== 'string') throw new TypeError('schedule change dispatch requires a string id');
    const acceptedAt = payload['acceptedAt'];
    return typeof acceptedAt === 'string'
      ? { operation: 'dispatch', id, acceptedAt }
      : { operation: 'dispatch', id };
  }
  throw new TypeError(`unknown schedule change operation ${String(operation)}`);
}

/**
 * `schedule/change` 事件里 `create` 操作的载荷类型。
 *
 * 0.1.7 起内核把「事件载荷」与「内部记录」拆成两个类型：
 * - `ScheduleCreateChange.schedule` 是 **`LegacyScheduleRecord`**（title 可选）
 * - `ScheduleRecord` 是 Host 内部的新格式（title 必填，且含 daily/weekly/cron）
 *
 * 本插件只产生 `after` / `at` / `every` 三种（见 buildScheduleRecord），三者都是
 * `Legacy*` 的对应分支去掉「title 必填」后的结果，故结构兼容。
 *
 * 但 TS 层面 `ScheduleRecord`（6 变体联合）对 `LegacyScheduleRecord`（3 变体）
 * 不可赋值——**这不是运行时问题，是联合宽度问题**。故在此显式收窄：本插件
 * 的产出已经过 `createAfter/At/EveryRecord` 限定，不含 daily/weekly/cron。
 */
export function toChangePayload(record: ScheduleRecord): never {
  return record as never;
}
