/**
 * 「对齐官方」的纯文本断言集：面板抬升面（issue #24）+ dock 行内编辑（issue #30）。
 *
 * 背景：面板此前用 `--dsw-shadow-lv3` + `--dsw-alias-border-inverted` —— 那是**更早
 * 一个设计代次**的 token，混用让面板在浅色/深色下都偏离官方观感（截图里那个
 * 「灰底 + 重描边 + 旧阴影」的观感）。官方基线见
 * `@deepseek-ai/dsh-client-ui-schedule` 的 PickerPopover.module.css 与
 * primitives 的 MenuSurface.module.css。
 *
 * 这些是**纯文本断言**而非渲染断言：token 选错是肉眼可见但极难在测试里察觉的
 * 一类回归，写死字符串比搭 DOM 便宜且更直接。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const styles = readFileSync(new URL('../src/client/styles.ts', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../src/client/components/SchedPanel.tsx', import.meta.url), 'utf8');
const button = readFileSync(new URL('../src/client/components/SchedButton.tsx', import.meta.url), 'utf8');
const compat = readFileSync(new URL('../src/client/primitives-compat.ts', import.meta.url), 'utf8');
const dock = readFileSync(new URL('../src/client/components/ScheduleDock.tsx', import.meta.url), 'utf8');

/** 取 `.ss-panel { … }` 的规则体（用于只断言该选择器，不牵连其他规则）。 */
function panelRule(css: any): string {
  const match = /\.ss-panel \{([\s\S]*?)\n\}/.exec(css);
  assert.ok(match !== null, '应能找到 .ss-panel 规则');
  // `assert.ok` 不是类型谓词（`match` 不是标识符），收窄不了；
  // 上面已断言非空，故 `match[1]` 一定存在。
  return (match as RegExpExecArray)[1] as string;
}

test('面板抬升面用官方 elevation token，而非旧代次的 shadow-lv3 / border-inverted', () => {
  const rule = panelRule(styles);
  assert.match(rule, /--dsw-menu-surface-fill/, '背景应对齐官方菜单面');
  assert.match(rule, /--dsw-elevation-prominent/, '阴影应对齐官方 prominent elevation');
  assert.match(rule, /--dsw-menu-backdrop-filter/, '毛玻璃应对齐官方菜单模糊');
  assert.match(rule, /border-radius: var\(--dsw-radius-lg, 16px\)/, '圆角应对齐官方 16px 档（兜底 16px，低代次无 token 时不至于变直角）');

  // 回归锁：这两个旧代次 token 不得再出现在面板抬升面上。
  assert.doesNotMatch(rule, /--dsw-shadow-lv3/, '面板不得回退到旧代次阴影');
  assert.doesNotMatch(rule, /--dsw-alias-border-inverted/, '面板不得回退到旧代次反色描边');
});

test('面板描边由 elevation-stroke 提供（0.5px 细线），不手写 1px border', () => {
  const rule = panelRule(styles);
  assert.match(rule, /--dsw-elevation-stroke-color/, '须给 elevation stroke 赋色');
  assert.match(rule, /border: 0/, '抬升描边应交给 elevation-stroke，border 归零');
});

test('面板 z-index / 层级为官方浮层档 1100', () => {
  const rule = panelRule(styles);
  assert.match(rule, /z-index: 1100/);
});

test('面板 portal 到 document.body，且不因无 document 而丢内容', () => {
  assert.match(panel, /createPortal\(panel, document\.body\)/, '面板应 portal 到 body');
  assert.match(panel, /typeof document === 'undefined'/, '需有非浏览器兜底分支');
});

