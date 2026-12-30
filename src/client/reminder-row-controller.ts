/**
 * 到点提醒行的挂载（issue #19 问题二）。
 *
 * 包住官方 `conversation.chat.node` 的 `turn-trigger` 与 `context` 两个 priority-0
 * 条目：只有 source 带 `laterReminder` 标记（本插件
 * `scheduleMessageSource(..., { reminder: true })` 写入）的提醒消息换成
 * 「定时提醒 · 内容」行（时刻按官方排布靠右，见 `reminder-row-text.ts`），
 * 其它来源仍交回官方 `TurnTriggerNodeView` /
 * `ContextMessageNodeView`（`entry-overlay` 负责订阅晚到的官方条目与卸载还原）。
 *
 * 为什么两个 key 都包：提醒到点走 `followup` 被 next-turn 唤醒时是 `turn-trigger`
 * （用户看到的折叠「自动化任务」就是它）；若以 `steer` 插进正在进行的回合，
 * 同一 source 会落成 `context` 行（官方「上下文注入」）。两边都只认标记，
 * 才能保证「定时提醒 · …」在两条投递路径上一致。
 *
 * 这个能力与 `bubbleMarker` 设置无关：即使气泡标记关闭、甚至不显示按钮，提醒
 * 到点时那一行也应该可读。宿主没有 `turn-trigger`（老代次）时包不到任何条目，
 * 自然退化为官方原有表现，不报错。
 * @module dsh-later/client/reminder-row-controller
 */
import type { ClientSlotRegistry } from './runtime-augment.js';
import { installEntryOverlay } from './entry-overlay.js';
import { createReminderTriggerRow } from './components/ReminderRowView.js';
import type { LocaleFaceLike } from './useSchedT.js';

/** 节点槽（keyed）。 */
const NODE_SLOT = 'conversation.chat.node';
/** 提醒可能落到的两个节点 key（`turn-trigger` 0.2.x 起；更早的宿主包不到就算了）。 */
const TRIGGER_KEYS = ['turn-trigger', 'context'] as const;
/** 官方条目的默认 priority。 */
const OFFICIAL_PRIORITY = 0;
/** 触发宿主重读 `entry.component` 的临时注册 key。 */
const REFRESH_KEY = 'dsh-later:reminder-refresh';

/** 挂载所需的宿主面。 */
export interface ReminderRowHost {
  readonly slots: ClientSlotRegistry;
  readonly locale?: LocaleFaceLike;
}

/**
 * 挂载提醒唤醒行的包装。
 * @param host - 插槽服务与可选 locale。
 * @returns 卸载函数：退订并还原官方条目。
 */
export function mountReminderRow(host: ReminderRowHost): () => void {
  const overlay = installEntryOverlay({
    slots: host.slots,
    slot: NODE_SLOT,
    keys: TRIGGER_KEYS,
    priority: OFFICIAL_PRIORITY,
    refreshKey: REFRESH_KEY,
    createReplacement: (original) => createReminderTriggerRow(original, host.locale),
  });
  overlay.sync();
  return () => {
    overlay.dispose();
  };
}
