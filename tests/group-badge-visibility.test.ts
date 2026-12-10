/**
 * 「在分组徽标中显示定时任务」的齐全性契约（issue #83）。
 *
 * ## 这个文件在防什么
 *
 * dsh-group-status 的 PR #37 删掉了它 `Config` 里的 `showScheduledInBadge`，并把协议成员
 * `settingKey` 标为**废弃**（v1 仍接受、不报错，但对端不再读取）。于是那条「关掉定时任务
 * 提示」的开关**悬空**了：用户界面上再也找不到它，而协议只认一条规则——登记即显示，
 * 不注册即不显示。本仓的处置是把开关搬到自己的设置卡里，关掉时不登记 facet。
 *
 * 这条链子上有五个独立的地方需要说同一个名字：host `Config`、设置卡（interface / 字段联合 /
 * SECTIONS 行）、双语言字典、client 的读取处，以及 README 的配置表。**写错任何一处都不会报错**
 * ——宿主设置页照常渲染、facet 照常登记，只是那个开关从此失灵。所以这里逐处钉住，
 * 并检查旧的对端字段名（`showScheduledInBadge`）与废弃的 `settingKey` 在代码体里彻底消失。
 *
 * 判代码体不判注释：本仓的注释需要解释「曾经有过 settingKey、为什么删」，那些句子提到旧名
 * 是**正确**的，用全文正则会被自己的说明打挂（同 `long-prompt-settings.test.mjs` 的处置）。
 * @module tests/group-badge-visibility
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTranspiledTree } from '../scripts/transpile-module.mjs';

// 从 src/ 读而不是从 lib/ 读：该模块只被客户端用，tsconfig.client.json 是 noEmit、tsconfig.json 又 exclude 了 src/client，lib/ 下没有它的产物。
const { GROUP_BADGE_SETTING_KEY, isGroupBadgeVisible } = await loadTranspiledTree('src/client/schedule-facet.ts');

const host = () => readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8');
const card = () => readFileSync(new URL('../src/client/components/SchedulerSettingsCard.tsx', import.meta.url), 'utf8');
// 设置卡词条搬家：原先内联在 `src/client/index.tsx` 的 `locale.register(NS, {zh, en})`，
// 现在在 `src/client/locales/settings.ts`（8 门各一份）。`index.tsx` 只剩 `mergedFor()` 调用，
// 在那里读字典只会得到"找不到"的假红。
const dictFile = () => readFileSync(new URL('../src/client/locales/settings.ts', import.meta.url), 'utf8');
// 与字典无关的那些断言仍在读入口源码本身（两条设置轨道的接线、facet 的 settingKey）：
// 它们锁的是 `index.tsx` 里的**胶面**，不是文案，所以读的仍是 `index.tsx`。
const client = () => readFileSync(new URL('../src/client/index.tsx', import.meta.url), 'utf8');
const facetGlue = () => readFileSync(new URL('../src/client/group-status-facet.ts', import.meta.url), 'utf8');
const logic = () => readFileSync(new URL('../src/client/schedule-facet.ts', import.meta.url), 'utf8');
const readme = (file: any) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

/** 剥掉块注释与行注释，只留代码体（同 `group-status-facet.test.mjs` 的 `codeOf`）。 */
function codeOf(src: any) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

/**
 * 取 `zh` / `en` 那**一个**字典对象的源码。
 *
 * 位置随结构迁移改过一次，判据没变：原先内联在 `index.tsx` 的 `locale.register` 里（缩进
 * 6 空格），现在在 `src/client/locales/settings.ts`（顶格）。收尾仍按该字典自己的 `};`
 * 截断，不能一直取到文件尾——那样 zh 的窗口会把 en 整块包进来，同名 key 被英文盖掉。
 *
 * `en` 带映射类型标注（`const en: { [K in keyof typeof zh]: string } = {`），所以不能
 * 只认 `= {` 一种形状，用 `[^=]*=` 跨过类型标注。
 */
