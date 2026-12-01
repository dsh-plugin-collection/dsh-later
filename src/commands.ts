/**
 * 客户端 → host 变更通道：通过 DSH 的 slash-command 一等机制把 GUI 的
 * 创建/删除/列表请求送到宿主，由 handler 复用 `user-tools` 一次性写入会话日志。
 *
 * 为什么不用 Typert Remote：命令 handler 直接携带 `agent`，天然按会话路由，
 * 且 `command/run` / `command/done` 自动落日志（审计友好）。`recordInput: false`
 * 避免把 GUI 的 JSON 载荷重复写进日志（权威载荷在 domain 事件里）。
 *
 * 客户端经 `session.command('/user-schedule-create <json>')` 调用；
 * 返回的 `RemoteResult<{matched}>` 只表达“已受理”，状态以 `userSchedules`
 * 投影回流（commands 框架本身的 admission 语义）。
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
import { addLocalDays, epochFromLocal, localDateOf, localFieldsOf } from './smart-window.js';
import { detectTimeZone, formatAbsolute, formatHhmm, formatRelative } from './time-utils.js';
import type { TextLocale } from './time-utils.js';
import { hostDictFor, hostFormat } from './strings.js';
import { isValidIanaZone } from './user-tools.js';
import { wordsFor, normalizeNumber, type TimeWords } from './time-words.js';
import { MAX_AFTER_SECONDS } from './due.js';
import type { HostUIKey } from './locales/host.js';
import { isLocaleId } from './locales/locale-id.js';

/**
 * 命令面的活动语言作用域。
 *
 * ## 为什么与 `user-tools.ts` 用同一套「栈 + 活动作用域」而不是加形参
 *
 * 命令面的中文散在三层：命令工厂（handler 回执）、解析器（`parseScheduleInput` 等
 * 同步纯函数）、以及它们调用到的 `expandOccurrences` / `resolveTarget` / `resolveChain`。
 * 给每层加一个 locale 形参意味着改十几个签名，且**可选形参会静默失效**——某个层忘了
 * 透传就悄悄退回中文，正是本轮要修的缺陷。作用域是压栈的，一次进入覆盖整条调用链，
 * 不需要逐层透传。
 *
 * ## 为什么这里不复用 `user-tools.ts` 的 `enterHostLocale`
 *
 * 那个栈是 `user-tools.ts` 的私有状态，而本模块的**解析函数是导出的**，被
 * `tests/occurrences.test.mjs` 等直接以 `(raw, now, tz)` 调用（不进入任何作用域）。
 * 两模块各持一个栈，语义都是「无作用域 ⇒ zh」，互不干扰；反过来把 commands 的
 * 作用域压到 user-tools 的栈上，会让「命令层包工具层」时内层读到的是外层强加的
 * 语言，遮蔽 user-tools 自己按 locale 服务取值的路径。各自持有、各自由入口进入，
 * 责任边界清楚。
 *
 * ⚠️ 所有路径都是**同步**的（不 await 跨作用域），所以裸栈就够，不需要
 * AsyncLocalStorage。handler 里 `await` 之前的解析与之后的回执都在同一个
 * `try/finally` 内，`finally` 弹出的是自己压的那一层。
 */
let localeStack: string[] = [];

/** 当前活动作用域的语言 id；无作用域返回 undefined（调用方据此回退 zh）。 */
export function currentCommandLocale(): string | undefined {
  return localeStack.length > 0 ? localeStack[localeStack.length - 1] : undefined;
}

/**
 * 进入一个语言作用域，返回退出函数（幂等）。
 *
 * 用法：`const exit = enterCommandLocale(getLocale()); try { … } finally { exit(); }`
 * @param locale - 宿主 locale 服务的 active id；未收录或 `undefined` 一律按 zh。
 */
export function enterCommandLocale(locale: string | undefined): () => void {
  localeStack.push(locale ?? 'zh');
  let popped = false;
  return () => {
    if (popped) return;
    popped = true;
    localeStack.pop();
  };
}

/** 清空作用域栈（仅供测试在用例之间复位，避免异常用例把语言泄漏给下一条）。 */
export function resetCommandLocaleForTest(): void {
  localeStack = [];
}

/**
 * 当前作用域下**已校验**的语言 id。
 *
 * 字典与时间格式化是两套机制：`hostDictFor` 自己会回退，而 `formatRelative` 的
 * `locale` 形参只认这 8 个 id，传进去一个未收录的串会落到「非 en 即中文」分支。
 * 所以在边界上先归一，两套机制读同一个值，不会出现「文案英文、相对时间中文」。
 */
function activeLocale(): TextLocale {
  const id = currentCommandLocale();
  return isLocaleId(id) ? id : 'zh';
}

/** 当前作用域的宿主字典。 */
function tr(): ReturnType<typeof hostDictFor> {
  return hostDictFor(currentCommandLocale());
}

/**
 * 按当前作用域渲染一条带占位符的回执。
 *
 * 用 `{name}` 占位符而**不是**模板字符串拼接：拼接把语序固化进代码（中文
 * 「{date} 的 {hhmm} 在 {timeZone} 不存在」与德语「{date} {hhmm} gibt es in
 * {timeZone} nicht」语序相反），那正是多语言最常见的错法。参数名逐字保留，
 * 位置由各语言译文自己决定。
 */
function tf(key: HostUIKey, params: Record<string, string | number> = {}): string {
  return hostFormat(tr()[key], params);
}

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

/** 命令名前缀（避免与其他插件命令冲突）。 */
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

/** `parseScheduleSpec` 的结果。 */
export type ParsedScheduleSpec =
  | { ok: true; kind: 'after'; afterSeconds: number }
  | { ok: true; kind: 'at'; at: { date: string; time: string; time_zone: string }; epoch: number }
  | { ok: false; error: string };

/**
 * `parseScheduleInput` 的结果：时间目标 + 剩余内容。
 *
 * `targets` 恒为 1..MAX_OCCURRENCES 个未来时刻：单条写法就是 1 个；
 * `+1h*3` / `+1h+30m` 这类多次写法给出多个，由命令层展开成同等数量的任务。
 *
 * ## `target` 与 `targets[0]` 的关系（契约，不是巧合）
 *
 * `target` 是 `targets[0]` 的**别名**，为多次写法落地之前的旧调用方保留：那时一次
 * 只可能有一个目标，字段就叫 `target`。加 `targets` 以后两个字段同时存在，
 * 于是多了一条没人写下来的约定 —— 它由 `tests/occurrences.test.mjs` 的
 * 「target 恒等于 targets[0]」那条断言钉着，改成不等价就会立刻红。
 *
 * 生产代码只用 `targets`（命令 handler 按它逐条建任务）；`target` 只被测试与旧调用方读。
 * 之所以不删：它在对外导出的类型里，删掉是 breaking change；而保留一个"必须是另一个
 * 字段首元素"的冗余字段，代价是**必须有一条断言守住**，否则某次重构只更新一侧，
 * 两个字段会在无声处指向不同时刻。这条注释与那条断言是同一个决定的两半。
 */
export type ParsedScheduleInput =
  | {
      ok: true;
      target: ResolvedTarget;
      targets: readonly ResolvedTarget[];
      content: string;
    }
  | { ok: false; error: string };

/** 语法开关（来自 settings.advancedSyntax）。 */
export interface ScheduleSyntaxOptions {
  /**
   * 高级语法（Beta）是否可用。
   *
   * `undefined` 与 `true` 都按开启处理——只有显式 `false` 才关闭，
   * 与 schema 的 `default(true)` 及旧调用方（不传第三参）的行为一致。
   */
  readonly advancedSyntax?: boolean;
  /**
   * 用户界面语言，决定**接受哪些自然语言时间写法**（`src/time-words.ts`）。
   *
   * 不是界面文案：它只影响「这个写法认不认」，不影响任何显示字符串。
   * 缺省（`undefined`）回退中文，与 `hostDictFor` 的回退同规则 —— 旧调用方行为不变。
   *
   * ⚠️ 刻意**不**做成「8 门全认」：让德语用户写 `mot` 时不会被法语 `mot` 抢走，
   * 也让错误提示能说清「你这门语言支持哪些写法」。
   */
  readonly locale?: string;
}

/**
 * 关闭高级语法时的统一提示（**兼容导出**，恒为中文）。
 *
 * 为什么保留而不是删掉：`docs/ui/08-microcopy.md` 与 `CHANGELOG.md` 按名字引用它，
 * 删常量会牵出作用域外的文档改动，收益不值风险。
 *
 * 为什么它是「恒为中文」而不是「跟随 locale」：它是个**模块级常量**，在任何 locale
 * 作用域之外求值；让它跟随语言只能做成函数，那就等于改了对外的符号形状。
 * 真正的回执（`parseScheduleInput` 被拒时）走 `tr().parseAdvancedDisabled`，
 * 跟随宿主语言；这个常量只留给文档与依赖它的旧调用方。
 */
export const ADVANCED_SYNTAX_DISABLED: string = hostDictFor('zh').parseAdvancedDisabled;

/** 该时间写法是否属于高级语法（等间隔重复 / 相对序列 / 绝对锚点序列）。 */
function isMultiForm(target: TargetMatch['target']): boolean {
  return target.kind === 'repeats' || target.kind === 'sequence' || target.kind === 'chain';
}

