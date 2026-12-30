/**
 * 提醒行摘要切分（issue #20 的排布对齐）。
 *
 * `source.summary` 由 `noticeSummary()` 产出：`HH:mm · 内容`，批次时
 * `HH:mm · A；HH:mm · B；等共 N 条`。官方把时刻放在行右侧、正文占满左侧，
 * 所以客户端要把时刻从摘要里切出来（`src/client/reminder-row-text.ts`）。
 *
 * 切分刻意保守：只认**开头**的 `\d{1,2}:\d{2}`，认不出来就整段当正文、右侧不出时刻
 * 元素 —— 宁可少画一个时刻，也不要把正文的头几个字吃掉。下面把每条边界都钉住。
 * @module tests/reminder-row-text
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reminderRowLabel, splitReminderSummary } from '../src/client/reminder-row-text.ts';

test('常规形状：时刻进右侧，内容进左侧', () => {
  assert.deepEqual(splitReminderSummary('23:29 · 订车票'), { time: '23:29', body: '订车票' });
  // 间隔号两侧的空缺省与否都吃
  assert.deepEqual(splitReminderSummary('23:29·订车票'), { time: '23:29', body: '订车票' });
  assert.deepEqual(splitReminderSummary('09:05 提交周报'), { time: '09:05', body: '提交周报' });
  // 单位数小时（用户手敲 / 老代次格式化）
  assert.deepEqual(splitReminderSummary('9:05 · 开会'), { time: '9:05', body: '开会' });
});

test('批次摘要：只有第一条的时刻进右侧，其余留在正文里', () => {
  assert.deepEqual(
    splitReminderSummary('08:00 · 交周报；09:00 · 站会；等共 5 条'),
    { time: '08:00', body: '交周报；09:00 · 站会；等共 5 条' },
  );
});

test('开头不是时刻时整段当正文，不猜', () => {
  assert.deepEqual(splitReminderSummary('订车票 09:00 出发'), { body: '订车票 09:00 出发' });
  // 三位数小时：`\d{1,2}` 后必须紧跟冒号，否则不算时刻前缀
  assert.deepEqual(splitReminderSummary('123:45 · 怪形状'), { body: '123:45 · 怪形状' });
  // 冒号后不足两位
  assert.deepEqual(splitReminderSummary('9:5 · 短分钟'), { body: '9:5 · 短分钟' });
});

test('空摘要与非字符串输入得到空正文', () => {
  for (const bad of ['', '   ', undefined, null, 42, {}, []]) {
    assert.deepEqual(splitReminderSummary(bad), { body: '' }, `坏输入应得空正文：${JSON.stringify(bad)}`);
  }
  // 只有时刻、没有内容：时刻仍要显示，正文为空
  assert.deepEqual(splitReminderSummary('23:29 · '), { time: '23:29', body: '' });
});

test('标签拼接：正文为空时不留孤零零的间隔号', () => {
  assert.equal(reminderRowLabel('定时提醒', '订车票'), '定时提醒 · 订车票');
  assert.equal(reminderRowLabel('Scheduled reminder', 'book tickets'), 'Scheduled reminder · book tickets');
  assert.equal(reminderRowLabel('定时提醒', ''), '定时提醒');
  assert.equal(reminderRowLabel('定时提醒', '   '), '定时提醒');
});