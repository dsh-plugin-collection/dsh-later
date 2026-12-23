/**
 * 用户工具核心实现：`user_schedule_create` / `user_schedule_list` /
 * `user_schedule_delete`。
 *
 * 复用 dsh-schedule 导出的领域函数（fold / allocate / 各 create 函数 /
 * scheduleView），写入**完全兼容**的 `schedule/change` 事件（不携带 `source`
 * 字段，避免破坏 dsh-schedule 严格解码）。
 *
 * 用户来源（所有权 + 投递形态）记录在**插件自己的 sidecar 文件**里
 * （ownership-store.ts），**不再写入会话日志**——2026-09 根治：伴生事件
 * `session-scheduler/user-schedule` 曾因宿主持久化静默丢行而留下永久 seq
 * 缺口，让整份历史被拒读。日志里若仍残留旧的伴生事件（历史日志），fold
 * 会继续读取（读兼容），但本模块不再产生它们；前提是那份历史日志已按 #58 迁移
 * （`scripts/migrate-owned-events.mjs` 补 `ignorable: true`）——未迁移时宿主持久层
 * 会整份拒读，根本轮不到这里 fold。
 *
 * 所有读改写操作按 agent 串行化（同 dsh-schedule 的 agent-scoped 队列），
 * 保证 id 分配与 fold 不会并发竞争。
 *
 * ## 本文件现在只剩什么（2026-12 拆分后，本节为新增）
 *
 * 2026-12 把 1670 行按职责拆成四个模块，本文件只留**入口与再导出**：
 *
 * | 搬走的职责 | 新落点 |
 * | --- | --- |
 * | 错误码联合、错误值、id 形状判据、上游错误的本地化翻译 | `user-errors.ts` |
 * | 提示字符上限、`validateCreateInput` 三选一校验、`at` 归一化 | `prompt-limits.ts` |
 * | `schedule/change` 与所有权/投递的 fold、fold 缓存、`foldOrFail` | `user-folds.ts` |
 * | per-agent 串行事务、append/flush/补偿、wire 视图序列化 | `user-persistence.ts` |
 *
 * 六个入口函数本身**留在本文件**：它们是行为的编排者，读代码的人从工具名应能一步
 * 走到这里。`resolveActiveScheduleId` 也留在这里——它是入口层共用的 id 换算，
 * 被 delete / edit / pause 三处调用，且 `tests/edit-uid-resolution.test.ts` 用它
 * 当「三处口径一致」的锚点。
 *
 * 导出面**逐字不变，只是定义搬了家**：下面 `export … from` 的那一大批名字，
 * `lib/user-tools.js` 的既有导出面一个不少、名字一字不改；测试与 `src/commands.ts`
 * / `src/index.ts` / `src/schedule-parser.ts` 全部按原路径 `./user-tools.js` import。
 *
 * 上面那段「fold 会继续读取旧伴生事件」现在实现于 `user-folds.ts`；
 * 那段「按 agent 串行化」的队列现在实现于 `user-persistence.ts` 的
 * `runUserScheduleTransaction`。上面的原文一行未改，只补这两句落点指针。
 * @module dsh-later/user-tools
 */

import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { ScheduleId } from '@deepseek-ai/dsh-schedule';
import type { ScheduleRecord } from '@deepseek-ai/dsh-schedule';
import {
  allocateScheduleIdCompat as allocateScheduleId,
  createAfterRecord as createAfterScheduleRecord,
  createAtRecord as createAtScheduleRecord,
  createEveryRecord as createEveryScheduleRecord,
  toChangePayload,
} from './schedule-compat.js';
import type { UserScheduleDelivery } from './domain.js';
import {
  findScheduleIdByUid,
  getOwnership,
  getPaused,
  newTaskUid,
  recordOwnership,
  recordPaused,
  removeOwnership,
  removePaused,
  sanitizeAttachments,
} from './ownership-store.js';
import type { PausedEntry, ScheduledAttachment } from './ownership-store.js';
import {
  currentLocale,
  enterLocale,
  hostTextFor,
  resetLocaleScopeForTest,
  withLocaleScope,
} from './locale-scope.js';
import type { HostText } from './locale-scope.js';
import {
  DEFAULT_MAX_PROMPT_CHARS,
  validateCreateInput,
  validatePrompt,
} from './prompt-limits.js';
import type { PromptLimits, UserScheduleCreateInput } from './prompt-limits.js';
import { foldOrFail } from './user-folds.js';
import { internalError, isValidScheduleId, persistenceError, toInputError } from './user-errors.js';
import type { UserScheduleError } from './user-errors.js';
// `UserScheduleResult` 及其五个入口 Result 联合**声明在本文件**（见下方原文档块），
// 所以这里只从 `user-errors.js` 取错误值本身。
import {
  buildScheduleRecord,
  compensateAppend,
  flushSession,
  restoreEditedRecord,
  runUserScheduleTransaction,
  scheduleViewCompat,
  serializeScheduleView,
} from './user-persistence.js';
import type { ScheduleRecordView } from './user-persistence.js';

