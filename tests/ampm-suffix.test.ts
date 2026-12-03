/**
 * `am` / `pm` 后缀是**语言无关**的语法糖，不能只在有词表的语言下生效。
 *
 * ## 这条在防什么（实测过的洞）
 *
 * 词表时钟（`time-words.ts` 的 `clock`）里 en/de 有 am/pm 分支，看起来够了。
 * 但**默认路径不走词表**：`wordsFor(undefined)` 回退 zh，而 zh 表的 `clock` 是空数组
 * （中文写「9点半」）。于是用户在默认语言（以及任何未收录 locale）下写 `9:30pm`：
 *
 *   9:30pm 开会  →  时刻 09:30，正文 "pm 开会"
 *
 * 两个错叠在一起：时刻差 12 小时，正文还多出一截。`commands.ts` 里那条
 * 「词表时钟要排在 colonTime 前面」的注释只修了带词表的语言，这个洞是它的影子。
 *
 * 判据分三组：
 *  1. **各 locale 一致**：`9:30pm` 在 zh/en/ja/es/fr/de/ru/pt/undefined 下必须同解；
 *  2. **12 小时制边界**：`12am` 是 0 点、`12pm` 是 12 点（最容易写反的一处）；
 *  3. **不越界**：`p.m.` 这类带点写法、`ppm` 这类疑似词、以及纯 `pm` 正文不进解析，
 *     否则就是把「宁可少收」换成「宁可猜错」。
 * @module tests/ampm-suffix
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput } from '../lib/commands.js';
import { LOCALE_IDS } from '../lib/locales/locale-id.js';

/** 固定「现在」：2026-10-13 14:00 上海，避免用例随真实时间漂。 */
const NOW = Date.parse('2026-10-13T06:00:00.000Z');
const TZ = 'Asia/Shanghai';
const LOCALES = [...LOCALE_IDS, undefined];

/** 按 locale 解析，返回 `{ time, content }`；失败返回 undefined。 */
function parse(spec: string, locale: any = undefined) {
  const result = parseScheduleInput(spec, NOW, TZ, undefined, { advancedSyntax: true, locale } as any);
  if (!result.ok) return undefined;
  const target = (result as any).targets[0];
  if (target.kind !== 'at') return undefined;
  return { time: target.at.time.slice(0, 5), date: target.at.date, content: (result as any).content };
}

test('am/pm：所有 locale 下解出同一个时刻，且不把标记漏进正文', () => {
  // 次日的 09:30 —— NOW 是 14:00，当天 9:30 已过，按既有顺延规则进到明天。
  for (const locale of LOCALES) {
    assert.deepEqual(
      parse('9:30pm 开会', locale),
      { time: '21:30', date: '2026-10-13', content: '开会' },
      `${String(locale)} 的 9:30pm 应解成 21:30 且正文干净`,
    );
    assert.deepEqual(
      parse('9am 开会', locale),
      { time: '09:00', date: '2026-10-14', content: '开会' },
      `${String(locale)} 的 9am 应解成 09:00（当天已过则顺延）`,
    );
  }
});

test('am/pm：12 小时制的两个边界（12am = 0 点、12pm = 12 点）', () => {
  // 只写时刻：NOW 是 14:00，当天 12:00 已过 ⇒ 两个都顺延到次日，hour 仍各自对。
  // 不断言「明天」：`tomorrow` 是 en 词表里的日词，zh 下本就不认（见多语言隔离那条），
  // 这里要验的是 12 小时制折算，不该被语言隔离的语义混进来。
  for (const locale of LOCALES) {
    assert.equal(parse('12am 开会', locale)?.time, '00:00', `${String(locale)} 的 12am 应折成 0 点`);
    assert.equal(parse('12pm 开会', locale)?.time, '12:00', `${String(locale)} 的 12pm 应折成 12 点`);
  }
});

test('am/pm：空格、大小写、与中文时刻混写都收', () => {
  // 用户真实会写的几种拼法。`9 pm` 的空格属于写法本身，不该漏进正文。
  const cases = [
    ['9pm 开会', '21:00'],
    ['9 pm 开会', '21:00'],
    ['9:30PM 开会', '21:30'],
    ['9:30 pm 开会', '21:30'],
    ['9点pm 开会', '21:00'],
    ['9点半pm 开会', '21:30'],
  ];
  for (const [spec, expected] of cases as Array<[string, string]>) {
    const parsed = parse(spec);
    assert.equal(parsed?.time, expected, `「${spec}」应解成 ${expected}`);
    assert.equal(parsed?.content, '开会', `「${spec}」的正文应干净`);
  }
});

test('am/pm：带点写法与疑似词一律不进解析（宁可少收，不猜）', () => {
  // `p.m.` 是不收的写法：它歧义多（可能是正文缩写），留给正文。
  const dotted = parse('9:30 p.m. 开会');
  assert.ok(dotted !== undefined, '9:30 本身仍是合法时刻');
  assert.equal(dotted.time, '09:30', '带点写法不得把 12 小时制套上去');
  assert.equal(dotted.content, 'p.m. 开会', '带点标记应留在正文里');
  // 不够独立的词不进解析：`ppm` 不是 am/pm 标记。
  assert.equal(parse('9:30ppm 开会')?.time, '09:30');
  // 纯 `pm` 开头的输入不是合法时间写法。
  assert.equal(parse('pm 开会'), undefined);
});
