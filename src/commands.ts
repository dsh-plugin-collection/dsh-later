/**
 * 客户端 → host 变更通道：通过 DSH 的 slash-command 一等机制把 GUI 的
 * 创建/删除/列表请求送到宿主，由 handler 复用 `user-tools` 一次性写入会话日志。
 *
 * 为什么不用 Typert Remote：命令 handler 直接携带 `agent`，天然按会话路由，
 * 且 `command/run` / `command/done` 自动落日志（审计友好）。`recordInput: false`
 * 避免把 GUI 的 JSON 载荷重复写进日志（权威载荷在 domain 事件里）。
 *
 * 客户端经 `session.command('/user-schedule-create <json>')` 调用；
 * 返回的 `RemoteResult<{matched}>` 只表达"已受理"，状态以 `userSchedules`
 * 投影回流（commands 框架本身的 admission 语义）。
 *
 * **时间文法不在本文件**：`/schedule` 与 `/later` 的解析器（`parseScheduleInput` /
 * `parseScheduleSpec` 及其全部文法函数）已拆到 `src/schedule-parser.ts`。本文件只留
 * 命令通道：载荷归一、回执拼装、7 条 `CommandDefinition` 与注册。下面有一块**再导出**，
 * 让对外导出面与拆分前逐项相同（`tests/` 二十来个文件直接 import `lib/commands.js`）。
 * @module dsh-later/commands
 */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { CommandDefinition, CommandInvocation, CommandResult } from '@deepseek-ai/dsh-commands';
import {
  DEFAULT_MAX_PROMPT_CHARS,
  userScheduleCreate,
  userScheduleDelete,
  userScheduleEditPrompt,
  userScheduleList,
  userSchedulePause,
  userScheduleResume,
  resolvePromptLimits,
} from './user-tools.js';
import type { PromptLimits } from './user-tools.js';
import { DEFAULT_MAX_SCHEDULES } from './user-tools.js';
import type { CommandInputWithAttachments } from './upstream-shims.js';
import { localFieldsOf } from './smart-window.js';
import { detectTimeZone, formatAbsolute, formatHhmm, formatRelative } from './time-utils.js';
import type { TextLocale } from './time-utils.js';
import { hostDictFor } from './strings.js';
import { notifyScheduleChange } from './change-notice.js';
import {
  activeLocale,
  currentCommandLocale,
  enterCommandLocale,
  parseScheduleInput,
  tr,
  tf,
} from './schedule-parser.js';
import { withLocaleScope } from './locale-scope.js';

/**
 * 对外导出面的**保持**（拆分不动契约，只动文件）。
 *
 * ## 为什么是再导出而不是全量改调用点
 *
 * 这些符号的公开路径是 `lib/commands.js`：`tests/occurrences.test.mjs`、
 * `tests/time-input-bounds.test.mjs`、`tests/spec-hint-consistency.test.mjs`、
 * `tests/slash-command-input.test.mjs` 等二十来个文件直接从那里 import
 * `parseScheduleInput` / `parseScheduleSpec` / `coercePayload` / 三个 locale 函数 /
 * 两个常量。拆文件改的是**实现位置**，不是导出面：把 import 路径改到
 * `lib/schedule-parser.js` 要动 3 个以上测试文件，且会让「命令面」与「解析面」的
 * 公开边界重新分叉。这里原样再导出，`Object.keys(import('lib/commands.js'))` 与
 * 拆分前逐项一致（已按拆分前后的导出清单对比过）。
 */
export {
  MAX_OCCURRENCES,
  MIN_OCCURRENCE_INTERVAL_SECONDS,
  currentCommandLocale,
  enterCommandLocale,
  parseScheduleInput,
  parseScheduleSpec,
  resetCommandLocaleForTest,
} from './schedule-parser.js';
export type { ParsedScheduleInput, ParsedScheduleSpec, ScheduleSyntaxOptions } from './schedule-parser.js';

/**
 * 用户创建/删除成功后的通知回调（宿主用它重驱用户调度器）。
 * @returns 调度器是否在位。false 表示"这条不会被触发"，创建路径必须把它说出来。
 */
export type UserChangeNotifier = (agent: Agent) => boolean;

/**
 * 用户主动插话回调（GUI「插话发送」按钮触发）。handler 返回 steer 结果；
 * - `{ ok: true, steered: true }` 表示已成功把消息立即推给 in-flight agent；
 * - `{ ok: false, code }` 表示拒绝（未到点 / 不存在 / every 类型暂不支持）。
 * @module dsh-later/commands
 */