// ─── 再导出（导出名与 lib/user-tools.js 的既有导出面逐字一致）────────────────
//
// 为什么是再导出而不是把实现留在本文件：六个入口是「编排者」，读代码的人从工具名
// 应该一步走到入口；被编排的层（错误面 / 校验 / 折叠 / 持久化）各有单一职责，
// 分别住在自己的模块里。再导出让**导出面**完全不变，而**文件职责**变单一。
export {
  DEFAULT_MAX_PROMPT_CHARS,
  isValidIanaZone,
  resolvePromptLimits,
  validateCreateInput,
  validatePrompt,
} from './prompt-limits.js';
export type { PromptLimits, UserScheduleCreateInput } from './prompt-limits.js';
export {
  internalError,
  isValidScheduleId,
  persistenceError,
  toInputError,
} from './user-errors.js';
export type { UserScheduleError, UserScheduleErrorCode } from './user-errors.js';
export {
  foldOrFail,
  foldOwnedDelivery,
  foldOwnedIds,
  foldScheduleEventsLikeUpstream,
  foldUserState,
} from './user-folds.js';
export type { FoldedUserSchedules, UserFoldState } from './user-folds.js';
export { runUserScheduleTransaction, serializeScheduleView } from './user-persistence.js';
export type { ScheduleRecordView } from './user-persistence.js';

/** 单 session 用户任务上限（PRD：防滥用）。 */
export const DEFAULT_MAX_SCHEDULES = 100;

/** 成功值。 */
export type UserScheduleResult<TSuccess> = TSuccess | UserScheduleError;

/** `user_schedule_create` 成功响应。 */
export type UserScheduleCreateResult = UserScheduleResult<ScheduleRecordView & { readonly ok: true }>;

/** `user_schedule_list` 成功响应。 */
export type UserScheduleListResult = UserScheduleResult<{
  readonly ok: true;
  readonly schedules: readonly ScheduleRecordView[];
}>;

/** `user_schedule_delete` 成功响应。 */
export type UserScheduleDeleteResult = UserScheduleResult<
  | {
      readonly ok: true;
      readonly id: string;
      readonly deleted: true;
      /** 日志里的 schedule id（暂停项的 wire id 即 uid）。通知面要用它，不是入参 id。 */
      readonly schedule_id?: string;
      readonly prompt?: string;
      readonly scheduled_at?: string;
    }
  | { readonly ok: true; readonly id: string; readonly deleted: false; readonly code: 'schedule_not_found' }
>;

/** `user_schedule_pause` 成功响应（仅 after）。 */
export type UserSchedulePauseResult = UserScheduleResult<{
  readonly ok: true;
  readonly uid: string;
  readonly schedule_id: string;
  readonly remaining_seconds: number;
  readonly scheduled_at: string;
  readonly prompt?: string;
}>;

/** `user_schedule_resume` 成功响应：新 scheduleId + 原 uid。 */
export type UserScheduleResumeResult = UserScheduleResult<{
  readonly ok: true;
  readonly uid: string;
  readonly schedule_id: string;
  readonly remaining_seconds: number;
  readonly prompt?: string;
}>;

/**
 * 本模块读语言的**唯一**入口是把作用域模块的再导出接过来（实现见 `locale-scope.ts`）。
 *
 * ## 为什么本模块不再自己持有栈（这是本轮修掉的那条缺陷）
 *
 * 这里曾有一份私有 `hostLocaleStack`，`schedule-parser.ts` 另有一份 `localeStack`。
 * 两套栈互不相通，于是同一个进程里「命令面」与「工具面」可以停在不同的语言上；
 * 而两边的回执都靠「此刻栈顶是什么」判语言，那个判据在并发调用下会串味（A 压 en、
 * 挂起、B 压 zh、A 恢复后读到 B 的 zh）。栈能表达「谁在最上面」，表达不了「哪一次调用」。
 *
 * 现在语言由 `locale-scope.ts` 的 `AsyncLocalStorage` 按**异步调用链**保存：一次
 * `withLocaleScope` 覆盖该链上所有 `await` 之后的部分，链与链之间互不可见。本模块与
 * `schedule-parser.ts` 都只从那里读，所以「同一时刻只能有一种语言」这件事在实现层面
 * 就成立，不必靠两边各自小心。
 *
 * ## 为什么这里保留三个同义的导出名
 *
 * `enterHostLocale` / `currentHostLocale` / `resetHostLocaleForTest` 是 `lib/user-tools.js`
 * 的既有导出面，`tests/user-tools-i18n.test.ts` 等直接按这些名字 import。合并改的是
 * **实现位置**，不是导出面：这里原样转出，调用点与历史用例一个都不用改。
 *
 * ## 为什么默认值仍是「无作用域 ⇒ zh」
 *
 * `validatePrompt` / `validateCreateInput` 是导出的纯函数，测试按**中文字面量**断言
 * message；把 locale 做成必填形参会让每条断言都得带上 locale，而且「某个调用点忘了传」
 * 不会编译期报错，只会悄悄退回中文——正是这次要修的缺陷。所以未进作用域时按 zh 渲染，
 * 那是「测试直接调用」的语境，也是 v1 的默认语言。
 *
 * ⚠️ 作用域只覆盖**同一条异步调用链**。读改写事务体排在 `runUserScheduleTransaction`
 * 的微任务里，虽然 `AsyncLocalStorage` 会把语言带过去，但入口仍然**显式**把字典交给
 * 事务闭包（{@link HostText}）：语言是这次调用的属性，让它在签名上可见，比让读者去追
 * 「此刻作用域里是什么」可靠。
 */
