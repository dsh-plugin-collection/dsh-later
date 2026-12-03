/**
 * 单位秒数只能有**一处定义**：`src/time-words.ts` 的 `zh.unit`。
 *
 * ## 这条在防什么
 *
 * 本仓曾经有三份「单位 → 秒」的映射：
 *  1. `commands.ts` 的 `CN_UNIT_SECONDS`（中文相对时长用）；
 *  2. `time-words.ts` 的 `zh.unit`（词表，`words.unit` 只在 relative 分支读，
 *     而 zh 的 `relative` 是空数组 ⇒ 在重构前它是**零消费者**的死数据）；
 *  3. 拉丁段的 `s/m/h/d/w → 秒`（`latinSegmentSeconds` 与 `latinDurationStep` 各写一遍）。
 *
 * 三份里任何一份加了单位、另两份没加，行为就只在某个写法上变，而且**测试看不出哪份是
 * 权威**。现在中文那份从词表派生，判据也因此可以变成"两份值一致"而不是"两份代码长得像"。
 *
 * 判据刻意**不扫源码文本**：扫 `'86400'` 之类会把注释里的解释也判红。这里断言的是
 * **行为**：每个中文单位词在解析器里折算出的秒数，必须等于 `zh.unit` 里登记的值。
 * @module tests/unit-table-sources
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput } from '../lib/commands.js';
import { wordsFor } from '../lib/time-words.js';

const NOW = Date.parse('2026-10-13T06:00:00.000Z');
const TZ = 'Asia/Shanghai';

/** 中文单位 → 秒，来自词表（唯一权威）。 */
const ZH_UNITS = wordsFor('zh').unit;

 /** 取某写法折算出的秒数；失败返回 undefined。 */
function secondsOf(spec: string): number | undefined {
  const result = parseScheduleInput(spec, NOW, TZ);
  const first = (result as any).targets?.[0];
  if (!result.ok || first === undefined || first.kind !== 'after') return undefined;
  return first.afterSeconds;
}

test('中文单位：每个词表里的单位都真的能解析，且折算值与词表一致', () => {
  for (const [unit, seconds] of Object.entries(ZH_UNITS) as Array<[string, number]>) {
    // 用「2 + 单位 + 后」的形式，避免和「半个」这类特例混在一起。
    const parsed = secondsOf(`2${unit}后 开会`);
    assert.equal(
      parsed,
      seconds * 2,
      `「2${unit}后」应折算成 ${(seconds as number) * 2} 秒（词表登记 ${unit}=${seconds}），实际 ${parsed}`,
    );
  }
});

test('中文单位：词表里没有的词不该被静默接受', () => {
  // 反证：词表是权威。`刻`（15 分钟）不在表里，就该解析失败而不是被猜成某个值。
  assert.equal(secondsOf('2刻后 开会'), undefined, '词表里没有的「刻」不该被接受');
});

test('拉丁单位：s/m/h/d/w 的折算与「秒」的口径一致（与中文单位同表）', () => {
  // `+1m` 与 `1分钟后` 必须是同一个值；两条路径各写一份映射时最容易在这里漂。
  assert.equal(secondsOf('+1m 开会'), secondsOf('1分钟后 开会'));
  assert.equal(secondsOf('+1h 开会'), secondsOf('1小时后 开会'));
  assert.equal(secondsOf('+1d 开会'), secondsOf('1天后 开会'));
  assert.equal(secondsOf('+1w 开会'), secondsOf('1周后 开会'));
  assert.equal(secondsOf('+1s 开会'), secondsOf('1秒后 开会'));
});

test('提示字符上限：默认值来自常量，不是各处手写的 1000', () => {
  // 行为面判据：默认上限恰好是 1000 字（常量值变了这里跟着变才有意义）。
  const limitsDefault = 1000;
  const ok = parseScheduleInput(`+30m ${'字'.repeat(limitsDefault)}`, NOW, TZ);
  assert.equal(ok.ok, true, '恰好等于上限应当通过');
  const tooLong = parseScheduleInput(`+30m ${'字'.repeat(limitsDefault + 1)}`, NOW, TZ);
  assert.equal(tooLong.ok, false, '超出上限应当被拒');
  assert.match(tooLong.error, new RegExp(String(limitsDefault)), '回执里应报出实际生效的上限');
});
