/**
 * 到点提醒的 source 标记（issue #19 问题二）的写读契约。
 *
 * dsh-later 的提醒消息与官方 `dsh-schedule` 的提醒在 source 上只差 `form:'notice'`
 * + `summary`，客户端要单独给本插件的提醒换一行可读标题（「定时提醒 · HH:MM · 内容」），
 * 需要一个不会被官方提醒撞上的稳定标记。这里钉住：
 *  - `scheduleMessageSource(..., { reminder: true })` 挂 `laterReminder: { v: 1 }`，
 *    不传选项的改动通知**不带**这个标记；
 *  - `readLaterReminderMarker` 容错（坏值一律当没有）；
 *  - 与 `/later` 代发消息的 `source.later` 互不混淆。
 * @module tests/reminder-source-marker
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LATER_REMINDER_VERSION,
  readLaterMarker,
  readLaterReminderMarker,
  withLaterReminderMarker,
} from '../lib/later-message-source.js';
import {
  messageSourceDecision,
  resetMessageSourceDecision,
  scheduleMessageSource,
} from '../lib/schedule-compat.js';

/** 钉住内核版本判定，取回 scheduleMessageSource 交出的 source。 */
function sourceFor(version: string, reminder: boolean, prompt?: string): Record<string, unknown> {
  resetMessageSourceDecision();
  try {
    messageSourceDecision({ readKernel: () => ({ version, specifier: '@deepseek-ai/dsh' }) });
    return reminder
      ? scheduleMessageSource('05:50 · 你好', prompt === undefined ? { reminder: true } : { reminder: true, prompt })
      : scheduleMessageSource('05:50 · 你好');
  } finally {
    resetMessageSourceDecision();
  }
}

test('reminder:true 挂 laterReminder 标记；默认（改动通知）不挂', () => {
  const reminder = sourceFor('0.4.0-alpha.1', true);
  assert.equal(reminder.kind, 'schedule');
  assert.equal(reminder.form, 'notice');
  assert.equal(reminder.summary, '05:50 · 你好');
  assert.deepEqual(reminder.laterReminder, { v: LATER_REMINDER_VERSION });
  assert.equal('later' in reminder, false, '不能把提醒标记混进 /later 代发用的 source.later');

  const notice = sourceFor('0.4.0-alpha.1', false);
  assert.equal('laterReminder' in notice, false, '改动通知不是投递，不带提醒标记');
  assert.equal('later' in notice, false);
});

test('旧代次 kind:plugin 分支同样挂标记，kind/plugin 形状不变', () => {
  const legacy = sourceFor('0.1.5-rc.3', true);
  assert.equal(legacy.kind, 'plugin');
  assert.equal(typeof legacy.plugin, 'string');
  assert.deepEqual(legacy.laterReminder, { v: LATER_REMINDER_VERSION });
});

test('readLaterReminderMarker：只认 >=1 的数字 v；坏值按没有标记', () => {
  assert.deepEqual(readLaterReminderMarker(withLaterReminderMarker({ form: 'notice' })), { v: 1 });
  for (const bad of [null, undefined, {}, { laterReminder: null }, { laterReminder: {} }, { laterReminder: { v: 0 } }, { laterReminder: { v: '1' } }, { laterReminder: { v: Number.NaN } }, 42, 'x']) {
    assert.equal(readLaterReminderMarker(bad), undefined, `坏输入应读成没有标记：${JSON.stringify(bad)}`);
  }
});

test('提醒标记与 /later 的 source.later 互不混淆', () => {
  const reminder = sourceFor('0.4.0-alpha.1', true);
  assert.equal(readLaterMarker(reminder), undefined, '提醒不是 /later 代发，不能读成 later 标记');
  assert.deepEqual(
    readLaterReminderMarker(withLaterReminderMarker({ form: 'notice' })),
    { v: 1 },
    '提醒标记只回答是不是本插件的到点提醒',
  );
});

test('prompt 透传：长提醒的全文出口靠它（summary 被截到 120 字符）', () => {
  const long = '会'.repeat(400);
  const source = sourceFor('0.4.0-rc.1', true, long);
  const marker = readLaterReminderMarker(source);
  assert.ok(marker !== undefined);
  assert.equal(marker.prompt, long, '原文必须逐字带过去，不许被 summary 的 120 字上限截断');
  assert.equal(String(source.summary).length <= 120, true, '摘要侧仍是截断后的短串');
});

test('prompt 缺省或空白时不写字段；读侧对坏 prompt 只回 v', () => {
  assert.deepEqual(readLaterReminderMarker(sourceFor('0.4.0-rc.1', true)), { v: 1 });
  assert.deepEqual(
    readLaterReminderMarker(sourceFor('0.4.0-rc.1', true, '   ')),
    { v: 1 },
    '全空白等于没有原文，别在 source 里留一个空串字段',
  );
  for (const bad of [null, 42, {}, ['x']]) {
    assert.deepEqual(
      readLaterReminderMarker({ laterReminder: { v: 1, prompt: bad } }),
      { v: 1 },
      `坏 prompt 应被忽略：${JSON.stringify(bad)}`,
    );
  }
});