export const currentHostLocale = currentLocale;
export const enterHostLocale = enterLocale;
export const resetHostLocaleForTest = resetLocaleScopeForTest;
export { hostTextFor };
export type { HostText };

/**
 * 把「进语言作用域 → 钉一份文案 → 跑事务 → 退出」包成一步。
 *
 * 形状取自 `locale-scope.ts` 的 {@link withLocaleScope}：**非 async、`try` 里直接
 * `return body(text)`**。写成 `async` + `return await body(text)` 会把「退出作用域」
 * 推到事务体落定之后，而在旧栈实现里那意味着作用域跨着留在某个 locale 上（并发调用
 * 互相串味的正主）。`locale` 传 `undefined` 时**沿用当前作用域**，不翻回 zh——
 * 命令层已经钉了 en，它调进来的工具层就该用 en，否则又回到「命令面英文、工具面中文」。
 * @param locale - 宿主 locale 服务的 active id；`undefined` 表示本入口没指定。
 * @param body - 事务体；拿到本调用钉住的 {@link HostText}。
 */
export function withHostLocale<T>(
  locale: string | undefined,
  body: (text: HostText) => Promise<T>,
): Promise<T> {
  return withLocaleScope(locale, body);
}

/**
 * `ScheduleView` / `ScheduleState` / `ScheduleDeliveryMode` / `ScheduleChange`
 * 在 `dsh-schedule@0.2.2-alpha.3` 起一并从类型面移除（GitHub issue #12）。
 *
 * 这四个是本仓**读视图**的输入/输出形状，语义与旧版一致，因此在本仓自行声明，
 * 而不是跟着上游 import（跨代时上游会删、而本仓仍要用）：
 *  - `ScheduleState`：`scheduled`（还没到点）/ `overdue`（已到点未派发）；
 *  - `ScheduleDeliveryMode`：本插件恒为 `'host'`（提醒不离开所属会话）；
 *  - `ScheduleView` = `ScheduleRecord` + 上面两项；
 *  - `ScheduleChange`：`schedule/change` 事件解出的三种操作，**声明在
 *    `schedule-compat.ts`**（与解码器同处一层），这里再导出以保住
 *    `lib/types/user-tools.d.ts` 的既有导出面。
 *
 * 注（拆分时新增的一行）：`ScheduleView` 的实现（`scheduleViewCompat`）现在住在
 * `user-persistence.ts`，类型仍在这里声明并对外导出——**导出面不变**。
 */
export type ScheduleState = 'scheduled' | 'overdue';
export type ScheduleDeliveryMode = 'host';
export type ScheduleView = ScheduleRecord & {
  readonly state: ScheduleState;
  readonly deliveryMode: ScheduleDeliveryMode;
};
export type { ScheduleChange } from './schedule-compat.js';

/**
 * `user_schedule_create` 的可信通道选项。
 *
 * 安全边界（P0-1）：`delivery:'user'`（到点以用户身份代发，绕过注入防护）只能
 * 由人类显式输入的 `/later` 命令经 `trustedDelivery` **显式声明**——原始输入里的
 * 同名字段一律被忽略。模型工具与 GUI 面板通道不传该选项，永远得到安全的
 * `context` 注入形态；即使模型在工具参数里夹带 `delivery:'user'` 也无效。
 */
export interface UserScheduleCreateOptions {
  /** 可信通道显式声明的投递形态；未提供或非 'user' 一律按安全默认 'context'。 */
  readonly trustedDelivery?: UserScheduleDelivery;
  /**
   * 可信通道（人类显式输入的 `/later`）随命令提交的附件块。
   *
   * 与 `trustedDelivery` 同一道闸门：**只**接受选项传入，原始输入载荷里的
   * `attachments` 字段不具任何效力——模型工具与 GUI JSON 载荷永远带不进附件，
   * 防止任何通道夹带未准入的对象拼进代发消息。
   */
  readonly attachments?: readonly ScheduledAttachment[];
  /**
   * 宿主 locale 的 active id，仅用于本工具**回执文案**的语言选择。
   *
   * 为什么放在 options 而不是加到函数签名末尾：`userScheduleCreate` 的位置参数已经
   * 有 6 个（`input, agent, ctx, maxSchedules, options, limits`），再加一个会让本仓
   * 与测试里所有既有调用点都得数一遍参数，且「传错位」不会编译期报错（后两个都是
   * 可选对象/标量）。放进 options 对象后，既有调用点一个都不用改，语义也自洽：
   * options 本就是「可信通道传入的、不属于模型载荷的上下文」。
   */
  readonly locale?: string;
}

