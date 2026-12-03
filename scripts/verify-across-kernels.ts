#!/usr/bin/env node
/**
 * 跨内核代次回归 · 在真内核上跑真入口（issue #75 / #76 的复发防线）。
 *
 * ## 为什么需要它
 *
 * 单测与 `typecheck` 都只在**本仓 devDependencies 那一版内核**上成立；而 #75 的故障
 * （0.1.7-rc.1 上提醒 100% 不投递）与 #76 的故障（`HH:mm` 被上游文法拒）都只在
 * **特定代次**上显形，跨代差异不会出现在本地 `npm test` 里。仓库已有的 `sync-peer-matrix`
 * 只同步 peer 范围，也不执行任何行为。
 *
 * 本脚本对每一个代次：拉起那一代**真内核**（不是 mock），经**注册命令的真实派发路径**
 * 执行判据，然后打印表格 + 落 JSON，退出码 0/1/2 可直接当门禁。
 *
 * ## 用法
 *
 *     npm run build
 *     node scripts/verify-across-kernels.mjs                       # 默认 mount,function
 *     node scripts/verify-across-kernels.mjs --steps mount,function,type,gate
 *     node scripts/verify-across-kernels.mjs --versions 0.1.7-rc.1,0.2.1-rc.2
 *     node scripts/verify-across-kernels.mjs --kernel-root ~/dsh-versions --hold 12
 *     node scripts/verify-across-kernels.mjs --no-install      # 只用已铺好的树，缺的报「未判定」
 *
 * 退出码：0 全绿；1 有红（真回归失败）；2 有未判定（代次装不出来 / 组合漂移，需要人看一眼）。
 *
 * ### 四个面（issue #97 补齐后两个）
 *
 * | step | 面 | 判据 |
 * |---|---|---|
 * | `mount` | 装配 | 真内核冷启动、插件 `activated`、AgentRegistry 可用 |
 * | `function` | 功能 | `at` 五种文法经真实命令派发 + 到点投递的事件形状 + **已关闭会话**到点投递 |
 * | `type` | 类型 | 把仓库 `@deepseek-ai/dsh*` 依赖线换成该代次后跑**两个** tsconfig（不短路） |
 * | `gate` | 门禁 | 用**该代次自己的** `evaluatePluginCompatibility` 判一遍，再用最新语义判一遍 |
 *
 * 后两个是 #97 补的：本轮实测的三条真红（0.1.5 跨代 tsc 19 条、0.1.2 的 `attachments`/`FileBlock`、
 * ≤0.1.5 的 app-boot 不导出 `evaluatePluginCompatibility`）**全部落在当时没覆盖的面上**，
 * 只能靠工作区外部工具手工补测 —— 那正是"结论寄存在某台机器上"，本脚本注释里写要避免的事。
 *
 * ## 口径：代次必须按 rc 粒度判，且"装出来的"未必是"请求的"（issue #97 #1）
 *
 * `@deepseek-ai/dsh@0.1.5-rc.1` 的依赖写的是 `dsh-app-boot: ^0.1.5-rc.1`，装出来实际是
 * `dsh-app-boot 0.1.5-rc.3` —— 于是"0.1.5-rc.1 已通过"这句话悄悄变成了"rc.1 启动器 + rc.3 组件"。
 * 而 #75 的教训恰恰是**代次按 rc 判**（0.1.7-rc.1 与 rc.2 的破坏性变更不在同一代落地）。
 * 所以这里：**装的时候 pin exact**（启动器 + 关键包逐包 pin），**报的时候记 requested/resolved 两列**，
 * 只要关键包解析到的版本与请求的不一致，结论直接降级为「未判定（组合漂移）」——不许假绿。
 *
 * ## 装配口径三条（住在 `scripts/kernel-assembly.mjs`，全部可在假树上断言）
 *
 * 这三条以前是"注释里的打算"，不是代码。后果是脚本把自己的装配毛病报成了内核事实：
 * `src/upstream-compat.ts` 的 0.1.5 条目一度写着「0.1.5-rc.1 装不起来」，而实测同一棵树
 * 补齐 peer 之后 mount 是 GREEN（`投递 spliced=1 / dispatch=Y / at 5/5`）。
 *
 * 1. **内核包按实际落点找，不写死顶层**（`resolveBootEntry` / `findScopedDir` / `indexScopedDirs`）。
 *    纯 `npm i @deepseek-ai/dsh@<v>` 会把整条线嵌到 `dsh/node_modules/` 下：写死顶层时
 *    启动器报 `Cannot find module`（假红），而 `dsh-base/cordis.patch.yml` 找不到则是
 *    **静少一层补丁**照样报绿（假绿）—— 同一个假设，两种相反的坏结果。找不到就未判定，
 *    并把找过的位置全部列出来。
 * 2. **peer 回填覆盖树里全部 `@deepseek-ai/*`，迭代到收敛**（`ensureTreePeers`）。
 *    `--legacy-peer-deps` 那一路不装 peer（保留它，否则 caret 会把整条线漂到更晚 rc，
 *    "请求代次=装出代次"这条判据作废），而上游把内核兄弟普遍声明成 peer。
 *    `optional: true` 的 peer 跳过（实测 0.1.5 树里 26 条）。
 * 3. **同源守卫**（`auditPluginSources`）：插件解析到的每个内核包必须落在这棵树里、
 *    且版本等于宿主 `dsh`。下面第 3 条判据纪律讲的是"应该"，这一条才是"检查"：
 *    不成立时这次 mount 证明的不是该代次，直接判红并单独占两行输出。
 *
 * ## 注意（三条判据纪律，都是踩过的坑）
 *
 * 1. **别用"日志里搜得到文本"当投递判据**：创建事件与命令回执里含同样的正文，
 *    会同时造成假绿和假红。真投递 = 一条 `agent/inbox/spliced` 且其 `inserted[].content`
 *    带 nonce，随后一条 `schedule/change operation:dispatch`。
 * 4. **已关闭会话与热会话的判据必须分开数**（issue #11b）：两个用例各用自己的 nonce，任何一方
 *    `spliced=0` 都单独判红。混在一起数时，"热会话投递成功"会替"没投出去"打掩护。
 *
 *    ⚠️ **这一维的名字以前叫「冷会话」，那是误读**（issue #128 复核出来的）。它做的是
 *    `create → 建提醒 → dispose() → 等`：会话**被打开过**又关掉，而且每次跑用全新 sessionId。
 *    所以它证明的是「投递不再依赖会话是否 live」，**不**证明 #128 要的「会话从没被打开过也会
 *    自己拉起来」，也覆盖不到「同会话第二条」与「重启后带历史已投条目」（`gaveUp` 是进程内状态）。
 *    后两面由 `tests/due-index-consumption.test.mjs` 的验收①②③钉住（那里 sidecar 有、
 *    `published` 里没有，才是"从没被打开过"的形状）。改名字是为了不让下一个看矩阵的人
 *    把这一维当成 #128 那一面已经验过。
 *
 *    **「从没被打开过」在真内核上的那一面见 `npm run verify:cold`**（`scripts/verify-cold-attribution.mjs`，
 *    issue #144）。它做的是 `create → 只留宿主进程 → 等到期 → **在连浏览器之前**读持久化日志`，
 *    并把「先读日志、再连浏览器」做成断言闸门，而不是写在注释里靠人自觉。本矩阵**不**假装覆盖
 *    这一面：本文件里的会话都由 `ctx.agents.create()` 造出来，也就是都被打开过。
 *
 * 2. 会话日志是**多帧 zstd 拼接**（每次 flush 追加一帧），`zstdDecompressSync` 只解第一帧；
 *    这里按帧 magic 切分逐帧解。
 * 3. 内核模块必须解析到**被测那一代**：插件目录直接挂载会让它用自己 `node_modules` 里
 *    那份宿主包（版本矩阵当场失真）。所以是把插件实体副本放进 `<临时HOME>/profiles/…/node_modules`，
 *    再把该代版本树软链铺成同一层的 `node_modules`。⚠️ 这条过去只是**做法**，没有**判据**：
 *    铺错时脚本照样报绿，插件自己那句"内核模块出现双实例"的告警也会在这份汇总里被折掉。
 *    现在由上面装配口径第 3 条把它变成会判红的检查。
 *
 * ## 隔离与它的边界（别把自检当通用防线）
 *
 * 目录级隔离：临时 `DSH_HOME` + 版本树软链 + 插件实体副本。**没有** unshare / 容器，而
 * `function` 面会真的执行插件业务代码。对只写 `DSH_HOME` 内 `sessions/`、`storages/`、
 * `plugin-state/` 的插件（dsh-later 已实测确认）结论可信；换到有外发副作用的插件，先加遮蔽。
 * 越界自检覆盖这三类目录与 `~/.dsh` 根级文件（issue #97 #3：此前只扫 `sessions/`，
 * 于是 `~/.dsh/plugin-state/later/` 里的残留被漏掉，还对外说过"已清理"）。
 *
 * 与 devkit 的关系：devkit 是本机工作区里的工具集，CI 与别人的 checkout 都没有它；
 * 本脚本自包含（只依赖本仓 + 被测内核树 + pnpm/git），所以它是这份回归**长期该待的地方**。
 * @module scripts/verify-across-kernels
 */
import { spawnSync } from 'node:child_process';
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync,
  rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Dirent } from 'node:fs';
import { zstdDecompressSync } from 'node:zlib';
import { compareVersions, KERNEL_GENERATIONS, KERNEL_SCOPED_PACKAGES } from '../lib/upstream-compat.js';
import { runTypecheck } from './typecheck-all.ts';
import {
  APP_BOOT_PACKAGE, auditPluginSources, findScopedDir, indexScopedDirs, planPeerBackfill,
  resolveBootEntry, scanScopedPackages,
} from './kernel-assembly.ts';
import type { BootEntryLocation } from './kernel-assembly.ts';

const argv = process.argv.slice(2);
const opt = (name: string, dflt: string): string => {
  const i = argv.indexOf(`--${name}`);
  const value = i >= 0 ? argv[i + 1] : undefined;
  return value !== undefined ? value : dflt;
};
const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');
const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { name: string; version: string };
const NAME = PKG.name;
const KERNEL_ROOT = resolve(opt('kernel-root', join(homedir(), 'dsh-versions')));
const HOLD = Number(opt('hold', '12'));
const OUT_DIR = resolve(opt('out', join(ROOT, '.verify')));
const given = (opt('versions', '') || '').split(',').map((x: string) => x.trim()).filter(Boolean);
const VERSIONS: string[] = given.length ? given : KERNEL_GENERATIONS.map((g) => g.id);
/** 本脚本只认这四个面；写错一个字母就当场报错，别静默当成默认值跑。 */
const KNOWN_STEPS = ['mount', 'function', 'type', 'gate'];

