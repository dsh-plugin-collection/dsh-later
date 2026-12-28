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
 * 为什么包而不是注册 -10：官方 `turn-trigger` 条目会继续演进（新来源、折叠态、
 * 复制等），影子条目要么复制整套逻辑、要么让其它来源退化；包一层只拦我们认识的
 * source，其余原样交给官方。
 * @module dsh-later/client/components/ReminderRowView
 */
import { createElement } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { IconClock } from '../primitives-compat.js';
import { readLaterReminderMarker } from '../../later-message-source.js';
import { useSchedT, type LocaleFaceLike, type SchedTranslate } from '../useSchedT.js';

/** 官方 `turn-trigger` 条目收到的 props 里我们读的部分。 */
interface TriggerProps {
  readonly node?: {
    readonly data?: {
      readonly source?: unknown;
    };
  };
}

/** 一行可读文字的文案：`定时提醒 · HH:MM · 内容`（summary 自带 `HH:mm · 内容`）。 */
function reminderRowText(source: Record<string, unknown>, tr: SchedTranslate): string {
  const title = tr('reminderRowTitle');
  const raw = source['summary'];
  const summary = typeof raw === 'string' ? raw.trim() : '';
  return summary === '' ? title : `${title} · ${summary}`;
}

/** 本插件的提醒行本体。 */
function ReminderRow({ source, tr }: {
  readonly source: Record<string, unknown>;
  readonly tr: SchedTranslate;
}): ReactNode {
  return (
    <div className="ss-later-reminder" data-ss-later-reminder="">
      <span className="ss-later-reminder-icon" aria-hidden="true">
        <IconClock size={14} />
      </span>
      <span className="ss-later-reminder-text">{reminderRowText(source, tr)}</span>
    </div>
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
    const source = (props as TriggerProps).node?.data?.source;
    if (readLaterReminderMarker(source) !== undefined) {
      return <ReminderRow source={source as Record<string, unknown>} tr={tr} />;
    }
    return createElement(Official, props);
  }

  return LaterReminderTriggerRow as ComponentType<Record<string, unknown>>;
}