/** `user_schedule_create` 核心实现。 */
export async function userScheduleCreate(
  input: unknown,
  agent: Agent,
  ctx: Context,
  maxSchedules: number = DEFAULT_MAX_SCHEDULES,
  options?: UserScheduleCreateOptions,
  limits?: PromptLimits,
): Promise<UserScheduleCreateResult> {
  // 语言的取值必须包住整次调用：同步段里的 `validateCreateInput` 读当前作用域，
  // 事务体（微任务）读 `withHostLocale` 钉住的 `text`（见该函数的注释）。
  return withHostLocale(options?.locale, async (text) => {
    const validated = validateCreateInput(input, limits);
    if (!validated.ok) return validated;
    // 只认可信通道显式声明的形态；输入载荷中的 delivery 字段不具任何效力。
    const trustedDelivery = options?.trustedDelivery === 'user' ? 'user' : 'context';
    // 附件同理：仅取选项（可信通道）传入的块，并再过一次收窄（防御纵深——
    // 命令框架的准入已保证形状，但 options 是跨模块边界，不假设上游不变式）。
    const trustedAttachments = sanitizeAttachments(options?.attachments);
    return runUserScheduleTransaction(agent, async () => {
      const now = Date.now();
      const folded = foldOrFail(agent, text);
      if (!folded.ok) return folded;
      const { folded: state, owned } = folded.state;
      const activeCount = state.active.filter((record) => owned.has(record.id)).length;
      if (activeCount >= maxSchedules) {
        return {
          ok: false,
          code: 'quota_exceeded',
          message: text.tf('errToolQuotaFull', { maxSchedules }),
        };
      }
      const id = allocateScheduleId(folded);
      let record: ScheduleRecord;
      try {
        record = buildScheduleRecord(validated.value, id, now);
      } catch (error) {
        return toInputError(error, text);
      }
      // 所有权写 sidecar（append 之前：投影 fold 在事件到达时按 sidecar 判定归属）。
      // flush 失败则回滚，避免 sidecar 与日志漂移。
      const sessionId = agent.session.header?.id;
      recordOwnership(
        sessionId,
        id,
        trustedDelivery,
        newTaskUid(),
        record.kind === 'after' ? record.afterSeconds : undefined,
        trustedAttachments,
        // 到期时刻进 sidecar：宿主级扫描器靠它判断「哪条到点了」，而那条路径上
        // 会话可能一次都没被打开过（issue #11b）。
        Date.parse(record.scheduledAt),
      );
      try {
        agent.session.append('schedule/change', {
          version: 1,
          operation: 'create',
          schedule: toChangePayload(record),
        });
      } catch {
        removeOwnership(sessionId, id);
        return internalError(text);
      }
      if (!(await flushSession(ctx, agent.session))) {
        // 日志侧补一笔反向事件：内存里那条 create 已经进日志（可能落盘也可能只落一半），
        // 而 sidecar 马上要被撤。不补的话，一次「没落根」的 create 会在下次冷恢复的
        // fold 里复活成一条无人认领、且扫描器再也看不见的提醒（issue #205）。
        compensateAppend(
          ctx,
          agent.session,
          agent,
          [
            {
              type: 'schedule/change',
              data: { version: 1, operation: 'delete', id: ScheduleId(id) },
            },
          ],
          'create 失败回滚',
        );
        removeOwnership(sessionId, id);
        return persistenceError(text);
      }
      const view = scheduleViewCompat(record, Date.now());
      return {
        ok: true,
        ...serializeScheduleView(view),
      };
    });
  });
}

/** `user_schedule_list` 核心实现。 */
export async function userScheduleList(
  agent: Agent,
  locale?: string,
): Promise<UserScheduleListResult> {
  return withHostLocale(locale, async (text) => {
    return runUserScheduleTransaction(agent, async () => {
      const foldedState = foldOrFail(agent, text);
      if (!foldedState.ok) return foldedState;
      const { folded, owned } = foldedState.state;
      const now = Date.now();
      const schedules = folded.active
        .filter((record) => owned.has(record.id))
        .map((record) => serializeScheduleView(scheduleViewCompat(record, now)));
      return { ok: true, schedules };
    });
  });
}

