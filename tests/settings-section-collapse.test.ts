/**
 * 设置卡「外观」段的折叠契约。
 *
 * ## 为什么这条测试必须存在
 *
 * 折叠段的失败方式全都**不报错**：
 *  - 忘了写 `collapsible: true` → 外观段像其它段一样常开，页面首屏又被 6 行占满，
 *    与「整理」这件事本身背道而驰，没有任何红；
 *  - `hidden` 判据写反（`isCollapsible && isOpen`）→ 外观段**默认展开**、
 *    点一下反而收起，功能看着"能用"但语义相反；
 *  - 折叠头用 `<h3>` 而不是带 `aria-expanded` 的按钮 → 键盘/读屏用户无法展开，
 *    而视觉上完全正常；
 *  - 展开态的 key 记错了（记 titleKey 而不是 id）→ 点第一个段把别的段展开了。
 *
 * 所以这里钉四件事：**默认折叠**、**`hidden` 方向**、**折叠头的可访问形状**、
 * **按段 id 记状态**。
 *
 * ## 为什么不靠截图
 *
 * 判据都是 DOM 属性（`hidden` / `aria-expanded` / `aria-controls`），不是像素。
 * 真机观感另由 GUI 验收覆盖（见 PR 截图）。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compileClientModule,
  makeHostRequire,
  findNode,
} from './helpers/settings-render-harness.ts';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts: string[]): string => readFileSync(path.join(repoRoot, ...parts), 'utf8');

/** 一个恒 ready、可写的设置 namespace。 */
function readyScope() {
  return {
    getSnapshot: () => ({ status: 'ready', value: {}, base: {}, user: {}, writable: true }),
    subscribe: () => () => undefined,
    set: async () => undefined,
    unset: async () => undefined,
  };
}

/** 渲染一次设置卡，返回根元素树。 */
async function renderCard() {
  const hostRequire = makeHostRequire();
  const mod = await compileClientModule('client/components/SchedulerSettingsCard.tsx', hostRequire);
  const react = hostRequire('react');
  return react.__mount(react.createElement(mod.SchedulerSettingsCard, {
    scope: readyScope(),
    t: (key: string) => key,
  }));
}

// ── 1. 分段结构（源码层，因为 sections 是模块级常量） ────────────────────────────

test('外观与容量限制是两段，「外观」默认折叠，容量限制不折叠', () => {
  const card = read('src', 'client', 'components', 'SchedulerSettingsCard.tsx');

  const appearance = card.slice(card.indexOf("id: 'appearance'"));
  const appearanceBody = appearance.slice(0, appearance.indexOf("id: 'limits'"));
  assert.notEqual(appearanceBody.length, 0, '没找到 appearance 段');
  assert.match(appearanceBody, /collapsible: true/, '外观段必须 collapsible: true（默认折叠是这条特性的全部价值）');
  assert.match(appearanceBody, /titleKey: 'sectionAppearance'/, '外观段必须有标题 key');

  const limits = card.slice(card.indexOf("id: 'limits'"));
  const limitsBody = limits.slice(0, limits.indexOf("id: 'time'"));
  assert.notEqual(limitsBody.length, 0, '没找到 limits 段');
  assert.doesNotMatch(
    limitsBody,
    /collapsible/,
    '容量限制**不得**折叠：配额是会反复改的运维项，藏起来等于每次多点一下',
  );

  // 字段切分正确：外观 7 项、容量 3 项（能挡住「拆错了段」）。
  const keysOf = (src: string): string[] => [...src.matchAll(/key: '(\w+)'/g)].map((m) => m[1] as string);
  assert.deepEqual(
    keysOf(appearanceBody),
    ['showButton', 'buttonPlacement', 'showInGroupBadge', 'clockIconStyle', 'bubbleMarker', 'progressBarStyle', 'presence'],
    '外观段的字段集合与顺序应与方案一致',
  );
  assert.deepEqual(
    keysOf(limitsBody),
    ['maxSchedules', 'allowLongPrompts', 'maxPromptChars'],
    '容量限制段的字段集合应与方案一致',
  );
});

test('旧的 `display` 段已退役，不留僵尸', () => {
  const card = read('src', 'client', 'components', 'SchedulerSettingsCard.tsx');
  assert.doesNotMatch(card, /id: 'display'/, '`display` 段已被拆成 appearance + limits，不得残留');
  assert.doesNotMatch(card, /titleKey: 'sectionDisplay'/, '`sectionDisplay` 标题 key 已退役，不得残留');
});

// ── 2. 渲染结果：默认折叠、方向正确 ───────────────────────────────────────────────

