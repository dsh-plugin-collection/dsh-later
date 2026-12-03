/**
 * `parseUnrecognizedSpec` 里列的每个示例，都要在该 locale 下**真的解析得通**。
 *
 * ## 这条在防什么
 *
 * 提示承诺一个做不到的写法，比不写提示更糟：用户照着那行字抄进输入框，每次都被拒，
 * 而且看不出是提示写错了 —— 他只会以为自己打错字，然后继续猜。
 *
 * 具体失败方式有两条，都是真实发生过的：
 *
 * 1. **把中文示例照抄到别的门。** 8 门原本都写着 `30分钟后`、`明天9点`。解析器的语言
 *    隔离是「词表按 locale 选，未收录的写法一律拒」，于是 de / es / fr / ru / pt 的用户
 *    照着这行字抄进去必然失败；而提示本身还是用他看得懂的语言写的，误导性更强。
 *    ja 是半个例外（它复用中文词表，`明天9点` 碰巧也能过），但给日语用户列中文写法
 *    仍然没有意义 —— 该列的是 `明日9時`。
 *
 * 2. **把 `parseUnrecognized` 的示例抄给 `parseUnrecognizedSpec`。** 两个入口不是同一套
 *    文法：前者（`parseScheduleInput`，给 /schedule 与 /later）收多次与序列写法，可以
 *    列 `+1h*3`；后者（`parseScheduleSpec`，GUI 一次性通道）只收**单一**时刻，列多次
 *    写法等于教用户写一个先被 `parseSpecMultiOnly` 拒掉的输入。
 *
 * ## 判据
 *
 * 不是断言「文案长什么样」，而是把文案里的示例**抽出来真跑一遍**：
 *   ① 该示例确实出现在该门的 `parseUnrecognizedSpec` 文案里（防文案改了、表没跟上）；
 *   ② 解析器在该 locale 下真的接受它（防提示承诺了做不到的事）。
 *
 * ⚠️ `samplesByLocale` 与文案**同步维护**：改任一边都要同时改另一边，否则 ① 或 ② 会红。
 * 表里只放**能直接照抄**的示例，并且都是单条写法。
 *
 * 另有一条反向断言：非 zh 门的提示里不许出现中文示例。`30分钟后` 在 en 下其实能过
 * （中文相对时长走的是写死的正则，不随口语言关闭），但它**不该**被列出来 —— 那一行
 * 是给英文用户看的，混进中文词条既不是他会写的东西，也让「照抄提示」重新变成碰运气
 * （那条正则哪天按 locale 收口，提示就当场变成假话）。所以判据不按「能不能解析」
 * 来放行，而是直接按「哪些示例不属于这门语言」来挡。
 * @module tests/spec-hint-consistency
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enterCommandLocale, parseScheduleSpec, resetCommandLocaleForTest } from '../lib/commands.js';
import { hostDicts } from '../lib/locales/host.js';
import { LOCALE_IDS } from '../lib/locales/locale-id.js';

const NOW = new Date('2026-11-16T10:00:00+08:00').getTime();
const TZ = 'Asia/Shanghai';

/** 在该 locale 的语言作用域里跑一次 `parseScheduleSpec`（与命令 handler 的调用形态一致）。 */
function parseSpecIn(locale: any, sample: any) {
  const exit = enterCommandLocale(locale);
  try {
    return parseScheduleSpec(sample, NOW, TZ);
  } finally {
    exit();
  }
}

/** 该门 `parseUnrecognizedSpec` 文案里实际列出的示例；与文案同步维护。 */
const samplesByLocale = {
  zh: ['+30m', '1532', '15:32', '30分钟后', '明天9点'],
  en: ['+30m', '1532', '15:32', 'in 30 minutes', 'tomorrow 9am'],
  ja: ['+30m', '1532', '15:32', '30分後', '明日9時'],
  es: ['+30m', '1532', '15:32', 'en 30 minutos', 'mañana 9:00'],
  fr: ['+30m', '1532', '15:32', 'dans 30 minutes', 'demain 9:00'],
  de: ['+30m', '1532', '15:32', 'in 30 Minuten', 'morgen 9 Uhr'],
  ru: ['+30m', '1532', '15:32', 'через 30 минут', 'завтра 9:00'],
  pt: ['+30m', '1532', '15:32', 'em 30 minutos', 'amanhã 9:00'],
};