const STEPS = parseSteps(opt('steps', 'mount,function'));

/**
 * 参与"代次一致性"的关键包：启动器 + 插件真正依赖的内核包。
 *
 * 不把 cordis / schemastery / cosmokit 算进来：它们跟的不是同一个版本线（实测把
 * `@deepseek-ai/schemastery` 一起改成内核版本会 `ERR_PNPM_NO_MATCHING_VERSION`）。
 */
export const KEY_PACKAGES = [
  'dsh',
  'dsh-app-boot',
  'dsh-base',
  'dsh-schedule',
  'dsh-session',
  'dsh-agent',
  'dsh-commands',
  'dsh-llm',
  'dsh-settings',
  'dsh-tools',
  'dsh-session-projection',
];

/**
 * 解析 `--steps`。
 * @param {string} text - 逗号分隔，如 `mount,function,type`。
 * @returns {string[]} 去重后的步骤名。
 * @throws {Error} 含未知步骤时抛错（拼错的 `--steps typ` 会比"没跑"更糟：它看起来像跑过了）。
 */
export function parseSteps(text: string | null | undefined): string[] {
  const steps = String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = steps.filter((s) => !KNOWN_STEPS.includes(s));
  if (unknown.length) throw new Error(`未知 steps：${unknown.join(', ')}（只认 ${KNOWN_STEPS.join(' / ')}）`);
  return [...new Set(steps)];
}

/**
 * 读出一棵树里关键包**实际**解析到的版本。
 * @param {string} treeRoot - 含 `node_modules/@deepseek-ai/*` 的目录。
 * @param {readonly string[]} [packages] - 关键包名（不带 scope）。
 * @returns {Record<string, string | null>} 包名 → 版本；没装为 null。
 */
export function resolvedVersions(
  treeRoot: string,
  packages: readonly string[] = KEY_PACKAGES,
): Record<string, string | null> {
  // 按实际落点读，不假设内核包在顶层：纯装启动器时整条线嵌在 `dsh/node_modules/` 下，
  // 只读顶层会把每个包都读成 null，而 null 的口径是"该代次没有这个包"—— 组合漂移于是
  // 对整棵树失明（混装树看起来反而最干净）。见 kernel-assembly.ts 的 indexScopedDirs。
  const index = indexScopedDirs(treeRoot);
  const out: Record<string, string | null> = {};
  for (const name of packages) {
    const dir = index.get(name);
    const man = dir === undefined ? null : join(dir, 'package.json');
    const parsed = man !== null && existsSync(man)
      ? (JSON.parse(readFileSync(man, 'utf8')) as { version?: unknown })
      : null;
    out[name] = typeof parsed?.version === 'string' ? parsed.version : null;
  }
  return out;
}

/**
 * 组合漂移报告：请求的代次 vs 每个关键包实际解析到的版本。
 *
 * `null`（没装）不算漂移 —— 那是"该代次没有这个包"，由装配失败或缺失清单负责报，
 * 混进来会让"少了包"和"版本错了"两种问题长得一样。
 * @param {string} treeRoot - 内核树。
 * @param {string} requested - 请求的代次，如 `0.1.5-rc.1`。
 * @param {readonly string[]} [packages]
 * @returns {{ packages: Record<string, { requested: string, resolved: string | null }>, drifted: string[] }}
 */
export function driftReport(
  treeRoot: string,
  requested: string,
  packages: readonly string[] = KEY_PACKAGES,
): { packages: Record<string, { requested: string; resolved: string | null }>; drifted: string[] } {
  const resolved = resolvedVersions(treeRoot, packages);
  const out: Record<string, { requested: string; resolved: string | null }> = {};
  const drifted: string[] = [];
  for (const [name, actual] of Object.entries(resolved)) {
    out[name] = { requested, resolved: actual };
    if (actual !== null && actual !== requested) drifted.push(`${name} ${requested}→${actual}`);
  }
  return { packages: out, drifted };
}

/**
 * 在 `~/.dsh` 下找本次测试的越界残留。
 *
 * 扫 `sessions/`、`storages/`、`plugin-state/` **与根级文件**——只扫 sessions 会漏掉
 * `plugin-state/later/xk-*.json` 这类（#97 #3 就是按残留现场发现的）。
 * @param {string} dshRoot - 真实 DSH_HOME，如 `~/.dsh`。
 * @param {string} [prefix] - 本次测试的 id 前缀，默认 `xk-`（与 `sessionId` 一致）。
 * @returns {string[]} 命中路径（文件或目录）。
 */
export function scanLeaks(dshRoot: string, prefix = 'xk-'): string[] {
  const found: string[] = [];
  const walk = (dir: string): void => {
    let entries: Dirent[] = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = join(dir, e.name);
      if (e.name.startsWith(prefix)) { found.push(p); continue; }
      if (e.isDirectory() && e.name !== 'node_modules') walk(p);
    }
  };
  for (const sub of ['sessions', 'storages', 'plugin-state']) walk(join(dshRoot, sub));
  try {
    for (const e of readdirSync(dshRoot, { withFileTypes: true })) {
      if (e.isFile() && e.name.startsWith(prefix)) found.push(join(dshRoot, e.name));
    }
  } catch { /* 根目录不存在就是没泄漏 */ }
  return found;
}

/**
 * 该包在该代次有没有发布（决定"pin 清单"与 peer 回填里要不要带它）。
 *
 * 加了**进程内记忆**：peer 回填现在是逐包迭代（实测 0.1.5-rc.1 第 1 轮就缺 19 个），
 * 不记忆的话每轮都要为同一个包发一次 `npm view`，一次回归多花十几分钟在网络往返上。
 * 记忆以 `包名@版本` 为键，一次运行内该事实不会变。
 */
const publishedCache = new Map<string, boolean>();
function published(name: string, version: string): boolean {
  const key = `${name}@${version}`;
  const cached = publishedCache.get(key);
  if (cached !== undefined) return cached;
  const r = spawnSync('npm', ['view', `@deepseek-ai/${name}@${version}`, 'version', '--json'],
    { encoding: 'utf8', timeout: 60_000 });
  const value = r.status === 0 && String(r.stdout).includes(version);
  publishedCache.set(key, value);
  return value;
}

/**
 * 把树里**已经装上但版本不是请求代次**的 `@deepseek-ai/dsh*` 包也 pin 回去（最多 3 轮）。
 *
 * 为什么光 pin 关键包不够：`dsh-base` 的补丁会加载一批 dsh-* 插件（本机实测 0.1.5 树里
 * `dsh-session-persistence-jsonl` / `dsh-jobs-local` 等被 caret 带到了 **0.1.5-rc.3**），
 * 于是 rc.1 的启动器 + rc.3 的插件混装——这是 #97 #1 那条"请求的代次 ≠ 装出来的代次"发生在
 * 传递依赖上。
 *
 * ⚠️ 但别把 "plugin(s) failed to load" 归因给这种混装本身。实测：混装树在**补齐 peer** 之后能
 * mount 成功（0.1.5-rc.1 GREEN，投递 spliced=1 / dispatch=Y / at 5/5）。当时的 RED 有两个根因
 * 都在本脚本自己身上——① 写死顶层 `dsh-app-boot` 路径，而纯 rc.1 安装会把它嵌到
 * `dsh/node_modules` 下（`Cannot find module …/app-boot/lib/index.js`）；② `--legacy-peer-deps`
 * 跳过 peer，而旧的 `ensureBootPeers` 只补 app-boot 一棵线，`dsh-session-persistence-jsonl` 恰是
 * 靠 **peer** 拿 `dsh-session-persistence`（`Cannot find package`）。
 * 两处现都已修（`resolveBootEntry` 按实际落点找启动器；`ensureTreePeers` 逐轮补齐全树 peer）。
 * 留这条注释的理由是通用的一条：**判"该代不支持"之前，先确认这三条装配口径都过了** ——
 * 装配没过的 RED 是脚本的 RED，不是内核的 RED，拿它下调支持范围就是把工具缺陷固化成产品边界。
 *
 * 只处理 `@deepseek-ai/dsh*`：`cordis` / `cordis-plugin-*` / `schemastery` 各有自己的次版本线，
 * 跟着内核版本改会把树改坏（实测 ERR_PNPM_NO_MATCHING_VERSION 那一类）。
 * @param {string} root - 内核树根。
 * @param {string} version - 目标代次。
 * @returns {{ pinned: number, skipped: string[] }} 补 pin 的包数与被跳过的包（该代次无此版本）。
 */
function pinAllDrifted(root: string, version: string): { pinned: number; skipped: string[] } {
  let pinned = 0;
  const skipped: string[] = [];
  for (let pass = 0; pass < 3; pass += 1) {
    // 整棵树的实际落点，含嵌套（见 resolvedVersions 的同一处理由）。
    const index = indexScopedDirs(root);
    if (index.size === 0) return { pinned, skipped };
    const specs: string[] = [];
    for (const [name, dir] of index) {
      if (!/^dsh(-|$)/.test(name)) continue;
      const man = join(dir, 'package.json');
      if (!existsSync(man)) continue;
      const actual = (JSON.parse(readFileSync(man, 'utf8')) as { version?: unknown }).version;
      if (actual === version) continue;
      if (published(name, version)) specs.push(`@deepseek-ai/${name}@${version}`);
      else if (!skipped.includes(name)) skipped.push(name);
    }
    if (specs.length === 0) break;
    const r = spawnSync('npm', ['i', '--no-audit', '--no-fund', '--save-exact', '--legacy-peer-deps', ...specs],
      { cwd: root, encoding: 'utf8', timeout: 900_000 });
    if (r.status !== 0) break;
    pinned += specs.length;
  }
  return { pinned, skipped };
}

/** {@link ensureTreePeers} 的可选项。 */
export interface EnsureTreePeersOptions {
  /** 该包在该代次是否已发布；默认走 `npm view`。 */
  published?: (name: string, version: string) => boolean;
}

/** {@link ensureTreePeers} 的结论。 */
export interface EnsureTreePeersResult {
  /** 本轮实际要求安装的包（全名）。 */
  installed: string[];
  /** 迭代了几轮。 */
  rounds: number;
  /** 仍未装上的 peer（全名）。 */
  stillMissing: string[];
  /** 其中**由启动器自己声明**的那部分（缺它一定起不来）。 */
  blocking: string[];
}

