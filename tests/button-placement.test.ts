/**
 * 门禁：定时按钮「挂哪一侧」的两档实现（`buttonPlacement`）。
 *
 * ## 为什么这条测试必须存在
 *
 * 这个特性的失败方式全都**不报错**：
 *  - 档位解析写成恒 `right` → 设置里选了 left，界面纹丝不动，没有红也没有日志；
 *  - 切档时只 `order` / CSS 挪位 → 按钮留在原插槽，因为落点由宿主 `renderSlot`
 *    的调用位置决定，改不了父节点；
 *  - 切档时先挂新的再撤旧的 → 同一 `id: 'later'` 在宿主 ledger 里出现两份，
 *    撤旧那一步可能把刚挂的那份摘掉，表现为「拨两次开关按钮才消失/才出现」；
 *  - 设置卡加了 field 但没加进 `Config` → 0.2.0 上设置页根本不生成该字段
 *    （那条由 `settings-schema-coverage` 与 `upstream-compat` 双向守，不在此重复）。
 *
 * 所以这里钉三件事：**解析口径**、**两档→插槽映射**、**切档的 dispose-再注册顺序**。
 *
 * ## 为什么不渲染 React
 *
 * 纯逻辑与挂载顺序都能从源码结构上判定（本仓 `bubble-marker` 一族的既有做法：
 * `loadTranspiledTree` 现场编译，跑决策表）。真机行为另由 GUI 验收覆盖。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTranspiledTree } from '../scripts/transpile-module.mjs';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts: string[]): string => readFileSync(path.join(repoRoot, ...parts), 'utf8');

// ── 1. 纯逻辑：档位解析与插槽映射 ────────────────────────────────────────────────

test('档位解析：只认 left，其余一律回 right（缺失/非法/未就绪都不改界面）', async () => {
  const mod = await loadTranspiledTree('src/client/button-placement.ts');
  const { resolveButtonPlacement, DEFAULT_BUTTON_PLACEMENT } = mod;

  assert.equal(DEFAULT_BUTTON_PLACEMENT, 'right', '默认档位必须是 right：那是本插件的历史行为，改默认等于替用户改界面');

  assert.equal(resolveButtonPlacement({ status: 'ready', value: { buttonPlacement: 'left' } }), 'left');
  assert.equal(resolveButtonPlacement({ status: 'ready', value: { buttonPlacement: 'right' } }), 'right');

  // 非法与缺失一律回默认，且**不得**因为「读不到」就把界面挪走。
  for (const value of [undefined, null, 'left', 42, {}, { buttonPlacement: 'middle' }, { buttonPlacement: null }]) {
    assert.equal(
      resolveButtonPlacement({ status: 'ready', value }),
      'right',
      `value=${JSON.stringify(value)} 必须回 right（非法值不得改变按钮位置）`,
    );
  }
  // 未就绪（loading / unavailable）：同样回默认，绝不回 left。
  for (const status of ['loading', 'unavailable']) {
    assert.equal(resolveButtonPlacement({ status, value: { buttonPlacement: 'left' } }), 'right');
    assert.equal(resolveButtonPlacement({ status }), 'right');
  }
});

test('两档各映到一个真实存在的宿主插槽，且不重叠', async () => {
  const mod = await loadTranspiledTree('src/client/button-placement.ts');
  const { BUTTON_PLACEMENT_SLOTS } = mod;

  assert.deepEqual(
    Object.keys(BUTTON_PLACEMENT_SLOTS).sort(),
    ['left', 'right'],
    '只做两档。第三档（conversation.input.activity）是 single 槽、会被别的插件抢占，不适合常驻按钮',
  );
  assert.equal(BUTTON_PLACEMENT_SLOTS.right, 'conversation.input.right', 'right 档必须对应宿主既有的右侧插槽');
  assert.equal(BUTTON_PLACEMENT_SLOTS.left, 'conversation.input.left', 'left 档必须对应宿主既有的左侧插槽');
  for (const [k, v] of Object.entries(BUTTON_PLACEMENT_SLOTS)) {
    assert.match(v, /^conversation\.input\.(left|right)$/, `${k} 档的插槽名必须是宿主的 input 插槽，不能自造`);
  }
});

// ── 2. 挂载器：切档必须 dispose 再注册，且顺序不能反 ──────────────────────────────

test('切档走 dispose → 注册，且顺序不能颠倒', () => {
  const src = read('src', 'client', 'index.tsx');
  const start = src.indexOf('const syncComposerMount =');
  assert.notEqual(start, -1, '找不到 syncComposerMount —— 挂载器被改名了，这条测试需要同步');
  const body = src.slice(start, src.indexOf('\n  };', start));
  assert.ok(body.length > 200, '没截取到函数体，后面的断言会退化成永真');

  // 判据 1：旧条目的 dispose 必须在注册**之前**被调用。
  const disposeAt = body.indexOf('disposeComposer?.()');
  const injectAt = body.indexOf('ctx.slots.inject(');
  assert.notEqual(disposeAt, -1, '切档必须先调 disposeComposer?.()，否则旧档位那颗按钮留在 DOM 上');
  assert.notEqual(injectAt, -1, '切档必须重新注册条目（换插槽），不能靠 CSS 挪');
  assert.ok(
    disposeAt < injectAt,
    '顺序错了：先挂新的再撤旧的，同一 id 在宿主 ledger 里会有两份，撤旧可能把刚挂的那份摘掉',
  );

  // 判据 2：必须真的 dispose，不是「注册后假装不在」。
  assert.match(body, /typeof dispose === 'function'/, 'inject 的返回值要收成 dispose 句柄，供下次切档使用');

  // 判据 3：插槽名来自映射表，不是硬编码某一侧——硬编码会让另一档永远不生效。
  // 映射发生在 `wantedComposerSlot()`（syncComposerMount 只消费它算出的结果）。
  const wantedStart = src.indexOf('const wantedComposerSlot =');
  assert.notEqual(wantedStart, -1, '找不到 wantedComposerSlot —— 档位→插槽的映射被搬走了');
  const wantedBody = src.slice(wantedStart, src.indexOf(';', wantedStart));
  assert.match(wantedBody, /BUTTON_PLACEMENT_SLOTS\[/, '插槽必须由 BUTTON_PLACEMENT_SLOTS 按档位取，不得写死');
  assert.match(wantedBody, /resolveButtonPlacement/, '档位必须经解析函数得到，不得内联字面量');
  // 整个挂载器（两个函数）都不得出现写死的插槽字符串。
  assert.doesNotMatch(
    body + wantedBody,
    /'conversation\.input\.(left|right)'/,
    '不得硬编码插槽字符串——那等于把档位又写死回一侧',
  );
});

test('档位变化要订阅，不能只在绑定时读一次', () => {
  const src = read('src', 'client', 'index.tsx');
  const start = src.indexOf('const attachComposerPlacement =');
  assert.notEqual(start, -1, '找不到 attachComposerPlacement');
  const body = src.slice(start, src.indexOf('\n  };', start));

  assert.match(
    body,
    /scope\.subscribe\(\(\) => syncComposerMount\(scope\)\)/,
    '必须订阅设置变更：设置页保存后 apply 不会再跑，没有订阅就得刷新页面才换位置',
  );
  // 绑定这一刻的快照可能已经是 left（用户上次就选了），所以必须立刻重判一次。
  assert.match(body, /syncComposerMount\(scope\);/, '绑定时必须立刻按真实档位挂一次');
});

test('开关与位置是两条独立的接线，不合并成一条 effect', () => {
  const src = read('src', 'client', 'index.tsx');
  const rail = src.slice(src.indexOf('const mountSettingsRail ='));
  const railBody = rail.slice(0, rail.indexOf('\n  };'));
  assert.match(railBody, /attachPresence\(scope\);/, 'presence 开关必须接上');
  assert.match(railBody, /attachComposerPlacement\(scope\);/, '按钮位置必须接上');
  // 两者合并会让「开关不灵」与「位置不换」两种故障表现混在一起，排查时分不出来。
  assert.doesNotMatch(
    railBody,
    /syncPresenceMount[\s\S]{0,40}syncComposerMount\(/,
    '不得把 presence 与按钮位置合成一条接线',
  );
});

// ── 3. 设置面：卡、Config、字典三方对齐 ──────────────────────────────────────────

test('Config 声明了 buttonPlacement，默认 right，且不写进 volatile 之外的地方', () => {
  const src = read('src', 'index.ts');
  assert.match(
    src,
    /buttonPlacement: s\n\s*\.union\(\[s\.const\('right'\), s\.const\('left'\)\]\)\n\s*\.default\('right'\)/,
    'schema 必须是 [right, left] 两档、default(right)：顺序决定了表单里的选项顺序',
  );
});

test('设置卡的字段与 Config 同档位、同默认值', () => {
  const card = read('src', 'client', 'components', 'SchedulerSettingsCard.tsx');
  const block = card.slice(card.indexOf("key: 'buttonPlacement'"));
  assert.ok(block.length > 0, '设置卡里没有 buttonPlacement 这一行');
  const field = block.slice(0, 500);
  assert.match(field, /options: \['right', 'left'\]/, '设置卡的 options 必须与 Config 的取值一致（顺序也要一致）');
  assert.match(field, /defaultValue: 'right'/, "设置卡默认值必须与 schema 的 default('right') 同源");
  assert.match(field, /labelKey: 'buttonPlacementLabel'/, '必须挂 label 文案键');
  assert.match(field, /hintKey: 'buttonPlacementHint'/, '必须挂 hint 文案键（两档差别只靠文字说明）');
  // 存储形态也要有，否则卡片拿不到初值、只显示 defaultValue。
  assert.match(card, /buttonPlacement\?: 'left' \| 'right';/, 'SchedulerSettings 存储形态必须有这一项');
});

test('8 门字典都有 label / hint / 两个选项文案，且非空、非 zh 不逐字照抄', async () => {
  const settings = await loadTranspiledTree('src/client/locales/settings.ts');
  const keys = [
    'buttonPlacementLabel',
    'buttonPlacementHint',
    'buttonPlacementOption_right',
    'buttonPlacementOption_left',
  ];
  const zh = settings.settingsDicts.zh;
  for (const key of keys) {
    assert.equal(typeof zh[key], 'string', `zh 缺 ${key}`);
    assert.ok(zh[key].trim().length > 0, `zh 的 ${key} 是空串`);
  }
  for (const id of Object.keys(settings.settingsDicts)) {
    const dict = settings.settingsDicts[id];
    for (const key of keys) {
      assert.equal(typeof dict[key], 'string', `${id} 缺 ${key} —— 宿主回退链会把裸键名给用户看`);
      assert.ok(dict[key].trim().length > 0, `${id} 的 ${key} 是空串`);
      if (id !== 'zh') {
        assert.notEqual(dict[key], zh[key], `${id} 的 ${key} 与 zh 逐字相同，疑似漏翻`);
      }
    }
  }
});

// ── 4. 解析结果确实进了运行时 ────────────────────────────────────────────────────

test('useSchedulerSettings 把档位带进运行时，且两条降级路径都回默认', () => {
  const src = read('src', 'client', 'hooks', 'useSchedulerSettings.ts');
  assert.match(src, /buttonPlacement: ButtonPlacement/, '解析结果类型里必须有这一项');
  // 未就绪 / 无 scope 的两条回退都必须给默认档位，不能给 left。
  const defaults = (src.match(/buttonPlacement: DEFAULT_BUTTON_PLACEMENT/g) ?? []).length;
  assert.ok(defaults >= 2, `两条降级路径都该给 DEFAULT_BUTTON_PLACEMENT（实际 ${defaults} 处）`);
  assert.match(src, /buttonPlacement: resolveButtonPlacement\(snap\)/, '就绪时必须走解析函数，不得内联字面量');
});
