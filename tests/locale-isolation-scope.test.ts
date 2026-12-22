/**
 * 语言隔离的**当前边界**快照：哪些写法随 locale 关闭、哪些不关。
 *
 * ## 这条不是"应该如此"，是"现状如此"
 *
 * 解析器里的隔离是**半套**的：
 *  - **随 locale 关闭**：词表日词（`明天` / `tomorrow` / `morgen` …）；
 *  - **不随 locale 关闭**：中文相对时长（`30分钟后`、`半小时后`）与汉字时刻（`9点`、`9点半`）。
 *
 * 后者不是遗漏，是取舍：它们依赖中文的数词与量词结构（半/两/十），而 `time-words.ts`
 * 的词表只描述「词 → 秒」，描述不了「三十五分钟」这类结构；真收口要动文法，会改变
 * zh 之外所有门的接受集。理由与代价写在 `commands.ts` 的 `cnRel` 上方。
 *
 * 所以这条用例的作用是**把边界当前的位置钉住**：任何一边变动（有人把中文相对时长
 * 收口、或者把日词放开成"8 门全认"），它会立刻红，提醒同步改文档与提示文案。
 * 它不表达"边界应当如此"——真要收口，改这条的同时改文档才是正解。
 * @module tests/locale-isolation-scope
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScheduleInput } from '../lib/commands.js';

const NOW = Date.parse('2026-11-16T02:00:00.000Z'); // 上海 10:00
const TZ = 'Asia/Shanghai';

/** 按 locale 解析，返回是否成功。 */
function accepts(spec: string, locale: string | undefined): boolean {
  return parseScheduleInput(spec, NOW, TZ, undefined, { advancedSyntax: true, locale } as any).ok;
}

test('随 locale 关闭：词表日词只在本门被认', () => {
  // 中文日词在非中文门一律不认。
  for (const locale of ['en', 'es', 'fr', 'de', 'ru', 'pt']) {
    assert.equal(accepts('明天9点 开会', locale), false, `${locale} 不该认中文的「明天」`);
  }
  // 反过来：en 的 tomorrow 在 zh 下不认。
  assert.equal(accepts('tomorrow 9am 开会', 'zh'), false, 'zh 不该认 en 的 tomorrow');
  // ja 复用中文词表，所以它认（这是 `wordsFor` 的既定设计，不是漏）。
  assert.equal(accepts('明天9点 开会', 'ja'), true, 'ja 复用中文词表，应认「明天」');
});

test('不随 locale 关闭：中文相对时长在任何门都认（现状，非缺陷）', () => {
  for (const locale of ['zh', 'en', 'es', 'fr', 'de', 'ru', 'pt', 'ja', undefined] as Array<string | undefined>) {
    assert.equal(accepts('30分钟后 开会', locale), true, `${String(locale)} 下「30分钟后」当前仍被接受`);
    assert.equal(accepts('半小时后 开会', locale), true, `${String(locale)} 下「半小时后」当前仍被接受`);
  }
});

test('不随 locale 关闭：汉字时刻在任何门都认（现状，非缺陷）', () => {
  for (const locale of ['zh', 'en', 'de', 'ru', undefined] as Array<string | undefined>) {
    assert.equal(accepts('9点 开会', locale), true, `${String(locale)} 下「9点」当前仍被接受`);
    assert.equal(accepts('9点半 开会', locale), true, `${String(locale)} 下「9点半」当前仍被接受`);
    assert.equal(accepts('15时32分 开会', locale), true, `${String(locale)} 下「15时32分」当前仍被接受`);
  }
});

test('不随 locale 关闭：时段词在任何门都认（与汉字时刻同侧）', () => {
  // `早上/上午/下午/晚上` 住 `ZH_GRAMMAR`：它们是汉字文法的一部分，不是「中文这门
  // 语言的日词」。繁体写法（`下午3點`）与简体同侧——变体是词典拼法，见 issue #16。
  for (const locale of ['zh', 'en', 'es', 'fr', 'de', 'ru', 'pt', 'ja', undefined] as Array<string | undefined>) {
    assert.equal(accepts('下午3点 开会', locale), true, `${String(locale)} 下「下午3点」应被接受`);
    assert.equal(accepts('下午3點 开会', locale), true, `${String(locale)} 下「下午3點」应被接受`);
  }
});

test('边界的两侧都由这一份快照覆盖：收口中文相对时长会红在这里', () => {
  // 自证：如果哪天 `cnRel` 按 locale 收口了，上面那两条会红；这条用例本身只用来
  // 说明"红在哪、为什么红"，它不额外断言实现细节。
  assert.equal(accepts('30分钟后 开会', 'en'), true, '当前边界：en 下接受（收口时这条会红）');
  assert.equal(accepts('明天9点 开会', 'en'), false, '当前边界：en 下拒绝（放开时这条会红）');
});