test('挂载后外观段的字段区默认是 hidden，且折叠头 aria-expanded=false', async () => {
  const view = await renderCard();
  const toggle = findNode(view.tree, (node: any) => node?.props?.id === 'ss-section-appearance');
  assert.notEqual(toggle, null, '没有渲染出外观段的折叠头（id=ss-section-appearance）');

  const body = findNode(view.tree, (node: any) => node?.props?.id === 'ss-section-body-appearance');
  assert.notEqual(body, null, '没有渲染出外观段的字段区（id=ss-section-body-appearance）');

  // 默认折叠：这是整条特性的判据，写反了功能语义就相反。
  assert.equal(body.props.hidden, true, '外观段字段区默认必须 hidden（否则等于没折叠）');
  assert.equal(toggle.props['aria-expanded'], false, '折叠头默认 aria-expanded=false');

  // 可访问形状：必须是按钮，且 aria-controls 指回字段区。
  assert.equal(toggle.type, 'button', '折叠头必须是 <button>：<h3> 键盘与读屏都无法展开');
  assert.equal(toggle.props['aria-controls'], 'ss-section-body-appearance', 'aria-controls 必须指回字段区 id');
});

test('折叠头带项数摘要：收起时也能看出里面有几项', async () => {
  const view = await renderCard();
  const toggle = findNode(view.tree, (node: any) => node?.props?.id === 'ss-section-appearance');
  const meta = findNode(toggle, (node: any) => node?.props?.className === 'ss-section-toggleMeta');
  assert.notEqual(meta, null, '折叠头里缺项数摘要（.ss-section-toggleMeta）');
  const text = JSON.stringify(meta.children);
  assert.match(text, /sectionItemCount/, '项数摘要的文案要走字典键 sectionItemCount');
  // 渲染 harness 的 t 是恒等函数，数字看不到；条目数量从源码钉：必须用 section.fields.length，
  // 硬编码 7 在其他段变成可折叠时会显示错。
  const card = read('src', 'client', 'components', 'SchedulerSettingsCard.tsx');
  assert.match(
    card,
    /format\(t\('sectionItemCount'\), \{ n: section\.fields\.length \}\)/,
    '项数摘要必须按 section.fields.length 动态计算',
  );
});

test('非折叠段仍常开：字段区没有 hidden、标题是 <h3>', async () => {
  const view = await renderCard();
  for (const id of ['limits', 'time', 'delivery', 'advanced']) {
    const heading = findNode(view.tree, (node: any) => node?.props?.id === `ss-section-${id}`);
    assert.notEqual(heading, null, `${id} 段的标题没渲染出来`);
    assert.equal(heading.type, 'h3', `${id} 段不是折叠段，标题应保持 <h3>（不该被误做成按钮）`);
    assert.equal(
      heading.props['aria-expanded'],
      undefined,
      `${id} 段不该有 aria-expanded（那是折叠头才有的属性）`,
    );
  }
  // 折叠段之外不应出现 hidden 的字段区。
  const hiddenBodies = findNode(
    view.tree,
    (node: any) =>
      typeof node?.props?.id === 'string' &&
      node.props.id.startsWith('ss-section-body-') &&
      node.props.id !== 'ss-section-body-appearance' &&
      node.props.hidden === true,
  );
  assert.equal(hiddenBodies, null, '只有外观段该折叠；其它段的字段区不得 hidden');
});

// ── 3. 交互：点一下展开，再点收起 ────────────────────────────────────────────────

test('点折叠头展开，再点收起（hidden 与 aria-expanded 同步翻转）', async () => {
  const view = await renderCard();
  const toggle = findNode(view.tree, (node: any) => node?.props?.id === 'ss-section-appearance');
  const body = findNode(view.tree, (node: any) => node?.props?.id === 'ss-section-body-appearance');

  // mini React 的 setter 同步重渲染，所以点完立刻读新树。
  toggle.props.onClick();

  const toggleAfter = findNode(view.tree, (node: any) => node?.props?.id === 'ss-section-appearance');
  const bodyAfter = findNode(view.tree, (node: any) => node?.props?.id === 'ss-section-body-appearance');
  assert.equal(toggleAfter.props['aria-expanded'], true, '点击后 aria-expanded 应变 true');
  assert.equal(bodyAfter.props.hidden, undefined, '展开后字段区不应再 hidden');

  toggleAfter.props.onClick();
  const bodyAgain = findNode(view.tree, (node: any) => node?.props?.id === 'ss-section-body-appearance');
  assert.equal(bodyAgain.props.hidden, true, '再点一次应重新收起');
});

