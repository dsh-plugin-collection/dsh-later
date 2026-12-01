/**
 * 「最远能排到什么时候」必须**一个口径、两个落点形式都遵守**。
 *
 * ## 这条在防什么
 *
 * 上界（`MAX_AFTER_SECONDS` = 100 年）原本只拦相对时长那一半：
 *
 *   parseScheduleInput('+999999999999m')  → 拒绝「时间太长」
 *   parseScheduleSpec('+999999999999m')   → **ok:true**，afterSeconds 6e13
 *                                           → 下游 toISOString() 抛 RangeError
 *   parseScheduleInput('9999-12-31 23:59')→ **ok:true**，≈291 万天后建成
 *
 * 同一个产品规则（"最长能排多久"）在三处取值不同。用户只在切到写具体日期时才撞到它，
 * 而那时没有任何提示；`parseScheduleSpec` 那条更糟——它把非法值交给下游，由下游抛异常。
 *
 * 现在 `after` 与 `at` 都过同一个校验点（`upperBoundViolation`），回执也是同一句。
 * 判据两侧都钉：**超界的两种写法都被拒**、**界内的两种写法都照旧通过**（别把上界收太紧）。
 * @module tests/time-upper-bound
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput, parseScheduleSpec } from '../lib/commands.js';

const NOW = Date.parse('2026-10-13T06:00:00.000Z'); // 上海 14:00
const TZ = 'Asia/Shanghai';

/** 上界的天数与文案里的天数必须一致（100 年 ≈ 36525 天）。 */
const MAX_DAYS = 36525;

test('相对时长：超界的两种入口都被拒，且报「太长」而不是崩掉', () => {
  const input = parseScheduleInput('+999999999999m 开会', NOW, TZ);
  assert.equal(input.ok, false);
  assert.match(input.error, /太长/, `回执应是「太长」而不是上游异常：${input.error}`);

  // 这一条是新增的：旧实现这里会返回 ok:true，把 6e13 秒交给下游。
  const spec = parseScheduleSpec('+999999999999m', NOW, TZ);
  assert.equal(spec.ok, false, 'parseScheduleSpec 也必须拦住');
  assert.match(spec.error, /太长/);
});

test('绝对时刻：`at` 侧同样受上界约束（原先没有任何上限）', () => {
  // 9999-12-31 距 2026 年约 291 万天，远超 100 年。
  assert.equal(parseScheduleInput('9999-12-31 23:59 开会', NOW, TZ).ok, false);
  // 界内：100 年之内照旧通过。
  assert.equal(parseScheduleInput('2126-01-01 10:00 开会', NOW, TZ).ok, true);
});

test('上界之内：两种落点形式逐条不变（不把界收紧）', () => {
  // 相对时长：边界精确到「36525 天通过、36526 天被拒」（`MAX_AFTER_SECONDS`
  // = 100×365.25×86400 = 3155760000 秒，正好等于 36525 天整）。这条同时钉住
  // 「回执里报的天数」与「实际接受的天数」不会各说一个数。
  assert.equal(parseScheduleInput(`+${MAX_DAYS}d 开会`, NOW, TZ).ok, true, `${MAX_DAYS} 天整在界内`);
  assert.equal(parseScheduleInput(`+${MAX_DAYS + 1}d 开会`, NOW, TZ).ok, false, `${MAX_DAYS + 1} 天应被拒`);
  // 绝对时刻：明天、下周这类常见写法不受影响。
  assert.equal(parseScheduleInput('明天9点 开会', NOW, TZ).ok, true);
  assert.equal(parseScheduleInput('9:00+1d+1d 开会', NOW, TZ).ok, true);
});

test('回执里报的天数与常量一致（不手写数字）', () => {
  const result = parseScheduleInput('+999999999999m 开会', NOW, TZ);
  assert.ok(!result.ok);
  assert.match(result.error, new RegExp(String(MAX_DAYS)), `回执应报出 ${MAX_DAYS} 天：${result.error}`);
});