test('提示一致性：parseUnrecognizedSpec 里列的每个示例，解析器在该 locale 下都要接受', () => {
  for (const locale of LOCALE_IDS as string[]) {
    const text = (hostDicts as any)[locale].parseUnrecognizedSpec;
    for (const sample of (samplesByLocale as any)[locale]) {
      // ① 示例必须真的出现在该门的文案里
      assert.ok(text.includes(sample), `${locale} 的 parseUnrecognizedSpec 里应包含示例「${sample}」：${text}`);
      // ② 而且解析器真的接受它
      assert.equal(
        parseSpecIn(locale, sample).ok,
        true,
        `${locale} 的提示里写着「${sample}」，但 parseScheduleSpec 在 ${locale} 下不接受它`,
      );
    }
  }
  resetCommandLocaleForTest();
});

test('提示一致性：非 zh 门的 spec 提示里不出现中文示例（照抄会失败或跑偏）', () => {
  // 这两条是 zh 门的写法。`明天9点` 在 en/de/es/fr/ru/pt 下会被词表直接拒（隔离生效），
  // `30分钟后` 虽然能过，但它不是这些门用户的语言，列出来只会误导（见文件头注释）。
  for (const locale of LOCALE_IDS as string[]) {
    if (locale === 'zh') continue;
    const text = (hostDicts as any)[locale].parseUnrecognizedSpec;
    for (const chinese of ['明天9点', '30分钟后']) {
      assert.ok(
        !text.includes(chinese),
        `${locale} 的 parseUnrecognizedSpec 里混进了中文示例「${chinese}」：${text}`,
      );
    }
  }
});

test('提示一致性：spec 提示只列单一时刻，不列多次/序列写法', () => {
  // `parseScheduleSpec` 用 `parseSpecMultiOnly` / `parseSpecChainOnly` 拒掉这两类写法；
  // 提示里一旦列了 `+1h*3` 或 `+1h+1h+0.5h`，用户照抄会撞上另一条回执，同样是被教错。
  for (const locale of LOCALE_IDS) {
    const text = (hostDicts as any)[locale].parseUnrecognizedSpec;
    assert.doesNotMatch(text, /\+\d+\w?\*/u, `${locale} 的 spec 提示里出现了等间隔重复写法：${text}`);
    assert.doesNotMatch(text, /\+1h\+1h/u, `${locale} 的 spec 提示里出现了序列写法：${text}`);
  }
});

test('提示一致性：en 下「30分钟后」能过，但提示仍不列它（防止哪天被当成「能过就该列」）', () => {
  // 这条把「能解析」与「该不该列」两件事分开钉住。前者是解析器的事实（中文相对时长走
  // 写死的正则，不随 locale 关），后者是提示的取舍：那一行给英文用户看，列的是英文写法。
  assert.equal(parseSpecIn('en', '30分钟后').ok, true, 'en 下 30分钟后 应仍能解析（事实不变）');
  assert.ok(
    !hostDicts.en.parseUnrecognizedSpec.includes('30分钟后'),
    'en 的提示仍不该列 30分钟后（理由见文件头注释，不因它能解析就放宽）',
  );
  resetCommandLocaleForTest();
});

test('提示一致性：中文示例在非 zh 门确实解析不了（隔离是「照抄会失败」的证据）', () => {
  // 与上面「提示里不许有」互为印证：不是怕文案不好看，而是这些写法真的过不去。
  for (const locale of ['en', 'es', 'fr', 'de', 'ru', 'pt']) {
    assert.equal(parseSpecIn(locale, '明天9点').ok, false, `${locale} 下 明天9点 应被拒（语言隔离）`);
  }
  resetCommandLocaleForTest();
});