test('展开态按段 id 记，不是按位置或标题——否则点一个段会展开别的段', () => {
  const card = read('src', 'client', 'components', 'SchedulerSettingsCard.tsx');
  // 判据：写回时用 `section.id` 作为键。
  assert.match(
    card,
    /setOpenSections\(\(prev\) => \(\s*\{ \.\.\.prev, \[section\.id\]: !isOpen \}\)\)/,
    '展开态的 key 必须是 section.id（用 index 或 titleKey 都会串段）',
  );
  // 读的时候也必须是 id。
  assert.match(card, /openSections\[section\.id\]/, '读取展开态也必须按 section.id');
});

// ── 4. 样式：折叠头真的有规则，不是"渲染出来了但没样式" ────────────────────────────

test('折叠头在 styles.ts 里有规则：与常开段标题同级，并围成可识别的卡片容器', () => {
  const styles = read('src', 'client', 'styles.ts');
  for (const cls of ['.ss-section-toggle', '.ss-section-chevron', '.ss-section-chevronOpen', '.ss-sectionCollapsible', '.ss-section-toggleMeta']) {
    assert.ok(styles.includes(cls), `styles.ts 缺少 ${cls} 的规则——渲染出来会是个裸按钮`);
  }
  /**
   * 旧实现抄 dsh-suggest-ghost 的折叠头（13px/500、label-tertiary），收起时只剩一行弱化
   * 标题、展开后 7 个字段也没有边界，视觉上分不出「这是一个包含多项的组」。现在改成与
   * 常开段标题同级（13px/600、label-primary），并用设置卡面（fill/stroke）围起来；
   * 项数摘要仍用 label-tertiary，信息层级靠位置而非整体弱化来区分。
   */
  const toggleBlock = styles.slice(styles.indexOf('.ss-section-toggle {'));
  assert.match(toggleBlock.slice(0, 400), /font-size: 13px/, '折叠头字号应与段标题一致（13px）');
  assert.match(toggleBlock.slice(0, 400), /font-weight: 600/, '折叠头字重应与常开段标题一致（600）');
  assert.match(toggleBlock.slice(0, 400), /label-primary/, '折叠头用 label-primary（与常开段标题同级）');
  const containerBlock = styles.slice(styles.indexOf('.ss-sectionCollapsible {'));
  assert.match(containerBlock.slice(0, 400), /settings-card-stroke|border-l4/, '容器需要描边才能与常开段区分');
  assert.match(containerBlock.slice(0, 400), /settings-card-fill|bg-layer-2/, '容器需要底色才能看出这是「一组」');
  assert.match(containerBlock.slice(0, 400), /border-radius: var\(--dsw-radius-md, 12px\)/, '容器圆角要带兜底（低代次无 radius token 时不能变直角）');
  const metaBlock = styles.slice(styles.indexOf('.ss-section-toggleMeta {'));
  assert.match(metaBlock.slice(0, 300), /label-tertiary/, '项数摘要用 label-tertiary，保持次一级信息层级');
  const chevronBlock = styles.slice(styles.indexOf('.ss-section-chevronOpen'));
  assert.match(chevronBlock.slice(0, 120), /rotate\(180deg\)/, '展开时箭头应翻转 180°');
  // 减少动效偏好要被尊重（同仓 suggest-ghost 也有这条）。
  assert.match(styles, /prefers-reduced-motion: reduce[\s\S]{0,120}ss-section-chevron/, '必须尊重 prefers-reduced-motion');
});

/**
 * `[hidden]` 必须真的隐藏。
 *
 * 这条是**真机抓出来的 bug**：首次实现只设了 `props.hidden = true`，测试断言
 * `hidden === true` 全绿——但截图里外观段明明标着折叠、6 个字段却全在屏幕上。
 * 原因是 `.ss-section-fields { display: flex }` 是类选择器，优先级高于浏览器给
 * `[hidden]` 的默认 `display: none`（元素类型选择器那一档），属性形同虚设。
 *
 * 所以判据不能停在"属性设对了"，还必须钉住"样式表里压回了 display:none"。
 */
test('字段区的 [hidden] 有显式 display:none 规则（否则被 .ss-section-fields 的 flex 覆盖）', () => {
  const styles = read('src', 'client', 'styles.ts');
  const rule = styles.slice(styles.indexOf('.ss-section-fields[hidden]'));
  assert.ok(rule.length > 0, '缺少 `.ss-section-fields[hidden]` 规则——hidden 属性会被 display:flex 覆盖，折叠视觉上不生效');
  assert.match(
    rule.slice(0, 60),
    /display:\s*none/,
    '`.ss-section-fields[hidden]` 必须声明 display: none',
  );
  // 前置事实：基类确实是 flex（否则这条规则没有必要，测试也就失去意义）。
  const base = styles.slice(styles.indexOf('.ss-section-fields {'));
  assert.match(base.slice(0, 80), /display:\s*flex/, '基类应为 flex —— 正是它盖掉了 [hidden] 的默认 display:none');
});