/**
 * 迭代补齐树里**全部** `@deepseek-ai/*` 声明的 peer（旧版只补 `dsh-app-boot` 一棵线）。
 *
 * 为什么必须扩到全部：`--legacy-peer-deps` 那一路**不装 peer**，而上游把内核兄弟普遍声明成
 * peer 而不是 dependency——实测 `dsh-session-persistence-jsonl` 的
 * `@deepseek-ai/dsh-session-persistence` 就在 `peerDependencies` 里。只补 app-boot 一棵线时，
 * 装配报 `Cannot find package '@deepseek-ai/dsh-session-persistence'`，脚本把它写成
 * 「装配失败 / 该代次装不起来」，于是**脚本自己的装配口径**被当成了内核事实
 * （`src/upstream-compat.ts` 的 0.1.5 条目曾据此把 0.1.5-rc.1 判死，实测补齐 peer 后同一棵树
 * mount 是 GREEN：投递 spliced=1 / dispatch=Y / at 5/5）。
 *
 * 收敛性：一轮装齐当轮全部缺件（一条 `npm i` 写全 —— 分次装会互相清理传递依赖，见
 * `kernelTree()` 里同样的教训），再扫一遍直到没有缺口。实测 0.1.5-rc.1 第 1 轮缺 19 个、
 * 第 2 轮 0 个。上限 6 轮只是火墙：真收敛不了要带着 `stillMissing` 出去，不许悄悄当补齐了。
 *
 * `optional: true` 的 peer 由 `planPeerBackfill()` 跳过（实测 0.1.5 树里有 26 条），
 * 那本来就是"该代次可以不提供"的声明，补它等于替这代多装东西。
 *
 * @param {string} root - 内核树根。
 * @param {string} version - 目标代次。
 * @param {(specs: string[]) => number} [install] - 装依赖；返回退出码（拆出来给测试注入）。
 * @param {{published?: (name: string, version: string) => boolean}} [options] - `published` 默认走 `npm view`。
 * @returns {{installed: string[], rounds: number, stillMissing: string[], blocking: string[]}}
 *   `blocking` = 仍未装上且**由 dsh-app-boot 自己声明**的 peer（缺它一定起不来）。
 */
export function ensureTreePeers(
  root: string,
  version: string,
  install: (specs: string[]) => number | null = (specs) => spawnSync(
    'npm', ['i', '--no-audit', '--no-fund', '--save-exact', '--legacy-peer-deps', ...specs],
    { cwd: root, encoding: 'utf8', timeout: 900_000 },
  ).status,
  options: EnsureTreePeersOptions = {},
): EnsureTreePeersResult {
  const isPublished = options.published ?? published;
  const planOf = () => planPeerBackfill(scanScopedPackages(root), { version, published: isPublished });
  const installed: string[] = [];
  let rounds = 0;
  let plan = planOf();
  for (let pass = 0; pass < 6; pass += 1) {
    rounds = pass + 1;
    if (plan.specs.length === 0) break;
    // 一轮装齐当轮全部缺口：分次 `npm i` 会让 npm 按"树里 package.json 的依赖"重算传递依赖，
    // 把上一次刚装上的东西当多余删掉（kernelTree() 里同样的教训）。
    installed.push(...plan.missing.map((m) => m.dep));
    const status = install(plan.specs);
    // 装不动就不要再转第二轮：npm 非零通常是范围本身无解，重试只会把时间烧光。
    if (status !== 0) break;
    // 装完重扫一遍：npm 会把新包连同它的传递依赖一起铺进树，缺口通常一次就收敛
    // （实测 0.1.5-rc.1：第 1 轮缺 19 个，第 2 轮 0 个）。
    plan = planOf();
  }
  const stillMissing = plan.missing.map((m) => m.dep);
  // 「挡路」的定义是**启动器自己**声明的 peer 仍缺：那一条缺了 boot() 一定起不来，报未判定；
  // 别的包声明的 peer 缺件交给 mount 自己报（实测有些代次确实带着缺失照样跑通）。
  // 按 dep 判断而不是按 `missing[].from`：同一依赖被多个包声明时 plan 只留第一条 `from`，
  // 按 from 过滤会把「app-boot 也声明了它」的那条漏掉。
  const bootDir = indexScopedDirs(root).get(APP_BOOT_PACKAGE);
  const bootPeerNames = new Set(Object.keys(readManifestPeers(bootDir)));
  const blocking = stillMissing.filter((dep) => bootPeerNames.has(dep));
  return { installed, rounds, stillMissing, blocking };
}

/** 读一个包目录的 peerDependencies；目录缺失/清单坏 ⇒ 空对象（不抛，交给上层判断）。 */
function readManifestPeers(dir: string | undefined | null): Record<string, string> {
  if (dir === undefined || dir === null) return {};
  const man = join(dir, 'package.json');
  if (!existsSync(man)) return {};
  try {
    const parsed = JSON.parse(readFileSync(man, 'utf8')) as { peerDependencies?: Record<string, string> };
    return parsed.peerDependencies ?? {};
  } catch {
    return {};
  }
}

/**
 * `resolveBootEntry()` 的带记忆包装（一棵树在一次运行里会被问很多次）。
 * @param {string} root
 * @returns {{entry: string|null, searched: string[], nested: boolean}}
 */
const bootEntryCache = new Map<string, ReturnType<typeof resolveBootEntry>>();
function bootEntryOf(root: string): ReturnType<typeof resolveBootEntry> {
  const hit = bootEntryCache.get(root);
  if (hit !== undefined) return hit;
  const located = resolveBootEntry(root);
  bootEntryCache.set(root, located);
  return located;
}

/** 找不到启动器时的可诊断文案：把**找过的每一个位置**原样交出去。 */
function bootMissingNote(root: string, boot: { searched: string[] } | { entry: null }): string {
  const wanted = join('@deepseek-ai', APP_BOOT_PACKAGE, 'lib', 'index.js');
  // `entry: null` 的两条分支（找不到包 / 包在入口不在）都带 `searched`，这里做一次收窄。
  const searched = 'searched' in boot && Array.isArray(boot.searched) ? boot.searched : [];
  return `树里找不到启动器入口 @deepseek-ai/${APP_BOOT_PACKAGE}（相对路径 ${wanted}）；`
    + `从 ${root} 起找过 ${searched.length} 个位置：${searched.map((p: string) => p.replace(root, '<root>')).join(' , ') || '（顶层与嵌套 node_modules 都没有该包目录）'}`;
}

/**
 * 取该代次的内核树；没有就现装一次。
 *
 * **pin exact**（#97 #1）：只装 `dsh@<v>` 会让它 package.json 里的 `^<v>` 把兄弟包带到
 * 同 minor 的**更晚 rc**（0.1.5-rc.1 装出 rc.3 的 app-boot/base/schedule），"代次结论"当场失真。
 * 所以启动器装完后，把每个在该代次**有发布**的关键包再 `@<v>` 精确装一遍。
 * @param {string} version - 目标代次。
 * @returns {{ root: string | null, note: string | null, pinned: boolean }}
 */
function kernelTree(version: string): KernelTree {
  if (version.startsWith('/')) return { root: version, note: null, pinned: false };
  const root = join(KERNEL_ROOT, version);
  const marker = join(root, '.xk-pinned');
  // 路径不写死顶层：纯 `npm i @deepseek-ai/dsh@<v>` 会把启动器嵌到 `dsh/node_modules/` 下，
  // 按顶层判断会把"树其实完整"误判成"树不完整"（这正是 0.1.5-rc.1 曾被判 RED 的两条根因之一）。
  const boot = () => bootEntryOf(root);
  const hasBoot = () => boot().entry !== null;
  if (existsSync(marker) && hasBoot()) return { root, note: '复用本地（已按代次 pin）', pinned: true };
  if (argv.includes('--no-install')) {
    return hasBoot()
      ? { root, note: '复用本地（该树未 pin，可能组合漂移）', pinned: false }
      : { root: null, note: `${bootMissingNote(root, boot())}，且 --no-install`, pinned: false };
  }
  mkdirSync(root, { recursive: true });
  if (!existsSync(join(root, 'package.json'))) writeFileSync(join(root, 'package.json'), '{"private":true}\n');
  const pins = KEY_PACKAGES.filter((n) => published(n, version));
  const specs = pins.map((n) => `@deepseek-ai/${n}@${version}`);
  // **一条命令装齐**（启动器 + 关键包都 pin 到同一代次）。分两条装过一次，结果 npm 按"树里
  // package.json 的依赖"把前一条带来的传递依赖重算一遍，顺手把 `cordis-plugin-group` 当多余删了，
  // 于是装配报 `Cannot find package` —— 装依赖这种图问题只能一口气交给 npm，别自己分步。
  // `--save-exact` 是必须的：默认 `npm i pkg@0.1.5-rc.1` 会把 `^0.1.5-rc.1` 写进 package.json，
  // 于是**下一次**解析（重试 / 重跑）按 caret 取到同 minor 的更晚 rc —— pin 当场失效。
  const install = (extra: string[] = []) => spawnSync('npm', ['i', '--no-audit', '--no-fund', '--save-exact', ...extra, ...specs],
    { cwd: root, encoding: 'utf8', timeout: 900_000 });
  // 安装上限：CI 里一次意外卡死不该拖垮整条回归，未判定比假绿/假红都有用。
  let r = install();
  if (r.status !== 0 && /ERESOLVE|peer dep/i.test(`${r.stdout}${r.stderr}`)) {
    // 上游几代的 peer 范围自相矛盾（0.1.5 的 dsh-schedule 对 dsh-agent 的范围与它自己装的版本不一致）。
    // 我们只是**按版本 pin**，不是在挑特性，所以松 peer 不改变"这一代是什么版本"。
    // 代价是这一路不装 peer —— 缺的 peer 由 ensureTreePeers() 显式逐轮补齐，不再指望 npm。
    r = install(['--legacy-peer-deps']);
  }
  bootEntryCache.delete(root);
  if (!hasBoot()) {
    return { root: null, note: `npm i 后仍没有可执行的启动器：${bootMissingNote(root, boot())}`, pinned: false };
  }
  const peers = ensureTreePeers(root, version);
  if (peers.blocking.length) {
    return { root: null, note: `启动器的 peer 装不齐（${peers.blocking.join(', ')}）`, pinned: false };
  }
  // 传递依赖也会 caret 漂移（0.1.5 的插件被带到 rc.3）—— 装配前把整条 dsh-* 线拉回请求代次。
  const driftPins = pinAllDrifted(root, version);
  // 补 pin 后 peer 可能又缺（包版本变了，声明的 peer 也变），再迭代一轮。
  const peers2 = ensureTreePeers(root, version);
  bootEntryCache.delete(root);
  writeFileSync(marker, `${version}\n${pins.join('\n')}\n`);
  const drift = driftReport(root, version).drifted;
  const peerNote = [
    peers2.installed.length ? `补装 peer ${peers2.installed.length} 个/${peers2.rounds} 轮` : '',
    peers2.stillMissing.length ? `仍有非启动器 peer 缺失 ${peers2.stillMissing.length} 个` : '',
    driftPins.pinned ? `拉回 dsh-* 漂移 ${driftPins.pinned} 个` : '',
  ].filter(Boolean).map((x) => `；${x}`).join('');
  return {
    root,
    note: drift.length
      ? `现场安装（pin 后仍漂移：${drift.join(', ')}${peerNote}）`
      : `现场安装（pin ${pins.length} 个关键包${peerNote}）`,
    pinned: pins.length > 0,
  };
}