/** `user_schedule_delete` 核心实现。id 可为 scheduleId 或稳定 uid。 */
export async function userScheduleDelete(
  id: unknown,
  agent: Agent,
  ctx: Context,
  locale?: string,
): Promise<UserScheduleDeleteResult> {
  return withHostLocale(locale, async (text) => {
    if (!isValidScheduleId(id)) {
      return { ok: false, code: 'invalid_rule', message: text.t('errToolScheduleIdInvalid') };
    }
    return runUserScheduleTransaction(agent, async () => {
      const sessionId = agent.session.header?.id;
      const foldResult = foldOrFail(agent, text);
      if (!foldResult.ok) return foldResult;
      const folded = foldResult.state.folded;
      // 1) 活动任务：uid → scheduleId
      const activeId = resolveActiveScheduleId(sessionId, id);
      const activeRecord = folded.active.find((record) => record.id === activeId);
      if (activeRecord !== undefined) {
        try {
          agent.session.append('schedule/change', {
            version: 1,
            operation: 'delete',
            id: ScheduleId(activeId),
          });
        } catch {
          return internalError(text);
        }
        if (!(await flushSession(ctx, agent.session))) return persistenceError(text);
        removeOwnership(sessionId, activeId);
        return {
          ok: true,
          id,
          deleted: true,
          schedule_id: activeRecord.id,
          prompt: activeRecord.prompt,
          scheduled_at: activeRecord.scheduledAt,
        };
      }
      // 2) 暂停项：wire id 即 uid，只清 sidecar。
      //
      // 这里**不能**像活动任务那样补一条 `schedule/change` delete 事件：
      // dsh-schedule 的 fold 要求 delete 必须命中「仍 active」的 id，而该 id 在
      // pause 时就已经被删掉了（见 userSchedulePause），补写会抛
      // `schedule delete targets inactive id`，把整份日志读坏。
      //
      // 后果：投影 cell 不会因 sidecar 变化而重算，`paused[]` 镜像会停留在快照上。
      // 因此 `viewUserScheduleProjection` 改为**以 sidecar 为准重读**（权威存储），
      // 使删除即刻对客户端可见。
      const paused = getPaused(sessionId, id);
      if (paused !== undefined) {
        removePaused(sessionId, id);
        return { ok: true, id, deleted: true, schedule_id: id, prompt: paused.prompt };
      }
      return { ok: true, id, deleted: false, code: 'schedule_not_found' };
    });
  });
}