export type UserSteerHandler = (
  agent: Agent,
  id: string,
) => Promise<
  | { readonly ok: true; readonly id: string; readonly steered: true }
  | { readonly ok: false; readonly code: string; readonly message: string }
>;

const PREFIX = 'user-schedule';

/** 把任意异常稳定渲染为命令错误文本。 */
function renderError(message: string): CommandResult {
  return { kind: 'error', text: message };
}

/** 解析 JSON 载荷；非法返回错误描述。 */
function parsePayload(rawInput: string): { ok: true; value: unknown } | { ok: false; text: string } {
  const text = rawInput.trim();
  if (text.length === 0) return { ok: false, text: tr().replyMissingPayload };
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, text: tr().replyPayloadNotObject };
    }
    return { ok: true, value };
  } catch {
    return { ok: false, text: tr().replyPayloadInvalid };
  }
}

/**
 * 「裸 id 容错」的判据：插件自己的 schedule id 形状（`schedule-compat.ts` 的
 * `allocateScheduleId` 生成 `schedule-${randomUUID()}`）。只有整串恰好是这个形状
 * 才归一化成 `{ id }`，其他非 JSON 输入一律照旧报错，不把错误吞成成功。
 */
const BARE_ID_RE = /^schedule-[\w-]+$/;

/**
 * 把命令的 rawInput 归一化成载荷对象。
 *
 * 三种情形：
 * - 空串 → 保留原有「缺少 JSON 载荷。」；
 * - 合法 JSON 对象 → 与 `parsePayload` 一致；
 * - 非 JSON 但整串形如裸 schedule id → 归一化成 `{ id }`，让
 *   `/user-schedule-delete schedule-abc` 这种手敲写法也能用。
 *
 * JSON 语法错、数组、null 等仍走原有错误文案。纯函数，无 I/O，可单测。
 */
export function coercePayload(rawInput: string): { ok: true; value: unknown } | { ok: false; text: string } {
  const text = rawInput.trim();
  if (text.length === 0) return { ok: false, text: tr().replyMissingPayload };
  if (BARE_ID_RE.test(text)) return { ok: true, value: { id: text } };
  return parsePayload(text);
}

/**
 * 多次写法的时刻列表文案：首条给完整日期，同一天的后续条只给 `HH:mm`。
 *
 * 跨天的序列（`+1d+1d*3` 之类）会退回到完整日期形式——只看 `HH:mm` 会丢「哪一天」。
 *
 * 列表分隔符按语言取：中文用顿号「、」（这是句读习惯，不是可选项——英文列表用
 * 顿号读起来像乱码），其余语言统一用「, 」。它是**标点**，不进字典：真正需要
 * 本地化的措辞都在 `parse*` / `reply*` 键里，标点单独建键只会把字典撑大而没有
 * 译者能给出比这更好的选择。
 */
function describeEpochs(epochs: readonly number[], timeZone: string): string {
  const first = epochs[0];
  if (first === undefined) return '';
  const locale = activeLocale();
  const separator = locale === 'zh' ? '、' : ', ';
  const base = localFieldsOf(first, timeZone);
  return epochs
    .map((epoch, index) => {
      if (index === 0) return formatAbsolute(epoch, timeZone, locale);
      const f = localFieldsOf(epoch, timeZone);
      const sameDate = f.year === base.year && f.month === base.month && f.day === base.day;
      return sameDate ? formatHhmm(epoch, timeZone) : formatAbsolute(epoch, timeZone, locale);
    })
    .join(separator);
}

/**
 * 把「相对时间」包进括号，括号形状随语言。
 *
 * 中文用全角（），西文用半角 () 且**不**在括号内补空格——`Intl` 已经给出
 * `in ~1 h` 这样的串，中文习惯写作「约 1 小时后」。这是排版规则：既不属于
 * 字典条目（没有可译的词），也不该由 8 门各写一遍括号形状。
 */
function joinParenthetical(inner: string, locale: TextLocale): string {
  return locale === 'zh' ? `（${inner}）` : ` (${inner})`;
}

/** 命令工厂：返回三个命令定义。
 *
 * `getSettings` 支持传数字（静态，兼容旧签名）、返回 `{maxSchedules}` 的 getter，
 * `() => { maxSchedules, allowLongPrompts, maxPromptChars }` 的 getter——传 getter
 * 时每次调用读取设置页的**实时**上限（设置保存后即时生效，按需 scope.get()，
 * 与 dsh-smooth-stream 一致）。
 */