/** {@link kernelTree} 的结论。 */
interface KernelTree {
  /** 内核树根；`null` 表示这一代没有可用的树。 */
  root: string | null;
  /** 人读的来源说明；`null` 表示纯路径（`--versions /abs/path` 形态）。 */
  note: string | null;
  /** 是否已按代次 pin 过。 */
  pinned: boolean;
}

/** 按 zstd 帧 magic 切分逐帧解（多帧拼接的日志只解第一帧会漏掉后半）。 */
function unzstdAllFrames(buf: Buffer): string {
  const MAGIC = [0x28, 0xb5, 0x2f, 0xfd];
  const cuts: number[] = [0];
  for (let i = 0; i + 4 <= buf.length; i += 1) {
    if (buf[i] === MAGIC[0] && buf[i + 1] === MAGIC[1] && buf[i + 2] === MAGIC[2] && buf[i + 3] === MAGIC[3]) cuts.push(i);
  }
  const parts: string[] = [];
  for (let k = 0; k < cuts.length; k += 1) {
    const from = cuts[k];
    if (from === undefined) continue; // cuts 以 0 开头，这里只为类型收窄
    const to = cuts[k + 1] ?? buf.length;
    if (to <= from) continue;
    try { parts.push(zstdDecompressSync(buf.subarray(from, to)).toString('utf8')); }
    catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      parts.push(`#frame${k} 解码失败 ${message.slice(0, 60)}`);
    }
  }
  return parts.join('\n');
}

/**
 * 读整个 home 下的事件，并按**日志文件**归组。
 *
 * 为什么要归组：`function` 面现在有两个用例（热会话 / 已关闭会话），它们的投递证据必须能
 * **各自归因**。早期版本把 `schedule/change operation: dispatch` 直接在全量事件里 `some()`，
 * 于是热用例与关闭用例的 `dispatched` 字段**恒等**——两个字段永远同真同假，关闭那一维对结论
 * 的贡献是 0，却会在汇总里显示成 `true`。
 *
 * 归属口径是**确定性事实、不是猜**：内核把每个会话写成
 * `<home>/sessions/<cwd 编码>/<sessionId>/session.v4.jsonl(.zstd)`，目录名就是 sessionId。
 * 这里让每个事件带上 `sessionDir`（最近的那层会话目录名），调用方按它归属。
 * @param {string} home - 本次运行的临时 DSH_HOME。
 * @returns 全部事件与按 sessionId 归组的事件。
 */
function readEvents(home: string): { events: KernelEvent[]; bySession: Map<string, KernelEvent[]> } {
  const events: KernelEvent[] = [];
  const bySession = new Map<string, KernelEvent[]>();
  const stack: string[] = [home];
  while (stack.length) {
    const dir = stack.pop();
    if (dir === undefined) break; // while 条件已保证非空，这里只为类型收窄
    let entries: Dirent[] = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') stack.push(p); continue; }
      if (!/\.(jsonl|log)(\.zstd)?$/.test(e.name)) continue;
      // 会话目录名 = sessionId（日志文件名固定是 session.v4.jsonl[.zstd]）。
      const sessionDir = basename(dir);
      try {
        if (statSync(p).size > 40 * 1024 * 1024) continue;
        const text = /\.zstd$/.test(p) ? unzstdAllFrames(readFileSync(p)) : readFileSync(p, 'utf8');
        for (const line of text.split('\n')) {
          if (!line.trim().startsWith('{')) continue;
          let parsed: Record<string, unknown>;
          try { parsed = JSON.parse(line) as Record<string, unknown>; } catch { continue; }
          const event: KernelEvent = { ...parsed, raw: line, sessionDir };
          events.push(event);
          const bucket = bySession.get(sessionDir);
          if (bucket === undefined) bySession.set(sessionDir, [event]);
          else bucket.push(event);
        }
      } catch { /* 读不了就跳过这个文件 */ }
    }
  }
  return { events, bySession };
}

/** 启动器模块（`dsh-app-boot`）里本脚本用到的成员。 */
interface BootModule {
  /** 读一层 cordis 补丁。 */
  loadOverlayPatches(name: string, path: string): unknown[];
  /** 起内核。 */
  boot(
    name: string,
    rootConfig: string,
    patches: unknown[],
    setup: (ctx: BootPluginContext) => void,
  ): Promise<BootContext>;
}

/** boot 回调里给插件的注册面（只声明用到的成员）。 */
interface BootPluginContext {
  /** 注册一个服务/对象到内核容器。 */
  provide(name: string, value: Record<string, unknown>): void;
}

/**
 * `ctx.agents.create()` 的返回值。
 *
 * 内核各代的形状不一致：有的返回 `{ agent }` 包装，有的直接把 agent 返回。调用方统一用
 * `handle?.agent ?? handle` 取值，所以这里同时声明两种形态（`agent` 可选、并且自身也可
 * 被当作 agent 用）。
 */
interface AgentHandle {
  /** 会话 id（判定按它归属日志）。 */
  id?: unknown;
  /** 包装形态下的 agent 本体。 */
  agent?: unknown;
  /** 直接形态：会话面（子会话判据读 header.delegationDepth）。 */
  session?: { header?: { delegationDepth?: unknown } };
  /** 释放这个 agent/session。 */
  dispose?(): unknown;
  /** 其余字段。 */
  [key: string]: unknown;
}

/** boot 之后拿到的宿主上下文（只声明用到的成员）。 */
interface BootContext {
  /** 按会话 id 创建 agent。返回的 handle 同时**就是** agent 时也能被调用方直接使用。 */
  agents: {
    create(input: { sessionId: string; meta?: Record<string, unknown> }): Promise<AgentHandle>;
  };
  /** 执行命令。 */
  commands: {
    execute(
      agent: unknown,
      command: string,
      argv: string[],
      signal: AbortSignal,
    ): Promise<{ result?: { text?: unknown; kind?: unknown }; kind?: unknown }>;
  };
  /** 日志面（插件告警走这里）。 */
  logger: unknown;
  /** 释放上下文。 */
  dispose?(): unknown;
}

/** 会话日志里的一条内核事件（只声明判据用到的字段，其余原样透传）。 */
interface KernelEvent {
  /** 事件类型。 */
  type?: string;
  /** 事件负载。 */
  data?: {
    /** `agent/inbox/spliced` 插入的条目数。 */
    inserted?: { length?: number };
    /** `schedule/change` 的操作名。 */
    operation?: string;
    /** `schedule/change` 的 id。 */
    id?: string;
    /** 其余负载字段。 */
    [key: string]: unknown;
  };
  /** 原始 JSONL 行。 */
  raw: string;
  /** 该日志所属的会话目录名（= sessionId）。 */
  sessionDir: string;
  /** 其余字段原样保留。 */
  [key: string]: unknown;
}

/** {@link atShapes} 造出的一个 at 形状用例。 */
interface AtShape {
  /** 人能读的标签。 */
  label: string;
  /** 送进命令的 at 对象（有的是对象，有的是字符串——正是要测的两种形态）。 */
  at: Record<string, unknown> | string;
  /** 是否应当被解析成可构建的定时。 */
  mustBuild: boolean;
  /** 其余字段。 */
  [key: string]: unknown;
}