/** 中文数字 → 数值（支持 十/两/半 由调用方特判）。 */
const CN_DIGIT: Record<string, number> = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

function cnToNumber(text: string): number | undefined {
  if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text);
  const tenIdx = text.indexOf('十');
  if (tenIdx >= 0) {
    const head = text.slice(0, tenIdx);
    const tail = text.slice(tenIdx + 1);
    const headVal = head === '' ? 1 : CN_DIGIT[head];
    if (headVal === undefined) return undefined;
    let total = headVal * 10;
    if (tail !== '') {
      const tailVal = CN_DIGIT[tail];
      if (tailVal === undefined) return undefined;
      total += tailVal;
    }
    return total;
  }
  let total = 0;
  for (const ch of text) {
    const d = CN_DIGIT[ch];
    if (d === undefined) return undefined;
    total = total * 10 + d;
  }
  return total;
}

/**
 * 归一化：全角标点/数字 → 半角，压缩空白。
 *
 * ## 为什么收这几类（每一类都有实测输入）
 *
 *  - `：` → `:`：中文输入法下打时刻几乎不切换半角，`15：32` 是最常见的手误。
 *    这条一直都在。
 *  - 全角数字 `０-９` → 半角：同一条来源，`1532` 打成 `１５３２`。
 *  - **全角加号 `＋` → `+`**：相对时长的分隔符。用户从文档里复制 `＋30m` 时带过来的是
 *    全角加号，旧实现直接判"无法识别"——而它看起来和 `+30m` 一模一样。
 *  - **全角连字符 `－`/`—` → `-`**：日期写法 `2026－08－21`。破折号 `—`（U+2014）
 *    也收：中文输入法里「长按减号」出来的常常是它，用户以为自己打的是连字符。
 *
 * ## 为什么**不**折算所有全角字符
 *
 * 把 `Ａ`→`A`、`％`→`%` 一并折下去看似更宽容，但正文也会被一起改：`/later +30m 注意Ａ股`
 * 原样发出去才符合预期。归一化只该覆盖**语法用到的字符**，不是全文重写。
 * 逗号同理有意不收：德语 `in 1,5 Stunden` 的逗号是小数分隔符（`normalizeNumber`
 * 自己处理），中文逗号 `，` 出现在正文里很常见，折成半角会改到正文。
 */
