/**
 * 侧栏时钟图标风格的**纯逻辑**：设置值解析与「自动」档的 DSH 版本映射。
 *
 * 三个具体风格与内核代次的对应关系：
 *  - `official`：DSH `0.3.0` 起（`>=0.3.0-rc.1`，含 prerelease）—— 16×16 官方
 *    `clock-outline` 几何（`r=6.5`、1px 非缩放描边、平头指针）。
 *  - `modern`：DSH `0.2.x` —— 24×24 描边（`r=9.5`、2 单位描边、圆头）。
 *  - `classic`：DSH `0.1.x` —— 10×10 点阵。
 *
 * 版本来源是客户端启动清单 `globalThis.__DSH_BOOT__?.release?.version`（0.2.2-rc.2
 * 起稳定提供）。更老的内核没有 release，此时退回**设置服务探测**：有 `configForms`
 * 是 0.2.0+，只有 `settingsScope` 是 0.1.x。两套判据都失效时调用方决定降级方向。
 *
 * 本模块不碰 DOM / React / Node 内置模块，`tests/` 可直接 import 跑决策表。
 * @module dsh-later/client/clock-icon-style
 */

/** 设置项 `clockIconStyle` 的取值：`auto` 或三个具体风格之一。 */
export type ClockIconStyle = 'auto' | 'official' | 'modern' | 'classic';

/** 去掉 `auto` 之后实际渲染的风格（badge 的 `data-icon` 也写这个值）。 */
export type ResolvedClockIconStyle = 'official' | 'modern' | 'classic';

/** 设置项默认值：与 host `Config.clockIconStyle` 的 `.default('auto')` 同源。 */
export const DEFAULT_CLOCK_ICON_STYLE: ClockIconStyle = 'auto';

/** 判断一个取值是否是合法的 `ClockIconStyle`（含 `auto`）。 */
export function isClockIconStyle(raw: unknown): raw is ClockIconStyle {
  return raw === 'auto' || raw === 'official' || raw === 'modern' || raw === 'classic';
}

/** 判断一个取值是否是可渲染的具体风格（不含 `auto`）。 */
export function isResolvedClockIconStyle(raw: unknown): raw is ResolvedClockIconStyle {
  return raw === 'official' || raw === 'modern' || raw === 'classic';
}

/** `auto` 档解析所需的宿主代次线索。 */
export interface ClockIconStyleEnv {
  /** DSH 版本号（如 `"0.3.0-rc.2"`）；读不到时缺省。 */
  readonly version?: string;
  /** 宿主是否提供新版设置服务 `configForms`（0.2.0+）。 */
  readonly configForms?: boolean;
}

/**
 * 把 DSH 版本号映射到对应的时钟风格。
 *
 * 判据只看主/次版本：`>=0.3`（含 0.3.0-rc.x 与更高主版本）→ official，`0.2.x`
 * → modern，其余（0.1.x 及更早）→ classic。prerelease 不改变所属小版本线。
 * @param version - 原始版本字符串；不可解析时返回 `undefined`。
 */
export function clockIconStyleForVersion(version: string | undefined): ResolvedClockIconStyle | undefined {
  if (typeof version !== 'string') return undefined;
  const match = /^v?(\d+)\.(\d+)\.\d+(?:[-+].*)?$/.exec(version.trim());
  if (match === null) return undefined;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (major > 0 || minor >= 3) return 'official';
  if (minor === 2) return 'modern';
  return 'classic';
}

/**
 * 从启动清单对象里读 release 版本号。
 *
 * 入参泛化为普通对象是为了测试能传桩；浏览器里默认读 `globalThis`。
 * @param globalScope - 带 `__DSH_BOOT__` 的对象。
 */
export function readBootReleaseVersion(globalScope: unknown = globalThis): string | undefined {
  if (globalScope === null || typeof globalScope !== 'object') return undefined;
  const boot = (globalScope as { readonly __DSH_BOOT__?: unknown }).__DSH_BOOT__;
  if (boot === null || typeof boot !== 'object') return undefined;
  const release = (boot as { readonly release?: unknown }).release;
  if (release === null || typeof release !== 'object') return undefined;
  const version = (release as { readonly version?: unknown }).version;
  return typeof version === 'string' && version.length > 0 ? version : undefined;
}

/**
 * 解析实际渲染风格。
 *
 * - 手动值（`official` / `modern` / `classic`）原样返回；
 * - `auto`：先用版本映射；版本读不到时退回 `configForms` 探测（有 = 0.2.x 的
 *   modern，无 = 0.1.x 的 classic）；
 * - 不传 `env`（例如 `session-presence` 自身收到 `auto` 的兜底）时回 `modern`，
 *   与改造前「非法或 auto 一律 modern」的旧行为一致。
 * @param setting - 设置快照里的原始值（不可信输入）。
 * @param env - 宿主代次线索；缺省表示没有探测信息。
 */
export function resolveClockIconStyle(
  setting: unknown,
  env?: ClockIconStyleEnv,
): ResolvedClockIconStyle {
  if (isResolvedClockIconStyle(setting)) return setting;
  if (env === undefined) return 'modern';
  const fromVersion = clockIconStyleForVersion(env.version);
  if (fromVersion !== undefined) return fromVersion;
  return env.configForms === true ? 'modern' : 'classic';
}