/** 未来 N 天的本地日期（避免"时刻已过"被上游拒，从而污染 at 判据）。 */
function futureDate(days: number): string {
  const d = new Date(Date.now() + days * 86_400_000);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function atShapes(): AtShape[] {
  const date = futureDate(3);
  const tz = 'Asia/Shanghai';
  return [
    { label: '面板原生 HH:mm', at: { date, time: '09:00', time_zone: tz }, mustBuild: true },
    { label: '个位小时带秒', at: { date, time: '9:00:00', time_zone: tz }, mustBuild: true },
    { label: '个位无秒', at: { date, time: '9:00', time_zone: tz }, mustBuild: true },
    { label: '严格基线', at: { date, time: '09:00:00', time_zone: tz }, mustBuild: true },
    // 无偏移字符串必须**被拒且给出可执行提示**：猜宿主时区会把用户意图的时刻改掉，比报错更糟。
    { label: '无偏移字符串应拒+提示', at: `${date} 09:00`, mustBuild: false, mustHint: true },
  ];
}

/**
 * 每一代的判定记录。字段**故意全部可选**：`runOne` 在早退路径（无树 / 无启动器 /
 * 无 dsh-base / 读不到宿主版本）只填 `version` + `verdict` + `notes`，而正常路径会逐步
 * 补上 `runtime` / `sameSource` / `child` / `delivery` 等。用一个必填的宽接口会把
 * "早退时缺字段"变成编译期错误，而那些早退恰恰是设计好的分支。
 */
interface VersionRecord {
  /** 请求的代次（或一个绝对路径）。 */
  version: string;
  /** 判定结论：GREEN / RED / UNDETERMINED。 */
  verdict: string;
  /** 人读的补充说明（每行一条）。**必须存在**：早退路径也要能追加，不能被当成可空。 */
  notes: string[];
  /**
   * 关键包的请求 vs 实解析版本。
   *
   * **可缺**：早退路径（没树 / 没启动器 / 没 dsh-base）根本没跑到漂移判定，
   * `runVersion` 靠「有没有这个字段」区分「真没有漂移」与「没跑到那一步」。
   */
  packages?: Record<string, { requested: string; resolved: string | null }>;
  /** at 形状用例的逐条结果。**必须存在**：逐条 push，不预先建数组就要处处判空。 */
  at: AtShapeResult[];
  /** 投递判据结果。 */
  delivery: Record<string, unknown> | null;
  /** 宿主 `dsh` 的版本（早退路径没有）。 */
  runtime?: string;
  /** 同源守卫结论。 */
  sameSource?: { ok: boolean; checked: number; offenders: Array<{ name: string; reason: string }> };
  /** 子进程 / 装配阶段的结论。 */
  child?: Record<string, unknown>;
  /** 门禁面结论。 */
  gate?: GateFaceResult;
  /** 类型面结论。 */
  type?: TypeFaceResult;
  /** 其余字段。 */
  [key: string]: unknown;
}

/** {@link atShapes} 的一条逐用例结果。 */
interface AtShapeResult {
  /** 案��标签。 */
  label: string;
  /** 是否被解析成可构建的定时。 */
  built: boolean;
  /** 是否与 `mustBuild` 一致。 */
  pass: boolean;
  /** 命令回显（截断）。 */
  echo?: string;
  /** 是否给出了可执行提示（只对被拒的形状有意义）。 */
  hinted?: boolean;
  /** 其余字段。 */
  [key: string]: unknown;
}

/** 装配 + 功能两面（mount / function）：与 #93 版本行为一致，只是记录更完整。 */
async function runOne(version: string): Promise<VersionRecord> {
  const { root, note } = kernelTree(version);
  if (!root) {
    return { version, verdict: 'UNDETERMINED', notes: [note ?? '无内核树'], at: [], delivery: null };
  }
  // 启动器与 dsh-base 都按**实际落点**找（顶层优先，其次嵌套）。两处都不许静默将就：
  // 启动器找不到 ⇒ 未判定并列出找过的位置；dsh-base 找不到 ⇒ 未判定，因为少加载它那层补丁
  // 之后"mount 成功"证明的是半套树。
  const boot = bootEntryOf(root);
  if (boot.entry === null) {
    return {
      version, verdict: 'UNDETERMINED', notes: [bootMissingNote(root, boot)],
      at: [], delivery: null,
    };
  }
  const base = findScopedDir(root, 'dsh-base');
  if (base.dir === null) {
    return {
      version,
      verdict: 'UNDETERMINED',
      notes: [`树里找不到 @deepseek-ai/dsh-base（它带 cordis.patch.yml 那层补丁），找过：${base.searched.map((p) => p.replace(root, '<root>')).join(' , ') || '（无）'}`],
      at: [], delivery: null,
    };
  }
  // 宿主版本按实际落点读（顶层假设的坑见 kernel-assembly.indexScopedDirs）。
  const dshDir = indexScopedDirs(root).get('dsh');
  const dshMan = dshDir === undefined ? null : join(dshDir, 'package.json');
  if (dshMan === null || !existsSync(dshMan)) {
    return {
      version,
      verdict: 'UNDETERMINED',
      notes: ['树里读不到 @deepseek-ai/dsh 的 package.json，无法确定宿主版本，也就无法判定插件解析到的是不是同一份内核'],
      at: [], delivery: null,
    };
  }
  const runtime = (JSON.parse(readFileSync(dshMan, 'utf8')) as { version: string }).version;
  // `--versions /abs/path` 时"请求的代次"就是那棵树自己的 dsh 版本；否则比较对象会变成一个路径串，
  // 于是每个包都被判成漂移 —— 一条看起来很吓人、其实毫无意义的红。
  const requested = version.startsWith('/') ? runtime : version;
  const drift = driftReport(root, requested);
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'dsh-xkernel-')));
  const profile = join(home, 'profiles', 'x');
  const nm = join(profile, 'node_modules');
  // 起手 `verdict` 是空串（不是 UNDETERMINED）：末尾 `if (!record.verdict) → GREEN` 依赖
  // falsy 语义。写死成 UNDETERMINED 会让「所有面都绿」永远落不到 GREEN——实测踩到过
  // （`--steps mount,function` 在 0.2.2-rc.5 上判成了「未判定」，而 spliced/dispatch/子会话/at 全绿）。
  const record: VersionRecord = {
    version, verdict: '', runtime, packages: drift.packages, notes: [], at: [], delivery: null,
  };
  try {
    mkdirSync(nm, { recursive: true });
    for (const entry of readdirSync(join(root, 'node_modules'))) {
      if (entry === '.bin' || entry.startsWith('.')) continue;
      const src = join(root, 'node_modules', entry);
      if (entry.startsWith('@')) {
        mkdirSync(join(nm, entry), { recursive: true });
        for (const child of readdirSync(src)) symlinkSync(join(src, child), join(nm, entry, child), 'dir');
        continue;
      }
      symlinkSync(src, join(nm, entry), 'dir');
    }
    const copy = join(nm, NAME);
    mkdirSync(copy, { recursive: true });
    for (const f of ['package.json', 'cordis.patch.yml', 'icon.svg']) if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(copy, f));
    for (const d of ['lib', 'locale', 'assets']) if (existsSync(join(ROOT, d))) cpSync(join(ROOT, d), join(copy, d), { recursive: true });
    // 隔离的关键一行：不设 DSH_HOME 时内核会按真实 `~/.dsh` 落盘，
    // 于是"测试"变成"往你机器上写垃圾"（这台机器上真发生过：两条 xk-* 会话进了 ~/.dsh/sessions）。
    process.env.DSH_HOME = home;
    process.env.DSH_TELEMETRY_DISABLED = '1';
    // 宿主锚点指到**本次真在跑的那份启动器**。不指的话插件自己的同源护栏会拿 process.argv[1]
    // （= 本脚本，落在开发仓 node_modules 里）当宿主，于是一定报"双实例"、报的还是 rc.2 vs rc.3
    // 这种与本次被测无关的对照 —— 那条告警既不可信也会把真信号（下面的 sameSource）淹掉。
    process.env.DSH_LATER_HOST_ENTRY = boot.entry;
    const rootConfig = join(profile, 'cordis.yml');
    writeFileSync(rootConfig, '[]\n');
    const off = join(home, 'off.patch.yml');
    // hmr 行要求真实启动器给的 appReady；这里只要干净装配，显式关掉，别把无关警告当故障。
    writeFileSync(off, '- id: hmr\n  disabled: true\n');
    // 同源守卫（mount 的前提，不是附加信息）：插件解析到的每个内核包必须**就在这棵树里**且
    // 版本等于宿主 dsh。不成立时这次 mount 证明的不是"该代次可用"，直接判红、不去 boot。
    const sources = auditPluginSources({
      copyDir: copy,
      treeRoot: root,
      runtime,
      packages: KERNEL_SCOPED_PACKAGES,
    });
    record.sameSource = { ok: sources.ok, checked: sources.checked, offenders: sources.offenders };
    if (!sources.ok) {
      record.verdict = 'RED';
      record.notes.push(`同源守卫：插件解析到的内核模块与被测树不一致（${sources.offenders.length}/${sources.checked} 个包不对），本次 mount 不作数`);
      for (const o of sources.offenders.slice(0, 8)) record.notes.push(`  ✗ ${o.name}：${o.reason}`);
      record.notes.unshift(note ? `内核树：${note}` : `内核树：${boot.entry.replace(root, '<root>')}`);
      return record;
    }
    const appBoot = boot.entry;
    const bootModule = await import(pathToFileURL(appBoot).href) as BootModule;
    const layers = [join(base.dir, 'cordis.patch.yml'), join(copy, 'cordis.patch.yml'), off];
    const patches = layers.flatMap((f) => existsSync(f) ? bootModule.loadOverlayPatches('dsh-xkernel', f) : []);
    const ctx = await bootModule.boot('dsh-xkernel', rootConfig, patches, (c: BootPluginContext) => {
      c.provide('profileContext', { name: 'x', dir: profile, patchPath: join(profile, 'cordis.patch.yml'), installAnchor: root, startedBundles: [], cwd: home, home, overlays: [] });
    });
    if (!ctx.agents) throw new Error('没有 ctx.agents（AgentRegistry 未装配）');
    // 诊断：把插件自己打的 `later:` 告警收进来。投递为 0 时，原因几乎总在这类告警里
    // （fold 失败 / flush 失败 / 投递未确认），比事后猜测有用得多。
    const laterWarns: string[] = [];
    try {
      // `later:` 与 `later[TRACE]` 都要收：前者是产品告警，后者是这次定位用的临时探针。
      for (const level of ['warn', 'info', 'debug'] as const) {
        const logger = ctx.logger as Record<string, ((...args: unknown[]) => void) | undefined>;
        const orig = logger[level]?.bind(logger);
        if (orig) logger[level] = (...args: unknown[]) => {
          const text = args.map((a) => (typeof a === 'string' ? a : String(a))).join(' ');
          if (text.includes('later')) laterWarns.push(text.slice(0, 160));
          return orig(...args);
        };
      }
    } catch { /* 日志面缺席：忽略 */ }
    const sessionId = `xk-${Date.now().toString(36)}`;
    const handle = await ctx.agents.create({ sessionId, meta: { cwd: home } });
    const agent = handle?.agent ?? handle;

    // 判据 1：at 文法形状经真实命令派发
    for (const shape of atShapes()) {
      const nonce = `XK-AT-${Math.random().toString(36).slice(2, 8)}`;
      let kind: unknown = '?';
      let text = '';
      try {
        const exec = await ctx.commands.execute(agent, `/user-schedule-create ${JSON.stringify({ prompt: nonce, at: shape.at })}`, [], new AbortController().signal);
        kind = exec?.result?.kind ?? exec?.kind ?? '?';
        text = String(exec?.result?.text ?? '');
      } catch (error) { text = `抛错 ${(error instanceof Error ? error.message : String(error)).slice(0, 80)}`; }
      const built = kind === 'success' && !/"ok":false|invalid_rule/.test(text);
      const hinted = /偏移|offset|RFC|Z|时区/.test(text);
      const mustHint = shape.mustHint === true;
      const pass = shape.mustBuild ? built : (!built && (!mustHint || hinted));
      record.at.push({ label: shape.label, built, hinted, pass, echo: text.replace(/\s+/g, ' ').slice(0, 120) });
    }

    // 判据 2：到点投递（事件形状，不看文本命中）
    const nonce = `XK-FIRE-${Date.now().toString(36)}`;
    // 判据 3：**已关闭会话**的到点投递（issue #11b）。建完之后**把这个会话关掉**——
    // 注意这不是"从没人打开过"：agent 由本用例自己 create 出来，会话被打开过。这一维判定的
    // 是"投递不再依赖会话是否 live"（关掉之后只剩宿主级扫描器会把它拉起来）；"从没被打开过"
    // 那一面在真内核上等价于"重启后带历史已投条目"，见文件头纪律 4 的 ⚠️ 与
    // `tests/due-index-consumption.test.mjs` 的验收②两条用例。
    const coldNonce = `XK-COLD-${Date.now().toString(36)}`;
    const coldSessionId = `xk-cold-${Date.now().toString(36)}`;
    const coldHandle = await ctx.agents.create({ sessionId: coldSessionId, meta: { cwd: home } });
    const coldAgent = coldHandle?.agent ?? coldHandle;
    const coldCreate = await ctx.commands.execute(coldAgent, `/user-schedule-create ${JSON.stringify({ prompt: coldNonce, after_seconds: 2 })}`, [], new AbortController().signal);
    if (coldCreate?.result?.kind !== 'success') record.notes.push(`已关闭会话的投递用例没建起来：${String(coldCreate?.result?.text ?? '').slice(0, 140)}`);
    try { await (coldHandle as AgentHandle | undefined)?.dispose?.(); } catch { /* 关不掉也继续：下面的判定会如实报出来 */ }

    /**
     * 判据 4：**0.2.2-rc.2 上带 delegationDepth 的会话不该被武装**（补 issue #158 之后缺的那一面）。
     *
     * 这条判据只对 **rc.2 及以后**成立，而且方向与上面两个用例**相反**。原因写在下面，
     * 因为第一版没想清楚、在 11 个代次上一齐报了红：
     *
     * ⚠️ **"roots() 怎么认 root"与"会话头里的 delegationDepth 是几"是两件不同的事。**
     * rc.1 的 `roots()` 是 `store.values().filter(e => e.owner === undefined)` ——判的是
     * **运行期所有权**（创建时有没有 owner context），不是会话谱系。而本脚本用
     * `ctx.agents.create({...})` 建出来的 agent 走的是 `enter(agent, undefined)`，**没有 owner**，
     * 所以在 ≤0.2.2-rc.1 上它**本来就是 root**，插件投它完全正确。
     * （rc.1 的 d.ts 自己就写着 "durable session lineage does not affect this runtime relation,
     *  so a resumed fork may still be a root"。）
     *
     * 只有 rc.2 把 `roots()` 删掉、改读 `delegationDepth` 之后，"depth=1 ⇒ 非 root ⇒ 不武装"
     * 才成立。这也正是 issue #158 那条判据链第 2 档要证的东西：真内核上读到的 header 形状
     * 与假件一致，且它真的拦住了投递。
     *
     * 所以这一维**按代次取方向**：rc.2 及以后断言"不该投"，更早的代次断言"会被投"
     * （那是该代正确行为）。方向记在 `expectChildSpliced` 里，判红与否只看它与实测是否一致。
     */
    /**
     * 这一维的期望方向：rc.2 起「不该投」，更早「该投」。
     *
     * 判据来自**声明**（该代有没有 roots()）而不是今天跑出来的结果（skill §2：期望值来自声明）。
     * 这里用版本号判，因为「roots() 存不存在」在 rc.1→rc.2 之间换代，符号探测只能回答
     * "现在有没有"，回答不了"这一代本来应该怎样"。
     */
    const childShouldNotDeliver = (compareVersions(runtime, '0.2.2-rc.2') ?? 0) >= 0;
    const childNonce = `XK-CHILD-${Date.now().toString(36)}`;
    const childSessionId = `xk-child-${Date.now().toString(36)}`;
    let childCreated = false;
    try {
      const childHandle = await ctx.agents.create({ sessionId: childSessionId, meta: { cwd: home, delegationDepth: 1 } });
      const childAgent: unknown = childHandle?.agent ?? childHandle;
      const childDepth = (childAgent as AgentHandle | undefined)?.session?.header?.delegationDepth;
      const childCreate = await ctx.commands.execute(childAgent, `/user-schedule-create ${JSON.stringify({ prompt: childNonce, after_seconds: 2 })}`, [], new AbortController().signal);
      childCreated = true;
      record.child = {
        depth: childDepth ?? null,
        built: childCreate?.result?.kind === 'success',
        receipt: String(childCreate?.result?.text ?? '').slice(0, 120),
      };
      if (childDepth !== 1) record.notes.push(`子会话判据：会话头 delegationDepth 读回 ${String(childDepth)}（期望 1）——该代次可能不落这个字段`);
      if (!record.child.built) record.notes.push(`子会话判据：提醒没建起来（${record.child.receipt}），该用例作废而不判绿`);
    } catch (error) {
      // 建不出来就如实记成"未判定"，不许静默算过（skill §2：未判定 ≠ 绿）。
      record.child = { error: String(error instanceof Error ? error.message : error).slice(0, 160) };
      record.notes.push(`子会话判据：建会话失败 —— ${record.child.error}`);
    }

    const exec = await ctx.commands.execute(agent, `/user-schedule-create ${JSON.stringify({ prompt: nonce, after_seconds: 2 })}`, [], new AbortController().signal);
    record.notes.push(`投递用例回执：${JSON.stringify(exec?.result ?? exec).slice(0, 220)}`);
    if (exec?.result?.kind !== 'success') record.notes.push(`投递用例没建起来：${String(exec?.result?.text ?? '').slice(0, 140)}`);
    await new Promise((r) => setTimeout(r, HOLD * 1000));
    const { events: evs, bySession } = readEvents(home);
    const spliced = evs.filter((e) => e.type === 'agent/inbox/spliced' && e.raw.includes(nonce) && (e.data?.inserted?.length ?? 0) > 0).length;
    // 已关闭会话的投递证据单独取：同一个日志目录里两个会话混在一起，必须按 nonce 分开数，
    // 否则"热会话投递成功"会替"关闭的那条没投出去"打掩护（假绿）。
    const coldSpliced = evs.filter((e) => e.type === 'agent/inbox/spliced' && e.raw.includes(coldNonce) && (e.data?.inserted?.length ?? 0) > 0).length;
    /**
     * dispatch 记账必须**按会话归因**，不能在全量事件里 `some()`。
     *
     * 早期版本就是这么写的，于是热用例与冷用例的 `dispatched` / `coldDispatched` **恒等**：
     * 两个字段永远同真同假，冷那一维对结论的贡献是 0，却会在汇总里显示成 `true`——
     * 下一个看矩阵的人会以为"已关闭会话那一维的 dispatch 记账也验过了"。
     *
     * 归属口径是确定性事实、不是猜：内核把每个会话写成
     * `<home>/sessions/<cwd 编码>/<sessionId>/session.v4.jsonl(.zstd)`，目录名就是 sessionId。
     * 这里按「该会话自己的日志文件里出现过本用例的 nonce、且其中有 dispatch」判。
     */
    const dispatchInSession = (sessionId: string, marker: string): boolean => {
      const own = bySession.get(sessionId) ?? [];
      return own.some((e) => e.type === 'schedule/change' && e.data?.operation === 'dispatch')
        && own.some((e) => e.raw.includes(marker));
    };
    const dispatched = dispatchInSession(String((agent as AgentHandle | undefined)?.id ?? sessionId), nonce);
    const coldDispatched = dispatchInSession(coldSessionId, coldNonce);
    /**
     * 子会话判据的结论：方向由 `childShouldNotDeliver` 决定，`pass` 只表示"实测与声明一致"。
     *
     * 只认"该会话自己的日志里带着本用例 nonce 的 spliced"，不看全局计数——别处投成功
     * 不该替它洗白。建会话就失败时这一维记 `null`（未判定），与"投过/没投"区分开。
     */
    const childSpliced = childCreated
      ? (bySession.get(childSessionId) ?? []).filter((e) => e.type === 'agent/inbox/spliced' && e.raw.includes(childNonce)).length
      : null;
    if (record.child !== undefined && childSpliced !== null) {
      const delivered = childSpliced > 0;
      record.child.spliced = childSpliced;
      record.child.expectNoDeliver = childShouldNotDeliver;
      record.child.pass = delivered !== childShouldNotDeliver;
      if (!record.child.pass) {
        record.notes.push(childShouldNotDeliver
          ? '子会话判据：rc.2 起带 delegationDepth=1 的会话**被投递了**——"只认 root"的 depth 判据在该代次失效'
          : `子会话判据：${runtime} 上带 delegationDepth=1 的会话**没被投递**——该代 roots() 判的是运行期所有权，这个会话本该是 root`);
      }
    }
    // 诊断：投递为 0 时，把失败的命令回执原文带进 notes。此前只能看到「spliced=0」，
    // 分不清是「没建起来」「建起来但没到点」还是「到点投递被拒」——这三种修法完全不同。
    if (spliced === 0) {
      const failed = evs
        .filter((e) => e.type === 'command/done' && e.data?.kind === 'error')
        .map((e) => String(e.data?.text ?? '').slice(0, 120));
      if (failed.length > 0) record.notes.push(`命令失败回执：${failed.slice(0, 3).join(' / ')}`);
      const created = evs.filter((e) => e.type === 'schedule/change' && e.data?.operation === 'create').length;
      record.notes.push(`诊断：schedule/change create=${created}，到期投递事件=${evs.filter((e) => /inbox\/spliced/.test(String(e.type))).length}`);
    }
    if (spliced === 0 && laterWarns.length > 0) record.notes.push(`插件告警：${laterWarns.slice(-6).join(' ｜ ')}`);
    const admission = evs.find((e) => /producer-owned source kind/.test(e.raw));
    record.delivery = {
      spliced,
      dispatched,
      coldSpliced,
      coldDispatched,
      sessionsSeen: [...bySession.keys()],
      admissionError: admission ? admission.raw.replace(/\s+/g, ' ').slice(0, 160) : null,
    };
    if (spliced === 0) {
      // 诊断留进产物：投递为 0 时看不到事件直方图，就只能靠猜（这台机器上真猜错过两次）
      const hist: Record<string, number> = {};
      for (const e of evs) hist[e.type ?? '?'] = (hist[e.type ?? '?'] ?? 0) + 1;
      record.eventHistogram = hist;
      record.notes.push(`未投递：spliced=0 dispatch=${dispatched ? 'Y' : 'N'}${admission ? ' 且有 v4 源校验报错（issue #75 的形状）' : ''}｜事件 ${Object.keys(hist).length} 种 ${JSON.stringify(hist).slice(0, 160)}`);
    }
    else if (!dispatched) record.notes.push('注入了但没有 dispatch 事件，状态账可能对不齐');
    if (coldSpliced === 0) {
      const hist: Record<string, number> = {};
      for (const e of evs) hist[e.type ?? '?'] = (hist[e.type ?? '?'] ?? 0) + 1;
      record.eventHistogram ??= hist;
      record.notes.push(`已关闭会话未投递（issue #11b）：spliced=0｜事件 ${Object.keys(hist).length} 种 ${JSON.stringify(hist).slice(0, 160)}`);
    }
    else if (!coldDispatched) record.notes.push('已关闭会话注入了但没有自己的 dispatch 事件（按会话日志归属判定），状态账可能对不齐');
    if (admission) record.notes.push(`v4 源校验拒绝：${(admission as KernelEvent).raw.replace(/\s+/g, ' ').slice(0, 150)}`);
    record.notes.unshift(note ? `内核树：${note}` : '内核树：复用本地');
    try { await (ctx as BootContext & { fiber?: { dispose?: () => unknown } }).fiber?.dispose?.(); } catch { /* 释放失败不改写结论 */ }
    try { await handle.dispose?.(); } catch { /* 同上 */ }
  } catch (error) {
    record.verdict = 'RED';
    record.notes.push(`装配失败：${String(error instanceof Error ? error.message : error).slice(0, 220)}`);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
  if (drift.drifted.length) {
    record.verdict = 'UNDETERMINED';
    record.notes.push(`组合漂移（结论降级）：${drift.drifted.join(', ')}`);
  }
  const red = record.verdict === 'RED'
    || (record.delivery?.spliced ?? 0) === 0
    || (record.delivery?.coldSpliced ?? 0) === 0
    || record.delivery?.coldDispatched === false
    || !!record.delivery?.admissionError
    || record.at.some((a) => !a.pass)
    // 子会话判据：只有"实测与声明方向不符"才判红（`pass === false`）。建不出会话时
    // `pass` 是 undefined，走未判定，不在这里——未判定 ≠ 绿，也不等于红。
    || record.child?.pass === false
    || record.notes.some((n) => n.startsWith('装配失败') || n.startsWith('未投递'));
  if (!record.verdict) record.verdict = red ? 'RED' : 'GREEN';
  return record;
}