function normalizeInput(raw: string): string {
  return raw
    .replace(/[：]/g, ':')
    .replace(/＋/g, '+')
    .replace(/[－—]/g, '-')
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 相对时长的中文单位秒数。
 *
 * ⚠️ **从 `time-words.ts` 的 zh 表派生**，不再各写一份。
 * 本仓曾经有三份「秒数映射」：这张表、`zh.unit`（词表，`words.unit` 只在 relative 分支读，
 * 而 zh 的 relative 是空数组 ⇒ 它是死数据）、以及拉丁段的
 * `s/m/h/d/w → 秒`（`latinSegmentSeconds` / `latinDurationStep` 各写一遍）。
 * 三份都要改的时候必然漂：加一个中文单位忘了加进另一张，行为只在某个写法上变。
 * 现在中文单位只活在 `zh.unit` 里，这里只是给「中文相对时长」那条路径起个别名。
 * 字面量与词表逐项相同（有测试钉着，见 `tests/unit-table-sources.test.mjs`）。
 */
const CN_UNIT_SECONDS: Readonly<Record<string, number>> = wordsFor('zh').unit;

/** 一次命令最多展开出的任务条数（`+1h*11`、11 段序列一律拒绝）。 */
export const MAX_OCCURRENCES = 10;

/**
 * 多次写法下相邻两次之间的最小间隔（秒）。
 *
 * 只约束「多次」：单条 `/later +5s` 是既有合法用法（README 演示与测试都依赖它），
 * 不因这道地板失效。`every` 的 ≥300s 口径在本仓 `MIN_EVERY_SECONDS`（`due.ts`，不随
 * 内核代次漂）；多次写法走的是
 * 「展开成 N 条 one-shot」，不经过 `every`，所以这里自带一道 60s 防护，
 * 免得 `+1s*10` 一行命令把 dock 刷成瀑布。
 */
export const MIN_OCCURRENCE_INTERVAL_SECONDS = 60;

/**
 * 单个「时长段」：段内可多单位连写（`1h30m` = 90 分钟），段内累加。
 * 尾部的 `s*` 会吃掉紧跟的空格，段与段之间靠 `+` 分隔。
 */
const LATIN_SEGMENT_RE = /^(?:\d+(?:[.,]\d+)?\s*[smhdw]\s*)+/i;

/**
 * 重复次数后缀：`*3` / `×3` / `x3`，可带中文量词（`*3次`）。
 *
 * `(?=\s|$)` 是刻意的：`+1h*3号楼见` 里次数没有以空格收尾，说明 `*3` 属于正文，
 * 宁可报「写法未生效」也不要猜成 3 次——猜错的代价是用户以为设了 3 条任务。
 */
const REPEAT_SUFFIX_RE = /^\s*[*×xX]\s*(\d+)\s*(?:次|回|遍)?(?=\s|$)/;

/**
 * 时间表达式之后的「疑似时间残片」。
 *
 * 旧版正则的 `(?![0-9a-z])` 放过了 `*` 与 `+`，于是 `/later +1h*3 x` 被静默解析成
 * 「1 小时后发一条、内容写成 `*3 x`」。这类形态现在一律收口成显式报错。
 *
 * `\.{2,3}\s*\d` / `…\s*\d` 是同一个洞的另一个入口（`+1h..3h` → 内容 `..3h`）。
 * 要求点后**必须跟数字**才判为残片：正文以省略号开头（`+1h … 记得带伞`）不受影响。
 */
const DANGLING_TIME_RE = /^\s*(?:[*×]\s*\d|[xX]\s*\d(?![0-9])|\+\s*\d|(?:\.{2,}|…)\s*\d|[::]\d{1,2}|\d{2}\s*[分秒]\s|(?:am|pm)\b)/i;

/** 时长段 → 秒（`1h30m` → 5400）；无有效单位或总值 ≤0 返回 undefined。 */
function latinSegmentSeconds(segment: string): number | undefined {
  let total = 0;
  const unitRe = /(\d+(?:[.,]\d+)?)\s*([smhdw])/gi;
  for (const match of segment.matchAll(unitRe)) {
    // 小数逗号与小数点是同一种写法的两种拼法（德语/俄语/法语都用逗号）：
    // `+1,5h` 与 `+1.5h` 必须等价，否则「in 1,5 Stunden 能过、+1,5h 不能过」这种
    // 同一写法在两条路径上不对称，会让用户以为相对时长不支持小数。
    const n = normalizeNumber(match[1] ?? '');
    if (n === undefined) continue;
    const u = (match[2] ?? 'm').toLowerCase();
    total += n * (u === 's' ? 1 : u === 'm' ? 60 : u === 'h' ? 3600 : u === 'd' ? 86400 : 604800);
  }
  return total > 0 ? Math.round(total) : undefined;
}

/**
 * 从 `from` 起扫描「`+` 分隔的时长段序列」：`1h`、`1h30m`、`1h+30m+15m`。
 * 至少匹配一段才返回；`consumed` 相对 `from`。段数不设上限，交由校验层拒绝过长序列。
 *
 * 段尾空白**不算进 consumed**（等价于旧版正则的回溯行为）：`+90s x` 里那个空格必须
 * 留给边界判定，否则紧跟正文的 `x`/数字会被误当成「时间写法被截断」而整体拒收。
 */
function scanLatinSegments(s: string, from: number): { consumed: number; segments: number[] } | undefined {
  let i = from;
  let lastEnd = from; // 最后一个**完整时长段**结束的位置
  const segments: number[] = [];
  for (;;) {
    const match = LATIN_SEGMENT_RE.exec(s.slice(i));
    if (match === null) break;
    const seconds = latinSegmentSeconds(match[0] ?? '');
    if (seconds === undefined) break;
    segments.push(seconds);
    i += match[0].length;
    lastEnd = trimTrailingSpace(s, i, from);
    const gap = /^\s*\+/.exec(s.slice(i));
    if (gap === null) return { consumed: lastEnd - from, segments };
    i += gap[0].length;
  }
  // 断在 `+` 之后时回退到上一个完整段：让残片守卫看见那个 `+`，
  // 于是 `+1h+15:32`（相对段后面接绝对时刻）报「时间写法没生效」，
  // 而不是含糊的「无法识别的时间格式」——前者告诉用户改哪里，后者不会。
  return segments.length > 0 ? { consumed: lastEnd - from, segments } : undefined;
}

/** 把已落定的目标折算成 epoch 毫秒（after 相对 `now`，at 直接取解析出的时刻）。 */
function epochOfTarget(target: ResolvedTarget, now: number): number {
  return target.kind === 'after' ? now + target.afterSeconds * 1000 : target.epoch;
}

/**
 * 多次写法的校验+展开结果。
 */
type OccurrenceExpansion = { ok: true; segments: readonly number[] } | { ok: false; error: string };

/**
 * 校验并展开「重复 / 序列」写法；不是多次写法时返回 undefined（走原单条路径）。
 *
 * 语义（产品决策）：
 * - 首次落在第一个间隔之后：`+1h*3` → t+1h、t+2h、t+3h；
 * - 序列**链式累加**：`+1h+1h+0.5h` → t+1h、t+2h、t+2.5h（表达「提前 2h→1h→30m」的梯度催办）；
 * - 展开成 N 条 one-shot（`after`），而不是 1 条 `every`：宿主 `EveryScheduleRecord`
 *   没有次数字段，而 one-shot 天然带 pause/resume、行内编辑、单条取消、到点自动清理，
 *   且时刻锚定可预测，不会因会话忙碌而漂移。
 */
function expandOccurrences(target: TargetMatch['target']): OccurrenceExpansion | undefined {
  if (target.kind !== 'repeats' && target.kind !== 'sequence') return undefined;

  // ⚠️ `tooMany` / `tooTight` 是**被拼进别的句子**的半句（`重复次数过多（N 次）。{detail}`），
  // 所以它们自己也是带占位符的模板，而不是先拼好的成品串——把 `MAX_OCCURRENCES`
  // 直接插进模板，`{max}` 就永远填不上。
  const tooMany = tf('parseOccurrencesTooMany', { max: MAX_OCCURRENCES });
  const tooTight = tf('parseOccurrencesTooTight', { minSeconds: MIN_OCCURRENCE_INTERVAL_SECONDS });

  if (target.kind === 'repeats') {
    const { baseSeconds, count } = target;
    if (!Number.isInteger(count) || count < 1) {
      return { ok: false, error: tr().parseRepeatNotPositive };
    }
    if (count > MAX_OCCURRENCES) {
      return { ok: false, error: tf('parseRepeatTooMany', { count, detail: tooMany }) };
    }
    if (count > 1 && baseSeconds < MIN_OCCURRENCE_INTERVAL_SECONDS) return { ok: false, error: tooTight };
    return { ok: true, segments: Array.from({ length: count }, () => baseSeconds) };
  }

  const { segments } = target;
  if (segments.length > MAX_OCCURRENCES) {
    return { ok: false, error: tf('parseSegmentsTooMany', { count: segments.length, detail: tooMany }) };
  }
  if (segments.some((seconds) => seconds < MIN_OCCURRENCE_INTERVAL_SECONDS)) return { ok: false, error: tooTight };
  return { ok: true, segments };
}

/** 绝对时刻目标的原始匹配形状（日期/时刻成分，尚未落定成 epoch）。 */
type AtTargetSpec = {
  kind: 'at';
  date?: string;
  month?: number;
  day?: number;
  year?: number;
  dayOffset?: number;
  hour: number;
  minute: number;
};

/**
 * 锚点序列里的一步。
 *
 * - `at`：又一个墙钟时刻（`16:32`、`明天9点`），落定规则复用 {@link resolveTarget}
 *   ——把上一次的落点当作 "now"，于是「今天已过则顺延到明天」这条既有规则自动生效；
 * - `duration`：`+1d` 这类拉丁时长。**日历日**（days）与**真实秒数**（seconds）分开存：
 *   日/周走墙钟推进（连续三天都是 9:00，跨夏令时不漂），时/分/秒走瞬时累加
 *   （"一小时后"就真的是 3600 秒）。`+1.5d` 拆成「墙钟 +1 天，再瞬时 +12 小时」。
 */
type ChainStep =
  | { kind: 'at'; target: AtTargetSpec }
  | { kind: 'duration'; days: number; seconds: number };

/** 内部匹配结果。 */
interface TargetMatch {
  consumed: number;
  target:
    | { kind: 'after'; afterSeconds: number }
    | { kind: 'repeats'; baseSeconds: number; count: number }
    | { kind: 'sequence'; segments: readonly number[] }
    | { kind: 'chain'; anchor: AtTargetSpec; steps: readonly ChainStep[] }
    | AtTargetSpec;
}

/** 去掉 `[0, i)` 尾部空白，返回新的长度（不小于 `from`）。 */
function trimTrailingSpace(s: string, i: number, from: number): number {
  let j = i;
  while (j > from && /\s/.test(s[j - 1] ?? '')) j -= 1;
  return j;
}

/**
 * 把一个拉丁时长段解析成锚点序列的一步：`1d` → 墙钟加一天；`2h30m` → 瞬时加 9000 秒。
 * 全零或不含单位返回 undefined（调用方会继续尝试把它当绝对时刻解析）。
 */
function latinDurationStep(segment: string): ChainStep | undefined {
  let days = 0;
  let seconds = 0;
  const unitRe = /(\d+(?:[.,]\d+)?)\s*([smhdw])/gi;
  for (const match of segment.matchAll(unitRe)) {
    // 同上：`+1,5d` 与德国用户习惯的 `1,5` 写法必须与 `1.5` 等价。
    const n = normalizeNumber(match[1] ?? '');
    if (n === undefined) continue;
    const u = (match[2] ?? 'm').toLowerCase();
    if (u === 'd') days += n;
    else if (u === 'w') days += n * 7;
    else seconds += n * (u === 's' ? 1 : u === 'm' ? 60 : 3600);
  }
  // 小数天拆成「整天 + 瞬时尾巴」，避免把 0.5d 四舍五入成 1 天
  const wholeDays = Math.floor(days);
  seconds += (days - wholeDays) * 86400;
  const roundedSeconds = Math.round(seconds);
  if (wholeDays === 0 && roundedSeconds === 0) return undefined;
  return { kind: 'duration', days: wholeDays, seconds: roundedSeconds };
}

/**
 * 把绝对时刻锚点向右扩展成 `+` 序列：`15:32+16:32+17:32`、`9:00+1d+1d`、`明天9点+1h`。
 *
 * 只允许「绝对锚点 → 往后累加」这一个方向。`+1h+15:32`（相对段后面接绝对时刻）
 * 故意不支持：那样会出现 `16:32+1h+15:00` 这种要猜意图的来回跳，宁可在残片守卫里报错。
 */
function extendAnchorChain(s: string, base: TargetMatch, words: TimeWords = wordsFor('zh')): TargetMatch | undefined {
  const anchor = base.target;
  if (anchor.kind !== 'at') return undefined;

  const steps: ChainStep[] = [];
  let i = base.consumed;
  for (;;) {
    const gap = /^\s*\+/.exec(s.slice(i));
    if (gap === null) break;
    const from = i + gap[0].length;

    // a) 拉丁时长步：+1d / +2h / +1d12h（段内混合单位合成一步：先墙钟日后瞬时）
    const dur = LATIN_SEGMENT_RE.exec(s.slice(from));
    const durationStep = dur === null ? undefined : latinDurationStep(dur[0] ?? '');
    if (dur !== null && durationStep !== undefined) {
      // 时长段末尾**未去空白**的位置：紧跟数字/字母（`+1h30`）说明这一步不是干净时长，
      // 停下来交给残片守卫报错，而不是猜半个时长。
      const rawEnd = from + dur[0].length;
      if (/[0-9a-z]/i.test(s[rawEnd] ?? '')) break;
      steps.push(durationStep);
      i = trimTrailingSpace(s, rawEnd, from);
      continue;
    }

    // b) 绝对时刻步：+16:32 / +1732 / +9点半 / +8月22日 10点 / +morgen 9 Uhr
    //
    // ⚠️ 必须把 `words` 传进来：序列里的每一步都是**同一个语言作用域**下的写法。
    // 旧实现漏传，`matchSingleTimeExpr` 于是回退 zh 词表 —— `明天9点+20点`（纯中文）
    // 能过，而 `morgen 9 Uhr+20 Uhr` 在 de 下被拒，报的却是「时间写法后面还跟着一段
    // 时长/次数」这种指错地方的话。锚点第一步走的是外层 `matchTimeExpr(words)`，
    // 第二步却换了语言，等于同一个短语被两套文法解释。
    const stepMatch = matchSingleTimeExpr(s.slice(from), words);
    if (stepMatch === undefined || stepMatch.target.kind !== 'at') break;
    steps.push({ kind: 'at', target: stepMatch.target });
    i = trimTrailingSpace(s, from + stepMatch.consumed, from);
  }

  if (steps.length === 0) return undefined;
  return { consumed: i, target: { kind: 'chain', anchor, steps } };
}

/** 在归一化文本开头尝试匹配一个时间表达式；失败返回 undefined。 */
function matchTimeExpr(s: string, words: TimeWords = wordsFor('zh')): TargetMatch | undefined {
  const single = matchSingleTimeExpr(s, words);
  if (single === undefined) return undefined;
  if (single.target.kind !== 'at') return single;
  // 绝对时刻可以单独用（历史行为），也可以作锚点向右串 `+` 序列
  return extendAnchorChain(s, single, words) ?? single;
}

/**
 * 词表驱动的时刻写法：按 `words.clock` 逐个试，第 1 组小时、第 2 组分钟（可缺省）。
 *
 * 为什么单独一个函数而不是在 `matchSingleTimeExpr` 里再堆一层 if：
 * 各语言的正则形状一样（时/分两个捕获组），差异全在词表里；这里只负责
 * 「试词表 → 归一 12 小时制 → 校验范围」这段共同逻辑。
 *
 * @param text - 待匹配文本（已去掉日期部分）。
 * @param words - 当前语言的词表。
 * @returns 解析出的时/分与已消费长度；不匹配返回 `undefined`。
 */
function matchWordClock(
  text: string,
  words: TimeWords,
): { hour: number; minute: number; consumed: number } | undefined {
  for (const re of words.clock) {
    const m = re.exec(text);
    if (m === null) continue;
    const rawHour = Number(m[1]);
    // 契约：第 1 组小时、第 2 组分钟。
    //
    // 这里曾经写成 `m[2] ?? m[3]`，注释说「德语 `9 Uhr 30` 的分钟落在第 3 组」——
    // 实测三条 de 正则最多只有 2 组（`9 Uhr 30` 的分钟就在第 2 组，因为正则里
    // `\s*uhr\s*` 不是捕获组），`m[3]` 恒为 undefined、是死代码。
    // 保留单一契约（第 2 组）而不是继续留着 `m[3]`：多一个永远不命中的分支，
    // 下一个人加新语言时就会以为"分钟可以放第 3 组"，而 `matchWordClock` 并不知道这件事。
    const minRaw = m[2];
    const minute = minRaw === undefined ? 0 : Number(minRaw);
    // 12 小时制：带 am/pm 时把 12 折成 0（12am = 0 点），pm 加 12（12pm = 12 点）。
    // am/pm 的捕获组位置随语言不同（德语没有这一组），所以从整个匹配里取最后一个词。
    const markerMatch = /(am|pm)\b/i.exec(m[0]);
    const marker = markerMatch === null ? '' : markerMatch[1]!.toLowerCase();
    let hour = rawHour;
    if (marker === 'am') hour = rawHour === 12 ? 0 : rawHour;
    else if (marker === 'pm') hour = rawHour === 12 ? 12 : rawHour + 12;
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return undefined;
    if (!Number.isInteger(minute) || minute < 0 || minute > 59) return undefined;
    return { hour, minute, consumed: m[0].length };
  }
  return undefined;
}

/**
 * 语言无关的 `am`/`pm` 兜底：`9:30pm` / `9 pm` / `9点pm` / `12am`。
 *
 * ## 为什么需要它（这不是重复实现）
 *
 * 词表里 en/de 的 `clock` 已经带 am/pm 分支，看起来够用。但**默认路径不走词表**：
 * `wordsFor(undefined)` 回退 zh，而 zh 表的 `clock` 是空数组（中文写「9点半」）。
 * 于是用户在默认语言下写 `9:30pm`，裸 `HH:MM` 正则先吃掉 `9:30`，`pm` 留在正文里 ——
 * 时刻错 12 小时、内容还多出一截 `pm 开会`。实测确认过这个洞（中文界面下必现）。
 *
 * 判据刻意收得很窄，避免和词表抢词：
 *  - 只在**词表没有给出结果**时被调用（调用点保证）；
 *  - 只接受紧跟在时刻后面的 `am`/`pm`（可带一处空白），**不接受** `a.m.` 这类带点写法
 *    （那一类歧义多，宁可留给正文）；
 *  - 中文的 `9点pm` 也收 —— 用户混写中文时刻与英文标记是真实存在的输入。
 *
 * 12 小时制折算是 am/pm 最容易写错的地方：`12am` 是 0 点、`12pm` 是 12 点。
 */
function matchAmPmSuffix(text: string): { hour: number; minute: number; consumed: number } | undefined {
  // 时刻部分只认三种：`HH:MM`、`HH`、汉字 `H点/時 ...`；后面必须跟 am/pm。
  const m = /^(?:(\d{1,2}):(\d{2})|(\d{1,2})|(?:[零一二两三四五六七八九十]+|\d{1,2})\s*[点时時]\s*(?:(?:半|\d{1,2}|[一二三四五]+)\s*[分份]?)?)\s*(am|pm)(?![a-z])/i.exec(text);
  if (m === null) return undefined;
  const marker = (m[4] ?? '').toLowerCase();

  /** 从「时刻」那一段里取小时与分钟；取不到返回 undefined。 */
  const parseClockPart = (raw: string): { hour: number; minute: number } | undefined => {
    const colon = /^(\d{1,2}):(\d{2})/.exec(raw);
    if (colon !== null) return { hour: Number(colon[1]), minute: Number(colon[2]) };
    const pointMatch = /^(?:([零一二两三四五六七八九十]+)|(\d{1,2}))\s*[点时時]\s*(?:(半|\d{1,2}|[一二三四五]+)\s*[分份]?)?/.exec(raw);
    if (pointMatch !== null) {
      const h = pointMatch[1] === undefined ? Number(pointMatch[2]) : cnToNumber(pointMatch[1]);
      if (h === undefined) return undefined;
      const minRaw = pointMatch[3];
      const minute = minRaw === undefined ? 0 : minRaw === '半' ? 30 : (cnToNumber(minRaw) ?? -1);
      if (minute < 0) return undefined;
      return { hour: h, minute };
    }
    const bare = /^(\d{1,2})/.exec(raw);
    if (bare !== null) return { hour: Number(bare[1]), minute: 0 };
    return undefined;
  };

  const clockPart = m[0].replace(/\s*(am|pm)$/i, '');
  const parsed = parseClockPart(clockPart);
  if (parsed === undefined) return undefined;
  let hour = parsed.hour;
  if (marker === 'am') hour = parsed.hour === 12 ? 0 : parsed.hour;
  else hour = parsed.hour === 12 ? 12 : parsed.hour + 12;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return undefined;
  if (!Number.isInteger(parsed.minute) || parsed.minute < 0 || parsed.minute > 59) return undefined;
  // 吃掉标记之间的空白（`9 pm` 的空格是写法的一部分，不该漏进正文）。
  return { hour, minute: parsed.minute, consumed: m[0].length };
}

/** 单个时间表达式的匹配（不含锚点序列扩展）。 */
function matchSingleTimeExpr(s: string, words: TimeWords = wordsFor('zh')): TargetMatch | undefined {
  // 1. 拉丁相对时长：+30m / +1h30m / +90s / +1w / +2.5h，
  //    可带重复次数 +1h*3（等间隔 ×N）或序列 +1h+1h+0.5h（链式累加）。
  if (s.startsWith('+')) {
    const scan = scanLatinSegments(s, 1);
    if (scan !== undefined && scan.segments.length > 0) {
      let consumed = 1 + scan.consumed;
      let target: TargetMatch['target'];
      if (scan.segments.length === 1) {
        // 单段：尝试吞掉紧跟的 *N / ×N / xN（`+1h*3`、`+1h30m×2`、`+1h x2次`）
        const suffix = REPEAT_SUFFIX_RE.exec(s.slice(consumed));
        const baseSeconds = scan.segments[0] as number;
        if (suffix !== null) {
          consumed += suffix[0].length;
          target = { kind: 'repeats', baseSeconds, count: Number(suffix[1]) };
        } else {
          target = { kind: 'after', afterSeconds: baseSeconds };
        }
      } else {
        target = { kind: 'sequence', segments: scan.segments };
      }
      // 边界：时间写法后面不能紧跟数字/字母（`+1h3`、`+1hxyz` 一律不认）——
      // 旧版用 `(?![0-9a-z])` 表达同一条规则，这里原样保留。次数后缀自带
      // `(?=\s|$)`，所以吞掉 `*3` 后必然落在空白/结尾上，不会被这条误杀。
      const boundary = s[consumed];
      if (boundary !== undefined && /[0-9a-z]/i.test(boundary)) return undefined;
      return { consumed, target };
    }
  }

  // 2. 中文相对时长：30分钟后 / 半小时后 / 两小时后 / 1天以后 / 2.5小时后，
  //    同样支持次数后缀（半小时后×3）
  //
  // ⚠️ **这一条不随 locale 关闭**，而词表日词（`明天/明日`）随 locale 关闭 —— 语言隔离
  // 在本文件里是**半套**的，写在这里以免下一个人以为它是全套。取舍如下：
  //
  //  - 为什么不收口：中文相对时长与汉字时刻（`cnRel` / `cnTime`）用的是中文的**数词与
  //    量词**（半/两/一/十），而 `time-words.ts` 的词表只描述「词 → 秒」，描述不了
  //    「三十五分钟」这类结构。真要收口，得给 zh 表加 relative 正则并把数词解析搬过去，
  //    那是文法重构，会连带改变 zh 之外所有门的接受集。
  //  - 代价是真实的：en 用户写 `9点半` 现在能过，而他的界面语言里根本没这个写法；
  //    更糟的是这类输入**没有提示**，他只会觉得"这东西还挺宽容"。
  //  - 为什么不干脆全关：`9点` / `半小时后` 已长期被非中文用户使用（语音输入、跨语言
  //    粘贴），收口是一个会被感知为"退步"的行为变更，需要单独的产品决策，不适合夹在
  //    一批修复里。
  //
  // 因此这条不对称被两处文档明说：`docs/technical/` 的解析器说明与 README 的时间格式
  // 表（`只有跟随界面语言的自然写法才随 locale 关闭`）。测试侧由
  // `tests/locale-isolation-scope.test.mjs` 把**当前**边界钉死 —— 它是"现状快照"而不是
  // "应该如此"，真要收口时那条用例会红，提醒你同步改文档。
  //
  // 收尾词：`后` / `後`（日语/繁体行事写法）与 `以后` / `之後` 这类双字形态。
  //
  // ⚠️ 旧写法是 `(?:之)?后?` —— 「后」可选、又没有分支吃「以后」，于是 `1天以后 开会`
  // 被解析成「1 天后」，而 `以后 开会` 整段落进正文。`commands.ts` 的文档注释（下方
  // `parseScheduleInput` 的写法列表）一直把 `1天以后` 列为支持写法，注释与实现早就分了叉。
  // 双字形态必须排在单字前面：`(?:以后|之后|之後|后|後)?` 里若把单字放前面，
  // 「以后」会先被「以」后面的「后」吃掉一半。`以` = 以、`之` = 之。
  const cnRel = /^(半|\d+(?:\.\d+)?|[零一二两三四五六七八九十]+)\s*(个\s*小时|秒钟?|分钟?|小时|钟头|天|日|周)\s*(?:(?:以|之)\s*(?:后|後)|后|後)?/.exec(s);
  if (cnRel !== null) {
    const value = cnRel[1] === '半' ? 0.5 : cnToNumber(cnRel[1] ?? '');
    const unitKey = (cnRel[2] ?? '').replace(/\s+/g, '');
    const unitSeconds = CN_UNIT_SECONDS[unitKey];
    if (value === undefined || value <= 0 || unitSeconds === undefined) return undefined;
    const baseSeconds = Math.round(value * unitSeconds);
    let consumed = cnRel[0].length;
    const suffix = REPEAT_SUFFIX_RE.exec(s.slice(consumed));
    if (suffix !== null) {
      consumed += suffix[0].length;
      return { consumed, target: { kind: 'repeats', baseSeconds, count: Number(suffix[1]) } };
    }
    return { consumed, target: { kind: 'after', afterSeconds: baseSeconds } };
  }

  // 2b. 多语言相对时长：en `in 30 minutes` / de `in 30 Minuten` / es `en 30 minutos` /
  //     fr `dans 30 minutes` / ru `через 30 минут` / pt `em 30 minutos`。
  //     ⚠️ 中文不在这里走：它的数词（半/两/一）与「×3」次数后缀跟其他语言差别太大，
  //     仍由上面 2 的 `cnRel` 负责，两条规则各管各的范围不重叠。
  //     第 1 组数值、第 2 组单位词（在 words.unit 里查）；小数逗号由 normalizeNumber 归一。
  if (words.relative.length > 0) {
    for (const re of words.relative) {
      const m = re.exec(s);
      if (m === null) continue;
      const value = normalizeNumber(m[1] ?? '');
      const unitSeconds = words.unit[(m[2] ?? '').toLowerCase()];
      if (value === undefined || value <= 0 || unitSeconds === undefined) continue;
      const baseSeconds = Math.round(value * unitSeconds);
      let consumed = m[0].length;
      // 次数后缀与中文一致：`in 30 minutes *3`
      const suffix = REPEAT_SUFFIX_RE.exec(s.slice(consumed));
      if (suffix !== null) {
        consumed += suffix[0].length;
        return { consumed, target: { kind: 'repeats', baseSeconds, count: Number(suffix[1]) } };
      }
      return { consumed, target: { kind: 'after', afterSeconds: baseSeconds } };
    }
  }

  // 3. 紧凑日期：YYYYMMDD-HHMM / MMdd-HHMM（显式日期，不自动顺延）
  const compactFull = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(?!\d)/.exec(s);
  if (compactFull !== null) {
    return {
      consumed: compactFull[0].length,
      target: {
        kind: 'at',
        year: Number(compactFull[1]), month: Number(compactFull[2]), day: Number(compactFull[3]),
        hour: Number(compactFull[4]), minute: Number(compactFull[5]),
      },
    };
  }
  const compactShort = /^(\d{2})(\d{2})-(\d{2})(\d{2})(?!\d)/.exec(s);
  if (compactShort !== null) {
    return {
      consumed: compactShort[0].length,
      target: {
        kind: 'at',
        month: Number(compactShort[1]), day: Number(compactShort[2]),
        hour: Number(compactShort[3]), minute: Number(compactShort[4]),
      },
    };
  }

  // 4. 通用组合：[今天|明天|后天|大后天] [日期] 时刻
  let i = 0;
  let dayOffset: number | undefined;
  // 日词来自当前语言的词表（`src/time-words.ts`）：zh 有「明天/后天」，en 有 `tomorrow`，
  // de 有 `morgen/übermorgen`……按表内顺序 `startsWith` 匹配，长的在前。
  // 日词匹配**大小写不敏感**：词表里的 `tomorrow` / `morgen` 是小写，而用户常写
  // `Tomorrow` / `MORGEN`（句首大写、或语音输入）。旧实现是裸 `startsWith`，
  // 于是同一句在大小写不同时一个能过一个不能，而错误提示还说"支持的写法里就有 tomorrow"。
  // 只在比较时折叠大小写，消费的长度仍取词表词长（等长，不会错位）。
  const dayWords = words.day;
  const sLower = s.toLowerCase();
  for (const [word, offset] of dayWords) {
    if (sLower.startsWith(word.toLowerCase())) {
      dayOffset = offset;
      i += word.length;
      break;
    }
  }
  while (s[i] === ' ') i += 1;

  let year: number | undefined;
  let month: number | undefined;
  let day: number | undefined;
  const rest1 = s.slice(i);
  const fullDate = /^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})[日号]?/.exec(rest1);
  if (fullDate !== null) {
    year = Number(fullDate[1]);
    month = Number(fullDate[2]);
    day = Number(fullDate[3]);
    i += fullDate[0].length;
  } else {
    const shortDate = /^(\d{1,2})[月/-](\d{1,2})[日号]?/.exec(rest1);
    if (shortDate !== null && (shortDate[0].includes('月') || shortDate[0].includes('-') || shortDate[0].includes('/'))) {
      month = Number(shortDate[1]);
      day = Number(shortDate[2]);
      i += shortDate[0].length;
    }
  }
  while (s[i] === ' ') i += 1;

  // 时刻：15:32 / 15时32分 / 9点 / 9点半 / 9点整
  const rest2 = s.slice(i);
  let hour: number | undefined;
  let minute = 0;
  let timeLen = 0;
  const colonTime = /^(\d{1,2}):(\d{2})/.exec(rest2);
  /**
   * 汉字时刻：`9点` / `9点半` / `9点整` / `15时32分`。
   *
   * `時` 是日语写法，`点` 是中文写法。两个都收：`ja` 复用中文词表（见 `time-words.ts`
   * 的 `wordsFor`），而日语用户写「明日9時」比「明日9点」自然得多——只收中文那个
   * 会让 ja 的错误提示里写的示例自己解析不了（本轮实测踩到）。
   * 收得更宽也不会误伤：`9時` 在中文输入里没有别的含义。
   *
   * ⚠️ 与上面的 `cnRel` 同一条取舍：**汉字时刻也不随 locale 关闭**，所以 en 用户写
   * `9点` / `十五点` 也能过。理由与代价见 `cnRel` 上方那段注释（数词/量词描述不进
   * 词表结构，收口是文法重构）。日词（`明天`）随 locale 关，汉字时刻不关 —— 这条
   * 不对称在同一段注释里明说，别在下一个人那里再被当成 bug 重发现一次。
   */
  const cnTime = /^(\d{1,2}|[零一二两三四五六七八九十]+)\s*[点时時]\s*(?:(半|\d{1,2}|[一二三四五]+)\s*[分份]?)?\s*整?/.exec(rest2);
  // ⚠️ 词表时钟必须排在 `colonTime` **前面**：`9:30pm` 会被裸 `HH:MM` 正则先吃掉前半截，
  // 把 `pm` 剩在后面，于是 21:30 被解析成 09:30 —— 这正是本轮实测踩到的坑。
  const wordClock = words.clock.length > 0 ? matchWordClock(rest2, words) : undefined;
  // `am`/`pm` 的**语言无关**兜底，见 {@link matchAmPmSuffix}。
  // 为什么不能只靠词表：zh 表的 `clock` 是空数组（中文用「9点半」），而**未收录的 locale
  // 与拿不到 locale 服务时都回退 zh**，于是默认路径根本不走词表时钟 —— `9:30pm` 就被
  // 裸 `HH:MM` 吃掉前半截，`pm` 掉进正文，21:30 被排成 09:30。同一形状还有 `9点pm`。
  const ampm = wordClock === undefined ? matchAmPmSuffix(rest2) : undefined;
  if (wordClock !== undefined) {
    hour = wordClock.hour;
    minute = wordClock.minute;
    timeLen = wordClock.consumed;
  } else if (ampm !== undefined) {
    hour = ampm.hour;
    minute = ampm.minute;
    timeLen = ampm.consumed;
  } else if (colonTime !== null) {
    hour = Number(colonTime[1]);
    minute = Number(colonTime[2]);
    timeLen = colonTime[0].length;
  } else if (cnTime !== null) {
    const h = cnToNumber(cnTime[1] ?? '');
    if (h === undefined) return undefined;
    hour = h;
    const minRaw = cnTime[2];
    if (minRaw !== undefined) {
      minute = minRaw === '半' ? 30 : (cnToNumber(minRaw) ?? -1);
      if (minute < 0) return undefined;
    }
    timeLen = cnTime[0].length;
  } else if (dayOffset === undefined && year === undefined && month === undefined) {
    // 裸 HHMM（仅当无任何日期成分；后面必须是空白、`+`（锚点序列的分隔符）或结尾）
    const bare = /^(\d{2})(\d{2})(?!\d)(?=\s|\+|$)/.exec(rest2);
    if (bare !== null) {
      hour = Number(bare[1]);
      minute = Number(bare[2]);
      timeLen = bare[0].length;
    }
  }
  if (hour === undefined) return undefined;
  i += timeLen;

  return {
    consumed: i,
    target: {
      kind: 'at', hour, minute,
      ...(year !== undefined ? { year } : {}),
      ...(month !== undefined ? { month } : {}),
      ...(day !== undefined ? { day } : {}),
      ...(dayOffset !== undefined ? { dayOffset } : {}),
    },
  };
}

