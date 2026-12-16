/**
 * 进度条风格的**纯逻辑**：档位解析（官方同步 / 原外观）。
 *
 * 住在 `src/client/`（不在 `src/` 根目录）的理由与 `button-placement.ts`、
 * `bubble-marker.ts` 相同：设置解析（`useSchedulerSettings`、`ScheduleDock`）与
 * 设置卡要共用同一份口径，且不引任何 Node 内置模块、也不引 React，
 * `tests/` 能直接跑决策表。
 *
 * 默认档是 `official`：宿主没读到设置、旧环境没有设置服务、值非法时都落官方
 * 同步——「没读到」不该把界面留在旧外观上。
 * @module dsh-later/client/bar-style
 */

/** 进度条档位（与 host `Config.progressBarStyle` 的取值同源）。 */
export type ProgressBarStyle = 'official' | 'classic';

/** 默认档位：与 host schema 的 `default('official')` 同源。 */
export const DEFAULT_PROGRESS_BAR_STYLE: ProgressBarStyle = 'official';

/**
 * 从设置快照解析档位。
 *
 * 非法/缺失回 `official`（与 host schema 的 default 同源）；`status !== 'ready'`
 * 也回 `official`——没读到设置时落官方同步，而不是旧外观。
 * @param snapshot - 设置 scope 快照（`value` 当不可信输入处理）。
 * @returns 两档之一。
 */
export function resolveProgressBarStyle(snapshot: {
  readonly status: string;
  readonly value?: unknown;
}): ProgressBarStyle {
  if (snapshot.status !== 'ready') return DEFAULT_PROGRESS_BAR_STYLE;
  const value = snapshot.value;
  if (value === null || typeof value !== 'object') return DEFAULT_PROGRESS_BAR_STYLE;
  const raw = (value as Record<string, unknown>)['progressBarStyle'];
  return raw === 'classic' ? 'classic' : DEFAULT_PROGRESS_BAR_STYLE;
}

/**
 * 档位是否合法（供设置卡校验复用，避免两处各写一份字面量）。
 * @param raw - 待判定的取值。
 * @returns 是 `ProgressBarStyle` 时为 true。
 */
export function isProgressBarStyle(raw: unknown): raw is ProgressBarStyle {
  return raw === 'official' || raw === 'classic';
}