/** `user_schedule_edit`（改内容）核心实现：删旧建新，保留原时刻与 delivery。 */
export async function userScheduleEditPrompt(
  id: unknown,
  newPrompt: unknown,
  agent: Agent,
  ctx: Context,
  limits: PromptLimits = { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS },
  locale?: string,
): Promise<UserScheduleCreateResult | UserScheduleError> {
  return withHostLocale(locale, async (text) => {
    if (!isValidScheduleId(id)) {
      return { ok: false, code: 'invalid_rule', message: text.t('errToolScheduleIdInvalid') };
    }
    const promptResult = validatePrompt(newPrompt, limits);
    if (!promptResult.ok) return promptResult;
    const trimmed = promptResult.value;
    return runUserScheduleTransaction(agent, async () => {
      const sessionId = agent.session.header?.id;
      /**
       * issue #44：投影**有意**把 uid 当作 `id` 暴露给客户端
       * （`src/projection.ts:179` 的 `id: uid ?? record.id`），所以 dock 传 uid 是正确的，
       * 换算必须由 host 侧完成。这里走与 `userScheduleDelete` / `userSchedulePause`
       * **同一条** resolver —— 此前那两处都调了、唯独漏了编辑，导致同一个 uid
       * 删除能成功、改文案却静默失败。
       *
       * ⚠️ 只换算「活动项查找」。暂停项的 `getPaused(sessionId, uid)` 以 **uid**
       * 为键（`ownership-store.ts:412`），所以下面的暂停分支必须继续用原始 `id`，
       * 不能改用 `scheduleId` —— 否则是把一个 bug 换成另一个（暂停项反而改不了文案）。
       */
      const scheduleId = ScheduleId(resolveActiveScheduleId(sessionId, id));
      const foldResult = foldOrFail(agent, text);
      if (!foldResult.ok) return foldResult;
      const { folded, delivery: deliveries } = foldResult.state;
      const existing = folded.active.find((record) => record.id === scheduleId);
      if (existing === undefined) {
        /**
         * 暂停项的编辑：只改 sidecar 里的 `prompt`。
         *
         * 为什么单独走一条路：暂停 = 日志 `delete` + sidecar 留档（方案 B），所以
         * 暂停项**在日志里不存在**，`folded.active` 必然找不到它。但内容本就存在
         * `PausedEntry.prompt`（resume 时用它重建记录），因此直接改写该字段即可——
         * 不动时刻、不动剩余秒数、不动 uid、不产生任何会话事件。
         *
         * 这也消掉了"暂停了就不能改文案"这个反直觉的限制。
         */
        // ⚠️ 这里**必须**用原始 `id`（= uid），不能用上面换算过的 `scheduleId`：
        // `paused` 这张表以 uid 为键（见 ownership-store.ts:412）。
        const paused = getPaused(sessionId, id);
        if (paused !== undefined) {
          // 仅替换 prompt，其余字段（remainingSeconds / pausedAt / uid / 原窗口）
          // 原样保留 → 冻结进度与恢复后的窗口都不受影响。
          recordPaused(sessionId, { ...paused, prompt: trimmed });
          // 复用与日志记录一致的序列化，避免两处形状漂移。
          return {
            ok: true,
            ...serializeScheduleView(
              scheduleViewCompat(
                {
                  id: paused.lastScheduleId,
                  kind: 'after',
                  prompt: trimmed,
                  afterSeconds: paused.originalAfterSeconds ?? paused.remainingSeconds,
                  scheduledAt: paused.originalScheduledAt,
                } as ScheduleRecord,
                Date.now(),
              ),
            ),
          };
        }
        // 报**调用方传入的 id**（dock 与日志看到的就是它），而不是换算后的 scheduleId：
        // 本次 bug 之所以难查，正是因为报错里的 id 与用户手里那个对不上号。
        // 传入真 scheduleId 时两者相同，无歧义。
        return {
          ok: false,
          code: 'schedule_not_found',
          message: text.tf('errToolScheduleNotFoundById', { id }),
        };
      }
      // P0-4：已过期（overdue）的 at 任务禁止改内容——「保留原时刻」会让新记录
      // 一落日志就处于到期状态，下一次 drive 立即注入，用户会以为只是改了文案
      // 却被瞬间代发。要求先删除再重建，语义清晰可预期。
      if (
        existing.kind === 'at' &&
        Date.parse(existing.scheduledAt) <= Date.now()
      ) {
        return {
          ok: false,
          code: 'already_overdue',
          message: text.tf('errToolEditOverdue', { id: scheduleId }),
        };
      }
      const now = Date.now();
      let record: ScheduleRecord;
      try {
        if (existing.kind === 'after') {
          record = createAfterScheduleRecord(
            allocateScheduleId(folded),
            trimmed,
            // 编辑会重置从「现在」起的倒计时；保留原间隔长度
            existing.afterSeconds,
            now,
          );
        } else if (existing.kind === 'at') {
          record = createAtScheduleRecord(
            allocateScheduleId(folded),
            trimmed,
            existing.scheduledAt, // ISO 字符串，保留原时刻（不重置到未来）
            now,
          );
        } else {
          // 0.1.7 的 `ScheduleRecord` 联合新增 daily/weekly/cron（均无
          // `everySeconds`）。本插件只创建 every，故其余变体按 300s 默认间隔
          // 归一——它们只可能来自其他插件写入的日志，不是本插件的产物。
          const everySeconds =
            existing.kind === 'every' && typeof existing.everySeconds === 'number'
              ? existing.everySeconds
              : 300;
          record = createEveryScheduleRecord(
            allocateScheduleId(folded),
            trimmed,
            everySeconds,
            now,
          );
        }
      } catch (error) {
        return toInputError(error, text);
      }
      const delivery = deliveries.get(scheduleId) ?? 'context';
      // 新所有权先写 sidecar（create 事件到达投影 fold 时按 sidecar 判定归属）；
      // 旧条目在 flush 成功后再撤销（失败回滚两侧）。uid 跨编辑保留。
      const previousEntry = getOwnership(sessionId, scheduleId);
      // 编辑 after 会重置倒计时 → 窗口等于新 afterSeconds，不沿用 resume 旧窗口
      recordOwnership(
        sessionId,
        record.id,
        delivery,
        previousEntry?.uid,
        record.kind === 'after' ? record.afterSeconds : undefined,
        // 附件跨「删旧建新」保留：编辑只换文案，随命令提交的图片/文件仍属于这条
        // 提醒。新 id 无旧条目可回退，必须显式带上。
        previousEntry?.attachments,
        // 新 id 同样没有旧 `scheduledAt` 可继承：编辑会重置倒计时（after）或保留原时刻
        // （at），两种都由 `record` 自己决定，这里一律取它的。
        Date.parse(record.scheduledAt),
      );
      try {
        agent.session.append('schedule/change', { version: 1, operation: 'delete', id: scheduleId });
        agent.session.append('schedule/change', { version: 1, operation: 'create', schedule: toChangePayload(record) });
      } catch {
        removeOwnership(sessionId, record.id);
        return internalError(text);
      }
      if (!(await flushSession(ctx, agent.session))) {
        /**
         * 日志侧**成对**压回旧记录（issue #205）。
         *
         * 编辑是「删旧 + 建新」两笔。flush 失败时只撤 sidecar 的话，内存日志里的端态是
         * 「旧的没了、新的在」：用户以为改失败了（拿到 persistence_uncertain），面板上
         * 却多出一条改过的提醒，而且它的 sidecar 已被撤——那正是「日志与 sidecar 漂移」。
         *
         * 旧注释曾写「旧记录此刻仍是 active 的（日志里的 create 没被撤销）」，这句话是
         * **错的**：旧记录在上一行就被 `delete` 事件摘掉了，无论 flush 成没成，fold 端态
         * 里它都不再 active。所以必须真补两笔：先 `delete` 新记录，再「重建」旧记录。
         * 重建为什么换新 id 而不是复用旧 id，见 {@link restoreEditedRecord}。
         */
        compensateAppend(
          ctx,
          agent.session,
          agent,
          [
            {
              type: 'schedule/change',
              data: { version: 1, operation: 'delete', id: ScheduleId(record.id) },
            },
          ],
          'edit 失败回滚（删新记录）',
        );
        // 日志侧的重建与 sidecar 无关：`previousEntry` 缺席只说明这条不是用户建的
        // （别的插件写进来的记录也可能被编辑），日志的端态照样必须压回去。
        const restored = restoreEditedRecord(folded, existing, Date.now());
        if (restored !== undefined) {
          compensateAppend(
            ctx,
            agent.session,
            agent,
            [
              {
                type: 'schedule/change',
                data: { version: 1, operation: 'create', schedule: toChangePayload(restored) },
              },
            ],
            'edit 失败回滚（重建旧记录）',
          );
        } else {
          ctx.logger?.warn(`later: 编辑回滚重建失败 agent "${agent.id}"，日志侧只剩 delete，面板可能少一条提醒`);
        }
        // sidecar 跟着日志的端态走：**两个**旧 id 都要撤（旧 id 已被 delete 事件摘掉，
        // 新 id 已被上面的补偿删掉），旧内容只挂在重建后的 id 上（uid 不变，于是 dock
        // 与命令面看到的仍是同一条提醒）。漏撤旧 id 的后果是两行 sidecar 共用同一个
        // uid —— `findScheduleIdByUid` 只能命中其中一行，dock 与删除按钮会指向错的那条。
        removeOwnership(sessionId, record.id);
        removeOwnership(sessionId, scheduleId);
        if (restored !== undefined && previousEntry !== undefined) {
          recordOwnership(
            sessionId,
            restored.id,
            previousEntry.delivery,
            previousEntry.uid,
            previousEntry.windowSeconds,
            previousEntry.attachments,
            Date.parse(restored.scheduledAt),
          );
        }
        return persistenceError(text);
      }
      removeOwnership(sessionId, scheduleId);
      const view = scheduleViewCompat(record, Date.now());
      return { ok: true, ...serializeScheduleView(view) };
    });
  });
}

