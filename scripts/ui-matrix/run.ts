#!/usr/bin/env node
/**
 * 跨内核代次 **UI 面**矩阵：一条命令把每一代的 GUI 拉起来、拍三张证据、拼成一页矩阵。
 *
 *     npm run verify:ui                                   # 跑 KERNEL_GENERATIONS 全部代次
 *     npm run verify:ui -- --versions 0.1.2-rc.1,0.2.1-rc.2
 *     PLAYWRIGHT_MODULE=<playwright 包目录> npm run verify:ui
 *     npm run verify:ui -- --evidence docs/media/ui-matrix   # 同时落一份**进仓**的证据
 *
 * 产物（默认 `.verify/ui-matrix/`，已在 .gitignore）：
 *   - `<version>-{1-composer,2-dock,3-panel}.png`
 *   - `matrix.json`（逐代次结论：按钮/dock 行数/面板/控制台错误）
 *   - `matrix.html`（点图看原图的一页矩阵；矩阵图与结论同源，不会各说一套）
 *
 * ## 与另外两个验证入口的分工
 *
 * | 入口 | 面 | 证据形态 |
 * |---|---|---|
 * | `verify:kernels --steps mount,function` | 装配 + 功能 | 进程内事件形状（spliced / dispatch） |
 * | `verify:kernels --steps type` | 类型 | 换线树 tsc 两个项目 |
 * | `verify:ui`（本文件） | UI | 真 GUI 截图 + 三处 DOM/交互判据 |
 *
 * UI 面是"画出来、点得动"，只能看；所以这里的判据是**结构性**的（按钮在、dock 有行、面板开了、
 * 控制台零错误），截图作为人眼复核材料 —— 不给像素阈值，避免把字体渲染差异当成回归。
 * @module scripts/ui-matrix/run
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isScriptEntry } from '../lib/script-entry.ts';
import { KERNEL_GENERATIONS } from '../../lib/upstream-compat.js';
import { captureUi, loadPlaywright } from './capture.ts';
import { createInstance, listVersionTrees, seedWorkspaceStore, startWeb, stopInstance } from './instance.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (name: string, dflt: string | number): string => {
  const i = argv.indexOf(`--${name}`);
  const value = i >= 0 ? argv[i + 1] : undefined;
  return value !== undefined ? value : String(dflt);
};
const VERSIONS_ROOT = resolve(opt('versions-root', join(homedir(), 'dsh-versions')));
const OUT = resolve(opt('out', join(ROOT, '.verify', 'ui-matrix')));
const PORT_BASE = Number(opt('port-base', 3500));
const EVIDENCE = opt('evidence', '');
const given = (opt('versions', '') || '').split(',').map((s: string) => s.trim()).filter(Boolean);
const VERSIONS: string[] = given.length ? given : KERNEL_GENERATIONS.map((g) => g.id);

/**
 * 矩阵的一行（`runMatrix` 的产出，也是 `rowVerdict` / 渲染函数的输入）。
 *
 * 字段大多可选：`runMatrix` 在启动失败时只填 `version` + `ok: false` + `error`，
 * 而 `rowVerdict` 正是要把那种行判成红 —— 写成必填会逼出一堆假初值。
 */
export interface MatrixRow {
  /** 代次名。 */
  version: string;
  /** 实例起没起来。 */
  ok?: boolean;
  /** 启动失败原因。 */
  error?: string;
  /** 是否找到定时按钮。 */
  buttonFound?: boolean;
  /** dock 行数。 */
  dockRows?: number;
  /** 面板是否打开。 */
  panelOpened?: boolean;
  /** 侧栏 badge 数。 */
  badges?: number;
  /** 控制台错误。 */
  errors?: string[];
  /** 控制台告警。 */
  warns?: string[];
  /** badge 漂移自检的告警。 */
  driftWarns?: string[];
  /** 截图名 → 文件路径。 */
  shots?: Record<string, string>;
  /** 其余字段。 */
  [key: string]: unknown;
}

/** {@link renderMatrixHtml} 的页眉信息。 */
export interface MatrixMeta {
  /** 页面标题。 */
  title?: string;
  /** 生成时间（默认现在）。 */
  generatedAt?: string;
  /** 插件版本。 */
  pluginVersion?: string;
}

