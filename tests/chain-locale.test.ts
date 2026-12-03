/**
 * 锚点序列里的**每一步**都必须用调用方传入的语言词表。
 *
 * ## 这条在防什么
 *
 * `extendAnchorChain` 里第二步起走的是 `matchSingleTimeExpr(s.slice(from))` —— 那次调用
 * 漏传 `words`，于是回退到 zh 词表。表现很怪：
 *
 *   de   morgen 9 Uhr+20 Uhr   →  被拒，报「时间写法后面还跟着一段时长/次数」
 *   zh   明天9点+20点            →  正常
 *
 * 同一个短语的第一步用德语词表解释、第二步换中文词表解释。更糟的是报错指向**错的地方**
 * （说后面跟了"另一段时长"），用户会去删那个 `+20 Uhr`，而真正的问题是它不认识 `20 Uhr`。
 *
 * 判据两条：**各门自己的写法在序列里也成立**，以及**语言隔离不因序列而失效**
 * （en 下 `morgen` 仍然不该被认）。后一条尤其重要——否则修 bug 会顺手把
 * `tests/multilang-time-words.test.mjs` 钉住的隔离语义破掉。
 * @module tests/chain-locale
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput } from '../lib/commands.js';

/** 固定「现在」：2026-11-16 10:00 上海（周一）。 */
const NOW = Date.parse('2026-11-16T02:00:00.000Z');
const TZ = 'Asia/Shanghai';

/** 按 locale 解析，返回各目标的 `HH:mm`；失败返回 undefined。 */
function timesOf(spec: string, locale: string): string[] | undefined {
  const result = parseScheduleInput(spec, NOW, TZ, undefined, { advancedSyntax: true, locale } as any);
  if (!result.ok) return undefined;
  return (result as any).targets.map((target: any) =>
    target.kind === 'at' ? target.at.time.slice(0, 5) : `+${target.afterSeconds}`,
  );
}

test('锚点序列：各门自己的时刻写法在序列里也成立', () => {
  const cases = [
    ['zh', '明天9点+20点 开会', ['09:00', '20:00']],
    ['de', 'morgen 9 Uhr+20 Uhr 开会', ['09:00', '20:00']],
    ['en', 'tomorrow 9am+5pm 开会', ['09:00', '17:00']],
  ];
  for (const [locale, spec, expected] of cases as Array<[string, string, string[]]>) {
    assert.deepEqual(timesOf(spec, locale), expected, `${locale} 的「${spec}」应解成 ${expected.join(' / ')}`);
  }
});

test('锚点序列：语言无关的步（`+16:32` / `+1d`）在任何 locale 下都照旧', () => {
  for (const locale of ['zh', 'de', 'en']) {
    assert.deepEqual(timesOf('9:00+16:32 开会', locale), ['09:00', '16:32'], `${locale} 的 9:00+16:32`);
    assert.deepEqual(timesOf('9:00+1d+1d 开会', locale), ['09:00', '09:00', '09:00'], `${locale} 的 9:00+1d+1d`);
  }
});

test('锚点序列：语言隔离不因序列失效（en 下不认德语 morgen）', () => {
  assert.equal(timesOf('morgen 9 Uhr+20 Uhr 开会', 'en'), undefined, 'en 下不得把德语串当合法序列');
  assert.equal(timesOf('tomorrow 9am+5pm 开会', 'de'), undefined, 'de 下不得把 en 串当合法序列');
  // 但组合式（本门日词 + 语言无关时刻）照旧成立。
  assert.deepEqual(timesOf('morgen 9 Uhr+16:32 开会', 'de'), ['09:00', '16:32']);
});