function dictSource(src: any, lang: any) {
  const m = new RegExp(`\\n(?:export )?const ${lang}\\b[^=\\n]*=\\s*\\{`).exec(src);
  assert.ok(m !== null, `settings.ts 源码里找不到 ${lang} 字典`);
  const start = m.index ?? 0;
  const close = src.slice(start + 1).search(/^\};$/m);
  assert.notEqual(close, -1, `${lang} 字典找不到收尾`);
  return src.slice(start, start + 1 + close);
}

// ── 1. 名字必须同源 ────────────────────────────────────────────────────────────────

test('字段名三处一致：常量、host Config、设置卡', () => {
  assert.equal(GROUP_BADGE_SETTING_KEY, 'showInGroupBadge');
  // host：默认开，且必须是 s.boolean()（0.2.0 的表单只认 Config 上的声明）。
  assert.match(host(), /showInGroupBadge: s\.boolean\(\)\.default\(true\)/);
  // 设置卡：存储形状 + SECTIONS 行都得到，缺任一处就是「设置页里没有这一行」。
  assert.match(card(), /showInGroupBadge\?: boolean/);
  assert.match(card(), /key: 'showInGroupBadge'/);
  assert.match(codeOf(client()), /isGroupBadgeVisible\(scope\.getSnapshot\(\)\)/, '两条轨道都必须走同一个判定函数');
  assert.match(codeOf(logic()), /value\[GROUP_BADGE_SETTING_KEY\] !== false/, '读取处必须用同一个常量，且只有显式 false 才算关');
});

test('设置卡把这一行归入布尔联合，默认值与 host 一致（true）', () => {
  const c = card();
  assert.match(c, /'showButton' \| 'showInGroupBadge' \| 'confirmDelivery'/, '必须挂在 boolean 字段的 key 联合里');
  const block = c.slice(c.indexOf("key: 'showInGroupBadge'"));
  assert.match(block.slice(0, 400), /defaultValue: true/, '默认值与 Config 的 default(true) 同源');
  assert.match(block.slice(0, 400), /labelKey: 'showInGroupBadgeLabel'/);
  assert.match(block.slice(0, 400), /hintKey: 'showInGroupBadgeHint'/);
});

test('中英字典都有这一行的 label 与 hint，且取值非空', () => {
  const src = dictFile();
  for (const lang of ['zh', 'en']) {
    const dict = dictSource(src, lang);
    for (const key of ['showInGroupBadgeLabel', 'showInGroupBadgeHint']) {
      // 缩进从 8 空格变 2 空格（字典从 `locale.register` 内联挪到独立文件的顶格对象）。
      const m = dict.match(new RegExp(`\\n\\s{2}${key}:\\s*\\n?\\s*'((?:[^'\\\\]|\\\\.)*)'`));
      assert.ok(m !== null, `${lang} 字典缺 ${key}`);
      assert.ok(m[1].trim().length > 0, `${lang} 的 ${key} 是空串`);
    }
  }
});

// ── 2. 废弃字段必须彻底退出代码体 ──────────────────────────────────────────────────

test('交给对端的 facet 里没有 settingKey，也没有对端已删除的字段名', () => {
  // 只看代码体：注释里必须解释「曾经有 settingKey、为什么删」，那些句子提到旧名是对的。
  for (const [label, src] of [['facet 胶面', facetGlue()], ['纯逻辑面', logic()]]) {
    const code = codeOf(src);
    assert.doesNotMatch(code, /settingKey/, `${label} 的代码体里仍出现 settingKey：要么还在交给对端，要么还在读它`);
    assert.doesNotMatch(code, /showScheduledInBadge/, `${label} 仍挂着对端 #37 删掉的那个字段名`);
  }
  const rest = [host(), card(), client()].map(codeOf).join('\n');
  assert.doesNotMatch(rest, /showScheduledInBadge/, '对端删掉的字段名不得再出现在本仓代码体里');
});

// ── 3. 显隐只能由本插件执行 ────────────────────────────────────────────────────────

