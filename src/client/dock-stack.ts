/**
 * dock 栈接缝判据：算出「上面那条是不是 attach 式」与「下面还有没有可见 dock」。
 *
 * 为什么不直接用 CSS 的 `:first-child` / `:last-child` 与 `previousElementSibling`：
 * 0.3.0 起的渲染器给 list 插槽的每个条目加了一层
 * `<div data-slot-item style="display:contents">` 包装；0.2.x 则是条目根直接挂在
 * `[data-slot="conversation.input.dock"]` 锚点下。两代 DOM 形状不同，写死直接子代
 * 关系的选择器（`> .ss-dock-root:not(:last-child)`）与 `previousElementSibling`
 * （0.3.0 拿到的是空壳包装层）都会**静默**失效。
 *
 * 这里只在浏览器 DOM 上做一件事：从自己向上找锚点，取锚点下包含自己的那一格
 * entry，再在同一层里向前/向后找**最近的可见 dock 条目**（跳过空包装层与
 * `[data-slot-error]` 崩溃空锚点）。上一格的实际渲染根 `margin-bottom < 0` ⇒ attach
 * 式（宿主 QueueDock 的 `-9px`）；下面还有可见 dock ⇒ 让出栈底位（`margin-bottom: 0`）。
 *
 * 探测不到锚点或没有可见邻居时都返回 false，方向与旧实现一致：**fail-open**，
 * 退回基础态（圆角顶 + 贴 composer），而不是错误地接成半根管子。
 * @module dsh-later/client/dock-stack
 */

/** 宿主输入框上方 dock 区的完整 list 插槽名。 */
export const DOCK_SLOT_NAME = 'conversation.input.dock';

/** 两个接缝结论，分别落到 `.ss-dock-attach-above` / `.ss-dock-has-below` 类上。 */
export interface DockStackFlags {
  /** 上方最近一条可见 dock 是 attach 式（实际渲染根的 margin-bottom < 0）。 */
  readonly attachesAbove: boolean;
  /** 下方还有至少一条可见 dock（不是栈底，需收回贴 composer 的负下边距）。 */
  readonly hasBelow: boolean;
}

/** 浏览器几何读取的最小适配面（单测用假对象实现同一接口）。 */
export interface DockStackProbe {
  /** 元素的计算 `display`。 */
  display(element: Element): string;
  /** 元素当前是否占据可见布局盒。 */
  visible(element: Element): boolean;
  /** 元素的计算 `margin-bottom`（解析失败可为 NaN）。 */
  marginBottom(element: Element): number;
}

/** 把包在 contents 包装层里的条目一路展开，找到真正产生布局盒的渲染根。 */
function visibleRootOf(entry: Element, probe: DockStackProbe): Element | null {
  // 渲染崩掉的条目留下的是一个空 div（data-slot-error），不是可见 dock。
  if (entry.getAttribute('data-slot-error') !== null) return null;
  const display = probe.display(entry);
  if (display === 'none') return null;
  if (display !== 'contents') {
    return probe.visible(entry) ? entry : null;
  }
  for (
    let child = entry.firstElementChild;
    child !== null;
    child = child.nextElementSibling
  ) {
    const hit = visibleRootOf(child, probe);
    if (hit !== null) return hit;
  }
  return null;
}

/** 从 dock 根向上找 `[data-slot="conversation.input.dock"]` 锚点。 */
function slotAnchorOf(node: Element): Element | null {
  let current: Element | null = node.parentElement;
  while (current !== null) {
    if (current.getAttribute('data-slot') === DOCK_SLOT_NAME) return current;
    current = current.parentElement;
  }
  return null;
}

/** 取锚点下包含 node 的直接子条目（0.2.x 是 dock 根本身，0.3.0 是 data-slot-item 包装层）。 */
function entryOf(node: Element, anchor: Element): Element | null {
  let current: Element | null = node;
  while (current !== null && current.parentElement !== anchor) {
    current = current.parentElement;
  }
  return current;
}

/**
 * 从当前 dock 根计算接缝结论。
 *
 * @param node - 本插件的 `.ss-dock-root` 元素。
 * @param probe - 几何读取适配（真实 DOM 由组件用 `getComputedStyle` / `getBoundingClientRect` 实现）。
 * @returns 上方是否 attach 式、下方是否还有可见 dock。
 */
export function evaluateDockStack(node: Element, probe: DockStackProbe): DockStackFlags {
  const anchor = slotAnchorOf(node);
  if (anchor === null) return { attachesAbove: false, hasBelow: false };
  const entry = entryOf(node, anchor);
  if (entry === null) return { attachesAbove: false, hasBelow: false };

  let attachesAbove = false;
  let previous: Element | null = entry.previousElementSibling;
  while (previous !== null) {
    const root = visibleRootOf(previous, probe);
    if (root !== null) {
      const marginBottom = probe.marginBottom(root);
      // 负边距 ⇒ attach 式；0 或正数 ⇒ 浮卡。解析不出数时按「不是」处理（保守）。
      attachesAbove = Number.isFinite(marginBottom) && marginBottom < 0;
      break;
    }
    previous = previous.previousElementSibling;
  }

  let hasBelow = false;
  let next: Element | null = entry.nextElementSibling;
  while (next !== null) {
    if (visibleRootOf(next, probe) !== null) {
      hasBelow = true;
      break;
    }
    next = next.nextElementSibling;
  }

  return { attachesAbove, hasBelow };
}