/** {@link buildEvidenceManifest} 的元信息。 */
export interface EvidenceMeta {
  /** 插件版本。 */
  pluginVersion: string;
  /** 采集时的提交。 */
  commit: string;
  /** 采集时间（默认现在）。 */
  capturedAt?: string;
  /** 进仓文件的字节数与 sha256。 */
  files?: Record<string, { bytes: number; sha256: string }>;
}


/**
 * 已知的**内核侧**控制台错误：不算它红，但照样打出来、照样进 matrix.json。
 *
 * 为什么需要这张表：`rowVerdict` 的判据是「控制台错误数为 0」，而控制台里有一条
 * 不是本插件能打的东西。0.4.0-alpha.1 上账号面板（`dsh-client-ui-settings-account`）
 * 会对未登录的无头实例记一条 `[deepseek-account] account read failed`——它的服务本体
 * `dsh-deepseek-account/src` 与 rc.5 逐字节相同，`getProfile` 的注释写着「signed out
 * 时返回 null」，客户端把 null 当失败。0.3.0-rc.5 同一套脚本跑出来是 0 条，所以这是
 * 0.4 侧的行为变化，不是采集面的抖动。
 *
 * 纪律：**只收「确认过不是本插件的」那些**，并且每条都要写下依据。往这张表里加东西
 * 等于宣布「这条以后不算我们的账」，所以它得能被复核——对过两棵树、或读过上游注释。
 * 反过来，新代次冒出来的**没登记过**的错误一律照红，宁可误报也不要静默放行。
 */
const KNOWN_CONSOLE_ERRORS: readonly { readonly match: RegExp; readonly why: string }[] = [
  {
    match: /\[deepseek-account\] account read failed/,
    why: '0.4 的账号面板对未登录实例把 getProfile 的 null 当失败；服务本体两代相同，不在本插件面上',
  },
];

/**
 * 把一条错误分成「已知内核侧」与「还要我们负责的」。
 *
 * @param {readonly string[]} errors
 * @returns {{known: string[], unexpected: string[], whys: string[]}}
 */
export function splitConsoleErrors(errors: readonly string[]): {
  known: string[];
  unexpected: string[];
  whys: string[];
} {
  const known: string[] = [];
  const unexpected: string[] = [];
  const whys: string[] = [];
  for (const text of errors) {
    const hit = KNOWN_CONSOLE_ERRORS.find((entry) => entry.match.test(text));
    if (hit === undefined) unexpected.push(text);
    else {
      known.push(text);
      if (!whys.includes(hit.why)) whys.push(hit.why);
    }
  }
  return { known, unexpected, whys };
}

/**
 * 一行的结论。**唯一一份** —— HTML、matrix.json、进程退出码都必须走它。
 *
 * 为什么要抽出来：此前"合格"的判据在 HTML 里写一遍，退出码在另一处用 `rows.every(ok)`
 * 判一遍，而 `ok` 只代表"浏览器起来了 + 截图没炸"。结果 badge 在 4 个代次整块不出现，
 * 矩阵仍然 `exit 0`。同一个结论算两次，就一定会漂成两个不同的结论。
 *
 * @param {Record<string, any>} row
 * @returns {{pass: boolean, bits: string[]}}
 */
export function rowVerdict(row: MatrixRow): { pass: boolean; bits: string[] } {
  if (row.ok !== true) return { pass: false, bits: [`未能启动：${String(row.error ?? '未知原因').slice(0, 160)}`] };
  const split = splitConsoleErrors(row.errors ?? []);
  const bits = [
    `按钮：${row.buttonFound ? '在' : '缺'}`,
    `dock 行：${row.dockRows ?? 0}`,
    `面板：${row.panelOpened ? '打开' : '未打开'}`,
    `侧栏 badge：${row.badges ?? 0}`,
    // 已知内核侧的那几条不算红，但也不藏起来——写进同一格，免得「0 错误」变成另一种骗人。
    `控制台错误：${split.unexpected.length}${split.known.length > 0 ? `（另已知内核侧 ${split.known.length}）` : ''}`,
    `警告：${(row.warns ?? []).length}`,
  ];
  const pass = Boolean(row.buttonFound)
    && (row.dockRows ?? 0) > 0
    && row.panelOpened === true
    // badge 进判据：它是"用户在侧栏看得见提醒"这一面的唯一证据。此前它根本不被观测。
    && (row.badges ?? 0) > 0
    && split.unexpected.length === 0;
  for (const why of split.whys) bits.push(`已知内核侧错误：${why}`);
  // 自检告过警说明"漂了但至少说话了"，与"无声消失"区分开——后者更糟。
  if ((row.driftWarns ?? []).length > 0) bits.push('⚠ 自检已报宿主 DOM 漂移');
  return { pass, bits };
}