/** 把 wire/命令里的 id 解析为当前 active 的日志 schedule id（uid 或 scheduleId）。 */
function resolveActiveScheduleId(sessionId: string, id: string): string {
  if (getOwnership(sessionId, id) !== undefined) return id;
  const byUid = findScheduleIdByUid(sessionId, id);
  return byUid ?? id;
}

/**
 * 暂停一条 **after** 提醒（方案 B）：sidecar 留档 + 日志 delete。
 * 仅 kind==='after' 且未到点；恢复见 {@link userScheduleResume}。
 */
export async function userSchedulePause(
  id: unknown,
  agent: Agent,
  ctx: Context,
  locale?: string,
): Promise<UserSchedulePauseResult> {
  return withHostLocale(locale, async (text) => {
    if (!isValidScheduleId(id)) {
      return { ok: false, code: 'invalid_rule', message: text.t('errToolScheduleIdInvalid') };
    }
    return runUserScheduleTransaction(agent, async () => {
      const sessionId = agent.session.header?.id;
      const foldResult = foldOrFail(agent, text);
      if (!foldResult.ok) return foldResult;
      const { folded, owned, delivery: deliveryMap } = foldResult.state;
      const scheduleId = resolveActiveScheduleId(sessionId, id);
      const existing = folded.active.find((record) => record.id === scheduleId);
      if (existing === undefined || !owned.has(scheduleId)) {
        return {
          ok: false,
          code: 'schedule_not_found',
          message: text.tf('errToolPauseNotFoundById', { id }),
        };
      }
      if (existing.kind !== 'after') {
        return { ok: false, code: 'unsupported_kind', message: text.t('errToolPauseUnsupportedKind') };
      }
      const now = Date.now();
      const target = Date.parse(existing.scheduledAt);
      if (!Number.isFinite(target) || target <= now) {
        return {
          ok: false,
          code: 'already_overdue',
          message: text.t('errToolPauseOverdue'),
        };
      }
      const remainingSeconds = Math.max(1, Math.ceil((target - now) / 1000));
      const ownership = getOwnership(sessionId, scheduleId);
      const uid = ownership?.uid ?? newTaskUid();
      const delivery = deliveryMap.get(scheduleId) ?? ownership?.delivery ?? 'context';
      // 旧条目无 uid 时补写，保证 pause 后有稳定身份
      if (ownership?.uid === undefined) {
        recordOwnership(
          sessionId,
          scheduleId,
          delivery,
          uid,
          ownership?.windowSeconds,
          ownership?.attachments,
          ownership?.scheduledAt ?? target,
        );
      }
      /**
       * 进度条总窗口（原间隔），**不能**用 `existing.afterSeconds`。
       *
       * resume 会用 `after_seconds = remaining` 重建记录（日志里的 afterSeconds
       * 只是剩余），而把原窗口另行保存在 ownership.windowSeconds。若这里读日志的
       * afterSeconds，每「恢复→再暂停」一轮窗口就缩水一次：
       *   2 分钟任务 → 暂停(窗 120) → 恢复(日志 85) → 再暂停(窗被记成 85) …
       * 表现为暂停后进度条比例越来越离谱（实测 29% → 2.3% 塌缩）。
       * 故优先取 ownership 里保留的窗口，再回退日志值（首次暂停时两者相同）。
       */
      const windowSeconds = ownership?.windowSeconds ?? existing.afterSeconds;
      const pausedEntry: PausedEntry = {
        uid,
        prompt: existing.prompt,
        delivery,
        kind: 'after',
        remainingSeconds,
        originalScheduledAt: existing.scheduledAt,
        ...(windowSeconds !== undefined ? { originalAfterSeconds: windowSeconds } : {}),
        lastScheduleId: scheduleId,
        pausedAt: now,
        // 附件随条目冻结：pause 会把日志记录删除，留档是暂停项唯一的素材来源，
        // 不带附件会让「暂停→恢复/插话」静默丢图。
        ...(ownership?.attachments !== undefined ? { attachments: ownership.attachments } : {}),
      };
      // sidecar 先写（投影 delete 后按 lastScheduleId 挂回 paused 列表）
      recordPaused(sessionId, pausedEntry);
      try {
        agent.session.append('schedule/change', {
          version: 1,
          operation: 'delete',
          id: ScheduleId(scheduleId),
        });
      } catch {
        removePaused(sessionId, uid);
        return internalError(text);
      }
      if (!(await flushSession(ctx, agent.session))) {
        removePaused(sessionId, uid);
        return persistenceError(text);
      }
      removeOwnership(sessionId, scheduleId);
      return {
        ok: true,
        uid,
        schedule_id: scheduleId,
        remaining_seconds: remainingSeconds,
        scheduled_at: existing.scheduledAt,
        prompt: existing.prompt,
      };
    });
  });
}

