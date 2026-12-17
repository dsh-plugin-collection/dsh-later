/**
 * 插话投递设置的静态契约测试。
 *
 * 这组断言刻意做成「源码级」而非渲染级：设置卡片是 React 组件，测试环境不引入
 * DOM/渲染库（仓库既有的 client 测试也都是源码级，见 client-command-outcome）。
 * 目的不是覆盖渲染细节，而是锁住几个**容易在后续改动中悄悄丢失**的约定：
 *
 *  1. 三个新字段在 host schema、host 类型、client 类型三处都齐全（漏一处就静默失效）；
 *  2. 默认值是安全侧（followup / 确认开 / 未确认保留）；
 *  3. steer 的风险提示是**常驻**且在确认关闭时改口径（不能退化成 tooltip 或固定文案）；
 *  4. dock 的未确认提示走**投影对账**，而不是依赖命令返回值（框架只回 matched）。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Config } from '../lib/index.js';
import { loadTranspiledTree } from '../scripts/transpile-module.mjs';
import { compileClientModule, fieldControl, findNode, makeHostRequire } from './helpers/settings-render-harness.ts';

const read = (rel: any) => readFileSync(new URL(`../src/${rel}`, import.meta.url), 'utf8');

/** esbuild 不在时跳过真渲染那几条。 */
const skip = existsSync(new URL('../node_modules/esbuild', import.meta.url).pathname)
  ? false
  : 'node_modules/esbuild 不在';

/** 恒 ready、可写的设置 namespace（真渲染用）。 */
function readyScope(value: Record<string, unknown> = {}) {
  return {
    getSnapshot: () => ({ status: 'ready', value, base: {}, user: {}, writable: true }),
    subscribe: () => () => undefined,
    set: async () => undefined,
    unset: async () => undefined,
  };
}

test('host settings schema 含三字段且默认为安全侧（读 Config 的声明值）', () => {
  // 判据从「`index.ts` 里那三行 `s.union([...]).default(...)` 的写法」改成「Config 这个
  // schema 对象真的声明了什么」。设置页表单、`base` 与 `pick` 都从这份声明生成；用
  // `s.union([s.const(…)])` 还是 `s.const(…).default(…)` 是写法，枚举集合与缺省值才是契约。
  const dict = (Config as any).dict ?? {};
  const steer = dict.steerDelivery;
  const confirm = dict.confirmDelivery;
  const unconfirmed = dict.onUnconfirmed;
  assert.ok(steer !== undefined && confirm !== undefined && unconfirmed !== undefined,
    'Config 必须声明 steerDelivery / confirmDelivery / onUnconfirmed 三字段');
  assert.equal(steer.meta?.default, 'followup', 'steerDelivery 的缺省必须是安全侧 followup，不是 steer');
  assert.equal(confirm.meta?.default, true, 'confirmDelivery 缺省必须开（关掉等于放弃送达核对）');
  assert.equal(unconfirmed.meta?.default, 'keep', 'onUnconfirmed 缺省必须保留可重试，不是丢弃');
  // 枚举集合：合法取值（非法值会被 schemastery 直接拒，见下一条）。
  assert.deepEqual(
    allowedValues(steer), ['followup', 'steer'],
    `steerDelivery 的合法取值应恰好是 followup / steer，实际 ${JSON.stringify(allowedValues(steer))}`,
  );
  assert.deepEqual(
    allowedValues(unconfirmed), ['keep', 'discard'],
    `onUnconfirmed 的合法取值应恰好是 keep / discard，实际 ${JSON.stringify(allowedValues(unconfirmed))}`,
  );
  assert.equal(confirm.type, 'boolean', 'confirmDelivery 必须是布尔');
});

/**
 * 从一个 schemastery 字段的**校验消息**里读出合法取值集合。
 *
 * 不读 `meta.dict`：union 的成员表在 `meta` 里是内部形状（`s.const('followup')` 编成什么
 * 由 schemastery 决定，不是本仓的契约）。这里用「喂一个必然非法的值，让校验器自己说出它
 * 接受哪些」——那是用户配错时也会看到的那句话，属于**可观察行为**，不是实现细节。
 */