/** {@link evaluateGate} 的结论。 */
interface GateResult {
  /** 判定档：通过 / 拒绝 / 该代次没有 / 找不到文件 / 出错。 */
  status: 'pass' | 'reject' | 'absent' | 'unlocated' | 'error';
  /** 补充说明。 */
  detail?: string;
}

/** {@link typeFace} 的结论。 */
interface TypeFaceResult {
  /** 类型面是否通过。 */
  ok: boolean;
  /** 人读说明。 */
  note?: string;
  /** 逐项目的结论（空数组 = 没跑到那一步）。 */
  projects: Array<{ project: string; errors: number; status: number }>;
  /** 实测换线的并发数（诊断用）。 */
  swaps?: number;
  /** 其余字段。 */
  [key: string]: unknown;
}

/** {@link gateFace} 的结论（双向判定各一条）。 */
interface GateFaceResult {
  /** 本代自己的判定。 */
  own: GateResult;
  /** 最新语义的判定（字段名是 `latest`，与产物里一致）。 */
  latest: GateResult;
  /** 最新语义取自哪棵树。 */
  refFrom: string | null;
  /** 找过但没找到启动器的位置（区分 `absent` 与「脚本没找到」）。 */
  searched: string[][];
}

/**
 * 类型面（issue #97 #2）：把仓库的 `@deepseek-ai/dsh*` 依赖线整体换成目标代次，跑两个 tsconfig。
 *
 * 为什么要临时 worktree + `pnpm install`：TypeScript 解析的是**插件自己 node_modules 里**那份
 * 宿主类型。只换启动器而不换依赖线，"typecheck 通过"证明的是它兼容当前 devDependency 那一版。
 * 复用 `scripts/typecheck-all.mjs` 的 `runTypecheck`：两个项目都跑完再汇总（`&&` 短路是 #96 的洞）。
 * @param {string} version
 */