/** 目标解析结果（时间 → 具体时刻/时长的落定）。 */
type ResolvedTarget =
  | { kind: 'after'; afterSeconds: number }
  | { kind: 'at'; at: { date: string; time: string; time_zone: string }; epoch: number };
type TargetResolution =
  | { status: 'ok'; target: ResolvedTarget }
  | { status: 'error'; error: string };

/** 把 matchTimeExpr 的原始匹配落定为具体目标（含日期推算与越界校验）。 */
function resolveTarget(matched: TargetMatch, now: number, timeZone: string): TargetResolution {
  const t = matched.target;
  if (t.kind === 'after') {
    return { status: 'ok', target: { kind: 'after', afterSeconds: t.afterSeconds } };
  }
  // 多次写法在 parseScheduleInput 里已展开成 N 个目标，不该走到这里；
  // 这条分支只为收窄下面的 `at` 联合（真到了这里就是调用顺序写错了）。
  if (t.kind === 'repeats' || t.kind === 'sequence' || t.kind === 'chain') {
    return { status: 'error', error: tr().parseInternalUnhandled };
  }

  // 范围校验
  if ((t.month !== undefined && (t.month < 1 || t.month > 12)) ||
      (t.day !== undefined && (t.day < 1 || t.day > 31)) ||
      t.hour > 23 || t.minute > 59) {
    return { status: 'error', error: tr().parseInvalidField };
  }

  const hhmm = `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
  const epochOf = (date: string): number | undefined => {
    const e = epochFromLocal(date, `${hhmm}:00`, timeZone);
    return e === undefined || Number.isNaN(e) ? undefined : e;
  };
  const atOk = (date: string): TargetResolution => ({
    status: 'ok',
    target: { kind: 'at', at: { date, time: `${hhmm}:00`, time_zone: timeZone }, epoch: epochOf(date) as number },
  });

  // 显式完整日期（含年）
  if (t.year !== undefined && t.month !== undefined && t.day !== undefined) {
    const date = `${String(t.year).padStart(4, '0')}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
    // ⚠️ 这里只算**一次** epoch：旧实现先 `epochOf(date)` 判存在性、再 `epochOf(date)` 判
    // 是否已过、`atOk()` 里又算第三遍。同一个日期要三次 `Intl` 投影，纯浪费。
    const epoch = epochOf(date);
    if (epoch === undefined) return { status: 'error', error: tr().parseDateNotExist };
    if (epoch <= now) return { status: 'error', error: tr().parseTimePassed };
    return atOk(date);
  }

  // 显式月日（今年，已过则明年）
  if (t.month !== undefined && t.day !== undefined) {
    const thisYear = localFieldsOf(now, timeZone).year;
    // ⚠️ 失败原因要分开报：`2月30日`、`4月31日` 这类**日期本身不存在**的写法，
    // 两年都 `epochOf → undefined`，旧实现统一落到 `parseTimePassed`，于是用户看到
    // 「目标时间已过去」——他改时刻没用，问题在日期。`parseInvalidField` 又不能直接复用
    // （那个键还承担「13 月」「15:61」这类越界数值），所以新增一个键。
    let sawAnyRealDate = false;
    for (const y of [thisYear, thisYear + 1]) {
      const date = `${y}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
      const epoch = epochOf(date);
      if (epoch === undefined) continue;
      sawAnyRealDate = true;
      if (epoch > now) return atOk(date);
    }
    // 两年都解不出日期 ⇒ 「这个月日本身不存在」；否则只是「今年已过、明年也被挤掉」
    // 这种罕见的双重失败，仍按「已过去」报。
    return {
      status: 'error',
      error: sawAnyRealDate ? tr().parseTimePassed : tr().parseDateNotExist,
    };
  }

  // 今天/明天/后天/大后天（显式指定，不自动顺延）
  //
  // ⚠️ 日期必须由**日历加法**得到，不能写 `localFieldsOf(now + n*86400_000, tz)`。
  // 那个式子把「n 天后」理解成「n*24 小时后」，而夏令时切换当天只有 23 小时
  // （秋季回拨那天 25 小时）：跨过春令时那一刻之后，读出来的日期已经跳到后天，
  // 于是 `明天9点` 在 America/Los_Angeles 上会排成**后天**的 9 点。
  // `addLocalDays` 在纯日历域里做加法，与时区无关，不受这类切换影响。
  if (t.dayOffset !== undefined) {
    const date = addLocalDays(localDateOf(now, timeZone), t.dayOffset);
    const epoch = epochOf(date);
    if (epoch === undefined) return { status: 'error', error: tr().parseTimeUnresolvable };
    if (epoch <= now) return { status: 'error', error: tr().parseTimePassedToday };
    return atOk(date);
  }

  // 仅时刻：从今天起顺延，最多 7 天
  //
  // 同上：走日历加法而不是 `now + add*86400_000`。顺延窗口是「今天起 8 个日历日」，
  // 而不是「8 * 24 小时之内」——后者在夏令时那天会少一天或跨过一天，
  // 表现为用户在 23:59 写 `00:30` 却拿到**后天**的时刻。
  const base = localDateOf(now, timeZone);
  for (let add = 0; add < 8; add += 1) {
    const date = add === 0 ? base : addLocalDays(base, add);
    const epoch = epochOf(date);
    if (epoch !== undefined && epoch > now) return atOk(date);
  }
  return { status: 'error', error: tr().parseTimeUnresolvable };
}

/** 锚点序列的落定结果。 */
type ChainResolution = { ok: true; targets: ResolvedTarget[] } | { ok: false; error: string };

/**
 * 把锚点序列落定成 N 个**绝对墙钟时刻**（`at` 目标）。
 *
 * 落点用 `at` 而不是 `after` 秒数是刻意的：`9:00+1d+1d` 必须三天都落在 9:00，
 * 而按 86400 秒累加在 `America/Los_Angeles`、`Europe/London` 这类有夏令时的时区
 * 会漂成 8:00/10:00。代价是 `at` 任务不支持面板的「暂停」（暂停只认 after），
 * 单条取消、行内编辑、到点自动清理照常可用。
 */
function resolveChain(
  chain: { anchor: AtTargetSpec; steps: readonly ChainStep[] },
  now: number,
  timeZone: string,
): ChainResolution {
  const landed = resolveTarget({ consumed: 0, target: chain.anchor }, now, timeZone);
  if (landed.status === 'error') return { ok: false, error: landed.error };
  if (landed.target.kind !== 'at') return { ok: false, error: tr().parseAnchorNotAbsolute };

  const targets: ResolvedTarget[] = [landed.target];
  let date = landed.target.at.date;
  let time = landed.target.at.time;
  let epoch = landed.target.epoch;

  for (const step of chain.steps) {
    if (step.kind === 'duration') {
      if (step.days > 0) {
        date = addLocalDays(date, step.days);
        const shifted = epochFromLocal(date, time, timeZone);
        if (shifted === undefined) {
          return {
            ok: false,
            error: tf('parseDstSkipped', {
              date,
              hhmm: time.slice(0, 5),
              timeZone,
            }),
          };
        }
        epoch = shifted;
      }
      if (step.seconds > 0) {
        // 瞬时累加：「一小时后」就是 3600 秒后，墙钟跟着走——跨夏令时时这正是预期
        epoch += step.seconds * 1000;
        date = localDateOf(epoch, timeZone);
        const f = localFieldsOf(epoch, timeZone);
        time = `${String(f.hour).padStart(2, '0')}:${String(f.minute).padStart(2, '0')}:00`;
      }
    } else {
      // 绝对时刻步：把上一次落点当 now 交给 resolveTarget，于是「该时刻今天已过就顺延到
      // 明天」这条既有规则自动作用在每一步上（23:00+01:00 → 次日 01:00）。
      const next = resolveTarget({ consumed: 0, target: step.target }, epoch, timeZone);
      if (next.status === 'error') return { ok: false, error: next.error };
      if (next.target.kind !== 'at') return { ok: false, error: tr().parseChainStepInvalid };
      date = next.target.at.date;
      time = next.target.at.time;
      epoch = next.target.epoch;
    }
    targets.push({ kind: 'at', at: { date, time, time_zone: timeZone }, epoch });
  }
  return { ok: true, targets };
}

/**
 * 落点上界的**唯一**校验点（`after` 与 `at` 都过这里）。
 *
 * ## 为什么必须集中在一处
 *
 * 产生 `after` 的路径有三条（单条 `resolveTarget`、`repeats` 展开、`sequence` 累加），
 * 产生 `at` 的路径有四五条（显式年、月日顺延、日偏移、时刻顺延、锚点序列）；
 * 逐条拦必然漏。这里是它们**全部汇合之后**、返回之前，一次覆盖。
 *
 * ## 不拦的后果是抛异常，不是给错误
 *
 * `+999999999999m` 折出来的 epoch 超出 `Date` 的合法区间（约 ±8.64e15 ms），
 * 下游 `toISOString()` 抛 `RangeError`，而那条链路上没有任何一处 try 住它。
 * 详见 `MAX_AFTER_SECONDS` 的注释。
 *
 * ## 为什么 `at` 也要拦（原先只拦了 `after`）
 *
 * `at` 侧从来**没有**上界：`9999-12-31 23:59` 能建成（≈291 万天后），而相对时长的
 * 口径是 100 年 —— 同一条产品规则（"最长能排多久"）在两半上取值不同，用户只会
 * 在切到写具体日期时才撞到它。现在两种落点用同一个上界、同一句回执。
 *
 * @param targets - 已落定的目标（1..MAX_OCCURRENCES 个）。
 * @param now - 解析基准时刻（`at` 用它折算剩余天数）。
 * @returns 超界时的回执文本；全部合法返回 undefined。
 */
function upperBoundViolation(targets: readonly ResolvedTarget[], now: number): string | undefined {
  for (const target of targets) {
    if (target.kind === 'after') {
      if (target.afterSeconds > MAX_AFTER_SECONDS) return tf('parseAfterTooLong', { maxDays: Math.floor(MAX_AFTER_SECONDS / 86400) });
      continue;
    }
    // `at`：按「目标时刻距 now 的毫秒差」折算成秒，与 `after` 同一个尺子。
    // 负值（已过去）不在此处判——那条由 resolveTarget 的分支各自报「已过去」。
    const remainingSeconds = (target.epoch - now) / 1000;
    if (remainingSeconds > MAX_AFTER_SECONDS) return tf('parseAfterTooLong', { maxDays: Math.floor(MAX_AFTER_SECONDS / 86400) });
  }
  return undefined;
}

/**
 * 解析 `/schedule` 与 `/later` 的完整输入：开头的时间表达式 + 剩余内容。
 *
 * 支持格式（示例）：
 *  - `+30m` `+1h30m` `+90s` `+1w`
 *  - `30分钟后` `半小时后` `两小时后` `1天以后`
 *  - `1532` `15:32` `15：32` `15时32分` `9点` `9点半`
 *  - `明天 15:32` `后天9点` `大后天 10:00`
 *  - `8月21日 15:32` `08-21 15:32`
 *  - `2026-08-21 15:32` `0821-1532` `20260821-1532`
 *  - 等间隔重复：`+1h*3` `+30m×2` `两小时后x3次` → t+1h、t+2h、t+3h
 *  - 链式序列：`+1h+1h+0.5h` → t+1h、t+2h、t+2.5h（梯度催办）
 *
 * 多次写法一律展开成 N 条 `after` 一次性任务（不是 1 条 `every`），理由见
 * {@link expandOccurrences}。上限 `MAX_OCCURRENCES`，多次写法的最小间隔
 * `MIN_OCCURRENCE_INTERVAL_SECONDS`。
 *
 * `limits` 可选：未传时回落到 `DEFAULT_MAX_PROMPT_CHARS=1000`，错误文案里
 * 的字符数与 settings 实际生效值一致。
 */
export function parseScheduleInput(
  raw: string,
  now: number,
  timeZone: string,
  limits: PromptLimits = { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS },
  options: ScheduleSyntaxOptions = { advancedSyntax: true },
): ParsedScheduleInput {
  /**
   * 传了 `options.locale` 就**进入语言作用域**，让函数体里所有 `tr()` / `tf()` 用对语言。
   *
   * 为什么需要这一步：本函数里几十处错误回执都走 `tr()`，而 `tr()` 读的是作用域栈，
   * 不是 `options.locale`。命令 handler 那侧有 `withLocale` 包着所以没问题，但
   * **从工具或测试直接调本函数**时栈是空的 ⇒ 回退中文，于是传了 `locale: 'de'`
   * 仍然吐中文提示。这里补上，作用域与 `options.locale` 就一致了。
   *
   * 用 `try/finally` 还原：本函数可重入（`parseScheduleSpec` 也会调解析逻辑），
   * 漏弹栈会让后续调用带着上一个语言的残留。
   */
  const exitLocale = options.locale === undefined ? undefined : enterCommandLocale(options.locale);
  try {
    // 时区守卫：本函数是**导出的纯函数**，对外契约是「返回 ok:false + 一句可读回执」。
    // 但 `Intl.DateTimeFormat` 对非法时区会抛 `RangeError`（"Invalid time zone specified"），
    // 而它是在 `localFieldsOf` 里被间接调用的 —— 于是任何一句带日期的写法都会把异常
    // 泄给调用方（命令 handler 那侧没有 try，会变成一次未捕获的失败）。
    // 放在入口守卫一次，而不是让 `epochFromLocal` 也 try 一遍：这一层不需要知道
    // "时区怎么用"，只需要保证"非法输入不出这个函数"。
    if (!isValidIanaZone(timeZone)) {
      return { ok: false, error: tf('parseTimeZoneInvalid', { timeZone }) };
    }
    return parseScheduleInputIn(raw, now, timeZone, limits, options);
  } finally {
    exitLocale?.();
  }
}

/** `parseScheduleInput` 的本体（语言作用域已由外层进入）。 */
function parseScheduleInputIn(
  raw: string,
  now: number,
  timeZone: string,
  limits: PromptLimits,
  options: ScheduleSyntaxOptions,
): ParsedScheduleInput {
  const s = normalizeInput(raw);
  if (s.length === 0) return { ok: false, error: tr().parseUsage };

  const words = wordsFor(options.locale);
  const matched = matchTimeExpr(s, words);
  if (matched === undefined) {
    return {
      ok: false,
      error:
        tr().parseUnrecognized,
    };
  }

  // 残片守卫：时间写法「没被吞干净」的形态（`15:32*3`、`+1h+1h*2`、`+1h*3号楼`）。
  // 旧版正则的负向断言放过了 `*` 与 `+`，于是这类输入被静默解析成「单条 +1h，
  // 内容里带着 *3」——用户以为设了 3 次，实际只收到一条乱码提醒。宁可报错。
  const rest = s.slice(matched.consumed);
  if (DANGLING_TIME_RE.test(rest)) {
    return {
      ok: false,
      error:
        tr().parseDanglingSuffix,
    };
  }

  // Beta 开关：多次写法可关。**关闭 ≠ 回到旧行为**——旧行为是静默建成一条乱码任务，
  // 那是 bug，不在可回退的功能面里；这里只把它从"展开成 N 条"降级为"明确拒绝"。
  if (options.advancedSyntax === false && isMultiForm(matched.target)) {
    return { ok: false, error: tr().parseAdvancedDisabled };
  }

  const occurrences = expandOccurrences(matched.target);
  if (occurrences !== undefined && !occurrences.ok) return { ok: false, error: occurrences.error };

  let targets: readonly ResolvedTarget[];
  if (matched.target.kind === 'chain') {
    const { steps } = matched.target;
    if (steps.length + 1 > MAX_OCCURRENCES) {
      return { ok: false, error: tf('parseChainTooMany', { count: steps.length + 1, max: MAX_OCCURRENCES }) };
    }
    const chain = resolveChain(matched.target, now, timeZone);
    if (!chain.ok) return { ok: false, error: chain.error };
    // 相邻落点的最小间隔：`9:00+1s` 这类瞬时步会绕过时长段的地板，在这里兜住
    for (let index = 1; index < chain.targets.length; index += 1) {
      const prev = chain.targets[index - 1] as ResolvedTarget;
      const cur = chain.targets[index] as ResolvedTarget;
      const gapSeconds = (epochOfTarget(cur, now) - epochOfTarget(prev, now)) / 1000;
      if (gapSeconds < MIN_OCCURRENCE_INTERVAL_SECONDS) {
        return {
          ok: false,
          error: tf('parseGapTooTight', {
            gapSeconds: Math.round(gapSeconds),
            minSeconds: MIN_OCCURRENCE_INTERVAL_SECONDS,
          }),
        };
      }
    }
    targets = chain.targets;
  } else if (occurrences !== undefined) {
    const expanded: ResolvedTarget[] = [];
    let cumulative = 0;
    for (const seconds of occurrences.segments) {
      cumulative += seconds;
      expanded.push({ kind: 'after', afterSeconds: cumulative });
    }
    targets = expanded;
  } else {
    const resolved = resolveTarget(matched, now, timeZone);
    if (resolved.status === 'error') return { ok: false, error: resolved.error };
    targets = [resolved.target];
  }

  /**
   * 时长上界的**唯一**校验点。
   *
   * 为什么放在这里而不是各条构造 `after` 的分支里：产生 `after` 的路径有三条
   * （单条 `resolveTarget`、`repeats` 展开、`sequence` 累加），逐条拦容易漏；
   * 而这里是它们**全部汇合之后**、返回之前，一次覆盖。
   *
   * 不拦的后果是抛异常而不是给错误：`+999999999999m` 折出来的 epoch 超出 `Date` 的
   * 合法区间（约 ±8.64e15 ms），下游 `toISOString()` 抛 `RangeError`，而那条链路上
   * 没有任何一处 try 住它。详见 `MAX_AFTER_SECONDS` 的注释。
   */
  const outOfRange = upperBoundViolation(targets, now);
  if (outOfRange !== undefined) return { ok: false, error: outOfRange };

  const content = rest.trim();
  // ⚠️ 这条与 `user-tools.ts` 的 `errToolPromptEmpty` 是**同一句话的两处实现**：
  // 前者给 `/schedule`、`/later` 的解析器，后者给工具。故意不合并成一次调用，
  // 因为两条路径的语言作用域是各自进入的（见文件头 localeStack 注释）。
  if (content.length === 0) return { ok: false, error: tf('parseContentEmpty') };
  if (content.length > limits.maxChars) {
    return { ok: false, error: tf('parseContentTooLong', { chars: limits.maxChars }) };
  }

  return { ok: true, target: targets[0] as ResolvedTarget, targets, content };
}

/**
 * 兼容旧签名：解析纯时间描述（不含内容），**只支持单条**。
 *
 * 多次/序列写法会被明确拒绝：本函数的消费方（GUI 单次通道）一次只能落一条记录，
 * 静默取第一条等于把用户的「3 次」吃掉。
 */
export function parseScheduleSpec(spec: string, now: number, timeZone: string): ParsedScheduleSpec {
  // 同 {@link parseScheduleInput} 的时区守卫：这个导出面同样是纯函数契约。
  if (!isValidIanaZone(timeZone)) {
    return { ok: false, error: tf('parseTimeZoneInvalid', { timeZone }) };
  }
  const s = normalizeInput(spec);
  // ⚠️ 词表必须与回执走同一个语言作用域。
  //
  // 旧实现这里是 `matchTimeExpr(s)`，词表回退 zh，而错误回执 `tr()` 读作用域栈 ——
  // 于是 de 作用域下 `morgen 9 Uhr` 被 zh 词表拒掉，再回一句**德语**的
  // `parseUnrecognizedSpec`。那句德语提示里列的示例（`in 30 Minuten`、`morgen 9 Uhr`）
  // 恰恰是解析器自己在那个作用域下不认的：提示承诺了做不到的写法。
  // `parseScheduleInput` 一直是正确的（它显式 `wordsFor(options.locale)`），
  // 只有这个兼容入口漏了这一步。
  const matched = matchTimeExpr(s, wordsFor(currentCommandLocale()));
  if (matched === undefined) {
    return { ok: false, error: tr().parseUnrecognizedSpec };
  }
  const occurrences = expandOccurrences(matched.target);
  if (occurrences !== undefined && !occurrences.ok) return { ok: false, error: occurrences.error };
  if (matched.target.kind === 'chain') {
    return {
      ok: false,
      error: tr().parseSpecChainOnly,
    };
  }
  if (occurrences !== undefined && occurrences.segments.length > 1) {
    return {
      ok: false,
      error: tr().parseSpecMultiOnly,
    };
  }
  const resolved = resolveTarget(matched, now, timeZone);
  if (resolved.status === 'error') return { ok: false, error: resolved.error };
  // 上界与 `parseScheduleInput` 共用同一个校验点：这个导出面也是对外契约，
  // 不拦的话 `parseScheduleSpec('+999999999999m')` 会回 `{ok:true}` 而下游
  // `toISOString()` 抛 RangeError（实测过）。
  const outOfRange = upperBoundViolation([resolved.target], now);
  if (outOfRange !== undefined) return { ok: false, error: outOfRange };
  if (s.slice(matched.consumed).trim().length > 0) {
    return { ok: false, error: tr().parseUnrecognizedSpec };
  }
  if (resolved.target.kind === 'after') {
    return { ok: true, kind: 'after', afterSeconds: resolved.target.afterSeconds };
  }
  return { ok: true, kind: 'at', at: resolved.target.at, epoch: resolved.target.epoch };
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
   * 包一层 handler：进入语言作用域执行，`finally` 退出。
   *
   * 为什么在**入口**进入而不是让每个 handler 自己进：解析器（`parseScheduleInput`
   * 及其下游 `expandOccurrences` / `resolveTarget` / `resolveChain`）也是文案来源，
   * 它们都在 handler 内部被调用。入口进一次，整条调用链自动覆盖；逐个函数进入
   * 则会漏掉「某条解析失败路径」，那类漏法在测试里看不出来（默认回退 zh 永远是通顺中文）。
   */
  const withLocale = (
    handler: (invocation: CommandInvocation) => Promise<CommandResult>,
  ) => async (invocation: CommandInvocation): Promise<CommandResult> => {
    const exit = enterCommandLocale(getLocale?.());
    try {
      return await handler(invocation);
    } finally {
      exit();
    }
  };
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
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> => {
      const parsed = coercePayload(invocation.rawInput);
      if (!parsed.ok) return renderError(parsed.text);
      const { maxSchedules, limits } = resolveSettings();
      const result = await userScheduleCreate(parsed.value, invocation.agent, ctx, maxSchedules, undefined, limits);
      if (!result.ok) {
        return { kind: 'error', text: `${result.code}: ${result.message}` };
      }
      const armed = armScheduler(invocation.agent);
      return {
        kind: 'success',
        text: JSON.stringify(armed ? { ...result } : { ...result, warning: t.warnSchedulerNotArmed }),
      };
    }),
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
      if (!result.ok) {
        return { kind: 'error', text: `${result.code}: ${result.message}` };
      }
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
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> => {
      const parsed = coercePayload(invocation.rawInput);
      if (!parsed.ok) return renderError(parsed.text);
      const id = (parsed.value as Record<string, unknown>)['id'];
      const result = await userScheduleDelete(id, invocation.agent, ctx);
      if (!result.ok) {
        return { kind: 'error', text: `${result.code}: ${result.message}` };
      }
      if (result.deleted) {
        try {
          onUserChange?.(invocation.agent);
        } catch {
          /* 通知失败不影响命令成功结果 */
        }
      }
      return { kind: 'success', text: JSON.stringify({ id: result.id, deleted: result.deleted }) };
    }),
  };

  const edit: CommandDefinition = {
    name: `${PREFIX}-edit`,
    description: t.cmdEditDesc,
    input: {
      hint: t.cmdEditHint,
    },
    recordInput: false,
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> => {
      const parsed = coercePayload(invocation.rawInput);
      if (!parsed.ok) return renderError(parsed.text);
      const value = parsed.value as Record<string, unknown>;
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
        if (typeof id === 'string' && id.length > 0 && id.trim() === id) {
          return renderError(tr().replyEditMissingPrompt);
        }
      }
      const { limits } = resolveSettings();
      const result = await userScheduleEditPrompt(value['id'], value['prompt'], invocation.agent, ctx, limits);
      if (!result.ok) {
        return { kind: 'error', text: `${result.code}: ${result.message}` };
      }
      try {
        onUserChange?.(invocation.agent);
      } catch {
        /* 通知失败不影响命令成功结果 */
      }
      return { kind: 'success', text: JSON.stringify(result) };
    }),
  };

  /** 暂停 after 提醒：sidecar 留档 + 日志 delete（GUI ⏸）。 */
  const pause: CommandDefinition = {
    name: `${PREFIX}-pause`,
    description: t.cmdPauseDesc,
    input: {
      hint: t.cmdIdHint,
    },
    recordInput: false,
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> => {
      const parsed = coercePayload(invocation.rawInput);
      if (!parsed.ok) return renderError(parsed.text);
      const id = (parsed.value as Record<string, unknown>)['id'];
      const result = await userSchedulePause(id, invocation.agent, ctx);
      if (!result.ok) {
        return { kind: 'error', text: `${result.code}: ${result.message}` };
      }
      try {
        onUserChange?.(invocation.agent);
      } catch {
        /* 通知失败不影响命令成功结果 */
      }
      return { kind: 'success', text: JSON.stringify(result) };
    }),
  };

  /** 恢复暂停项：after_seconds=remaining 重建；uid 不变、日志 id 会变。 */
  const resume: CommandDefinition = {
    name: `${PREFIX}-resume`,
    description: t.cmdResumeDesc,
    input: {
      hint: t.cmdResumeHint,
    },
    recordInput: false,
    handler: withLocale(async (invocation: CommandInvocation): Promise<CommandResult> => {
      const parsed = coercePayload(invocation.rawInput);
      if (!parsed.ok) return renderError(parsed.text);
      const uid = (parsed.value as Record<string, unknown>)['uid']
        ?? (parsed.value as Record<string, unknown>)['id'];
      const { maxSchedules } = resolveSettings();
      const result = await userScheduleResume(uid, invocation.agent, ctx, maxSchedules);
      if (!result.ok) {
        return { kind: 'error', text: `${result.code}: ${result.message}` };
      }
      try {
        onUserChange?.(invocation.agent);
      } catch {
        /* 通知失败不影响命令成功结果 */
      }
      return { kind: 'success', text: JSON.stringify(result) };
    }),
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
      const parsed = coercePayload(invocation.rawInput);
      if (!parsed.ok) return renderError(parsed.text);
      const id = (parsed.value as Record<string, unknown>)['id'];
      if (typeof id !== 'string' || id.length === 0) {
        return { kind: 'error', text: tr().replySteerIdRequired };
      }
      try {
        const result = await onUserSteer(invocation.agent, id);
        if (!result.ok) {
          return { kind: 'error', text: `${result.code}: ${result.message}` };
        }
        return { kind: 'success', text: JSON.stringify(result) };
      } catch (error) {
        return {
          kind: 'error',
          text: `steer_failed: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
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
          failure = `${result.code}: ${result.message}`;
          break;
        }
        epochs.push(target.kind === 'after' ? now + target.afterSeconds * 1000 : target.epoch);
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