test('gate 挂在两条设置轨道上，且跟着订阅刷新（保存即生效，不靠刷新页面）', () => {
  const code = codeOf(client());
  // 判据从「数同一行抄了两遍」改成分层守：
  //  1. 两条轨道各调一次接线函数（少一次 = 另一代 harness 的开关是摆设）；
  //  2. 接线函数体内四条挂载各一次（多一次 = 挂两份）；
  //  3. 接线函数**之外**不得再出现任何一条（这条才真正守住「两条轨道只差 scope 来源」，
  //     比原来的计数强：后来者想给某一条轨道单独加一步，会在这里被拦下）。
  assert.equal(
    (code.match(/mountSettingsRail\(scope\);/g) ?? []).length,
    2,
    '旧 settingsScope 与新 configForms 两条轨道都必须接上：只接一条，另一代 harness 的开关就是摆设',
  );
  const rail = code.slice(code.indexOf('const mountSettingsRail ='));
  const railBody = rail.slice(0, rail.indexOf('\n  };'));
  assert.notEqual(railBody.length, 0, '没截取到 mountSettingsRail 的函数体，后面的断言会退化成永真');
  for (const call of [
    'attachClockIconStyle(scope)',
    'attachBadgeVisibility(scope)',
    // 按钮挂载从 `mountComposer` 改名为 `attachComposerPlacement`：它现在不只挂一次，
    // 还要订阅 `buttonPlacement` 并在档位变化时 dispose 重注册（见 index.tsx 的注释）。
    // 名字变了但约束不变——两条轨道都必须各接一次，否则某一代 harness 上按钮位置换不动。
    'attachComposerPlacement(scope)',
    'mountMarker(scope)',
  ]) {
    // `(scope)` 在正则里是捕获组，必须转义成字面量，否则这条断言会永真地「不命中」。
    const literal = new RegExp(`${call.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')};`, 'g');
    assert.equal(
      (railBody.match(literal) ?? []).length,
      1,
      `${call} 在接线函数体内必须恰好一次`,
    );
    const outside = code.replace(railBody, '');
    assert.doesNotMatch(
      outside,
      literal,
      `${call} 不得出现在接线函数之外：那等于给某一条轨道单独加了接线`,
    );
  }
  assert.match(code, /scope\.subscribe\(\(\) => facetMount\.refresh\(\)\)/, '必须订阅设置变更');
  assert.match(code, /enabled: \(\) => getShowInGroupBadge\(\)/, '登记面必须现读开关，而不是 apply 时读一次');
});

test('判定只有显式 false 才算关：缺省 / loading / 非布尔一律显示', () => {
  assert.equal(isGroupBadgeVisible({ status: 'ready', value: { showInGroupBadge: false } }), false);
  assert.equal(isGroupBadgeVisible({ status: 'ready', value: { showInGroupBadge: true } }), true);
  assert.equal(isGroupBadgeVisible({ status: 'ready', value: {} }), true, '字段缺失按 schema 默认（显示）');
  assert.equal(isGroupBadgeVisible({ status: 'ready', value: { showInGroupBadge: 'false' } }), true, '非布尔不得当成关闭');
  assert.equal(isGroupBadgeVisible({ status: 'ready' }), true, '整个 value 都没有也按显示');
  assert.equal(isGroupBadgeVisible({ status: 'loading', value: { showInGroupBadge: false } }), true, '还没读到设置就关掉徽标，是拿「我看不见」冒充「用户不要」');
  assert.equal(isGroupBadgeVisible({ status: 'unavailable', value: { showInGroupBadge: false } }), true);
});

test('登记/注销的幂等由 mount 控制器保证（refresh 反复调用不登记出两份）', () => {
  const code = codeOf(facetGlue());
  assert.match(code, /if \(unregister === undefined\) unregister = registerLaterScheduleFacet\(input\);/);
  assert.match(code, /const detach = \(\): void => \{/, '注销必须只有一条路径');
  // dispose 复用同一个 detach：卸载时「关着」与「开着」都只需要一次注销，且不会重入。
  assert.match(code, /dispose: detach,/);
});

// ── 4. 文档别漂 ────────────────────────────────────────────────────────────────────

test('README 两份语言各列了这一行（设置页里有、文档里没有 = 指引不可达）', () => {
  assert.match(readme('README.md'), /\| 在分组徽标中显示定时任务 \|/);
  assert.match(readme('README.en.md'), /\| Show scheduled in group badge \|/);
});