test('定位与外部点击关闭走 primitives 探测层，不在组件里硬依赖具名导入', () => {
  // 具名 import 在目标导出缺失时是链接期硬失败，会让旧代次宿主直接加载不了。
  assert.match(compat, /namespace \+ 属性访问|不能用具名 import/, 'compat 层应写明具名 import 的风险');
  assert.match(compat, /pick<T>\(name: string\)/, '应经由 pick() 做特性探测');
  assert.doesNotMatch(
    panel,
    /import \{[^}]*useAnchoredPosition/,
    '组件不得直接具名导入官方锚定 hook',
  );
});

test('新旧代次都保留 Esc 关闭路径', () => {
  assert.match(compat, /useEscapeToClose/);
  assert.match(button, /useEscapeToClose\(open, setOpen\)/);
});

test('官方 outside-pointer 可用时不再渲染全屏 backdrop（旧代次仍保留）', () => {
  assert.match(button, /!hasOfficialOutsideDismiss && \(/, 'backdrop 应仅在兜底路径渲染');
  assert.match(button, /hasOfficialOutsideDismiss/, '需按探测结果分支');
});

/** 取 `.ss-dock-edit-input { … }` 的规则体（只断言该选择器，不牵连别的规则）。 */
function editInputRule(css: any): string {
  // 规则体在 styles.ts 里是数组元素，闭合行是 `'}',` —— 收尾必须含那个前引号。
  const match = /\.ss-dock-edit-input \{([\s\S]*?)\n'\}',/.exec(css);
  assert.ok(match !== null, '应能找到 .ss-dock-edit-input 规则');
  // 同上：`assert.ok` 收窄不了 `match`，断言非空后 cast。
  return (match as RegExpExecArray)[1] as string;
}

/**
 * 取本地兜底编辑器（`LocalInlineEditor`）的函数体。
 *
 * **为什么断言对象从插件组件挪到了兼容层**：逐代实测（`npm pack` 后
 * `tar tz | grep InlineEditor`）—— `InlineEditor` 只从 primitives **0.2.1-rc.1**
 * 起才导出，而本插件声明支持的 0.1.2-rc.1 / 0.1.5-rc.3 / 0.1.7-rc.1 / 0.2.0-rc.2
 * 都没有它。所以编辑器不能引用官方具名导出（那是链接期硬失败），只能走
 * `primitives-compat.ts` 的探测 + 本地兜底。行为契约因此落在兜底实现上：
 * 它一旦退化，**老代次宿主**上的编辑体验立刻掉档，而常规回归里跑不到那些代次。
 *
 * 贪婪到文件里最后一个行首 `}`（兜底实现是整个文件的最后一个声明）。
 */
function localEditorBody(src: any): string {
  const match = /function LocalInlineEditor\([\s\S]*\n\}/.exec(src);
  assert.ok(match !== null, '应能找到 LocalInlineEditor 兜底实现');
  return (match as RegExpExecArray)[0];
}

test('行内编辑是 textarea、自适应高度照宿主算法，且没有客户端长度上限', () => {
  const body = localEditorBody(compat);
  assert.match(body, /createElement\('textarea'/,
    '必须是 textarea：单行 input 会吃掉多行正文的换行');
  assert.match(body, /rows: 1/, '起始一行，随内容增高');
  assert.match(body, /useLayoutEffect/, '高度回填要在布局阶段，避免可见跳动');
  assert.match(body, /node\.style\.height = 'auto'/, '宿主算法第一步：先归零再量');
  assert.match(body, /node\.scrollHeight \+ node\.offsetHeight - node\.clientHeight/,
    '高度 = 内容高 + 边框/内边距差额（与官方 InlineEditor 逐字一致）');
  assert.match(body, /new ResizeObserver\(fit\)/,
    '宽度变化（窄输入框/换语言/改字号）会重新折行，必须重算高度（官方同款）');
  assert.doesNotMatch(body, /maxLength/, '客户端不得截断：长度上限只有 host 一处（commands.ts resolveSettings）');
});

test('Enter 保存挡住输入法组合态与 Shift 换行，Esc 取消，且不再掐冒泡', () => {
  const body = localEditorBody(compat);
  assert.match(body, /event\.nativeEvent\.isComposing/,
    '必须挡 IME 组合态：否则中文按 Enter 上屏就把半截正文提交掉（#30 核心缺陷）');
  assert.match(body, /keyCode\) === 229|keyCode\?: number/,
    '还要认老式 keyCode 229：没有 isComposing 的引擎只有这个信号（官方双判据）');
  assert.match(body, /event\.shiftKey/, 'Shift+Enter 换行、不提交');
  assert.match(body, /event\.preventDefault\(\)/, 'Enter 保存要阻止 textarea 往正文里插换行');
  assert.match(body, /'Escape'/, 'Esc 取消');
  assert.doesNotMatch(compat, /stopPropagation/,
    '不得 stopPropagation：对 composer（绑在草稿编辑器元素）与捕获阶段的全局快捷键都无效，' +
    '却会掐掉宿主 document 冒泡阶段的 Esc/dismiss 监听');
});

test('编辑框描边圆角走官方 token，高度交给 min/max clamp', () => {
  const rule = editInputRule(styles);
  assert.match(rule, /border: \.5px solid var\(--dsw-alias-border-l4\)/, '官方 .5px 细描边 + l4');
  assert.match(rule, /border-radius: var\(--dsw-radius-sm, 8px\)/, '圆角走 token，不写字面 6px；兜底 8px 与官方 base.css 同值');
  assert.match(rule, /min-height: 28px/);
  assert.match(rule, /max-height: 127px/, '上限交 CSS clamp，到顶后 textarea 自己滚动');
  assert.match(rule, /resize: none/);
  assert.doesNotMatch(rule, /(?<!min-)height: 28px/, '固定 height 会顶死 JS 回填的自适应高度');
  assert.doesNotMatch(rule, /border-radius: 6px/, '不得回退到字面圆角');
  assert.doesNotMatch(rule, /border: 1px solid var\(--dsw-alias-border-l2\)/, '不得回退到 1px/l2');
});

/**
 * 编辑行的**骨架**必须与宿主 QueueDock 同构（`QueueDock.tsx:195-265`）。
 *
 * 这一组此前完全没被任何断言看见：`docs/notes/dock-alignment.md` 的 P7 只登记了
 * 编辑框的样式数值，保存/取消的按钮形态、行首 glyph、在途禁用语义三项从未进过那张表。
 * 于是「P7 ✅」是真的，整行却不是一族 —— 点开编辑的瞬间行会变窄、右侧按钮换了一种
 * 形状。下面四条把整行钉住，别再退回「只对齐输入框」的状态。
 */
test('编辑行与宿主同构：lead 在编辑态仍保留、动作收进 .ss-dock-actions', () => {
  const match = /if \(editingId === item\.id\) \{([\s\S]*?)\n    \}/.exec(dock);
  assert.ok(match !== null, '应能找到 renderRow 的编辑分支');
  const branch = (match as RegExpExecArray)[1] as string;
  // ① lead 必须在编辑器**之前**，且沿用与普通行同一条单条判据（宿主 QueueDock.tsx:197）。
  const leadAt = branch.indexOf('className="ss-dock-lead"');
  const editorAt = branch.indexOf('<InlineEditorCompat');
  assert.ok(leadAt > 0, '编辑行也要有行首 glyph：否则点修改的瞬间左边缘掉 20px');
  assert.ok(editorAt > leadAt, 'lead 必须在编辑器之前（与宿主 `[lead] [editor] [actions]` 同序）');
  assert.match(branch.slice(0, leadAt), /schedules\.length === 1 &&/,
    'lead 仍只给单条：多条时图标在计数 header 里');
  // ② 保存与取消都在同一个 .ss-dock-actions 里（宿主 <div className={css.actions}>）。
  const actionsAt = branch.indexOf('<div className="ss-dock-actions">');
  assert.ok(actionsAt > editorAt, '动作区必须在编辑器之后');
  const actionsBody = branch.slice(actionsAt);
  assert.ok(actionsBody.indexOf('ss-dock-action') < actionsBody.length, '保存/取消必须是动作按钮');
  assert.equal((branch.match(/className="ss-dock-action"/g) ?? []).length, 2,
    '编辑行恰好两个动作按钮（保存 + 取消），与宿主一致');
  // ③ 不再有文字型保存按钮。按 **className** 判而不是按 token 判：分支里的注释
  // 必须留一句「旧写法是什么、为什么换掉」，全域 token 禁令会把说明文字也判成违规
  // （本仓既有做法，见 dock-actions.test.ts:115）。
  assert.doesNotMatch(branch, /className="ss-dock-row-save"/, '文字型保存按钮已被宿主同款图标按钮取代');
  assert.doesNotMatch(styles, /\.ss-dock-row-save\b/, '对应的 CSS 一并删除，别留死规则');
});

test('编辑行在途语义照宿主：保存按 busy + 空文禁用，取消按 busy，编辑器不 disabled', () => {
  const match = /if \(editingId === item\.id\) \{([\s\S]*?)\n    \}/.exec(dock);
  assert.ok(match !== null, '应能找到 renderRow 的编辑分支');
  const branch = (match as RegExpExecArray)[1] as string;
  // 宿主 QueueDock.tsx:246：`disabled={busy !== null || editing.text.trim() === ''}`
  assert.match(branch, /aria-label=\{t\('editSave'\)\}[\s\S]{0,120}disabled=\{busy \|\| editingText\.trim\(\)\.length === 0\}/,
    '保存按钮的禁用判据与宿主同一条：在途 或 正文为空');
  // 宿主 QueueDock.tsx:257：取消只按 busy。
  assert.match(branch, /aria-label=\{t\('editCancel'\)\}[\s\S]{0,120}disabled=\{busy\}/,
    '取消按钮只按在途禁用（保存途中不得把编辑器卸掉）');
  // 编辑器本身不 disabled —— 官方 InlineEditor 根本没有这个 prop。
  assert.doesNotMatch(branch, /disabled=\{saving\}|disabled: saving/,
    '编辑器不得 disabled：宿主/官方都没有这个 prop，在途由动作按钮表达');
  // 保存/取消都包 Tooltip（宿主两处都包）。
  assert.equal((branch.match(/<Tooltip label=/g) ?? []).length, 2,
    '编辑行两枚按钮各包一层 Tooltip（宿主 queue.save / queue.cancelEdit 同款）');
});

test('本地文案覆盖只给暂停项，未暂停项以投影为准', () => {
  const match = /const submitEdit = \(item: ClientSchedule\)([\s\S]*?)\n  \};/.exec(dock);
  assert.ok(match !== null, 'submitEdit 应接收整条任务（需要 status 才能分支）');
  const submitEditBody = (match as RegExpExecArray)[1] as string;
  assert.match(submitEditBody, /if \(item\.status === 'paused'\) \{[\s\S]*?setPromptOverrides/,
    '只有暂停项写本地覆盖：它的编辑不写会话事件，没有新投影帧');
  // 全函数里只允许这一处 setPromptOverrides，且必须在 paused 分支内：
  // 未暂停项若也无条件盖本地文案，被 host 拒绝时界面就谎称「已改好」。
  const writes = (submitEditBody.match(/setPromptOverrides/g) ?? []).length;
  assert.equal(writes, 1, 'submitEdit 里只应有一处 setPromptOverrides，且在暂停分支内');
});


/**
 * 按 CSS 的 `var()` 语义求值一条声明的**最终取值**。
 *
 * 为什么要模拟而不是断言字符串：`var(--x)` 在 `--x` 未定义时**不是取到透明，而是整条
 * 声明无效被丢弃**。0.1.2-rc.1 / 0.1.5-rc.3 / 0.1.7-rc.1 三代的宿主 css 里就没有
 * `--dsw-menu-surface-fill`（逐代扫 dist/assets/*.css 实测），所以那三代上面板的背景
 * 整条失效、变成全透明，底下的 dock 文字直接透上来——12 代截图里肉眼可见。
 * 只断言"源码里出现了这个 token"看不出这件事。
 *
 * @param {string} declaration - 形如 `var(--a, var(--b, #fff))` 的取值。
 * @param {Record<string,string>} vars - 该代次宿主**真的定义过**的自定义属性。
 * @returns {string|undefined} 最终取值；`undefined` 表示整条声明无效。
 */
function resolveCssValue(declaration: any, vars: Record<string, string>): string | undefined {
  const m = /^var\(\s*(--[\w-]+)\s*(?:,\s*([\s\S]*))?\)$/.exec(declaration.trim());
  if (m === null) return declaration.trim();
  // `m[1]`（变量名）由正则的 `--[\w-]+` 保证存在；`m[2]`（回退值）是可选的。
  const name = m[1] as string;
  const fallback = m[2];
  if (vars[name] !== undefined) return vars[name];
  if (fallback === undefined) return undefined;
  return resolveCssValue(fallback, vars);
}

/** 从 `.ss-panel` 规则体里取某条属性的取值（取第一条命中）。 */
function panelProp(css: any, prop: string): string {
  const rule = panelRule(css);
  const m = new RegExp(`\\n\\s*'\\s*${prop}:\\s*([^';]+);'`).exec(rule);
  assert.ok(m !== null, `.ss-panel 里应能找到 ${prop}`);
  return ((m as RegExpExecArray)[1] as string).trim();
}

/** 各代次宿主真正定义过的 token（取自逐代扫描 dist/assets/*.css 的结果）。 */
const HOST_TOKENS = {
  '0.1.2-rc.1': { '--dsw-alias-bg-layer-2': 'rgb(255,255,255)' },
  '0.1.5-rc.3': { '--dsw-alias-bg-layer-2': 'rgb(255,255,255)' },
  '0.1.7-rc.1': { '--dsw-alias-bg-layer-2': 'rgb(255,255,255)', '--dsw-menu-backdrop-filter': 'blur(40px)' },
  '0.2.2-rc.2': {
    '--dsw-alias-bg-layer-2': 'rgb(255,255,255)',
    '--dsw-menu-surface-fill': 'rgba(255,255,255,.8)',
    '--dsw-menu-backdrop-filter': 'blur(40px)',
  },
};

test('缺 menu-surface-fill 的老代次上，面板背景仍有取值（不能整条失效变全透明）', () => {
  const background = panelProp(styles, 'background');
  for (const version of ['0.1.2-rc.1', '0.1.5-rc.3', '0.1.7-rc.1', '0.2.2-rc.2']) {
    assert.notEqual(
      // `HOST_TOKENS` 是按代次字面量键闭合的对象；这里按循环变量动态查表。
      resolveCssValue(background, (HOST_TOKENS as Record<string, Record<string, string>>)[version]!),
      undefined,
      `${version} 上面板背景不得为空（缺 token 时必须走兜底）`,
    );
  }
  // 新代次仍取官方的菜单面，不被兜底顶掉。
  assert.equal(
    resolveCssValue(background, HOST_TOKENS['0.2.2-rc.2']),
    'rgba(255,255,255,.8)',
    '0.2.2-rc.2 上应取官方的 --dsw-menu-surface-fill',
  );
});

test('缺 backdrop-filter 的老代次上收敛成 none（不模糊是那代的观感上限，但不能失效）', () => {
  const filter = panelProp(styles, 'backdrop-filter');
  assert.equal(resolveCssValue(filter, HOST_TOKENS['0.1.2-rc.1']), 'none');
  assert.equal(resolveCssValue(filter, HOST_TOKENS['0.2.2-rc.2']), 'blur(40px)');
});