function allowedValues(field: any): string[] {
  let message = '';
  try {
    (Config as any)({ });
  } catch {
    /* 空对象是合法的，不会抛 */
  }
  try {
    // 走 schema 自身的校验入口（schemastery 的 `.call` 即校验）。
    field(String.raw`__bogus__`);
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  // schemastery 把枚举值渲染成双引号（`expected "followup" | "steer"`），单引号也认。
  return [...message.matchAll(/["']([^"']+)["']/g)]
    .map((match) => match[1] as string)
    // 报错句子里还引用了我们喂进去的那个非法值，它不是 schema 接受的取值。
    .filter((value) => value !== '__bogus__');
}

test('host 非法值回落安全侧（不得把未知值当 steer / discard）', () => {
  const src = read('index.ts');
  // 只认精确的 'steer' / 'discard'，其余一律走默认
  assert.match(src, /steerDelivery: value\?\.steerDelivery === 'steer' \? 'steer' : 'followup'/);
  assert.match(src, /onUnconfirmed: value\?\.onUnconfirmed === 'discard' \? 'discard' : 'keep'/);
  assert.match(src, /confirmDelivery: value\?\.confirmDelivery !== false/);
});

test('卡片真的渲染出三个字段控件，且枚举选项与 schema 一致', { skip }, async () => {
  // 判据从「源码里有 `key: 'steerDelivery'` 这行文本」改成「卡片渲染出 id=ss-steerDelivery
  // 的控件」。前者漏掉的正是它本该挡住的缺陷：key 写对了但字段没进 `SECTIONS`，
  // 渲染结果里根本没有这一行——正则照样绿。选项集合同理，从自绘下拉点开后读 option 的值。
  const { view, dict } = await mountCard({});
  for (const key of ['steerDelivery', 'confirmDelivery', 'onUnconfirmed']) {
    assert.ok(fieldControl(view.tree, key) !== null, `卡片没有渲染出 ${key} 的控件（SECTIONS 漏了这一行？）`);
  }
  for (const [key, expected] of [['steerDelivery', ['followup', 'steer']], ['onUnconfirmed', ['keep', 'discard']]] as const) {
    const trigger = fieldControl(view.tree, key) as any;
    assert.equal(trigger.props?.role, 'combobox', `${key} 是自绘 combobox 下拉`);
    (trigger.props?.onClick as () => void)();
    const listbox = ((): any => {
      let found: any = null;
      const walk = (node: any): void => {
        if (found !== null || node === null || typeof node !== 'object' || !('type' in node)) return;
        if (node.props?.role === 'listbox' && node.props?.id === `ss-${key}-listbox`) found = node;
        for (const child of node.children ?? []) walk(child);
      };
      walk(view.tree);
      return found;
    })();
    assert.ok(listbox !== null, `${key} 点开后应有自己的 listbox`);
    const options: string[] = [];
    const walk = (node: any): void => {
      if (node === null || typeof node !== 'object' || !('type' in node)) return;
      if (node.props?.role === 'option') options.push(String(node.props['data-value'] ?? ''));
      for (const child of node.children ?? []) walk(child);
    };
    walk(listbox);
    assert.deepEqual(options, [...expected], `${key} 下拉的选项应是 ${expected.join(' / ')}，实际 ${JSON.stringify(options)}`);
  }
  // 选项文案走字典（key 名即本测的 t()），所以缺键在这里也会显形。
  assert.equal(dict.zh.steerDeliveryOption_followup !== undefined, true, 'followup 选项文案缺失');
  assert.equal(dict.zh.steerDeliveryOption_steer !== undefined, true, 'steer 选项文案缺失');
});

/**
 * 真渲染一次设置卡，返回树与它用的字典。
 *
 * 字典用 `t: (key) => key`，于是「控件里的文案」就是词条 key 本身——本文件要验的是
 * 「哪一条词条被用上」，不是译文。
 */
async function mountCard(value: Record<string, unknown> = {}) {
  const hostRequire = makeHostRequire();
  const cardMod = await compileClientModule('client/components/SchedulerSettingsCard.tsx', hostRequire);
  const react = hostRequire('react') as any;
  const dict = await loadTranspiledTree('src/client/locales/settings.ts');
  const view = react.__mount(
    react.createElement((cardMod as any).SchedulerSettingsCard, {
      scope: readyScope(value),
      t: (key: string) => key,
      surface: 'settings',
    }),
  );
  return { view, dict };
}

test('steer 风险提示是常驻段落，且口径随「投递确认」切换（看渲染结果）', { skip }, async () => {
  // 判据从「源码里出现过 ss-card-risk / steerRiskGuarded 这些词」改成「渲染出来的是
  // 哪一种形态」：原来的正则对「把它改成 title 属性」和「文案不随开关变化」这两种真回归
  // 完全失明——词都还在，行为已经变了。
  //
  // ① confirmDelivery 开（默认）→ steer 档位下提示「有核对」的那一版。
  const guarded = await mountCard({ steerDelivery: 'steer' });
  const guardedNode = riskNode(guarded.view.tree);
  assert.ok(guardedNode !== null, 'steer 档位下必须渲染出风险提示（不能只在某项 hover 时才出现）');
  assert.equal(String(guardedNode!.children?.[0] ?? ''), 'steerRiskGuarded', '投递确认开着时用「已核对」文案');
  // ② 关掉投递确认 → 同一位置换口径（这就是「常驻且会变」，不是两条各写一遍固定文案）。
  const unguarded = await mountCard({ steerDelivery: 'steer', confirmDelivery: false });
  const unguardedNode = riskNode(unguarded.view.tree);
  assert.equal(String(unguardedNode!.children?.[0] ?? ''), 'steerRiskUnguarded', '关掉确认后必须换成「无核对」文案');
  // ③ 不选 steer 时不该有这条提示（提示只在真正有风险时出现）。
  const followup = await mountCard({});
  assert.equal(riskNode(followup.view.tree), null, 'followup 档位不该渲染 steer 风险提示');
});

/** 风险提示必须是 `role=status` 的段落（不是 title / tooltip）。 */
function riskNode(tree: unknown): any {
  const node = findNode(tree as any, (candidate: any) => String(candidate.props?.className ?? '').includes('ss-card-risk'));
  if (node === null) return null;
  assert.equal(node.props?.role, 'status', '风险提示必须常驻可见（role=status 段落），不能退回 title 提示');
  return node;
}

test('这些词条在 8 门字典里都齐，且非 zh 不与 zh 逐字相同', { skip }, async () => {
  // 判据从「整文件里某 key 出现恰好 2 次」改成「从**运行期字典对象**里逐门读值」。
  // 原写法有两个假绿/假红：字典扩到 8 门后「恰好 2 次」必然误红（其它文件里已经为此
  // 写过补丁）；而把某门的值写成常量引用（`steerRiskGuarded: zh.steerRiskGuarded`）
  // 仍然是一处 key、计数照样是 2，漏翻看不出来。逐门读值才量得到「这一门到底有没有」。
  const { dict } = await mountCard({});
  const keys = [
    'steerDeliveryLabel',
    'steerDeliveryOption_followup',
    'steerDeliveryOption_steer',
    'confirmDeliveryLabel',
    'onUnconfirmedLabel',
    'onUnconfirmedOption_keep',
    'onUnconfirmedOption_discard',
    'steerRiskGuarded',
    'steerRiskUnguarded',
    'discardRisk',
  ];
  const zh = dict.settingsDicts.zh;
  for (const locale of Object.keys(dict.settingsDicts)) {
    const table = dict.settingsDicts[locale];
    for (const key of keys) {
      assert.equal(typeof table[key], 'string', `${locale} 缺 ${key}（漏译会静默回落到 en，界面上看不出来）`);
      assert.ok(String(table[key]).trim().length > 0, `${locale} 的 ${key} 是空串`);
      if (locale !== 'zh') {
        // 判「漏翻」用「与 zh 逐字相同」，不用「含汉字」：日文正常使用汉字。
        assert.notEqual(table[key], zh[key], `${locale} 的 ${key} 与 zh 逐字相同，疑似漏翻`);
      }
    }
  }
});

test('dock 的未确认提示走投影对账（不依赖命令返回值）', () => {
  const src = read('client/components/ScheduleDock.tsx');
  // 观察窗常量必须大于宿主侧确认预算，否则会在宿主判定前就下结论
  assert.match(src, /STEER_CONFIRM_WINDOW_MS = 2600/);
  assert.match(src, /steerUnconfirmed/);
  assert.match(src, /ss-dock-steer-warn/);
  assert.match(src, /handleSteerRetry/);
  // 不得从命令结果里读业务码（框架只回 matched）
  assert.doesNotMatch(src, /outcome\.code/, '不得依赖命令返回值里的业务码');
});

test('dock 文案齐备', () => {
  // dock UI 词条搬家：`client/strings.ts` 现在只放 CLIENT_ERR 令牌，字典在
  // `client/locales/ui.ts`。这两条是 dock 词条，取 8 门里各自的 zh/en 两份——
  // 字典扩到 8 门后同一个 key 共出现 8 次，所以这里按「zh 一条 + en 一条」精确计数，
  // 而不是继续要求整文件恰好 2 次（那会把扩语言误判成回归）。
  const src = read('client/locales/ui.ts');
  const zhBlock = src.slice(src.indexOf('export const zh = {'), src.indexOf('} as const;'));
  const enBlock = src.slice(src.indexOf('const en: { [K in keyof typeof zh]: string } = {'));
  for (const key of ['steerUnconfirmed', 'steerRetry']) {
    const zhHits = zhBlock.split(`${key}:`).length - 1;
    const enHits = enBlock.split(`${key}:`).length - 1;
    assert.equal(zhHits, 1, `${key} 在 zh 字典里应恰好一份，实际 ${zhHits} 份`);
    assert.equal(enHits, 1, `${key} 在 en 字典里应恰好一份，实际 ${enHits} 份`);
  }
});

test('布尔字段用官方 toggle switch（不渲染开/关文案）', () => {
  const src = read('client/components/SchedulerSettingsCard.tsx');
  // 布尔字段改为 toggle switch（role="switch"），不再用 select + 开/关文案
  assert.match(src, /role="switch"/);
  assert.match(src, /aria-checked=\{checked\}/);
  assert.doesNotMatch(src, /<option value="true">\{t\('optionOn'\)\}/, '不得硬编码共用开文案');
});

test('delivery.ts 不监听核心运行时事件（避免与核心时序隐性耦合）', () => {
  const src = read('delivery.ts');
  // 只看**代码**，不看注释：注释里正当地解释了 inbox/claimed 的机制。
  const code = src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('//'))
    .join('\n');
  assert.doesNotMatch(code, /inbox\/claimed/);
  assert.doesNotMatch(code, /request\/header/);
  assert.doesNotMatch(code, /\.on\(/, '不得订阅核心事件');
  // 判据是读日志
  assert.match(code, /readOwnEvents/);
});