function typeFace(version: string): TypeFaceResult {
  const swap = mkdtempSync(join(tmpdir(), `xk-type-${version}-`));
  const cleanup = () => {
    spawnSync('git', ['-C', ROOT, 'worktree', 'remove', '--force', swap], { encoding: 'utf8', timeout: 120_000 });
    spawnSync('git', ['-C', ROOT, 'worktree', 'prune'], { encoding: 'utf8', timeout: 120_000 });
    rmSync(swap, { recursive: true, force: true });
  };
  try {
    const add = spawnSync('git', ['-C', ROOT, 'worktree', 'add', '--force', '--detach', swap, 'HEAD'], { encoding: 'utf8', timeout: 180_000 });
    if (add.status !== 0) return { ok: false, note: `git worktree add 失败：${String(add.stderr ?? add.stdout).slice(0, 160)}`, projects: [] };
    const manPath = join(swap, 'package.json');
    const man = JSON.parse(readFileSync(manPath, 'utf8'));
    let changed = 0;
    for (const field of ['dependencies', 'peerDependencies', 'devDependencies']) {
      for (const name of Object.keys(man[field] ?? {})) {
        // scope 不是一条版本线：cordis / schemastery / cosmokit 各自跟不同次版本，只有 dsh* 与内核同步
        if (!/^@deepseek-ai\/dsh(-|$)/.test(name)) continue;
        man[field][name] = version;
        changed += 1;
      }
    }
    writeFileSync(manPath, `${JSON.stringify(man, null, 2)}\n`);
    const inst = spawnSync('pnpm', ['install', '--no-frozen-lockfile', '--prefer-offline', '--ignore-scripts'],
      { cwd: swap, encoding: 'utf8', timeout: 900_000 });
    if (inst.status !== 0) {
      const lines = String(`${inst.stdout}${inst.stderr}`).split('\n').filter((l) => /ERR_|404|No matching/i.test(l)).slice(0, 2);
      return { ok: false, note: `pnpm install 失败（换线 ${changed} 处）：${lines.join(' / ').slice(0, 200)}`, projects: [] };
    }
    const result = runTypecheck({ cwd: swap });
    return {
      ok: result.ok,
      projects: result.projects.map(({ project, errors, status }) => ({ project, errors, status })),
      note: result.ok ? `换线 ${changed} 处，两个 tsconfig 通过` : `换线 ${changed} 处`,
    };
  } finally {
    cleanup();
  }
}

/**
 * 用指定 app-boot 的 `evaluatePluginCompatibility` 判本仓声明。
 *
 * 走临时子进程 `require`：在同一个进程里 import 另一代的内核会留下模块副本与副作用
 * （这份代码里最贵的一次教训就是"两份内核模块实例"）。
 * @param {string} bootPath - 该代 `dsh-app-boot/lib/index.js`（由调用处按实际落点找到）。
 * @param {string} version - 传给判定的代次串。
 * @returns {{ status: 'pass'|'reject'|'absent'|'unlocated'|'error', detail?: string }}
 *   `absent` = 文件在、但那代内核不导出这个函数（真·该代次没有门禁）；
 *   `unlocated` = 连启动器文件都没找到（脚本没找到，不是内核没有）。两者不许混。
 */
function evaluateGate(bootPath: string, version: string): GateResult {
  if (!existsSync(bootPath)) return { status: 'unlocated' };
  const script = `
const m = require(${JSON.stringify(bootPath)});
if (typeof m.evaluatePluginCompatibility !== 'function') { console.log(JSON.stringify({ status: 'absent' })); process.exit(0); }
try {
  const r = m.evaluatePluginCompatibility(${JSON.stringify(PKG)}, {}, ${JSON.stringify(version)});
  console.log(JSON.stringify(r ? { status: 'reject', detail: JSON.stringify(r.requirements ?? r).slice(0, 180) } : { status: 'pass' }));
} catch (e) { console.log(JSON.stringify({ status: 'error', detail: String(e.message).slice(0, 160) })); }
`;
  const tmp = join(tmpdir(), `xk-gate-${Math.random().toString(36).slice(2)}.cjs`);
  writeFileSync(tmp, script);
  try {
    const r = spawnSync(process.execPath, [tmp], { encoding: 'utf8', timeout: 120_000 });
    const lines = String(r.stdout ?? '').trim().split('\n');
    const line = lines[lines.length - 1] ?? '';
    try { return JSON.parse(line) as GateResult; }
    catch { return { status: 'error', detail: String(r.stdout ?? r.stderr).slice(0, 160) }; }
  } finally {
    rmSync(tmp, { force: true });
  }
}

/**
 * 门禁面：被测代次自己的判定 + 最新语义的判定，两值都进产物。
 *
 * 为什么双判：≤0.2.0 的内核**不读** `engines.dsh`（只按 `dsh-*` peer 判），0.2.1 起反过来。
 * 只看其中一个会把"声明形同虚设"或"声明过严"当成结论。
 * @param {string} version
 * @param {string | null} treeRoot
 */
function gateFace(version: string, treeRoot: string | null | undefined): GateFaceResult {
  // 同样按实际落点取启动器：写死顶层时，嵌套树会报成 `absent`（"该代次不导出门禁函数"），
  // 而真相只是"脚本没找到那个文件" —— 两种缺席在产物里长得一模一样，必须分开。
  const ownBoot: BootEntryLocation | { entry: null } = treeRoot ? bootEntryOf(treeRoot) : { entry: null };
  const own: GateResult = ownBoot.entry !== null
    ? evaluateGate(ownBoot.entry, version)
    : { status: 'unlocated', detail: treeRoot ? bootMissingNote(treeRoot, ownBoot) : '无内核树' };
  // 最新语义：取最新一代版本树里的 app-boot；没有就用本仓 node_modules 里那份（若有）。
  const newest = KERNEL_GENERATIONS[KERNEL_GENERATIONS.length - 1] as { id: string } | undefined;
  const newestId: string = newest?.id ?? version;
  const refs = [join(KERNEL_ROOT, String(newestId)), ROOT]
    .filter((dir) => existsSync(dir))
    .map((dir) => ({ dir, boot: bootEntryOf(dir) }));
  const hit = refs.find((r) => r.boot.entry !== null) as { dir: string; boot: BootEntryLocation } | undefined;
  const latest: GateResult = hit !== undefined && hit.boot.entry !== null
    ? evaluateGate(hit.boot.entry, version)
    : { status: 'unlocated' };
  return { own, latest, refFrom: hit ? basename(indexScopedDirs(hit.dir).get(APP_BOOT_PACKAGE) ?? hit.dir) : null,
    // 找过但没找到启动器的位置：缺这条，`absent` 与"脚本没找到"就没法分辨了。
    searched: refs
      .filter((r) => r.boot.entry === null)
      .map((r) => (('searched' in r.boot ? r.boot.searched : []) as string[]).map((p) => p.replace(r.dir, '<root>'))) };
}

/**
 * 跑一个代次。
 * @param {string} version
 */
