/**
 * 「日期本身不存在」与「目标时间已过去」必须是两句不同的话。
 *
 * ## 这条在防什么
 *
 * 显式月日（`2月30日 10:00`）走「今年，已过则明年」的分支：两年各算一次 epoch。
 * 当**两年都解不出日期**时（2 月 30 日、4 月 31 日这类），循环自然结束、统一落到
 * 「目标时间已过去」——用户于是会去改时刻，而问题在日期，改时刻永远没用。
 * 同一个函数里 `2026-02-30`（带年写法）却正确报了「日期不存在」，两套口径。
 *
 * 判据是**回执指向用户该改的地方**，不是「报错了没有」：月日不存在 ⇒ 日期不存在；
 * 只是今年已过 ⇒ 已过去。既不能把两者混成一句，也不能把「已过去」误报成「不存在」
 * （后者会让一个合法日期的顺延行为被说成非法输入）。
 * @module tests/date-nonexistent-message
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput } from '../lib/commands.js';

/** 固定「现在」：2026-10-13 14:00 上海。 */
const NOW = Date.parse('2026-10-13T06:00:00.000Z');
const TZ = 'Asia/Shanghai';

/** 解析一句时间 + 内容，返回回执文本（成功时返回 'OK'）。 */
function messageOf(spec: string): string {
  const result = parseScheduleInput(`${spec} 开会`, NOW, TZ);
  return result.ok ? 'OK' : (result as { error: string }).error;
}

test('不存在的月日：报「日期不存在」，不是「已过去」', () => {
  // 2 月 30 日、4/6/9/11 月的 31 日都不存在。它们必须是「日期不存在」。
  for (const spec of ['2月30日 10:00', '4月31日 10:00', '6月31日 10:00', '9月31日 10:00', '11月31日 10:00']) {
    assert.match(messageOf(spec), /日期不存在/, `「${spec}」应报日期不存在，实际：${messageOf(spec)}`);
  }
  // 闰年/平年：2026 不是闰年，2 月 29 日不存在（明年也不是）。
  assert.match(messageOf('2月29日 10:00'), /日期不存在/);
});

test('只是今年已过：仍报「已过去」并顺延到明年（不改成「日期不存在」）', () => {
  // 8 月 21 日在 NOW(2026-10) 已过 ⇒ 顺延到 2027，不是错误。
  assert.equal(messageOf('8月21日 10:00'), 'OK');
  const parsed = parseScheduleInput('8月21日 10:00 开会', NOW, TZ);
  assert.equal(parsed.ok, true);
  assert.equal((parsed as any).targets[0].at.date, '2027-08-21', '已过的月日要顺延到明年');
});

test('带年写法与月日写法给同一个结论（两套口径归一）', () => {
  // 同一个「不存在的日期」，两种写法必须说同一句话。
  assert.match(messageOf('2026-02-30 10:00'), /日期不存在/);
  assert.match(messageOf('2月30日 10:00'), /日期不存在/);
  // 越界数值仍走「数值无效」——它和「日期不存在」是不同层的错。
  assert.match(messageOf('13月1日 10:00'), /数值无效/);
});

test('闰年 2 月 29 日是真实日期（不能因为平年那条误杀）', () => {
  // 2028 是闰年：从 2027 年 3 月往后看，「2月29日」应当能落到 2028-02-29。
  const from2027 = Date.parse('2027-03-01T02:00:00.000Z'); // 上海 10:00
  const parsed = parseScheduleInput('2月29日 10:00 开会', from2027, TZ);
  assert.equal(parsed.ok, true, `闰年的 2/29 应可解析：${parsed.ok ? '' : parsed.error}`);
  assert.equal((parsed as any).targets[0].at.date, '2028-02-29');
});