/**
 * 生成矩阵页（纯函数，能被测试直接调）。
 * @param {Array<{version: string, ok: boolean, error?: string, dockRows?: number, panelOpened?: boolean, buttonFound?: boolean, badges?: number, errors?: string[], warns?: string[], shots?: Record<string,string>}>} rows
 * @param {{title?: string, generatedAt?: string}} [meta]
 * @returns {string} HTML
 */
export function renderMatrixHtml(rows: readonly MatrixRow[], meta: MatrixMeta = {}): string {
  const cell = (row: MatrixRow, key: string): string => {
    const shot = row.shots?.[key];
    if (shot === undefined) return '<div class="miss">（未截到）</div>';
    const file = shot.split('/').pop();
    return `<a href="${file}" target="_blank"><img src="${file}" alt="${file}" loading="lazy"></a>`;
  };
  const status = (row: MatrixRow): string => {
    const { pass, bits } = rowVerdict(row);
    return `<div class="${pass ? 'good' : 'warn'}">${bits.join('　')}</div>`;
  };
  const body = rows.map((row) => `
  <tr>
    <th><div class="ver">${row.version}</div>${status(row)}</th>
    ${['composer', 'dock', 'panel', 'badge'].map((key) => `<td>${cell(row, key)}</td>`).join('')}
  </tr>`).join('\n');
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${meta.title ?? 'UI 矩阵'}</title>
<style>
  body { font: 14px/1.55 -apple-system, "Segoe UI", "Noto Sans CJK SC", sans-serif; margin: 28px; color: #1b1b1f; background: #fafaf9; }
  h1 { font-size: 20px; margin: 0 0 6px; }
  .sub { color: #6b6b76; margin-bottom: 18px; }
  table { border-collapse: collapse; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
  th, td { border: 1px solid #e6e6ea; padding: 10px; vertical-align: top; }
  thead th { background: #f4f4f5; text-align: left; }
  th { text-align: left; width: 230px; }
  .ver { font: 600 15px ui-monospace, SFMono-Regular, Menlo, monospace; }
  .good { color: #1a7f37; font-size: 12px; margin-top: 4px; }
  .warn { color: #8a4b00; font-size: 12px; margin-top: 4px; }
  .bad { color: #b42318; font-size: 12px; margin-top: 4px; }
  img { width: 420px; display: block; border: 1px solid #ececf1; border-radius: 4px; }
  .miss { width: 420px; height: 120px; display: grid; place-items: center; color: #9a9aa5; background: #f6f6f7; border: 1px dashed #d9d9e0; border-radius: 4px; }
  footer { margin-top: 16px; color: #6b6b76; font-size: 12px; }
</style></head><body>
<h1>${meta.title ?? 'dsh-later · 跨内核代次 UI 截图矩阵'}</h1>
<div class="sub">每格都是真内核隔离实例 + 独立 headless Chromium；待发送行由同一条命令 <code>/later +30m …</code> 经真实命令通道造出（不烧模型）。点图看原图。</div>
<table><thead><tr><th>DSH 代次</th><th>作曲行 + 定时按钮</th><th>待发送 dock</th><th>面板展开</th><th>侧栏 badge</th></tr></thead>
<tbody>${body}
</tbody></table>
<footer>生成时间：${meta.generatedAt ?? new Date().toLocaleString('zh-CN')} · 插件 ${meta.pluginVersion ?? ''}</footer>
</body></html>`;
}

/**
 * 生成"进仓证据"的清单（纯函数，便于测试）。
 *
 * 为什么还要这份清单：截图原件在 `.verify/`（26M、含实例目录、随时可重跑），进仓只放
 * ① 一页拼图 ② 每代的 dock 缩略图 ③ 本清单。清单把"哪次运行、什么结论、对应哪个文件、
 * 文件的 sha256"钉在一起 —— 只留图不留口径，过两周就没人说得清那张图跑的是哪一版。
 * @param {Array<object>} rows - runMatrix 的行。
 * @param {{pluginVersion: string, commit: string, capturedAt?: string, files?: Record<string, {bytes: number, sha256: string}>}} meta
 * @returns {object} 清单对象。
 */
export function buildEvidenceManifest(rows: readonly MatrixRow[], meta: EvidenceMeta): object {
  const frames = rows.map((row) => {
    const evidence = `${row.version}-dock.png`;
    const file = meta.files?.[evidence];
    return {
      version: row.version,
      verdict: rowVerdict(row).pass ? 'PASS' : 'FAIL',
      button: row.buttonFound ?? null,
      dockRows: row.dockRows ?? 0,
      panelOpened: row.panelOpened ?? false,
      // badge 与 warning 都要进产物：缺了它们，"全绿"这个词就还是不可信的。
      badges: row.badges ?? 0,
      badgeRows: row.badgeRows ?? null,
      consoleErrors: ((row as { strictErrors?: string[] }).strictErrors ?? []).length,
      consoleWarnings: (row.warns ?? []).length,
      driftWarns: (row.driftWarns ?? []).length,
      error: row.error ?? null,
      evidence: file === undefined ? null : { file: evidence, bytes: file.bytes, sha256: file.sha256 },
      sources: row.shots ?? {},
    };
  });
  return {
    pluginVersion: meta.pluginVersion,
    commit: meta.commit,
    capturedAt: meta.capturedAt ?? new Date().toISOString(),
    deviceScaleFactor: 2,
    howToRegenerate: 'npm run verify:ui -- --evidence docs/media/ui-matrix（需要 playwright 与本地版本树）',
    frames,
  };
}

/** 跑 `convert` 等比缩放到目标宽度（进仓的缩略图，别把 26M 原件搬进仓库）。 */
function downscale(src: string, dst: string, width: number): void {
  spawnSync('convert', [src, '-resize', `${width}x`, '-strip', dst], { encoding: 'utf8' });
}

/**
 * 落一份**进仓证据**：拼图 + 每代 dock 缩略图 + 清单。
 * @param {Array<object>} rows
 * @param {string} dir - 证据目录（如 docs/media/ui-matrix）。
 * @returns {Promise<string>} 清单路径。
 */
async function writeEvidence(rows: readonly MatrixRow[], dir: string): Promise<string> {
  mkdirSync(dir, { recursive: true });
  const files: Record<string, { bytes: number; sha256: string }> = {};
  const record = (name: string, path: string): void => {
    if (!existsSync(path)) return;
    files[name] = { bytes: statSync(path).size, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') };
  };
  // ① 一页拼图（直接对 matrix.html 截图：结论与图同源，不会各写一套）
  const sheet = join(dir, 'matrix.png');
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({
    headless: true,
    // 与 capture.mjs 同源的逃生口：playwright 版本与 ms-playwright 里现成的 revision
    // 对不上时报 "Executable doesn't exist"，那条错误长得像"证据生成失败"。
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH === undefined
      ? {}
      : { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }),
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
    await page.goto(`file://${join(OUT, 'matrix.html')}`, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: sheet, fullPage: true });
  } finally {
    await browser.close();
  }
  record('matrix.png', sheet);
  // ② 每代 dock 缩略图（900px 宽，~40KB）
  for (const row of rows) {
    const src = row.shots?.dock;
    if (src === undefined) continue;
    const name = `${row.version}-dock.png`;
    const dst = join(dir, name);
    downscale(src, dst, 900);
    record(name, dst);
  }
  // ③ 清单
  const manifest = buildEvidenceManifest(rows, {
    pluginVersion: JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version,
    commit: spawnSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim(),
    files,
  });
  const manifestPath = join(dir, 'manifest.json');
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifestPath;
}

/** 逐代次跑一遍（导出便于测试时替换实现）。 */
export async function runMatrix(versions: readonly string[] = VERSIONS): Promise<MatrixRow[]> {
  const pluginVersion = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
  const rows: MatrixRow[] = [];
  let port = PORT_BASE;
  for (const version of versions) {
    port += 1;
    const home = join(OUT, 'instances', version);
    const row: MatrixRow = { version, ok: false };
    process.stdout.write(`\n### ${version} … `);
    try {
      if (!existsSync(join(VERSIONS_ROOT, version, 'node_modules', '@deepseek-ai', 'dsh'))) {
        const known = listVersionTrees(VERSIONS_ROOT);
        throw new Error(`版本树不存在：${VERSIONS_ROOT}/${version}（已装：${known.join(', ') || '无'}）`);
      }
      createInstance({ version, versionsRoot: VERSIONS_ROOT, pluginDir: ROOT, home });
      seedWorkspaceStore(home);
      const started = await startWeb({ versionRoot: join(VERSIONS_ROOT, version), home, profile: 'ui', port });
      process.stdout.write(`HTTP ${started.http} `);
      const capture = await captureUi({ port, outDir: OUT, version });
      Object.assign(row, capture, { ok: true });
      // 与 rowVerdict 同一份口径：打印的「错误」必须是判红的那一批，不是原始条数。
      const split = splitConsoleErrors(capture.errors);
      console.log(`按钮=${capture.buttonFound ? 'Y' : 'N'} dock=${capture.dockRows} 面板=${capture.panelOpened ? 'Y' : 'N'} badge=${capture.badges} 错误=${split.unexpected.length}${split.known.length > 0 ? `（另已知内核侧 ${split.known.length}）` : ''} 警告=${capture.warns.length}`);
    } catch (error) {
      row.error = String(error instanceof Error ? error.message : error);
      console.log(`失败：${row.error.slice(0, 160)}`);
    } finally {
      stopInstance(home);
      await new Promise((done) => setTimeout(done, 800));
    }
    rows.push(row);
  }
  writeFileSync(join(OUT, 'matrix.json'), `${JSON.stringify({ pluginVersion, versions, rows }, null, 2)}\n`);
  writeFileSync(join(OUT, 'matrix.html'), renderMatrixHtml(rows, { pluginVersion }));
  // 结论取自 rowVerdict（与 HTML、manifest 同一份），不再用"浏览器起来了"当"这代能用"。
  const failed = rows.filter((r) => !rowVerdict(r).pass).length;
  console.log(`\n汇总：通过 ${rows.length - failed} / 不通过 ${failed}；矩阵 ${join(OUT, 'matrix.html')}`);
  if (EVIDENCE.length > 0) {
    const manifest = await writeEvidence(rows, resolve(EVIDENCE));
    console.log(`证据：${manifest}（拼图 + 每代 dock 缩略图 + 清单）`);
  }
  return rows;
}

// 只在被当作脚本运行时执行（import 时保持纯函数，测试要 import renderMatrixHtml）。
// 入口判定统一走 `isScriptEntry`：它同时认 `.ts` 本体与同名 `.mjs` shim 两种身份。
// 早先这里写的是 `resolve(argv[1]) === fileURLToPath(import.meta.url)`，一旦入口变成
// shim（`.mjs` re-export `.ts`），该式**永远为假** —— 于是 `node scripts/ui-matrix/run.mjs`
// 静默退出、零输出、退出码 0，把「根本没跑」伪装成「跑过且没发现问题」。
if (isScriptEntry(import.meta.url, process.argv[1])) {
  const rows = await runMatrix();
  /**
   * 退出码必须用 rowVerdict，不能用 `r.ok`。`ok` 只代表"浏览器起来了、截图没炸"，
   * 于是 badge 在 4 个代次整块不出现时这条命令仍然报 0 —— 采集件自己把红报成绿。
   */
  process.exit(rows.every((r) => rowVerdict(r).pass) ? 0 : 1);
}
