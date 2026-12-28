/**
 * 气泡标记的「同一个名字出现在几处」契约（issue #112）。
 *
 * ## 这个文件在防什么
 *
 * 这条链上有七处必须说同一件事，任何一处漏写都**不会报错**：
 *  1. host `Config` 的 `bubbleMarker` 字段（0.2.x 设置页由它生成表单）；
 *  2. 设置卡的 enum 字段（旧轨道的手写卡片）；
 *  3. zh / en 两本字典的四档选项文案；
 *  4. 控制器只包官方 priority-0 条目，不再用影子 priority 注册（issue #19）；
 *  5. 被包的两个 key（`user`、`steering`）；
 *  6. 客户端入口在两条设置轨道上各挂一次；
 *  7. 渲染器真的走官方内容工厂与官方行（不自己画气泡 / 操作区）。
 *
 * 漏了 1/2：设置页没有这一项，用户改不了；漏了 3：下拉框里显示 key 名；
 * 漏了 4：影子注册挤掉官方行，别的插件的操作按钮（dsh-rewind 的 ↶）没有出口；
 * 漏了 5：steer 投递的定时消息没有钟；漏了 6：新老 harness 只有一边生效；
 * 漏了 7：气泡 / 操作行变成自己复刻的样子，官方与第三方按钮都丢了。
 * @module tests/bubble-marker-wiring
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel: any) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('host Config：bubbleMarker 四档 + 默认 left', () => {
  const src = read('src/index.ts');
  assert.match(src, /bubbleMarker:\s*s\s*\.union\(\[/);
  for (const value of ['off', 'left', 'meta', 'hover']) {
    assert.match(src, new RegExp(`s\\.const\\('${value}'\\)`), `缺少档位 ${value}`);
  }
  assert.match(src, /\.default\('left'\)/);
});

test('设置卡：bubbleMarker 是 enum，四档齐全', () => {
  const src = read('src/client/components/SchedulerSettingsCard.tsx');
  assert.match(src, /key: 'bubbleMarker'/);
  const field = src.slice(src.indexOf("key: 'bubbleMarker'"), src.indexOf("key: 'bubbleMarker'") + 320);
  for (const value of ['left', 'meta', 'hover', 'off']) {
    assert.ok(field.includes(`'${value}'`), `卡片缺档位 ${value}`);
  }
});

test('字典：四档选项与 tooltip 在 zh/en 都存在', () => {
  // dock UI 词条搬家：`src/client/strings.ts` 现在只放 CLIENT_ERR 令牌，字典在
  // `src/client/locales/ui.ts`（8 门各一份）。判据没变：每个 key 在中英两块里各一处。
  const src = read('src/client/locales/ui.ts');
  const zhBlock = src.slice(src.indexOf('export const zh = {'), src.indexOf('} as const;'));
  const enBlock = src.slice(src.indexOf('const en: { [K in keyof typeof zh]: string } = {'));
  for (const key of [
    'bubbleMarkerLabel',
    'bubbleMarkerHint',
    'bubbleMarkerOption_off',
    'bubbleMarkerOption_left',
    'bubbleMarkerOption_meta',
    'bubbleMarkerOption_hover',
    'laterMarkerAria',
    'laterMarkerTooltip',
    'laterMarkerTooltipBatch',
    'laterMarkerMeta',
    'actionCopy',
    'actionCopied',
    'clockMd',
    'clockYmd',
  ]) {
    // 扩到 8 门后同一 key 在整文件里出现 8 次；按 zh / en 两块各数一次，
    // 锁的仍是「中英都有、各一份」。另 6 门由映射类型在编译期保证齐全。
    const zhHits = zhBlock.split(`${key}:`).length - 1;
    const enHits = enBlock.split(`${key}:`).length - 1;
    assert.equal(zhHits, 1, `${key} 在 zh 字典里应恰好一处（实际 ${zhHits} 处）`);
    assert.equal(enHits, 1, `${key} 在 en 字典里应恰好一处（实际 ${enHits} 处）`);
  }
});

test('控制器：包官方 priority-0 条目，不再影子注册（issue #19）', () => {
  const src = read('src/client/marker-controller.ts');
  assert.doesNotMatch(src, /SHADOW_PRIORITY/, '不能再有影子 priority');
  assert.doesNotMatch(src, /priority:\s*-10/, '不能再往 conversation.chat.node 注册 -10 条目');
  assert.match(src, /const NODE_KEYS = \['user', 'steering'\] as const;/);
  assert.match(src, /const OFFICIAL_PRIORITY = 0;/);
  assert.match(src, /installEntryOverlay\(/);
  assert.match(src, /planBubbleMarker\(/);
  // 能力探针：用户内容工厂的子槽
  assert.match(src, /CONTENT_PROBE_SLOT = 'conversation\.chat\.user\.images'/);
});

test('入口：两条设置轨道各挂一次 mountMarker', () => {
  const src = read('src/client/index.tsx');
  // 判据从「数同一行抄了两遍」改成「两条轨道各调一次接线函数，而接线函数体内只挂一次」：
  // 前者是在数重复实现（重构把它删掉后就变成假红），后者守的才是真正的不变式——
  // 两条轨道都接上，且接线只有一份实现。多挂一次的后果是两颗按钮 / 两次 priority。
  const railCalls = src.split('mountSettingsRail(scope);').length - 1;
  assert.equal(railCalls, 2, `两条设置轨道各须调用一次 mountSettingsRail（实际 ${railCalls}）`);
  const body = src.slice(src.indexOf('const mountSettingsRail ='));
  const railBody = body.slice(0, body.indexOf('\n  };'));
  assert.equal(
    railBody.split('mountMarker(scope);').length - 1,
    1,
    '接线函数体内 mountMarker 只能出现一次',
  );
  assert.match(src, /mountBubbleMarker\(/);
});

test('渲染器：官方行与内容工厂原样保留，只叠标记（issue #19）', () => {
  const src = read('src/client/components/LaterUserMessageView.tsx');
  assert.match(src, /'conversation\.chat\.user\.content'/);
  assert.match(src, /renderFactorySlot/);
  assert.match(src, /data-ss-later-mark/);
  assert.match(src, /!decorated[^\n]*\|\| !isValidElement\(row\)\) return row;/, '无标记时原样返回官方行');
  // 不再自己复刻操作行、不再有兜底气泡：官方组件与官方内容工厂永远是唯一渲染者
  assert.doesNotMatch(src, /LaterMessageActions|ss-later-actions|ss-later-copy|ss-later-fallback/);
});

test('样式：标记类都在 styles.ts 里定义（配合 client-class-guard）', () => {
  const src = read('src/client/styles.ts');
  for (const cls of ['ss-later-main', 'ss-later-meta-col', 'ss-later-mark', 'ss-later-meta', 'ss-later-reminder', 'ss-later-reminder-icon', 'ss-later-reminder-text']) {
    assert.ok(src.includes(`.${cls}`), `缺少 .${cls}`);
  }
});
