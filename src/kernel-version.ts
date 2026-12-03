/**
 * 内核版本判定：读当前内核版本号，以及 semver 比较那一套（issue #75 的判据基础）。
 *
 * ## 为什么单独成文件
 *
 * 「代次矩阵」是**声明**支持到哪（`kernel-matrix.ts`），「版本探测」是**测量**当前跑在
 * 哪一代。两者被同一条判据链连着（`engines` / peer 由台账推导，运行期由版本号分流），
 * 但读者完全不同：台账只进脚本与护栏测试，版本探测进每一次投递与附件降级判定。
 *
 * 本模块同时是 `shell`/`schedule-compat`/`attachment-blocks` 三个运行期消费者的
 * 唯一版本来源，所以它必须保持**纯探测、可注入、零副作用**：
 * `readKernelVersion` 只读 `package.json`，不缓存（缓存在调用方，见
 * `schedule-compat.ts` 的 memo）。
 *
 * ## 为什么这里要读内核版本号（issue #75）
 *
 * 有些代次差异**不能靠符号存在性推断**，因为上游的两个破坏性变更不在同一个 rc 落地：
 * `kind:'plugin'` 在 **0.1.7-rc.1** 就被 v4 准入拒绝了，而 `renderEveryReminderBatchFraming`
 * 的改名要到 **rc.2** 才发生。rc.1 于是是一代「旧符号还在、旧 kind 已死」的组合代——
 * 任何按符号探测的分支都会在这里选错，且**选错是静默的**（提醒到点 100% 不投递，日志里没有
 * 一句能读的话）。0.1.5 与 0.1.7-rc.1 的 `dsh-schedule` 导出面在这两个版本上逐符号相同
 * （registry 里 `@deepseek-ai/dsh-schedule@0.1.5-rc.1` 与 `0.1.7-rc.1` 都存在，实测
 * `renderEveryReminderBatchFraming` / `allocateScheduleId` 两边都在），所以符号判据
 * 结构上不可能区分它们——只有版本号能。
 *
 * 于是规则是：**版本号优先，符号探测退居降级路径**。符号探测仍然留着，因为版本读不到时
 * 它比「猜一个」强；但那条路径必须**可见**（一次 `console.warn`），否则就是回到本次事故
 * 的成因：错得很安静。
 *
 * @module dsh-later/kernel-version
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// ── 内核版本判定（issue #75）───────────────────────────────────────────────────────

/**
 * `kind:'plugin'` 被内核淘汰的**最早**版本。
 *
 * 实测：0.1.7-rc.1 的 `@deepseek-ai/dsh-session-format-v3-to-v4` 在消息写入时刻对
 * `kind === 'plugin'` 直接 throw `format v4 message requires a producer-owned source kind`。
 * 这一代同时**仍**导出 `renderEveryReminderBatchFraming`（改名到 rc.2 才发生），所以
 * 「符号还在」不等于「kind 还被收着」——本常量就是把这条分界线写死在版本号上。
 */
export const PLUGIN_KIND_RETIRED_SINCE = '0.1.7-rc.1';

/**
 * 读内核版本时依次尝试的 specifier，先命中的算。
 *
 * 顺序的理由：`@deepseek-ai/dsh` 是宿主本体，「消息由谁准入」以它为准；但插件的模块解析
 * 根里未必看得见它（pnpm 隔离布局只保证 peer 可见），于是紧跟 `@deepseek-ai/dsh-schedule`
 * ——它是本插件**静态 import** 的包，一定解析得到，且与内核各包同版本发布（实测
 * 0.1.7-rc.1 与 0.2.1-rc.2 两棵树里 `dsh` / `dsh-schedule` / `dsh-llm` 的
 * `package.json` version 逐字相同）。最后再兜 `dsh-llm` / `dsh-session`。
 */
export const KERNEL_VERSION_SPECIFIERS = [
  '@deepseek-ai/dsh',
  '@deepseek-ai/dsh-schedule',
  '@deepseek-ai/dsh-llm',
  '@deepseek-ai/dsh-session',
] as const;

/** 一次版本读取的结果：版本号，以及它是从哪个包读到的（诊断文案要报后者）。 */
export interface KernelVersion {
  readonly version: string;
  readonly specifier: string;
}

