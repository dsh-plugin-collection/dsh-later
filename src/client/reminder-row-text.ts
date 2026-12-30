/**
 * 到点提醒行的文本切分（issue #20：与官方 `TurnTriggerNodeView` 对齐排布）。
 *
 * `source.summary` 由 `noticeSummary()` 产出，形状是 `HH:mm · 内容`，批次时是
 * `HH:mm · A；HH:mm · B；等共 N 条`。官方把时刻放在行**右侧**、用
 * `--dsw-font-xxs-12`，正文占满左侧（`.title` + `.time`）；dsh-later 的提醒行
 * 一度把时刻混在正文里、跟正文字号走，扫读时找时间更慢。
 *
 * 要在客户端复现官方那种排布，就得把时刻从摘要里切出来。切分规则刻意保守：
 * 只认**开头**的 `\d{1,2}:\d{2}`，认不出来就整段当正文、右侧不出时刻元素 ——
 * 宁可少画一个时刻，也不要把正文的头几个字吃掉。
 *
 * host 与 client 共用本模块，**不得**引入 Node 内置模块。
 * @module dsh-later/client/reminder-row-text
 */

/** 摘要开头的时刻前缀：`23:29 · ` / `23:29·` / `23:29 `（间隔号可缺省）。 */
const TIME_PREFIX = /^(\d{1,2}:\d{2})\s*(?:·\s*)?/;

/** 提醒行左段的切分结果。 */
export interface ReminderRowSplit {
  /** 右侧时刻（`HH:mm`）；摘要没有时刻前缀时为 undefined。 */
  readonly time?: string;
  /** 左侧正文（不含标题与时刻），可能为空串。 */
  readonly body: string;
}

/**
 * 把 `source.summary` 切成「右侧时刻 + 左侧正文」。
 * @param summary - 消息 source 上的摘要（不可信输入，可能是任意值）。
 * @returns 时刻与正文；空摘要得到 `{ body: '' }`。
 */
export function splitReminderSummary(summary: unknown): ReminderRowSplit {
  const raw = typeof summary === 'string' ? summary.trim() : '';
  if (raw === '') return { body: '' };
  const match = TIME_PREFIX.exec(raw);
  if (match === null) return { body: raw };
  const time = match[1];
  const body = raw.slice(match[0].length).trim();
  return time === undefined ? { body } : { time, body };
}

/**
 * 左侧标签：`定时提醒 · 内容`；正文为空时只留标题（不挂孤零零的间隔号）。
 * @param title - 已本地化的行标题（`reminderRowTitle`）。
 * @param body - {@link splitReminderSummary} 切出的正文。
 * @returns 渲染用的单串文本。
 */
export function reminderRowLabel(title: string, body: string): string {
  const trimmed = body.trim();
  return trimmed === '' ? title : `${title} · ${trimmed}`;
}