/**
 * 定时按钮**挂在哪一侧**的纯逻辑：档位解析 + 插槽映射。
 *
 * 住在 `src/client/`（不在 `src/` 根目录）的理由与 `bubble-marker.ts` 相同：
 *  1. 挂载器（`index.tsx` 的 `syncComposerMount`）与设置解析（`useSchedulerSettings`
 *     与设置卡）要用同一份「档位怎么解析」的口径；
 *  2. 它不引任何 Node 内置模块、也不引 React，`tests/` 能直接跑决策表。
 *
 * 不引任何 Node 内置模块，也不引 React。
 * @module dsh-later/client/button-placement
 */

/**
 * 按钮档位（与 host `Config.buttonPlacement` 的取值同源）。
 *
 * - `right`：输入框工具行**右端**、模型选择器之前。现状，也是宿主官方
 *   `conversation.input.right` 的落点（`InputBar` 的 `standardControls` 里，
 *   `renderSlot('conversation.input.right')` 紧邻 `renderSlot('conversation.input.model')`）。
 * - `left`：工具行**左端**，与宿主的 `+`、权限/模式芯片同组
 *   （`conversation.input.left`）。
 *
 * 只有两档。第三档（`activity`）是 `single` 槽、会被其它插件抢占，做常驻按钮
 * 不合适；「靠左且排在 `+` 之前」要额外的 DOM 次序处理，收益不抵复杂度。
 */
export type ButtonPlacement = 'left' | 'right';

/** 默认档位：与 host schema 的 `default('right')` 同源，且等于本插件历史行为。 */
export const DEFAULT_BUTTON_PLACEMENT: ButtonPlacement = 'right';

/**
 * 档位 → 宿主插槽名。
 *
 * **必须重新注册，不能靠 CSS 挪。** 两个插槽都是 list 型，落点由宿主 `InputBar` 里
 * `renderSlot(...)` 的调用位置决定（`skeleton/InputBar.tsx:534`/`:540`）：
 * `input.left` 在 `css.tools`、`input.right` 在 `css.trailing > css.standardControls`。
 * `order` / `flex-direction` 只能排同组内的次序，改不了 DOM 父节点。
 *
 * 两个插槽在 16 个代次里都存在（逐代实测：`dsh-client-ui-conversation` 的
 * `lib/client.js` 里 `conversation.input.left` / `.right` 各命中 2 次，0.1.2-rc.1
 * 至 0.3.0-rc.1 全部为真；0.3.0-rc.1 是 2026-12-14 补测的），所以这一档**没有**
 * 跨代次降级问题——与
 * `Tooltip` 的 `onlyWhenClipped` 那种「0.2.2 起才有」的 prop 不同。
 */
export const BUTTON_PLACEMENT_SLOTS = {
  left: 'conversation.input.left',
  right: 'conversation.input.right',
} as const satisfies Record<ButtonPlacement, string>;

/**
 * 从设置快照解析档位。
 *
 * 非法/缺失回 `right`（与 host schema 的 default 同源）；`status !== 'ready'` 也回
 * `right`——它只负责「值是什么」，不负责「该不该挂」，后者由挂载器按 setchButton
 * 那份判定走。
 * @param snapshot - 设置 scope 快照（`value` 当不可信输入处理）。
 * @returns 两档之一。
 */
export function resolveButtonPlacement(snapshot: {
  readonly status: string;
  readonly value?: unknown;
}): ButtonPlacement {
  if (snapshot.status !== 'ready') return DEFAULT_BUTTON_PLACEMENT;
  const value = snapshot.value;
  if (value === null || typeof value !== 'object') return DEFAULT_BUTTON_PLACEMENT;
  const raw = (value as Record<string, unknown>)['buttonPlacement'];
  return raw === 'left' ? 'left' : DEFAULT_BUTTON_PLACEMENT;
}

/**
 * 档位是否合法（供设置卡校验复用，避免两处各写一份字面量）。
 * @param raw - 待判定的取值。
 * @returns 是 `ButtonPlacement` 时为 true。
 */
export function isButtonPlacement(raw: unknown): raw is ButtonPlacement {
  return raw === 'left' || raw === 'right';
}