/**
 * 版本读取的可注入面——与 `kernel-identity.ts` 同一纪律：**测试不依赖真实内核安装**，
 * 探测失败一律回 `undefined`，绝不猜成某个具体代次。
 */
export interface KernelVersionSources {
  /** specifier → 入口 URL（或路径）；解析失败应当**抛**，由读取处吞掉并换下一个候选。 */
  resolve?: (specifier: string) => string;
  /** 读文本文件；不可读时抛。 */
  readFile?: (filePath: string) => string;
  /** 候选 specifier 列表，默认 {@link KERNEL_VERSION_SPECIFIERS}。 */
  specifiers?: readonly string[];
}

/** 默认解析器：`import.meta.resolve`，与本模块真实 import 走同一套 ESM 语义。 */
function resolveSpecifierDefault(specifier: string): string {
  return import.meta.resolve(specifier);
}

/**
 * 从 specifier 取包名（去掉子路径）：`@scope/pkg/sub` → `@scope/pkg`，`pkg/sub` → `pkg`。
 *
 * 唯一实现。`kernel-identity.ts` 的 `readVersionDefault` 曾自己抄了一份（判据相同、
 * 边界写法不同），合并后两处同源——`@scope` 的包名必须带两段，去掉 scope 拼路径会
 * 找错 `package.json`（`@deepseek-ai/dsh` 在 `node_modules/@deepseek-ai/dsh/` 下）。
 */
export function packageNameOf(specifier: string): string {
  return specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0]!;
}

/**
 * 从入口文件向上找「`name` 等于该包」的 `package.json`，取其 `version`。
 *
 * 为什么不直接 `require('<pkg>/package.json>')`：实测 `@deepseek-ai/dsh@0.1.5-rc.1` 的
 * `exports` 里**没有** `./package.json` 这一条（0.1.7 起才有），直接 require 在旧代次会
 * `ERR_PACKAGE_PATH_NOT_EXPORTED`。跨代次都站得住的做法是解析到入口再向上走目录找
 * name 匹配的那一份。
 *
 * 这里也是**唯一实现**：`kernel-identity.ts` 的 `readVersionDefault` 用的是同一手法
 * （它比对插件的解析结果与宿主解析结果的版本号，看的是同一批 `package.json`），
 * 合并后统一走本函数，只是 `readFile` 由调用方给——`kernel-identity` 默认直接
 * `readFileSync`，测试可注入桩。
 *
 * `entry` 可以是 `file:` URL，也可以是裸路径（`kernel-identity` 的解析器返回 URL、
 * 宿主 `createRequire` 那条也已被转成 file URL）。
 *
 * @param specifier 包 specifier（取包名用，见 {@link packageNameOf}）。
 * @param entry 该包的入口（解析结果）。
 * @param readFile 读文本文件；不可读时应当**抛**（本函数吞掉并继续向上）。
 */