/** 恢复一条暂停中的 after 提醒：`after_seconds = remaining` 重建；uid 不变。 */
export async function userScheduleResume(
  uid: unknown,
  agent: Agent,
  ctx: Context,
  maxSchedules: number = DEFAULT_MAX_SCHEDULES,
  locale?: string,
): Promise<UserScheduleResumeResult> {
  return withHostLocale(locale, async (text) => {
    // 判据与其它五条同源，文案不同：恢复收的是 uid，报的是 `errToolUidInvalid`。
    if (!isValidScheduleId(uid)) {
      return { ok: false, code: 'invalid_rule', message: text.t('errToolUidInvalid') };
    }
    return runUserScheduleTransaction(agent, async () => {
      const sessionId = agent.session.header?.id;
      const paused = getPaused(sessionId, uid);
      if (paused === undefined) {
        return {
          ok: false,
          code: 'not_paused',
          message: text.tf('errToolResumeNotFound', { uid }),
        };
      }
      const foldResult = foldOrFail(agent, text);
      if (!foldResult.ok) return foldResult;
      const { folded, owned } = foldResult.state;
      const activeCount = folded.active.filter((record) => owned.has(record.id)).length;
      if (activeCount >= maxSchedules) {
        return {
          ok: false,
          code: 'quota_exceeded',
          message: text.tf('errToolQuotaFull', { maxSchedules }),
        };
      }
      const now = Date.now();
      let record: ScheduleRecord;
      try {
        record = createAfterScheduleRecord(
          ScheduleId(allocateScheduleId(folded)),
          paused.prompt,
          Math.max(1, paused.remainingSeconds),
          now,
        );
      } catch (error) {
        return toInputError(error, text);
      }
      // 先清 paused：投影 fold 在 append(create) 时读 sidecar；若 create 落地后才
      // removePaused，视图会短暂同时出现「已暂停」+ 新活动行（实测重复行根因）。
      removePaused(sessionId, uid);
      // 保留原 after 窗口：日志 afterSeconds 只是 remaining，进度条需要原窗口才能接着跑
      recordOwnership(
        sessionId,
        record.id,
        paused.delivery,
        uid,
        paused.originalAfterSeconds ?? paused.remainingSeconds,
        paused.attachments,
        Date.parse(record.scheduledAt),
      );
      try {
        agent.session.append('schedule/change', {
          version: 1,
          operation: 'create',
          schedule: toChangePayload(record),
        });
      } catch {
        removeOwnership(sessionId, record.id);
        recordPaused(sessionId, paused);
        return internalError(text);
      }
      if (!(await flushSession(ctx, agent.session))) {
        removeOwnership(sessionId, record.id);
        recordPaused(sessionId, paused);
        return persistenceError(text);
      }
      return {
        ok: true,
        uid,
        schedule_id: record.id,
        remaining_seconds: Math.max(1, paused.remainingSeconds),
        prompt: paused.prompt,
      };
    });
  });
}

/**
 * ⚠️ 下面两条是**原文遗留的悬空注释**：它们描述 `ownership-store.ts` 里的测试辅助
 * （某会话全部暂停留档 / 按 pause 前 schedule id 查留档），原文里本来就没有函数体跟着。
 * 2026-12 拆分按「注释一个字都不丢」原样留在这里，不是漏搬了实现。
 */

/** 测试/投影辅助：某会话全部暂停留档。 */

/** 测试辅助：按 pause 前 schedule id 查留档。 */