export function userScheduleCommands(
  ctx: Context,
  getSettings:
    | number
    | (() => number)
    | (() => { maxSchedules: number; allowLongPrompts?: boolean; maxPromptChars?: number; advancedSyntax?: boolean }) = DEFAULT_MAX_SCHEDULES,
  onUserChange?: UserChangeNotifier,
  onUserSteer?: UserSteerHandler,
  getLocale?: () => string | undefined,
): CommandDefinition[] {
  /**
   * 命令**描述与占位提示**的字典：注册时求值一次。
   *
   * 这与 handler 里每次执行重新取的 `tr()` 是两种节奏，必须分开：
   *  - 命令面板是在注册时把 `description` / `input.hint` 拷进注册表的，之后切语言
   *    不会重建面板条目；注册时取一次，与内核的实际行为一致。
   *  - handler 的**回执**是执行那一刻出现在会话里的文字，必须按当时的 locale 渲染。
   *
   * 上一版这里只有一个 `const t`，handler 复用它 ⇒ 回执永远是「注册那一刻」的语言；
   * 而 `registerUserScheduleCommands` 在插件 apply 时注册，那时 locale 服务通常还没
   * 就绪，`getLocale()` 返回 undefined ⇒ 回执恒为中文。这正是英文用户看到中文回执的根因。
   */
  const t = hostDictFor(getLocale?.());
  /**
   * 包一层 handler：在本次调用的语言作用域里执行。
   *
   * ## 为什么在**入口**进入而不是让每个 handler 自己进
   *
   * 解析器（`parseScheduleInput` 及其下游 `expandOccurrences` / `resolveTarget` /
   * `resolveChain`）也是文案来源，它们都在 handler 内部被调用。入口进一次，整条调用链
   * 自动覆盖；逐个函数进入则会漏掉「某条解析失败路径」，那类漏法在测试里看不出来
   * （默认回退 zh 永远是通顺中文）。
   *
   * ## 为什么这里**不能**再写成 `try { await handler } finally { exit() }`
   *
   * 那是上一版的写法，也是架构评审 A-1 的那条缺陷。宿主的 `CommandService.execute`
   * 逐调用独立 `await`，两个标签页同时发 `/later` 就是真并发：A 压 en → 挂在某个
   * `await` 上 → B 压 zh → A 恢复后读到 B 的 zh。回执语言随机跳、不报错。
   *
   * `withLocaleScope` 用 `AsyncLocalStorage.run`，作用域边界与 body 的**调用边界**
   * 重合，而不是与 promise 的落定边界重合：这里 `return` 出去之后作用域已退出，但
   * 那条异步链上仍在跑的代码各自带着自己的语言。所以下面**没有** try/finally，
   * 也不许有人把它「补」回来——补回来就退回串味。
   */
  const withLocale = (
    handler: (invocation: CommandInvocation) => Promise<CommandResult>,
  ): ((invocation: CommandInvocation) => Promise<CommandResult>) =>
    (invocation) => withLocaleScope(getLocale?.(), () => handler(invocation));

  const resolveSettings = (): { maxSchedules: number; limits: PromptLimits; advancedSyntax: boolean } => {
    if (typeof getSettings === 'function') {
      const value = getSettings();
      if (typeof value === 'number') {
        return { maxSchedules: value, limits: { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS }, advancedSyntax: true };
      }
      const maxSchedules = value?.maxSchedules ?? DEFAULT_MAX_SCHEDULES;
      const limits = resolvePromptLimits({
        allowLongPrompts: value?.allowLongPrompts,
        maxPromptChars: value?.maxPromptChars,
      });
      return { maxSchedules, limits, advancedSyntax: value?.advancedSyntax !== false };
    }
    return { maxSchedules: getSettings, limits: { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS }, advancedSyntax: true };
  };
  /**
   * 重驱该 agent 的调度器并回答"是否在位"。
   *
   * 为什么要有返回值：#71 那次事故的代价不只是"到点不响"，而是**安静**——创建
   * 返回成功、dock 正常显示、用户以为排上了。宿主没注入通知器时无从判断，按
   * 在位处理（不冤枉自己，也不给用户假告警）。
   */
  const armScheduler = (agent: Agent): boolean => {
    try {
      return onUserChange?.(agent) ?? true;
    } catch {
      return false;
    }
  };
  /**
   * 载荷门：`coercePayload` + 解析失败即回执。六条命令里只有 `-list` 不看载荷
   * （它靠 `input.hint` 认领整行、body 忽略 rawInput，见该命令的注释）。
   *
   * 抽成闭包而不是让每条 handler 各写一遍：`const parsed = coercePayload(...); if
   * (!parsed.ok) return renderError(parsed.text);` 原样重复六次，漏改一处就等于
   * 那条命令在坏载荷下**静默走空值**（下游把 undefined 折成 "缺少 id" 之类），
   * 报的错与真实原因无关。这里把「先过载荷门、再进业务」写成不可分的一步。
   */
  const withPayload = async (
    invocation: CommandInvocation,
    run: (value: Record<string, unknown>) => Promise<CommandResult>,
  ): Promise<CommandResult> => {
    const parsed = coercePayload(invocation.rawInput);
    if (!parsed.ok) return renderError(parsed.text);
    // `coercePayload` 只放行「非 null、非数组的对象」或裸 id 归一化后的对象。
    return run(parsed.value as Record<string, unknown>);
  };
  /**
   * 失败结果的文本形状：`code: message`。
   *
   * 这是**协议**不是措辞：客户端按首个 `: ` 切出 code 做分支（`steer_failed` /
   * `no_runtime` 等也依赖它），所以形状只能有一份。`failureOf` 直接回命令结果，
   * 需要字符串的路径（`/schedule` 的部分失败拼段）用 `failureText`。
   */
  const failureText = (result: { readonly code: string; readonly message: string }): string =>
    `${result.code}: ${result.message}`;
  const failureOf = (result: {
    readonly ok: false;
    readonly code: string;
    readonly message: string;
  }): CommandResult => ({ kind: 'error', text: failureText(result) });
  /**
   * 「这是不是一个可用的 id」：非空、且**未夹带**首尾空白。
   *
   * 收紧到「trim 前后一致」而不是「trim 后非空」：`" schedule-x "` 这种带空白的
   * id 一定不是本插件产生的（id 由 `allocateScheduleId` 生成，见
   * `schedule-compat.ts`），但下游会把它 trim 后当成合法 id 用掉——于是「用户手里
   * 那个串」与「实际操作的那个 id」不是同一个，报错还回显不出区别。
   * 判据与 `user-tools.ts` 的 `isValidScheduleId` 同一口径，两处各自本地实现是为了
   * 不让命令层反向依赖工具层的领域校验。
   *
   * 只给 `-edit` 的 issue #142 分支用。
   */
  const isValidId = (id: unknown): id is string =>
    typeof id === 'string' && id.length > 0 && id.trim() === id;
  /**
   * 更松的那条：只要非空即可。
   *
   * `-steer-now` 从一开始就只查「串非空」——它把 id 原样交给 `onUserSteer`，
   * 由投递侧自己判「这条到点没有 / 存不存在」。**不要**把它收紧成 `isValidId`：
   * 那会让 `{"id":" x "}` 从「交下去、由下游报 not_found」变成「命令层先拒」，
   * 错误 code 与文案都换了人，`tests/error-code-superset` 的守卫面也跟着漂。
   */
  const isNonEmptyId = (id: unknown): id is string => typeof id === 'string' && id.length > 0;
  /**
   * 用户改动成功后的「重驱调度器」通知：**只负责通知**，失败一律吞掉。
   *
   * 为什么把 `armScheduler` 留在外面、不合并进来：它带返回值（`false` = 调度器
   * 不在位），`-create` 与 `/schedule` 必须把这个事实写进回执（#71 的真实形态是
   * 「建成功、dock 正常、到点不响」这种安静失败）。delete/edit/pause/resume 只
   * 需要「尽力重驱」，把两者合成一个「忽略结果」的函数，就会让创建路径要么丢掉
   * warning，要么让删除路径凭空多出一句调度器告警。
   */
  const notifyUserChange = (agent: Agent): void => {
    try {
      onUserChange?.(agent);
    } catch {
      /* 通知失败不影响命令成功结果 */
    }
  };
  // `input` 描述符是内核认领整行的开关：`matchEnter()` 见到「带参数但没声明
  // input」就放弃认领（0.2.1-rc.5 client.js:1661-1665），整行被当普通聊天消息
  // 发给模型。七条都声明 hint，手敲 `/user-schedule-delete {"id":"…"}` 才走命令。
  const create: CommandDefinition = {
    name: `${PREFIX}-create`,
    description: t.cmdLaterDesc,
    input: {
      hint: t.cmdCreateHint,
    },
    recordInput: false,
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> =>
      withPayload(invocation, async (value) => {
        const { maxSchedules, limits } = resolveSettings();
        const result = await userScheduleCreate(value, invocation.agent, ctx, maxSchedules, undefined, limits);
        if (!result.ok) return failureOf(result);
        const armed = armScheduler(invocation.agent);
        // 用户面创建 ⇒ 给模型补一条 change notice（模型工具路径不经过命令，天然不重复）。
        await notifyScheduleChange(invocation.agent, ctx, {
          kind: 'created',
          id: result.id,
          prompt: result.prompt,
          scheduledAt: result.scheduled_at,
        });
        return {
          kind: 'success',
          text: JSON.stringify(armed ? { ...result } : { ...result, warning: t.warnSchedulerNotArmed }),
        };
      })),
  };

  const list: CommandDefinition = {
    name: `${PREFIX}-list`,
    description: t.cmdListDesc,
    input: {
      // 内核约束（不是本仓的选择）：`CommandInputDescriptor` 只有 `hint` 与
      // `attachments` 两面（dsh-commands/lib/types/types.d.ts:20-31），**没有
      // 「参数可选」的声明面**；`matchEnter()` 的顺序是「先查 bare 专属分支 →
      // `if (desc.input !== void 0) return { claim }` → 只有既无 input 又 bare
      // 才 detached 执行」。于是凡声明了 input 的命令，裸回车必然「第一次认领、
      // 第二次才执行」，`/schedule`、`/later` 一直如此。
      //
      // 对 `-list` 这是净代价（原来裸回车一次出结果）。收窄 input 能让它回到一次
      // 回车，但代价是手敲 `/user-schedule-list {}` 整行又发给模型——那是 issue #10
      // 的正主，不能为一次回车把它换回来。权衡后的取舍，所以文案里把两次回车直说。
      hint: t.cmdListHint,
    },
    recordInput: false,
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> => {
      const result = await userScheduleList(invocation.agent);
      if (!result.ok) return failureOf(result);
      return { kind: 'success', text: JSON.stringify(result.schedules) };
    }),
  };

  const del: CommandDefinition = {
    name: `${PREFIX}-delete`,
    description: t.cmdDeleteDesc,
    input: {
      hint: t.cmdIdHint,
    },
    recordInput: false,
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> =>
      withPayload(invocation, async (value) => {
        const result = await userScheduleDelete(value['id'], invocation.agent, ctx);
        if (!result.ok) return failureOf(result);
        if (result.deleted) {
          notifyUserChange(invocation.agent);
          await notifyScheduleChange(invocation.agent, ctx, {
            kind: 'deleted',
            id: result.schedule_id ?? result.id,
            prompt: result.prompt,
            scheduledAt: result.scheduled_at,
          });
        }
        return { kind: 'success', text: JSON.stringify({ id: result.id, deleted: result.deleted }) };
      })),
  };

  const edit: CommandDefinition = {
    name: `${PREFIX}-edit`,
    description: t.cmdEditDesc,
    input: {
      hint: t.cmdEditHint,
    },
    recordInput: false,
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> =>
      withPayload(invocation, async (value) => {
        /**
         * issue #142：「有 id、无 prompt」必须由命令层自己作答。
       *
       * 旧路径里裸 id（或只带 id 的 JSON）经 coercePayload 归一后 `prompt` 缺席，
       * 下游 `validatePrompt` 把 undefined 折成空串，回一句「提醒内容不能为空。」——
       * 把「没说要改成什么」误报成「内容被清空」，用户一头雾水。这里提前拦截并
       * 给出命令自己的文案；动数据的是成功路径，本分支只读不写。
       *
       * 条件刻意收得窄，其余形状一律走下游原有错误：
       *  - id 的判定复刻 `userScheduleEditPrompt` 的校验（去空白非空），
       *    `{}` / 空白 id 仍由下游报 invalid_rule，不改它们的既有语义；
       *  - 载荷**显式**给了 `prompt`（哪怕空串）不算本分支——那才是真·空内容，
       *    下游文案语义正确。JSON 里 undefined 不存在，故 `=== undefined`
       *    等价于「键缺席」。
       *
       * ⚠️ 不支持「裸 id + 空格 + 新内容」当编辑载荷：那是**解析契约变更**不是
       * 文案修复（#126 定的双回车认领语义下，空格后内容走普通消息路径送达；
       * 支持它还要连 `input.hint` 与载荷形状假设一起改）。如确有需求，另立
       * issue 走产品决策，别从本分支顺手扩。
       */
      if (value['prompt'] === undefined) {
        const id = value['id'];
        if (isValidId(id)) {
          return renderError(tr().replyEditMissingPrompt);
        }
      }
      const { limits } = resolveSettings();
      const result = await userScheduleEditPrompt(value['id'], value['prompt'], invocation.agent, ctx, limits);
      if (!result.ok) return failureOf(result);
      notifyUserChange(invocation.agent);
      await notifyScheduleChange(invocation.agent, ctx, {
        kind: 'updated',
        id: result.id,
        prompt: result.prompt,
        scheduledAt: result.scheduled_at,
      });
      return { kind: 'success', text: JSON.stringify(result) };
    })),
  };

  /** 暂停 after 提醒：sidecar 留档 + 日志 delete（GUI ⏸）。 */
  const pause: CommandDefinition = {
    name: `${PREFIX}-pause`,
    description: t.cmdPauseDesc,
    input: {
      hint: t.cmdIdHint,
    },
    recordInput: false,
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> =>
      withPayload(invocation, async (value) => {
        const result = await userSchedulePause(value['id'], invocation.agent, ctx);
        if (!result.ok) return failureOf(result);
        notifyUserChange(invocation.agent);
        await notifyScheduleChange(invocation.agent, ctx, {
          kind: 'paused',
          id: result.schedule_id,
          prompt: result.prompt,
          scheduledAt: result.scheduled_at,
        });
        return { kind: 'success', text: JSON.stringify(result) };
      })),
  };

  /** 恢复暂停项：after_seconds=remaining 重建；uid 不变、日志 id 会变。 */
  const resume: CommandDefinition = {
    name: `${PREFIX}-resume`,
    description: t.cmdResumeDesc,
    input: {
      hint: t.cmdResumeHint,
    },
    recordInput: false,
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> =>
      withPayload(invocation, async (value) => {
        const uid = value['uid'] ?? value['id'];
        const { maxSchedules } = resolveSettings();
        const result = await userScheduleResume(uid, invocation.agent, ctx, maxSchedules);
        if (!result.ok) return failureOf(result);
        notifyUserChange(invocation.agent);
        await notifyScheduleChange(invocation.agent, ctx, {
          kind: 'resumed',
          id: result.schedule_id,
          prompt: result.prompt,
        });
        return { kind: 'success', text: JSON.stringify(result) };
      })),
  };

  // 用户主动插话（GUI「插话发送」按钮）：把已到点的 reminder 立即 steer 进 agent。
  // 仅 one-shot 支持；every 类提醒因 batch framing 需要更多 plumbing 暂未开放。
  const steer: CommandDefinition = {
    name: `${PREFIX}-steer-now`,
    description: t.cmdSteerDesc,
    input: {
      hint: t.cmdIdHint,
    },
    recordInput: false,
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> => {
      if (onUserSteer === undefined) {
        return { kind: 'error', text: tr().replySteerNotInjected };
      }
      return withPayload(invocation, async (value) => {
        const id = value['id'];
        if (!isNonEmptyId(id)) {
          return { kind: 'error', text: tr().replySteerIdRequired };
        }
        try {
          const result = await onUserSteer(invocation.agent, id);
          if (!result.ok) return failureOf(result);
          return { kind: 'success', text: JSON.stringify(result) };
        } catch (error) {
          return {
            kind: 'error',
            text: `steer_failed: ${error instanceof Error ? error.message : String(error)}`,
          };
        }
      });
    }),
  };

  // 人类友好快捷命令：/schedule <时间> <内容>（到点以「上下文注入」提醒注入）与
  // /later <时间> <内容>（到点以「我」的身份发送 = 延迟发送语义，产品取舍见
  // 下方注释）。两者共享同一解析与创建逻辑，仅 delivery 不同。
  //
  // 附件（`invocation.attachments`）只在 user 路径透传：/later 声明了
  // `input.attachments`，命令框架已把 composer 附件做耐久化准入；/schedule
  // 未声明，宿主会在 handler 之前就拒绝带附件的调用，故 context 路径不接附件。
  const buildQuickHandler = (delivery: 'context' | 'user') => {
    // 与其它七个 handler 一致：整条调用链（含解析器与成功回执的拼接）都在语言作用域内。
    return withLocale(async (invocation: CommandInvocation): Promise<CommandResult> => {
      const timeZone = detectTimeZone();
      const { maxSchedules, limits, advancedSyntax } = resolveSettings();
      // 一次取 now：既喂给解析器，也作为成功文案的基准时刻，避免两次 Date.now()
      // 让「约 1 小时后」与实际 scheduledAt 差出一个毫秒级的心跳。
      const now = Date.now();
      const parsed = parseScheduleInput(invocation.rawInput, now, timeZone, limits, { advancedSyntax, locale: currentCommandLocale() });
      if (!parsed.ok) return renderError(parsed.error);

      const content = parsed.content;
      const attachments = delivery === 'user' ? invocation.attachments : [];
      // P0-1：delivery/attachments 只能经可信通道参数显式声明（人类输入的 /later），
      // 不再注入原始载荷——通用载荷字段一律无效，防止任何通道夹带绕过注入防护。
      //
      // 多次写法（+1h*3 / +1h+1h+0.5h）逐条创建：内容与附件每条都相同（「每条都带
      // 同一份附件引用」的产品决策），dock 上是 N 行独立任务，可单条取消/编辑/暂停。
      // 中途名额耗尽保留已建成的部分并如实报出——回滚已完成的事务反而更难解释。
      const epochs: number[] = [];
      let failure: string | undefined;
      for (const target of parsed.targets) {
        const input =
          target.kind === 'after'
            ? { prompt: content, after_seconds: target.afterSeconds, time_zone: timeZone }
            : { prompt: content, at: target.at, time_zone: timeZone };
        const result = await userScheduleCreate(
          input,
          invocation.agent,
          ctx,
          maxSchedules,
          { trustedDelivery: delivery, attachments },
          limits,
        );
        if (!result.ok) {
          failure = failureText(result);
          break;
        }
        epochs.push(target.kind === 'after' ? now + target.afterSeconds * 1000 : target.epoch);
        // 多次写法逐条通知：dock 上每行是独立任务，通知也按条对账。
        await notifyScheduleChange(invocation.agent, ctx, {
          kind: 'created',
          id: result.id,
          prompt: result.prompt,
          scheduledAt: result.scheduled_at,
        });
      }
      if (epochs.length === 0) return renderError(failure ?? tr().replyCreateFailed);

      const armed = armScheduler(invocation.agent);
      /**
       * 回执由五段拼成：正文头、用户内容、附件说明、操作提示、部分失败、调度器告警。
       *
       * 之所以分段取而不是拼一句成品模板：**语序在不同语言里不一样**。中文
       * 「将于 X（约 1 小时后）「内容」（附件）」的括号包在时间外面；英文要把
       * content 放进双引号、把 " (sent as you when due)" 甩到句尾。硬拼一句模板
       * 会把这些顺序锁死在代码里。因此每段各自是一个键，`replyPartsJoined`
       * （中文全角竖线 / 英文半角竖线）只负责把「部分失败」与「告警」接上去。
       *
       * ⚠️ `formatAbsolute` / `formatRelative` 必须传当前 locale：它们是与字典
       * **两套独立机制**（一个走 `Intl`，一个走字典）。漏传的后果是英文界面里
       * 文案翻好了、相对时间还是「约 1 小时后」——正是本轮 diff 最容易漏的一处。
       */
      const locale = activeLocale();
      const verb = delivery === 'user' ? tr().replyVerbWill : tr().replyVerbSet;
      const hint =
        epochs.length === 1
          ? delivery === 'user'
            ? tr().replyHintLaterOneShot
            : tr().replyHintReminderOneShot
          : delivery === 'user'
            ? tr().replyHintLaterMulti
            : tr().replyHintReminderMulti;
      const attachNote = attachments.length > 0
        ? tf('replyWithAttachments', { count: attachments.length })
        : '';
      const times =
        epochs.length === 1
          ? `${formatAbsolute(epochs[0] as number, timeZone, locale)}${joinParenthetical(
              formatRelative(epochs[0] as number, now, tr()),
              locale,
            )}`
          : describeEpochs(epochs, timeZone);
      // 单条：中文是「将于11/13周五 14:42（约 1 小时后）」，英文是「Will send Fri, ... 」——
      // 动词短语与时间之间**要一个空格**，但中文习惯不留（「将于11/13」）。
      // 这是排版规则不是译文，所以按语言在代码里加，不塞进字典（否则 8 门各写一遍
      // 前导空格，模型与译者都没法确认它对不对）。
      const head =
        epochs.length === 1
          ? `${verb}${locale === 'zh' ? '' : ' '}${times}`
          : tf('replyExpanded', { count: epochs.length, times });
      // 引用号与时间之间同理：中文「时间」直接贴「」，西文需要空格再打引号。
      const quoteGap = locale === 'zh' ? '' : ' ';
      const partial =
        failure !== undefined && epochs.length < parsed.targets.length
          ? tf('replyPartial', {
              created: epochs.length,
              total: parsed.targets.length,
              failure,
            })
          : '';
      // 调度器不在位：这条承诺（"将于 X 发送"）兑现不了，必须跟着文案说出来。
      const joined = tr().replyPartsJoined;
      const notArmed = armed ? '' : `${joined}${t.warnSchedulerNotArmed}`;
      return {
        kind: 'success',
        text: `${head}${quoteGap}${tf('replyQuoted', { content })}${attachNote}${hint}${partial}${notArmed}`,
      };
    });
  };

  const quick: CommandDefinition = {
    name: 'schedule',
    description: t.quickScheduleDesc,
    // 声明 input → DSH 命令系统在输入框「等待补全」：选中/回车 /schedule 后
    // 保留 `/schedule ` token + hint 提示，等你写完参数回车才执行；带参整行
    // 回车也走命令系统（不会当普通用户消息直接发给模型）。
    input: {
      hint: t.quickScheduleHint,
    },
    recordInput: false,
    handler: buildQuickHandler('context'),
  };

  // /later：延迟发送语义 —— 到点以「我」的身份把内容当作真实输入发出。
  // 产品取舍（有意为之，与 dsh-sleep-send 对齐）：它会让无人真实键入的内容
  // 以用户气泡出现，绕过核心的「注入 vs 人键」信任边界；因此只保留在人类
  // 显式输入 `/later` 的路径，工具/面板一律走安全的 `context`（notice 注入）。
  //
  // `attachments: true`（0.2.0 命令契约）：声明本命令接受 composer 附件。
  // 缺它时带图提交会被内核三层拦截（输入框提交机 / 命令仲裁 / 宿主注册表
  // 都按 `input.attachments` 放行），表现为「有图片时 /later 无法发送」。
  // 声明后宿主先做耐久化准入，handler 从 `invocation.attachments` 拿到
  // 耐久引用（ImageBlock/FileBlock），存 sidecar，到点代发时拼进消息 content。
  //
  // `attachments` 字段在 0.1.5-rc.1 以前不在 `CommandInputDescriptor` 里（0.1.2 那代
  // 叫 `images`，见 `upstream-shims.ts`），所以先赋值给交叉类型的变量、再把变量交给
  // `input`：字面量直接塞进 `input` 会触发对象字面量的过多属性检查（TS2353），变量赋值
  // 只做结构检查。运行期形状完全不变——`attachments: true` 照旧随定义交给宿主。
  const laterInput: CommandInputWithAttachments = {
    hint: t.quickLaterHint,
    attachments: true,
  };
  const later: CommandDefinition = {
    name: 'later',
    description: t.quickLaterDesc,
    input: laterInput,
    recordInput: false,
    handler: buildQuickHandler('user'),
  };

  return [create, list, del, edit, pause, resume, steer, quick, later];
}

/** 注册三个命令，返回统一 disposer。 */
export function registerUserScheduleCommands(
  ctx: Context,
  getSettings:
    | number
    | (() => number)
    | (() => { maxSchedules: number; allowLongPrompts?: boolean; maxPromptChars?: number; advancedSyntax?: boolean }) = DEFAULT_MAX_SCHEDULES,
  onUserChange?: UserChangeNotifier,
  onUserSteer?: UserSteerHandler,
  getLocale?: () => string | undefined,
): () => void {
  const disposers = userScheduleCommands(ctx, getSettings, onUserChange, onUserSteer, getLocale).map((definition) => {
    try {
      return ctx.commands.register(definition);
    } catch (error) {
      ctx.logger.warn(
        `later: 命令 ${definition.name} 注册失败: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return () => undefined;
    }
  });
  return () => {
    for (const dispose of disposers.reverse()) dispose();
  };
}
