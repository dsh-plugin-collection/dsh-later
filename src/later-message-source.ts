/**
 * `/later` 代发消息的**来源标记**（host 写，client 读）。
 *
 * 为什么需要：`/later` 到点后以用户身份送出，投递时 `source` 只有 `{kind:'user'}`，
 * 与手动发送的消息在日志、投影、客户端节点里完全一致。任何「这条是定时发的」的
 * 呈现（气泡标记、统计、审计）都无从判断。
 *
 * 形状（issue #112）：
 *
 * ```ts
 * { kind: 'user', later: { v: 1, delivery: 'one-shot', count: 1 } }
 * ```
 *
 * 不改 `kind`：客户端的 input-message 生命周期按 `source.kind === 'user'` 分流，
 * 改 kind 会把消息渲染成 context 行。附加字段由 `createMessage` 的
 * `structuredClone` 原样保留（没有 schema 校验），客户端节点也带得过去。
 *
 * 容错口径：读侧只认「有 `later` 对象且 `v` 是 >= 1 的数字」。未来 `v > 1` 的写侧
 * 仍会被识别为定时消息，未知字段忽略；坏值一律当没有标记，绝不因此把消息画坏。
 * @module dsh-later/later-message-source
 */

/** 标记版本。语义变化时才进位（加字段不加）。
 *
 * 注意：`src/client` 与 host 共用本模块，**不能**引入任何 Node 内置模块。
 */
export const LATER_SOURCE_VERSION = 1;

/** `source.later` 的字段名（写读两处只此一处字面量）。 */
const LATER_FIELD = 'later';

/** 投递形态：一次性 / 固定间隔。 */
export type LaterDeliveryKind = 'one-shot' | 'every';

/** `source.later` 的 v1 形状。 */
export interface LaterUserMessageMarker {
  readonly v: number;
  readonly delivery: LaterDeliveryKind;
  readonly count: number;
}

/** 代发消息的完整 source（可直接交给 `createUserMessage`）。 */
export interface LaterUserSource {
  readonly kind: 'user';
  readonly later: LaterUserMessageMarker;
}

/** 把批大小归一为 >= 1 的整数；坏值按 1 条算。 */
function normalizeCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}

/**
 * 构造代发消息的 source。
 * @param input - 投递形态与本批条数。
 * @returns `{ kind: 'user', later: { v, delivery, count } }`。
 */
export function laterUserSource(input: {
  readonly delivery: LaterDeliveryKind;
  readonly count: number;
}): LaterUserSource {
  return {
    kind: 'user',
    later: {
      v: LATER_SOURCE_VERSION,
      delivery: input.delivery === 'every' ? 'every' : 'one-shot',
      count: normalizeCount(input.count),
    },
  };
}

/**
 * 从任意 source 读标记。
 * @param source - 日志里的 `UserMessage.source`（不可信输入）。
 * @returns 标记；不是定时消息或数据坏掉时为 undefined。
 */
export function readLaterMarker(source: unknown): LaterUserMessageMarker | undefined {
  if (source === null || typeof source !== 'object') return undefined;
  const raw = (source as Record<string, unknown>)[LATER_FIELD];
  if (raw === null || typeof raw !== 'object') return undefined;
  const record = raw as Record<string, unknown>;
  const version = record['v'];
  if (typeof version !== 'number' || !Number.isFinite(version) || version < 1) return undefined;
  return {
    v: version,
    delivery: record['delivery'] === 'every' ? 'every' : 'one-shot',
    count: normalizeCount(record['count']),
  };
}

/**
 * 到点提醒（context 注入）的 source 标记（issue #19 问题二）。
 *
 * 提醒消息的 `source.kind` 在 0.1.7-rc.1 之后必须是 `'schedule'`
 * （`kind:'plugin'` 被宿主 v4 准入拒绝），而官方 `dsh-schedule` 的提醒用的是
 * 光秃秃的 `{ kind: 'schedule' }`。仅凭 kind 分不清「官方提醒」与「dsh-later
 * 的提醒」；客户端要给自己的提醒换一行可读标题，就需要一个稳定的写读标记。
 *
 * 形状（只加一个附加字段，不动 kind / form / summary）：
 *
 * ```ts
 * { kind: 'schedule', form: 'notice', summary: '05:50 · 你好', laterReminder: { v: 1, prompt: '你好' } }
 * ```
 *
 * 与 `source.later` 分开一个字段：后者语义是「/later 代发」（`kind:'user'`），
 * 混用会让 `readLaterMarker` 把提醒当成代发消息。读侧口径同 `readLaterMarker`：
 * 只要 `v` 是 >= 1 的数字就认，坏值一律当没有标记。
 * @module dsh-later/later-message-source
 */

/** 提醒 source 的标记字段名（写读两处只此一处字面量）。 */
const LATER_REMINDER_FIELD = 'laterReminder';

/** 提醒标记版本。语义变化时才进位（加字段不加）。 */
export const LATER_REMINDER_VERSION = 1;

/** `source.laterReminder` 的 v1 形状。 */
export interface LaterReminderMarker {
  readonly v: number;
  /**
   * 提醒正文原文（可选）。
   *
   * `summary` 是给模型看的摘要，`boundContextSummary` 把它截到 120 字符
   * （`dsh-llm` 的 `CONTEXT_SUMMARY_MAX_CHARS`），而提醒正文上限是 1000 字符
   * （`allowLongPrompts` 更高）。客户端要在行上给出全文出口（tooltip），
   * 就得有一个不被摘要截断的字段。
   */
  readonly prompt?: string;
}

/**
 * 给提醒 source 挂上 dsh-later 标记；只增字段，不改调用方给的 base。
 * @param base - 已有的 `{form:'notice', summary}`（以及调用方随后叠的 `kind` 等）。
 * @param options - `prompt` 为提醒正文原文；空白或省略时不写字段（省体积）。
 * @returns 带 `laterReminder` 字段的新对象。
 */
export function withLaterReminderMarker<T extends Record<string, unknown>>(
  base: T,
  options?: { readonly prompt?: string },
): T & { readonly laterReminder: LaterReminderMarker } {
  const prompt = typeof options?.prompt === 'string' ? options.prompt.trim() : '';
  const marker: LaterReminderMarker =
    prompt === '' ? { v: LATER_REMINDER_VERSION } : { v: LATER_REMINDER_VERSION, prompt };
  return { ...base, [LATER_REMINDER_FIELD]: marker };
}

/**
 * 读侧：这条消息是不是 dsh-later 发出的到点提醒。
 * @param source - 日志里的 `UserMessage.source`（不可信输入）。
 * @returns 标记；不是本插件的提醒或数据坏掉时为 undefined。
 */
export function readLaterReminderMarker(source: unknown): LaterReminderMarker | undefined {
  if (source === null || typeof source !== 'object') return undefined;
  const raw = (source as Record<string, unknown>)[LATER_REMINDER_FIELD];
  if (raw === null || typeof raw !== 'object') return undefined;
  const record = raw as Record<string, unknown>;
  const version = record['v'];
  if (typeof version !== 'number' || !Number.isFinite(version) || version < 1) return undefined;
  const prompt = record['prompt'];
  return typeof prompt === 'string' && prompt !== '' ? { v: version, prompt } : { v: version };
}