export function versionNearEntry(specifier: string, entry: string, readFile: (filePath: string) => string): string | undefined {
  const url = entry.startsWith('file:') ? fileURLToPath(entry) : entry;
  const packageName = packageNameOf(specifier);
  let dir = dirname(url);
  // 上溯层数上限 12：够穿过 pnpm 的 `.pnpm/<pkg>@<ver>/node_modules/<pkg>` 深链
  // （实测 `@deepseek-ai/dsh` 在 pnpm 布局下要穿 5～6 层才到含 name+version 的那份），
  // 又不会一路走到文件系统根去读别人的 package.json（`/` 下读到的任意一份都会让
  // 「版本号」变成不相干的数，比读不到更坏——它是静默错值，不是降级）。
  for (let depth = 0; depth < 12; depth += 1) {
    let raw: string | undefined;
    try {
      raw = readFile(join(dir, 'package.json'));
    } catch {
      /* 这一层没有可读的 package.json，继续向上 */
    }
    if (raw !== undefined) {
      try {
        const parsed = JSON.parse(raw) as { name?: unknown; version?: unknown };
        if (parsed.name === packageName && typeof parsed.version === 'string') return parsed.version;
      } catch {
        /* 不是合法 JSON（或不是我们要的那份），继续向上 */
      }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return undefined;
}

/**
 * 读当前内核的版本号。
 *
 * 三条刻意的取舍：
 *  - **依次尝试**多个 specifier，任一读到就用，全部读不到才 `undefined`；单押 `@deepseek-ai/dsh`
 *    会在 pnpm 隔离布局下必然读不到，于是每次投递都走降级路径。
 *  - 不做任何缓存策略上的花活：结果在本进程里不会变，但本函数的调用点在**每次投递**，
 *    所以缓存留在调用方（`schedule-compat.ts` 的 memo），这里保持纯探测、可注入、好测。
 *  - 抛错一律吞掉换下一个候选：解析不到是「这一路不通」，不是「内核坏了」。
 */
export function readKernelVersion(sources: KernelVersionSources = {}): KernelVersion | undefined {
  const resolve = sources.resolve ?? resolveSpecifierDefault;
  const readFile = sources.readFile ?? ((filePath: string) => readFileSync(filePath, 'utf8'));
  for (const specifier of sources.specifiers ?? KERNEL_VERSION_SPECIFIERS) {
    let entry: string;
    try {
      entry = resolve(specifier);
    } catch {
      continue;
    }
    const version = versionNearEntry(specifier, entry, readFile);
    if (typeof version === 'string' && version.length > 0) return { version, specifier };
  }
  return undefined;
}

/** 解析后的版本号（semver 2.0.0 的子集：`MAJOR.MINOR.PATCH[-PRERELEASE][+BUILD]`）。 */
export interface ParsedVersion {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  /** 预发布标识（`rc.1` → `['rc','1']`）；正式版为空数组。 */
  readonly pre: readonly (string | number)[];
}

const VERSION_PATTERN = /^\s*v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?\s*$/;

/** 解析版本号；不合法时 `undefined`（**不**回落到 0.0.0——那会把「读不懂」判成「很旧」）。 */
export function parseVersion(raw: string | undefined): ParsedVersion | undefined {
  if (typeof raw !== 'string') return undefined;
  const m = VERSION_PATTERN.exec(raw);
  if (m === null) return undefined;
  const pre = m[4] === undefined
    ? []
    : m[4].split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part));
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre };
}

/** semver §11 的单个预发布标识比较：数字 < 非数字；数字按值；字符串按 ASCII。 */
function comparePreIdentifier(a: string | number, b: string | number): number {
  const aNum = typeof a === 'number';
  const bNum = typeof b === 'number';
  if (aNum && bNum) return a < b ? -1 : a > b ? 1 : 0;
  if (aNum) return -1;
  if (bNum) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * 版本号比较（含预发布），返回 `-1 / 0 / 1`；任一侧读不出时 `undefined`。
 *
 * 预发布这条**不能省**：本文件要判的阈值就是 `0.1.7-rc.1`，而按「预发布一律最低」的粗规则，
 * `0.1.7-rc.1` 与 `0.1.7` 之外的一串 `0.1.7-alpha.2 / rc.2` 会全被压平——正是要区分的东西被抹掉。
 */
export function compareVersions(left: string | undefined, right: string | undefined): number | undefined {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (a === undefined || b === undefined) return undefined;
  for (const key of ['major', 'minor', 'patch'] as const) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
  }
  // 同版本号：无预发布 > 有预发布。
  if (a.pre.length === 0 || b.pre.length === 0) {
    if (a.pre.length === b.pre.length) return 0;
    return a.pre.length === 0 ? 1 : -1;
  }
  const shared = Math.min(a.pre.length, b.pre.length);
  for (let i = 0; i < shared; i += 1) {
    const c = comparePreIdentifier(a.pre[i]!, b.pre[i]!);
    if (c !== 0) return c;
  }
  // 前缀相同：标识多的一方更大（semver §11）。
  if (a.pre.length === b.pre.length) return 0;
  return a.pre.length > b.pre.length ? 1 : -1;
}

/** `raw >= threshold`；任一侧解析不出来返回 `undefined`（调用方决定降级方向）。 */
export function versionAtLeast(raw: string | undefined, threshold: string): boolean | undefined {
  const c = compareVersions(raw, threshold);
  return c === undefined ? undefined : c >= 0;
}
