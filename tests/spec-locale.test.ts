/**
 * `parseScheduleSpec` 的词表必须与回执走同一个语言作用域。
 *
 * ## 这条在防什么
 *
 * 这个兼容入口（GUI 单次通道 + 旧调用方）曾经是 `matchTimeExpr(s)` —— 词表回退 zh，
 * 而错误回执 `tr()` 读作用域栈。两边不同源的结果很别扭：de 作用域下 `morgen 9 Uhr`
 * 被中文词表拒掉，再回一句**德语**的「格式不认识」，而那句德语提示里列的示例
 * （`in 30 Minuten`、`morgen 9 Uhr`）正是解析器在那个作用域下自己不认的写法。
 *
 * `parseScheduleInput` 一直是对的（它显式 `wordsFor(options.locale)`），只有这个入口漏了。
 *
 * 判据两条：**各门自己的写法在这个入口下也成立**，以及**语言隔离照旧**（de 下不认
 * 中文 `明天9点`）—— 后者防止修 bug 顺手把隔离破掉。
 * @module tests/spec-locale
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enterCommandLocale, parseScheduleSpec, resetCommandLocaleForTest } from '../lib/commands.js';

const NOW = Date.parse('2026-11-16T02:00:00.000Z'); // 上海 10:00
const TZ = 'Asia/Shanghai';

/** 在指定语言作用域里跑 `parseScheduleSpec`，返回结果（作用域用完即还）。 */
function spec(spec: string, locale: any): any {
  const exit = enterCommandLocale(locale);
  try {
    return parseScheduleSpec(spec, NOW, TZ);
  } finally {
    exit();
  }
}

test('各门自己的时刻写法在 parseScheduleSpec 下也成立', () => {
  const cases = [
    ['zh', '明天9点', '2026-11-17', '09:00:00'],
    ['de', 'morgen 9 Uhr', '2026-11-17', '09:00:00'],
    ['en', 'tomorrow 9am', '2026-11-17', '09:00:00'],
    ['ja', '明日9時', '2026-11-17', '09:00:00'],
    ['es', 'mañana 9:00', '2026-11-17', '09:00:00'],
    ['fr', 'demain 9:00', '2026-11-17', '09:00:00'],
    ['ru', 'завтра 9:00', '2026-11-17', '09:00:00'],
    ['pt', 'amanhã 9:00', '2026-11-17', '09:00:00'],
  ];
  for (const [locale, input, date, time] of cases as Array<[string, string, string, string]>) {
    const result = spec(input, locale);
    assert.equal(result.ok, true, `${locale} 的「${input}」应解析成功：${result.ok ? '' : result.error}`);
    assert.equal(result.at.date, date, `${locale} 的日期`);
    assert.equal(result.at.time, time, `${locale} 的时刻`);
  }
});

test('语言隔离不因这个入口失效', () => {
  // 德语作用域下中文日词仍不被接受（词表是按 locale 选的，不是"全认"）。
  const crossed = spec('明天9点', 'de');
  assert.equal(crossed.ok, false, 'de 作用域不该认中文的「明天」');
  assert.match(crossed.error, /Zeitformat/, `回执应跟随作用域语言：${crossed.ok ? '' : crossed.error}`);
});

// 提示文案里列的示例是否真的可解析，由 `tests/spec-hint-consistency.test.mjs` 负责
// （它逐门维护示例清单并对着自己的字典跑）。这里只管「词表跟作用域同源」这一件事，
// 两处不重复钉同一判据 —— 重复的判据在改文案时会变成两处要同步维护的负担。

test('作用域用完即还：不污染后续调用', () => {
  resetCommandLocaleForTest();
  assert.equal(spec('+30m', 'de').ok, true, '语言无关的写法在任何作用域下都成立');
  // 出作用域后回到无作用域（回退 zh）。
  assert.equal(parseScheduleSpec('明天9点', NOW, TZ).ok, true, '作用域外的调用应回退中文');
});
