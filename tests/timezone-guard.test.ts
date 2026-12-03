/**
 * 非法时区必须在**入口**被拒成一句可读回执，不能把 `RangeError` 泄给调用方。
 *
 * ## 这条在防什么
 *
 * `parseScheduleInput` / `parseScheduleSpec` 是对外导出的**纯函数**，契约是
 * `{ok:false, error}`。但时区校验原本只存在于工具侧（`user-tools.ts` 的
 * `isValidIanaZone`），解析器这边一路走到 `localFieldsOf`，由它 new 一个
 * `Intl.DateTimeFormat({timeZone})` —— 非法串在那里抛 `RangeError`：
 *
 *   parseScheduleInput('明天9点', now, 'Not/AZone')  →  throw RangeError
 *
 * 命令 handler 那条链上没有 try，异常会变成一次未捕获失败；而从工具或测试直接调
 * 这个函数的人，拿到的是英文的 ICU 报错。判据因此是「不抛 + 回执可读」，而不是
 * 「返回值里有没有某个字段」。
 *
 * 第二层判据是**别把时间也一起错杀**：`UTC`、`Asia/Shanghai` 这类合法时区必须照旧
 * 解析成功，否则修 bug就是换一个 bug。
 * @module tests/timezone-guard
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput, parseScheduleSpec } from '../lib/commands.js';

const NOW = Date.parse('2026-10-13T06:00:00.000Z');
// `+08:00` / `america/new_york` 这类**看似可疑其实合法**的串不在列表里：ECMA-402 允许
// 偏移式时区标识符，Intl 也接受大小写变体。判据只能是 `Intl` 认不认，不是"看起来像不像"。
const BAD = ['Not/AZone', 'GMT+8', 'asia/shanghai ', 'Asia/Shanghai/Extra'];

test('非法时区：parseScheduleInput 返回可读回执而不是抛异常', () => {
  for (const timeZone of BAD) {
    let result: any;
    assert.doesNotThrow(() => {
      result = parseScheduleInput('明天9点 开会', NOW, timeZone);
    }, `「${timeZone}」不该让纯函数抛异常`);
    assert.equal(result.ok, false, `「${timeZone}」应当被拒`);
    assert.match(result.error, /时区/, `回执应说明是时区问题：${result.error}`);
    // 不该把 ICU 的英文原句透出来。
    assert.ok(!/Invalid time zone/i.test(result.error), `回执不该是上游英文：${result.error}`);
  }
});

test('非法时区：parseScheduleSpec 同样不抛', () => {
  for (const timeZone of BAD) {
    let result: any;
    assert.doesNotThrow(() => {
      result = parseScheduleSpec('+30m', NOW, timeZone);
    });
    assert.equal(result.ok, false);
    assert.match(result.error, /时区/);
  }
});

test('合法时区：解析行为逐条不变', () => {
  const shanghai = parseScheduleInput('明天9点 开会', NOW, 'Asia/Shanghai');
  assert.equal(shanghai.ok, true);
  assert.equal((shanghai as any).targets[0].at.date, '2026-10-14');
  const utc = parseScheduleInput('明天9点 开会', NOW, 'UTC');
  assert.equal(utc.ok, true, 'UTC 是合法时区');
  assert.equal((utc as any).targets[0].at.time_zone, 'UTC');
});

test('时区回执跟随语言作用域（不恒为中文）', () => {
  for (const [locale, pattern] of [['en', /timezone/i], ['de', /Zeitzone/i], ['ja', /タイムゾーン/]] as Array<[
    string,
    RegExp,
  ]>) {
    const result = parseScheduleInput('9:00 开会', NOW, 'Not/AZone', undefined, {
      advancedSyntax: true,
      locale,
    } as any);
    assert.equal(result.ok, false);
    assert.match((result as any).error, pattern, `${locale} 的回执应当本地化：${(result as any).error}`);
  }
});
