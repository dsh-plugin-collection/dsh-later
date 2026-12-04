/**
 * 用户工具的**闭包错误面**：错误码联合、稳定错误值、id 形状判据，以及上游
 * `ScheduleInputError` 的本地化翻译。
 *
 * 本文件从 `user-tools.ts` 拆出（**纯搬运，逐字未改**）。拆分只动了**定义的位置**，
 * 没动导出面：`UserScheduleErrorCode` / `UserScheduleError` / `UserScheduleResult` /
 * `isValidScheduleId` / `internalError` / `persistenceError` / `toInputError` 仍由
 * `src/user-tools.ts` 以 `export … from './user-errors.js'` 再导出，
 * 既有 import 路径与导出名一条都没变。
 *
 * 为什么错误码必须一个不少地照抄上游：`toInputError` 是上游闭包的**直通翻译器**
 * （`code: error.code`），联合少一个成员，升级内核时 tsc 会如实报 TS2322 —— 那正是
 * 我们要的早期信号，而不是在运行期把新码悄悄折叠成 `internal_error`。
 * `tests/error-code-superset.test.ts` 从源码文本里解析这个联合，读的路径跟着本文件走，
 * 断言（上游每个码都必须是本联合的成员）一个字没动。
 *
 * ## 为什么 `hostT` / `hostTf` 也在这里
 *
 * 它们是「取当前作用域字典」的两个私有读法，唯一消费方是**校验纯函数**那一批
 * （现在住在 `prompt-limits.ts`）。错误渲染（`internalError` / `persistenceError` /
 * `toInputError`）同样要读字典，于是这两个读法跟着错误面走，校验层按需 import。
 * 事务体**不用**它们：那条路径上一律读入口钉住的 `HostText`（见 `locale-scope.ts`
 * 与 `user-tools.ts` 的 `withHostLocale`）——语言是这次调用的属性，不是「此刻作用域
 * 是什么」。
 *
 * @module dsh-later/user-errors
 */

import { ScheduleInputError } from '@deepseek-ai/dsh-schedule';
import { currentLocale } from './locale-scope.js';
import type { HostText } from './locale-scope.js';
import { hostDictFor, hostFormat } from './locales/host.js';
import type { HostUIKey } from './locales/host.js';

/**
 * schedule id / uid 的形状判据：非空、且**未夹带**首尾空白。
 *
 * 为什么要求 `trim()` 前后一致，而不是「trim 后非空」：本插件的 id 全由
 * `allocateScheduleId` 生成（`schedule-${randomUUID()}`）、uid 由 `newTaskUid()`
 * 生成，绝不会带空白。放行 `" schedule-x "` 的后果是「用户手里那个串」与
 * 「实际操作的那个 id」不是同一个，而报错回显的又是原始串——两边对不上号，
 * 正是 issue #44 那类难查的形态。
 *
 * 收窄成类型谓词，调用点之后就不必再断言 `id` 是 string。
 */
export function isValidScheduleId(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.trim() === id;
}

/**
 * 取当前作用域的宿主字典。
 *
 * 只给**不需要跨 await 的纯函数**用（校验函数那一批）；事务体一律读入口钉住的
 * {@link HostText}——那条路径上的语言必须显式随闭包走，见本模块上方那段说明。
 *
 * `hostDictFor(undefined)` 会回退 zh（`isLocaleId` 判假），与本模块的历史行为一致。
 *
 * 注（拆分时新增的一行）：上句说的「本模块上方那段说明」指语言作用域那整段叙事，
 * 它随 locale 再导出块留在 `src/user-tools.ts`。本函数读的 `currentLocale` 与那里
 * 再导出的 `currentHostLocale` 就是本函数读的这个 `currentLocale`，搬迁前后行为逐字一致。
 */
export function hostT(): ReturnType<typeof hostDictFor> {
  return hostDictFor(currentLocale());
}

/**
 * 按当前作用域语言格式化一条带占位符的回执（同样只给不需要跨 await 的纯函数用）。
 *
 * 占位符走 `hostFormat` 的 `{name}` 语法而**不是**模板字符串拼接：拼接会把「语序」
 * 固化进代码（中文「{date} {time} 在 {tz} 里…」与德语「Zur Zeit … in {tz}」语序不同），
 * 那正是多语言最常见的错法。参数名逐字保留，位置由各语言译文自己决定。
 */
export function hostTf(key: HostUIKey, params: Record<string, string | number>): string {
  return hostFormat(hostT()[key], params);
}

