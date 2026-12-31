/**
 * 到点提醒的唤醒行（issue #19 问题二）。
 *
 * DSH 在 0.2.2 起把「唤醒一轮的 context 消息」渲染成 `conversation.chat.node` 的
 * `turn-trigger` 节点；官方 `TurnTriggerNodeView` 只看 `source.kind`，把
 * `kind:'schedule'` 一律标成「自动化任务」并默认折叠，`source.summary`（`HH:mm · 内容`）
 * 在标题里看不到。dsh-later 的 `/schedule` 提醒到点也会开 Turn，于是落到同一行
 * （README 承诺的「定时提醒 · HH:MM · 内容」从未出现）。
 *
 * 这里包住官方 `turn-trigger` 条目：source 带 `laterReminder` 标记（由
 * `scheduleMessageSource(..., { reminder: true })` 写入）的本插件提醒渲染成一行
 * 可读文字；其它唤醒来源（官方 schedule、goal、webhook、subagent…）仍走官方组件。
 *
 * 排布按 issue #20 与官方 `.root` / `.header` / `.title` / `.time` 对齐：图标与正文
 * 在左，时刻靠右并降字号（`--dsw-font-xxs-12`）。颜色档位、hover 与行高全交给 CSS
 * （见 `styles.ts` 的 `.ss-later-reminder*`），本文件只负责把摘要切成两半。
 *
 * 全文出口：`summary` 被 `boundContextSummary` 截到 120 字符，长提醒（上限 1000）
 * 的原文由 `laterReminder.prompt` 带到客户端，挂成行的 `title`。官方卡片的展开体
 * 里是模型侧的 framing 文本（`[SCHEDULE REMINDER]` / `schedule_id_json: …`），
 * 拿它当 tooltip 只会更吵，所以用原文而不是 content。
 *
 * 为什么包而不是注册 -10：官方 `turn-trigger` 条目会继续演进（新来源、折叠态、
 * 复制等），影子条目要么复制整套逻辑、要么让其它来源退化；包一层只拦我们认识的
 * source，其余原样交给官方。
 * @module dsh-later/client/components/ReminderRowView
 */
import { createElement, useId, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { IconChevronDown, IconClock } from '../primitives-compat.js';
import { readLaterReminderMarker } from '../../later-message-source.js';
import { reminderRowLabel, splitReminderSummary } from '../reminder-row-text.js';
import { useSchedT, type LocaleFaceLike, type SchedTranslate } from '../useSchedT.js';

/** 官方 `turn-trigger` 条目收到的 props 里我们读的部分。 */
interface TriggerProps {
  readonly node?: {
    readonly data?: {
      readonly source?: unknown;
      readonly time?: unknown;
    };
  };
}

/** `node.data.time`（毫秒）转 `<time dateTime>` 用的 ISO 串；不可用则 undefined。 */
function isoInstant(time: unknown): string | undefined {
  if (typeof time !== 'number' || !Number.isFinite(time)) return undefined;
  const date = new Date(time);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/**
 * 本插件的提醒行本体，结构与官方 `TurnTriggerNodeView` 同构：
 *
 * ```
 * <section .root>                     ← 卡片壳（边框 / 圆角 / 背景 / hover）
 *   <button .header aria-expanded>       ← 单行：图标 + 标题 + 右侧时刻 + 箭头
 *   {open && <div .body>…全文…</div>}    ← 展开体，max-height 240px 可滚
 * </section>
 * ```
 *
 * 为什么必须是这个结构（2026-12-31 实测）：早先写成 `<div>` + `align-items: center`
 * + 无限换行的正文，长提醒会在行内**铺满多行**，把时钟图标挤到第二行开头、行高撑到
 * 83px —— 官方永远不会出现这种形态，因为它的标题恒为单行，全文只进折叠体。
 */
function ReminderRow({ source, instant, tr }: {
  readonly source: Record<string, unknown>;
  /** `node.data.time`（毫秒），未校验 —— `isoInstant` 负责收敛。 */
  readonly instant?: unknown;
  readonly tr: SchedTranslate;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const summary = typeof source['summary'] === 'string' ? (source['summary'] as string).trim() : '';
  const marker = readLaterReminderMarker(source);
  const { time, body } = splitReminderSummary(summary);
  const label = reminderRowLabel(tr('reminderRowTitle'), body);
  /**
   * 展开体里的全文：优先用标记带来的原文（`summary` 被截到 120 字符，长提醒只剩省略号），
   * 没有原文时退回摘要里那一段正文。
   */
  const fullText = marker?.prompt ?? body;
  return (
    <section className="ss-later-reminder" data-ss-later-reminder="">
      <button
        type="button"
        className="ss-later-reminder-header"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="ss-later-reminder-icon" aria-hidden="true">
          <IconClock size={14} />
        </span>
        <span className="ss-later-reminder-text">{label}</span>
        {time === undefined ? undefined : (
          <time className="ss-later-reminder-time" dateTime={isoInstant(instant)}>
            {time}
          </time>
        )}
        <IconChevronDown
          size={12}
          className={open ? 'ss-later-reminder-chevron ss-later-reminder-chevronOpen' : 'ss-later-reminder-chevron'}
        />
      </button>
      {open && fullText.trim() !== '' ? (
        <div id={bodyId} className="ss-later-reminder-body">
          <div className="ss-later-reminder-content">{fullText}</div>
        </div>
      ) : null}
    </section>
  );
}

/**
 * 把官方 `turn-trigger` 渲染器包成「本插件提醒用行、其余原样」的版本。
 * @param original - 官方条目的 `component`（函数或 `memo(fn)` 等 React 组件值）。
 * @param locale - 宿主 locale 服务（缺失时回退中文）。
 * @returns 包装组件；`original` 不是合法组件值时返回 undefined。
 */
export function createReminderTriggerRow(
  original: unknown,
  locale?: LocaleFaceLike,
): ComponentType<Record<string, unknown>> | undefined {
  if (original === null || (typeof original !== 'function' && typeof original !== 'object')) {
    return undefined;
  }
  const Official = original as ComponentType<Record<string, unknown>>;

  /** 只拦带 `laterReminder` 标记的唤醒消息，其余交回官方组件。 */
  function LaterReminderTriggerRow(props: Record<string, unknown>): ReactNode {
    const { tr } = useSchedT(locale);
    const data = (props as TriggerProps).node?.data;
    const source = data?.source;
    if (readLaterReminderMarker(source) !== undefined) {
      return (
        <ReminderRow
          source={source as Record<string, unknown>}
          instant={data?.time}
          tr={tr}
        />
      );
    }
    return createElement(Official, props);
  }

  return LaterReminderTriggerRow as ComponentType<Record<string, unknown>>;
}
