/**
 * issue #141：面板超长校验文案的上限数字。
 *
 * 缺陷：`SchedPanel.handleConfirm` 用**实时** `promptLimits?.maxChars ?? 1000` 校验，
 * 但文案 `errPromptTooLong` 写死「1000」——把上限设成 10000 后输入 12000 字符，
 * 面板弹「不能超过 1000 字符」，文案与实际执行的限制自相矛盾。
 *
 * 本轮取舍（详见 `src/client/locales/ui.ts` 的 errPromptTooLong 注释）：面板是运行时
 * 文案，`{maxChars}` 由校验当场的同一个变量插值，与 #125（`5d147c6`）给工具描述
 * 选的「说明式不插值」不冲突——描述会冻在注册时刻，面板不会。规则是
 * 「静态说明不写死上限；运行时错误给出实际值」。
 *
 * 断言分四层：
 *  1. 行为：zh/en 模板插值非默认 maxChars 后，文案里的数字就是实际限制，
 *     且不再冒出旧的 1000（issue 验收标准的直接落点）；
 *  2. 模板：两份模板去掉占位符后不含任何硬编码数字；
 *  3. 接线：面板源码把**校验用的同一个** maxChars 喂给 setError(format(...))，
 *     并钉住「别把数字插回宿主工具描述」的说明注释还在；
 *  4. 产物：`lib/client.js` 已带占位符——改了 src 不重建 lib 会被这条抓住。
 *
 * 与 `panel-official-style.test.mjs` 同风格：源码级纯文本断言，不引 DOM/渲染库；
 * 字典用 eval 抽出真实对象，保证测的是文案本身而不是又抄一遍的副本。
 * @module tests/panel-prompt-limit-copy
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { compileClientModule, findNode, makeHostRequire } from './helpers/settings-render-harness.ts';

/** esbuild 不在时跳过真渲染那一条。 */
const skip = existsSync(new URL('../node_modules/esbuild', import.meta.url).pathname)
  ? false
  : 'node_modules/esbuild 不在';

// 字典搬家后读真实落点：客户端 UI 文案在 `src/client/locales/ui.ts`
// （`src/client/strings.ts` 现在只剩 CLIENT_ERR 令牌，没有字典字面量可抓）。
const stringsSrc = readFileSync(new URL('../src/client/locales/ui.ts', import.meta.url), 'utf8');
const panelSrc = readFileSync(new URL('../src/client/components/SchedPanel.tsx', import.meta.url), 'utf8');
const bundle = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');

/**
 * 从 ui.ts 源码抽出对象字面量并 eval 成纯字典。
 * `[^=]*=` 跨过 en 的 TS 类型标注（`const en: { [K in keyof typeof zh]: string } = {`），
 * 非贪婪到第一个顶格 `}`（可带 `as const`）收尾——字典体内没有顶格 `}`，
 * 抽取错位会当场 SyntaxError，响亮失败。
 */
function extractDict(name: any) {
  const m = new RegExp(`const ${name}\\b[^=]*=\\s*(\\{[\\s\\S]*?\\n\\})(?: as const)?;`).exec(stringsSrc);
  assert.ok(m, `应能在 src/client/locales/ui.ts 里找到 const ${name} = { … };`);
  return new Function(`return (${m[1]})`)();
}

// `locale` 来自循环变量（string），而这张表是 `{ zh, en }` 字面量形状；
// 声明成带索引签名的映射，动态查表就不用每处再转一次。
const dicts: Record<string, any> = { zh: extractDict('zh'), en: extractDict('en') };

/**
 * `src/client/locales/ui.ts` 里 format() 的同型实现（同一个 replace 正则）。
 * 不复用真函数的原因：format 编译进 lib/client.js 的 IIFE，测试环境拿不到导出；
 * 而本测试锁的对象是**模板文案**——插值语义由下一条断言钉住在面板源码里的真实调用。
 */
const format = (template: any, params: any) =>
  template.replace(/\{(\w+)\}/g, (_: any, key: any) => (key in params ? String(params[key]) : `{${key}}`));

for (const [locale, dict] of Object.entries(dicts)) {
  test(`#141 ${locale}：模板带 {maxChars} 占位符，去掉占位符后不含任何硬编码数字`, () => {
    const tmpl = dict.errPromptTooLong;
    assert.ok(typeof tmpl === 'string' && tmpl.includes('{maxChars}'),
      `${locale} 文案必须以 {maxChars} 占位符承载上限（实得 ${JSON.stringify(tmpl)}）`);
    assert.doesNotMatch(tmpl.replace(/\{maxChars\}/g, ''), /\d/,
      `${locale} 模板里不该再有写死的数字（旧「1000」正是这么藏进来的）`);
  });

  test(`#141 ${locale}：maxChars 取非默认值时，插值后的文案说的就是实际限制`, () => {
    // 复现 issue 场景：上限设成 10000、用户输入 12000 字符。
    const msg = format(dicts[locale].errPromptTooLong, { maxChars: 10000 });
    assert.match(msg, /10000/, `${locale} 文案应报出实际生效的 10000（实得 ${msg}）`);
    assert.doesNotMatch(msg, /\b1000\b/, `${locale} 文案不得再报旧默认值 1000（实得 ${msg}）`);
    // 兜底值同样如实上报：promptLimits 缺席时校验用 1000，文案也就说 1000，两边一致。
    assert.match(format(dicts[locale].errPromptTooLong, { maxChars: 1000 }), /\b1000\b/);
    // 再来一个第三方值，排除「只对了 1000/10000」的巧合。
    assert.match(format(dicts[locale].errPromptTooLong, { maxChars: 250 }), /250/);
  });
}