/**
 * 用户工具稳定的闭包错误集合（在 dsh-schedule 闭包之上追加本插件专用码）。
 *
 * `subagent_session` 来自 dsh-schedule 0.2.1（实测 0.2.1-rc.2）：上游对
 * 「委派深度 > 0 的子 agent 会话」拒绝武装投递——`ScheduleService.create`
 * 抛 `ScheduleInputError('subagent_session')`，`update` 返回同名非变更结果。
 *
 * 本插件**不在工具层重复这条深度守卫**，因为两边在官方宿主上构造等价：
 *   - 用户工具只在 `agent/created`、且该 agent 被判定为 root 时注册
 *     （src/index.ts 的 later.userToolsLifecycle()）。判据所在：
 *     **0.2.2-rc.1 及更早**由 `ctx.agents.roots()` 回答，它只含「没有 owning
 *     agent context」的顶层 agent；而子 agent 无论首建还是冷恢复都经
 *     `ownerCtx.agents.create|resume({ parentAgent })` 创建（dsh-subagent 的
 *     child-agent/materialize），必然带 owner，永远进不了 `roots()`。
 *     **0.2.2-rc.2 起**宿主删掉了 `roots()`（owner 关系不可见），改由
 *     `upstream-compat.ts` 的 `isRootAgent` 读会话头 `delegationDepth` /
 *     `origin` 判定——而子 agent 的会话头恰好被 stamp 了
 *     `origin:'subagent'` 与 `delegationDepth = parent+1`（见下一条），
 *     两代判据因此指向同一个集合：子 agent 拿不到本工具这条 create 通道。
 *   - 子 agent 的会话头同时被 stamp `origin:'subagent'` 与
 *     `delegationDepth = parent+1`；官方会话控制器对 `origin === 'subagent'`
 *     的普通 resume 直接拒绝（session/agent-busy），因此「深度 > 0 却以 root
 *     身份存活」的会话在官方路径上不可构造。
 *   结论：`delegationDepthOf(agent) > 0` 的 agent 本就不是本插件的注册对象，
 *   再加一次深度判断只会复制上游规则。本码仅作为**类型闭包**的一部分，接住
 *   上游未来可能经 toInputError 透传的同名 code；上游继续增码时由
 *   tests/error-code-superset.test.mjs 从实际类型声明里取联合、断言本类型是
 *   它的超集。
 *
 * 为什么"本插件不产生它"仍必须登记：`toInputError` 是上游闭包的**直通翻译器**
 * （`code: error.code`），本类型少一个成员就不是超集 —— 0.2.1 升级时 tsc 会如实
 * 报 TS2322，而不是在运行期把新码折叠成 `internal_error`。另外本插件的写路径不经过
 * `ScheduleService`（自己 append `schedule/change` 再 fold），所以即便在同代次下，
 * 该码也只能从上游侧透传进来，不能由本插件自己编造。
 */
export type UserScheduleErrorCode =
  | 'invalid_prompt'
  | 'invalid_selector'
  | 'invalid_time_zone'
  | 'not_future'
  | 'time_out_of_range'
  | 'frequency_too_high'
  | 'invalid_rule'
  | 'subagent_session'
  | 'schedule_not_found'
  | 'already_overdue'
  | 'quota_exceeded'
  | 'persistence_uncertain'
  | 'unsupported_kind'
  | 'not_paused'
  | 'internal_error';

/** 封闭错误值。 */
export interface UserScheduleError {
  readonly ok: false;
  readonly code: UserScheduleErrorCode;
  readonly message: string;
}

/**
 * 稳定内部错误（不透出异常细节）。 */
export function internalError(text?: HostText): UserScheduleError {
  return { ok: false, code: 'internal_error', message: (text?.dict ?? hostT()).errToolInternalFailed };
}

/** 稳定持久化不确定错误。 */
export function persistenceError(text?: HostText): UserScheduleError {
  return {
    ok: false,
    code: 'persistence_uncertain',
    message: (text?.dict ?? hostT()).errToolPersistenceUnconfirmed,
  };
}

/**
 * `ScheduleInputError.code` → 宿主字典键（issue #198）。
 *
 * ## 为什么必须接这一层
 *
 * 上游那些 message 是**英文**且**只给模型/开发者看**的（`The scheduled time must be
 * strictly in the future.` 之类）。它们会经 `toInputError` 原样进工具回执——
 * 于是德语用户提交一个过去的时刻，看到一句英文。8 门字典早就有这批 `err*` 键，
 * 只是从来没人接上，「键在、引用 0」看起来像没用的死键。
 *
 * ## 为什么用一张表而不是 switch
 *
 * 表是可以被测试枚举的：`tests/error-code-superset.test.mjs` 从上游声明里取全部
 * `ScheduleInputErrorCode`，缺一行就在这里少一个本地化分支。switch 只能靠人读。
 *
 * ## 哪些码**不**走本地化（取舍，别顺手补）
 *
 * - `quota_exceeded` → `errQuotaExceeded` 带 `{max}` 占位符，而上游 `ScheduleInputError`
 *   的 message 里没有「上限是多少」这个数（那是 `ScheduleService` 才知道的额度）。
 *   填一个猜来的数比英文原文更误导，所以这一条**保留上游文案**。本插件自己判额度时
 *   走的是 `errToolQuotaFull`（带 `{maxSchedules}`），那条是真数。
 * - 表里没有的码（上游将来新增，且本仓还没写文案）一律回落上游 message：宁可英文，
 *   也不要一条对不上号的本地文案。表里**没有** `internal_error` 的兜底意义在此——
 *   它由 {@link internalError} 自己渲染。
 */
const INPUT_ERROR_KEY: Partial<Record<UserScheduleErrorCode, HostUIKey>> = {
  invalid_prompt: 'errEmptyPrompt',
  invalid_selector: 'errInvalidSelector',
  invalid_time_zone: 'errToolTimeZoneInvalid',
  not_future: 'errNotFuture',
  time_out_of_range: 'errTimeOutOfRange',
  frequency_too_high: 'errFrequencyTooHigh',
  invalid_rule: 'errInvalidRule',
  subagent_session: 'errSubagentSession',
  schedule_not_found: 'errScheduleNotFound',
  already_overdue: 'errAlreadyOverdue',
  unsupported_kind: 'errUnsupportedKind',
  not_paused: 'errNotPaused',
};

/** 把 dsh-schedule 的 ScheduleInputError 翻译为闭包错误值（文案走本地字典）。 */
export function toInputError(error: unknown, text?: HostText): UserScheduleError {
  if (error instanceof ScheduleInputError) {
    // `code` 原样透出（`tests/upstream-compat.test.mjs` 钉着「翻译器不吞码」）。
    const key = INPUT_ERROR_KEY[error.code];
    if (key !== undefined) {
      return { ok: false, code: error.code, message: (text?.dict ?? hostT())[key] };
    }
    return { ok: false, code: error.code, message: error.message };
  }
  return internalError(text);
}