async function runVersion(version: string): Promise<VersionRecord & { steps: string[] }> {
  // `verdict` 起手是空串，不是 'UNDETERMINED'：末尾那条 `if (!record.verdict) → GREEN` 的兜底
  // 依赖 falsy 语义。写死成 UNDETERMINED 会让「本代所有面都绿」永远落不到 GREEN（实测掉成
  // 15 代全「未判定」）。空串表示「还没有任何一面下过结论」。
  const record: VersionRecord & { steps: string[] } = {
    version, steps: STEPS, verdict: '', notes: [], at: [], delivery: null,
  };
  let treeRoot: string | null = null;
  if (STEPS.includes('mount') || STEPS.includes('function')) {
    const core = await runOne(version);
    Object.assign(record, core);
    const treeDir = version.startsWith('/') ? version : join(KERNEL_ROOT, version);
    treeRoot = existsSync(treeDir) ? treeDir : null;
    if (record.verdict === 'UNDETERMINED' && !record.packages) {
      // 装配都起不来时仍然把树信息带进去，方便判断是"没有树"还是"树漂移"
      record.treeNote = record.notes?.[0] ?? null;
    }
  } else {
    // 只跑 type / gate 时也要先把树准备好（pin 清单与漂移判定都依赖它），但不 boot。
    const tree = kernelTree(version);
    treeRoot = tree.root;
    // 按实际落点读宿主版本（顶层假设见 indexScopedDirs）。读不到就是 null —— 下面按"未判定"走，
    // 不许拿一个猜出来的版本去比漂移。
    const dshDir = tree.root ? indexScopedDirs(tree.root).get('dsh') : undefined;
    const dshMan = dshDir === undefined ? null : join(dshDir, 'package.json');
    record.runtime = dshMan !== null && existsSync(dshMan)
      ? (JSON.parse(readFileSync(dshMan, 'utf8')) as { version: string }).version
      : undefined;
    record.notes = [tree.note ?? (tree.root ? '复用本地' : '无内核树')];
    if (tree.root && record.runtime === null && !STEPS.includes('type')) {
      record.verdict = 'UNDETERMINED';
      record.notes.push('树里读不到 @deepseek-ai/dsh 的版本，无法判定请求代次与装出代次是否一致');
    }
    if (tree.root) {
      // 与 runOne 同一口径：绝对路径模式下"请求的代次"就是那棵树自己的 dsh 版本。
      const requested = version.startsWith('/') ? String(record.runtime ?? version) : version;
      const drift = driftReport(tree.root, requested);
      record.packages = drift.packages;
      if (drift.drifted.length) {
        record.verdict = 'UNDETERMINED';
        record.notes.push(`组合漂移（结论降级）：${drift.drifted.join(', ')}`);
      }
    } else if (!STEPS.includes('type')) {
      record.verdict = 'UNDETERMINED';
    }
  }

  if (STEPS.includes('gate')) {
    record.gate = gateFace(version, treeRoot);
    if (record.gate.own.status === 'reject') {
      record.verdict = 'RED';
      record.notes.push(`门禁拒绝（该代次自己的判定）：${record.gate.own.detail ?? ''}`);
    }
    if (record.gate.own.status === 'absent') record.notes.push('该代次的 app-boot 不导出 evaluatePluginCompatibility（无法验证声明是否被执行）');
    // 「没找到启动器」与「该代次没有门禁」是两件事，混成一条就会把脚本的失明报成内核的历史。
    if (record.gate.own.status === 'unlocated') {
      record.verdict = 'UNDETERMINED';
      record.notes.push(`门禁面未判定：${record.gate.own.detail ?? '没找到该代次的 app-boot 入口'}`);
    }
    if (record.gate.latest.status === 'unlocated') record.notes.push('门禁面：找不到用来复判"最新语义"的 app-boot，这一路未判定');
  }

  if (STEPS.includes('type')) {
    const t = typeFace(version);
    record.type = t;
    if (!t.ok) {
      record.verdict = 'RED';
      record.notes.push(`类型面红：${t.projects.map((p) => `${p.project} ${p.errors} 条`).join(' / ') || t.note || ''}`);
    } else {
      record.notes.push(`类型面绿：${t.note ?? '两个 tsconfig 通过'}`);
    }
  }

  applyLeakCheck(record);
  if (!record.verdict) record.verdict = 'GREEN';
  return record;
}

/**
 * 越界自检（三类目录 + 根级文件）：任何一条本次前缀出现在真实 `~/.dsh` 里，就说明隔离没生效。
 *
 * 从 `runOne` 里搬出来、对每个代次都跑：它验的是"这次运行有没有在你机器上留东西"，
 * 与跑了哪几步无关 —— 当初只扫 `sessions/` 且只在装配流程里跑，于是 `plugin-state/` 的残留
 * 既没被扫到、`--steps` 精简时更不会查（issue #97 #3）。
 * @param {object} record - 该代次的记录（就地改写 verdict/notes）。
 */
function applyLeakCheck(record: VersionRecord): void {
  const leaked = scanLeaks(join(homedir(), '.dsh'));
  if (!leaked.length) return;
  record.verdict = 'RED';
  record.notes = record.notes ?? [];
  record.notes.push(`隔离失效：本次运行写进了真实 DSH_HOME（${leaked.length} 个），已删除：${leaked.join(', ').slice(0, 160)}`);
  for (const p of leaked) {
    try {
      rmSync(p, { recursive: true, force: true });
      const parent = dirname(p);
      if (readdirSync(parent).length === 0) rmSync(parent, { recursive: true, force: true });
    } catch { /* 删不掉就留在报告里 */ }
  }
}

/** 打印一个代次的结论。 */
function report(record: VersionRecord): void {
  const v = record.version;
  // 同源守卫单独占两行、放在 verdict 之前：它否定的是"这次结论算不算数"，
  // 折进 notes 里就会像上一轮那样被一行 grep 掉（那次 GREEN 里其实带着双实例）。
  const guard = record.sameSource;
  if (guard !== undefined && !guard.ok) {
    console.log(`\n!! ${v} 的结论不作数：插件解析到的内核模块与被测树不一致（${guard.offenders.length}/${guard.checked} 个包）`);
    for (const o of guard.offenders.slice(0, 6)) console.log(`     • ${o.name}：${o.reason}`);
  }
  if (record.verdict === 'UNDETERMINED') {
    console.log(`\n### ${v} … 未判定`);
    for (const n of record.notes ?? []) console.log(`    ${n}`.slice(0, 220));
    return;
  }
  console.log(`\n### ${v} … ${record.verdict}`);
  const bits = [`内核=${record.runtime ?? '?'}`];
  if (guard !== undefined) bits.push(`同源=${guard.ok ? 'same' : 'MISMATCH'}`);
  if (record.delivery) {
    const d = record.delivery;
    // dispatch 两个字段**各自归因**（按会话日志目录）：热用例看热会话自己的日志，冷用例看
    // 已关闭会话自己的日志。早期版本两者恒等，等于那一维没有证据，别退回那种写法。
    bits.push(`投递 spliced=${d.spliced} dispatch=${d.dispatched ? 'Y' : 'N'} 已关闭会话 spliced=${d.coldSpliced ?? '?'} dispatch=${d.coldDispatched === undefined ? 'n/a' : d.coldDispatched ? 'Y' : 'N'}`);
  }
  // 子会话是唯一「**不该**投递」的维：spliced=0 才是对的，所以单独用「不该投=Y/N(数)」表达，
  // 不与上面那些「应该投」混读。未建出来时记 n/a（未判定），不能当 0 看。
  if (record.child !== undefined) {
    const c = record.child;
    const spliced = c.spliced;
    // 方向随代次变：rc.2 起「不该投」，更早「该投」（见该用例上方的 ⚠️ 说明）。
    const want = c.expectNoDeliver === true ? '不该投' : '该投';
    const verdict = spliced === undefined || spliced === null ? 'n/a（未建出/未判定）'
      : c.pass === true ? 'Y' : `N（实测 ${spliced === 0 ? '未投' : `投了 ${spliced} 次`}）`;
    bits.push(`子会话(depth=${c.depth ?? '?'}) ${want}=${verdict}`);
  }
  if (record.at?.length) bits.push(`at 形状 ${record.at.filter((a: AtShapeResult) => a.pass).length}/${record.at.length}`);
  if (record.type) {
    bits.push(`type ${record.type.ok ? '绿' : record.type.projects.map((p: { project: string; errors: number }) => `${p.project}:${p.errors}`).join(',')}`);
  }
  if (record.gate) bits.push(`gate 本代=${record.gate.own.status} 最新=${record.gate.latest.status}`);
  console.log(`    ${bits.join(' · ')}`);
  for (const a of record.at ?? []) if (!a.pass) console.log(`      ✗ ${a.label}：${a.echo}`);
  for (const n of record.notes ?? []) console.log(`      · ${n}`);
}

/**
 * 判断本模块是否应该执行 CLI 分支。
 *
 * 不能只比 `import.meta.url === argv[1]`：迁移期 `scripts/x.mjs` 是一行再导出 shim
 * （`export * from './x.ts'`），此时 `argv[1]` 指向 **shim**，而被求值的是 `.ts` 本体，
 * 两者的 `import.meta.url` 不同 —— 直接比会让 `node scripts/x.mjs` **静默退出、什么都
 * 不做**（实测踩到：`check:lib-reach` 打不出结论但退出码 0，是最坏的形状）。
 *
 * 所以同时认两种身份：
 *  1. 本体被 `node scripts/x.ts` 直接执行；
 *  2. 本体是 shim 的**目标**（`argv[1]` 的 `.mjs` 改成 `.ts` 后与本模块同名）。
 *
 * @param moduleUrl 本模块的 `import.meta.url`。
 * @param argv1 `process.argv[1]`。
 * @returns 是否作为脚本入口运行。
 */
function isScriptEntry(moduleUrl: string, argv1: string | undefined): boolean {
  if (argv1 === undefined) return false;
  const self = pathToFileURL(resolve(argv1)).href;
  if (moduleUrl === self) return true;
  // shim 形态：`x.mjs` → `x.ts`（同一目录、同一基名）。
  const asSource = new URL(moduleUrl).href.replace(/\.ts$/, '.mjs');
  return asSource === self;
}

// 只在被当作脚本运行时执行；import 时保持纯函数（测试要 import 上面的导出）。
if (isScriptEntry(import.meta.url, process.argv[1])) {
  console.log(`${NAME}@${PKG.version} · 跨内核回归 · 代次取自 KERNEL_GENERATIONS（${VERSIONS.length} 个）· steps=${STEPS.join(',')}`);
  const results = [];
  for (const v of VERSIONS) {
    const r = await runVersion(v);
    results.push(r);
    report(r);
  }
  mkdirSync(OUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = join(OUT_DIR, `across-kernels-${stamp}.json`);
  writeFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), versions: VERSIONS, steps: STEPS, results }, null, 2)}\n`);
  const red = results.filter((r) => r.verdict === 'RED').length;
  const und = results.filter((r) => r.verdict === 'UNDETERMINED').length;
  // 不作数的运行单独报一行：它说明"这一代的结论根本没产生"，混在绿/红里就没人回去修装配口径。
  const notCountable = results.filter((r) => r.sameSource !== undefined && !r.sameSource.ok);
  if (notCountable.length > 0) {
    console.log(`\n⚠ 因同源守卫不作数：${notCountable.map((r) => r.version).join(', ')} —— 要修的是装配口径，不是插件。`);
  }
  console.log(`\n汇总：绿 ${results.length - red - und} / 红 ${red} / 未判定 ${und}；明细 ${file}`);
  process.exit(red > 0 ? 1 : und > 0 ? 2 : 0);
}