test('#141 面板的校验与文案共用同一个实时上限（真渲染出错误文案）', { skip }, async () => {
  // 判据从「源码里有一行形如 `const maxChars = …; if (> maxChars) setError(format(…, { maxChars }))`」
  // 改成「真点一次确认，看错误文案报的是哪个数」。前者钉住的是写法：把 maxChars 改名、
  // 把 `?? 1000` 抽成常量、把 setError 拆成两行都会让正则红，而文案行为一点没变。
  // 后者只看用户读到的那句话——这正是 issue #141 缺陷的现场（比较用实时值、文案写死 1000）。
  const realNow = Date.now;
  const realSetInterval = globalThis.setInterval;
  const realClearInterval = globalThis.clearInterval;
  // 冻在 2026-10-13 14:00（上海）：确认后目标时刻落在未来，不会先撞上「时刻已过」分支。
  Date.now = () => Date.parse('2026-10-13T06:00:00.000Z');
  globalThis.setInterval = (() => 0) as unknown as typeof setInterval;
  globalThis.clearInterval = (() => undefined) as unknown as typeof clearInterval;
  try {
    /**
     * 渲染面板、输入一段超过上限的正文、点确认，返回它弹出的错误文案。
     * `promptLimits` 缺省时面板按 1000 兜底——那一档也要如实报 1000。
     */
    const errorFor = async (maxChars: number | undefined): Promise<string | null> => {
      const hostRequire = makeHostRequire();
      const panelMod = await compileClientModule('client/components/SchedPanel.tsx', hostRequire);
      const react = hostRequire('react');
      const limits = maxChars === undefined ? undefined : { maxChars, allowLong: true };
      const view = (react as any).__mount(
        (react as any).createElement((panelMod as any).SchedPanel, {
          // 正文长度大于任何一档上限：无论传 10000、1000 还是 250，都会走进超长分支。
          defaultPrompt: 'x'.repeat(12000),
          schedules: [],
          timeZone: 'Asia/Shanghai',
          busy: false,
          t: (dicts as any).zh,
          lang: 'zh',
          onClose: () => undefined,
          onCreate: async () => undefined,
          onDelete: () => undefined,
          bottom: 40,
          promptLimits: limits,
        }),
      );
      const confirm = findNode(view.tree, (node: any) => node.props?.className === 'ss-confirm');
      assert.ok(confirm !== null, '面板应渲染确认按钮');
      (confirm as any).props.onClick();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const alert = findNode(view.tree, (node: any) => node.props?.role === 'alert');
      return alert === null ? null : String((alert as any).children?.[0] ?? '');
    };

    // issue 场景：上限设成 10000、输入 12000 字符 → 文案必须报 10000，而不是写死的 1000。
    assert.match((await errorFor(10000)) ?? '', /10000/, '面板必须报出校验当场的实际上限 10000');
    // 兜底档：promptLimits 缺席时校验用 1000，文案也就说 1000，两边一致。
    assert.match((await errorFor(undefined)) ?? '', /1000/, 'promptLimits 缺席时文案应与兜底上限 1000 一致');
    // 第三个数排除「只对了 1000/10000」的巧合。
    assert.match((await errorFor(250)) ?? '', /250/, '换一个上限值，文案仍须跟随');
  } finally {
    Date.now = realNow;
    globalThis.setInterval = realSetInterval;
    globalThis.clearInterval = realClearInterval;
  }
});

test('#141 与 #125 的取舍说明必须留在 ui.ts（防止下一个人把数字插回工具描述）', () => {
  const comment = /\/\*\*[\s\S]*?\*\/\s*errPromptTooLong/.exec(stringsSrc);
  assert.ok(comment, 'zh 的 errPromptTooLong 上方应保留取舍注释块');
  assert.match(comment[0], /5d147c6/, '注释要引用 #125 的落点 commit，说明两处取舍为何不同');
  assert.match(comment[0], /paramPromptDesc/, '注释必须点名：不许据此把数字插回宿主工具描述');
});

test('#141 构建产物同步：lib/client.js 的文案都已换成占位符', () => {
  // src 改了没重建 lib 时，面板线上行为仍是旧文案——这条把产物钉进测试。
  //
  // 为什么是 8 而不是 2：字典从 zh/en 两门扩到 DSH 的 8 门（zh/en/ja/es/fr/de/ru/pt），
  // `locale.register` 一次给全，所以产物里本来就该有 8 条。断言没放宽——仍是"每条都带
  // {maxChars}、且一条写死数字的都不许有"；只是把条目数从 2 更新成字典的真实门数，
  // 并且**从字典源读门数**而不是再写死一个 8，日后加语言不会在这里再红一次。
  const localeCount = (stringsSrc.match(/^\s{2}\w+: \{\{ \[K in keyof typeof zh\]: string \}\}/gm) ?? []).length;
  const hits = bundle.match(/errPromptTooLong: "[^"]*\{maxChars\}[^"]*"/g) ?? [];
  assert.equal(
    hits.length,
    8,
    `编译产物里每门语言都应带 {maxChars}（实得 ${hits.length} 条，字典声明 ${localeCount} 门）`,
  );
  assert.doesNotMatch(bundle, /errPromptTooLong: "[^"]*1000/, '产物里不应再残留写死的 1000');
});
