#!/usr/bin/env node
/**
 * 跨插件互操作 + 提醒行 真 GUI 验证（issue #19 的防回归）。
 *
 * ## 这脚本补的是哪块空缺
 *
 * `verify:ui` 的矩阵只判按钮 / dock / 行数 / 面板 / badge / 控制台错误，**不碰**
 * 会话节点的渲染；而 issue #19 的两个根因都长在那里：
 *  1. 气泡标记的旧实现用负 priority 影子注册 user/steering 整行 → dsh-rewind 的
 *     `user-actions` 按钮（↶）静默消失；
 *  2. `/schedule` 到点提醒被宿主渲染成折叠的「自动化任务」→ 文档承诺的
 *     「定时提醒 · HH:MM · 内容」行从未出现。
 * 这两面只能开真 GUI、让插件真的产出消息才看得见。
 *
 * ## 为什么不在 `verify:ui` 里跑
 *
 * `verify:ui` 的明文口径是「不烧模型」（只走本地命令）。要看到到点提醒与用户消息行，
 * 必须让 `/later +4s` / `/schedule +4s` 真正投递并开启一轮（触发模型请求）。所以本脚本
 * 默认把实例凭据换成**无模型 key 的最小浏览器会话凭据**（只保留签 cookie 的两条 secret），
 * 无 key 时宿主仍会按 0.4 的形状把消息落进 surface（随后 turn 报 `no API key`，不影响
 * DOM 断言）。不想换凭据时显式传 `--allow-model`，那会真的调模型。
 *
 * ## 验证的四件事（0.4.0-alpha.1 + dsh-rewind-plugin 0.30.0-alpha.4）
 *
 * | 场景 | 判据 |
 * |---|---|
 * | 普通用户消息 | 行内有官方复制按钮；装了 rewind 时 `button.dsh-rewind-action` 存在；无气泡标记 |
 * | `/later +4s …` 到点 | 该行有 `[data-ss-later-mark]`、官方复制按钮；装了 rewind 时 ↶ 存在 |
 * | `/schedule +4s …` 到点 | `[data-ss-later-reminder]` 的正文匹配 `定时提醒 · <nonce>`，右侧 `.ss-later-reminder-time` 匹配 `HH:MM`；不是折叠的「自动化任务」 |
 * | 全程 | 屏蔽已知内核侧 `[deepseek-account] account read failed` 后控制台错误为 0 |
 *
 * ## 用法
 *
 *   PLAYWRIGHT_MODULE=<playwright 包目录> npm run verify:interop
 *   npm run verify:interop -- --version 0.4.0-alpha.1 --port 3731
 *   npm run verify:interop -- --no-rewind            # 不装第三方插件，只验提醒行/标记
 *   npm run verify:interop -- --rewind-tgz /path/dsh-rewind-plugin-0.30.0-alpha.4.tgz
 *   npm run verify:interop -- --allow-model          # 保留真实凭据（会真的调模型）
 *   npm run verify:interop -- --keep-home            # 保留隔离实例目录排障
 *
 * 产物：`--out`（默认 `.verify/interop/`）下 `result.json` 与三张截图；退出码 0 全过 / 1 有红。
 * @module dsh-later/scripts/verify-interop
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isScriptEntry, warnOnSilentExit } from './lib/script-entry.ts';
import { loadPlaywright, mintCookie } from './ui-matrix/capture.ts';
import { createInstance, seedWorkspaceStore, startWeb, stopInstance } from './ui-matrix/instance.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name: string, dflt: string): string => {
  const i = argv.indexOf(`--${name}`);
  const value = i >= 0 ? argv[i + 1] : undefined;
  if (value !== undefined && !value.startsWith('--')) return value;
  return dflt;
};
const flag = (name: string): boolean => argv.includes(`--${name}`);

const VERSION = opt('version', '0.4.0-alpha.1');
const REWIND_VERSION = opt('rewind-version', '0.30.0-alpha.4');
const REWIND_TGZ = opt('rewind-tgz', '');
const PORT = Number(opt('port', '3731'));
const OUT = resolve(opt('out', join(ROOT, '.verify', 'interop')));
const HOME = resolve(opt('home', join(OUT, `home-${VERSION}`)));
const NO_REWIND = flag('no-rewind');
const ALLOW_MODEL = flag('allow-model');
const KEEP_HOME = flag('keep-home');

/** 已知内核侧控制台错误（与 ui-matrix 同一份口径；不隐藏、只不算本插件的红）。 */
const KNOWN_CONSOLE_ERRORS: readonly RegExp[] = [/\[deepseek-account\] account read failed/];

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/**
 * 从 live 凭据里只抽出签 cookie 用的两条浏览器会话 secret，写成实例自己的
 * 无模型 key 凭据。抽不出来返回 false（除非 `--allow-model` 否则调用方会拒绝跑）。
 * @param home - 隔离实例的 DSH_HOME。
 * @param liveHome - 真实 DSH_HOME（默认 `~/.dsh`）。
 * @returns 是否成功写出最小凭据。
 */
export function writeModelessCredentials(home: string, liveHome = join(homedir(), '.dsh')): boolean {
  const live = join(liveHome, '.credentials.yaml');
  if (!existsSync(live)) return false;
  const text = readFileSync(live, 'utf8');
  const secretOf = (key: string): string | undefined => {
    const lines = text.split('\n');
    const start = lines.findIndex((line) => line.startsWith(`  ${key}:`));
    if (start < 0) return undefined;
    for (let i = start + 1; i < lines.length; i += 1) {
      const line = lines[i] ?? '';
      // 顶层 record 以两个空格 + 非空格字符开头；遇到下一条记录说明这个块结束了
      if (/^ {2}\S/.test(line)) break;
      const match = /^\s+secret:\s*(\S+)\s*$/.exec(line);
      if (match !== null) return match[1];
    }
    return undefined;
  };
  const a = secretOf('client-connection/browser-session');
  const b = secretOf('client-remote-connection/browser-session');
  if (a === undefined || b === undefined) return false;
  const dst = join(home, '.credentials.yaml');
  rmSync(dst, { force: true });
  const body = [
    'version: 1',
    'records:',
    '  client-connection/browser-session:',
    '    kind: grant',
    '    payload:',
    '      version: 1',
    `      secret: ${a}`,
    '  client-remote-connection/browser-session:',
    '    kind: grant',
    '    payload:',
    '      version: 1',
    `      secret: ${b}`,
    '',
  ].join('\n');
  writeFileSync(dst, body, { mode: 0o600 });
  chmodSync(dst, 0o600);
  return true;
}

/**
 * 把 dsh-rewind-plugin 装进隔离实例的 profile（npm pack → 解包 → 实体副本 →
 * profile/package.json 的 dependencies + `dsh.profile.bundles`）。
 * @param profileDir - 隔离实例 profile 目录。
 * @param out - 产物根（tarball 落 `packs/`）。
 * @param tgzArg - 预下载的 tarball；空串则现场 `npm pack`。
 * @returns 实际装进去的包版本。
 */
function installRewind(profileDir: string, out: string, tgzArg: string): string {
  let tgz = tgzArg !== '' && existsSync(tgzArg) ? tgzArg : '';
  if (tgz === '') {
    const packDir = join(out, 'packs');
    mkdirSync(packDir, { recursive: true });
    const packed = spawnSync('npm', ['pack', `dsh-rewind-plugin@${REWIND_VERSION}`, '--silent'], {
      cwd: packDir, encoding: 'utf8',
    });
    if (packed.status !== 0) {
      throw new Error(`npm pack dsh-rewind-plugin@${REWIND_VERSION} 失败：${String(packed.stderr).slice(0, 200)}`);
    }
    const name = String(packed.stdout).trim().split('\n').filter(Boolean).pop();
    if (name === undefined) throw new Error('npm pack 没有输出 tarball 名');
    tgz = join(packDir, name);
  }
  const stage = mkdtempSync(join(out, 'rewind-'));
  const untar = spawnSync('tar', ['-xzf', tgz, '-C', stage], { encoding: 'utf8' });
  if (untar.status !== 0) throw new Error(`解包 rewind tarball 失败：${String(untar.stderr).slice(0, 200)}`);
  const src = join(stage, 'package');
  const manifest = JSON.parse(readFileSync(join(src, 'package.json'), 'utf8')) as { version: string };
  const dst = join(profileDir, 'node_modules', 'dsh-rewind-plugin');
  mkdirSync(dst, { recursive: true });
  cpSync(src, dst, { recursive: true });
  const pkgPath = join(profileDir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
    dependencies: Record<string, string>;
    dsh: { profile: { bundles: string[] } };
  };
  pkg.dependencies['dsh-rewind-plugin'] = `link:${dst}`;
  if (!pkg.dsh.profile.bundles.includes('dsh-rewind-plugin')) pkg.dsh.profile.bundles.push('dsh-rewind-plugin');
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  return manifest.version;
}

/** 页面 DOM 的一次快照（只读断言用的最小集合）。 */
interface RowSnap {
  text: string;
  rewind: number;
  mark: number;
  reminder: number;
  buttons: string[];
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  rmSync(HOME, { recursive: true, force: true });
  const info = createInstance({ version: VERSION, pluginDir: ROOT, home: HOME, profile: 'ui' });
  const report: Record<string, any> = {
    version: VERSION,
    rewind: { installed: false, version: null as string | null },
    credentials: 'shared',
    checks: {} as Record<string, boolean>,
    consoleErrors: [] as string[],
    knownConsoleErrors: [] as string[],
    consoleWarns: [] as string[],
    rows: [] as RowSnap[],
  };
  let started: Awaited<ReturnType<typeof startWeb>> | undefined;
  let stopped = false;
  try {
    if (!NO_REWIND) {
      report.rewind = { installed: true, version: installRewind(info.profileDir, OUT, REWIND_TGZ) };
    }
    const modeless = writeModelessCredentials(HOME);
    if (!modeless && !ALLOW_MODEL) {
      throw new Error(
        '无法从 ~/.dsh/.credentials.yaml 抽出最小浏览器会话凭据（client-connection / client-remote-connection）。'
        + '默认拒绝带着真实模型凭据跑投递用例；确认愿意调模型时加 --allow-model。',
      );
    }
    report.credentials = modeless ? 'modeless' : 'shared(allow-model)';
    seedWorkspaceStore(HOME);
    started = await startWeb({
      versionRoot: info.versionRoot, home: HOME, profile: 'ui', port: PORT,
      logFile: join(HOME, 'logs', 'interop.log'),
    });
    const { chromium } = await loadPlaywright();
    const browser = await chromium.launch({
      headless: true,
      ...(process.env.PLAYWRIGHT_CHROMIUM_PATH === undefined
        ? {}
        : { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }),
    });
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
      await context.addCookies([{ ...mintCookie(PORT), domain: '127.0.0.1', path: '/' }]);
      const page = await context.newPage();
      page.on('console', (msg: any) => {
        const text = String(msg.text()).slice(0, 300);
        if (msg.type() === 'error') {
          if (KNOWN_CONSOLE_ERRORS.some((re) => re.test(text))) report.knownConsoleErrors.push(text);
          else report.consoleErrors.push(text);
        } else if (msg.type() === 'warning') {
          report.consoleWarns.push(text.slice(0, 200));
        }
      });
      page.on('pageerror', (error: any) => report.consoleErrors.push(`pageerror: ${String(error).slice(0, 300)}`));

      await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await sleep(5000);
      // 「预览版说明」遮罩：中文「继续」/ 英文「Continue」。
      await page.evaluate(() => {
        const target = [...document.querySelectorAll('button')].find((b) => {
          const label = (b.textContent || '').trim();
          return label === '继续' || label === 'Continue';
        });
        (target as HTMLElement | undefined)?.click();
      });
      await sleep(1500);
      // 无模型凭据会弹「开始使用」对话框；关掉它（没有就跳过）。
      for (let i = 0; i < 6; i += 1) {
        const closed = await page.evaluate(() => {
          const dialog = document.querySelector('[role="dialog"]');
          if (dialog === null) return false;
          const button = dialog.querySelector('button[aria-label="关闭"], button[aria-label="Close"]') as HTMLElement | null;
          button?.click();
          return button !== null;
        });
        if (!closed) break;
        await sleep(800);
      }
      await page.evaluate(() => {
        const fresh = [...document.querySelectorAll('button')].find((b) => {
          const label = (b.textContent || '').trim();
          return label === '新会话' || label === 'New Session' || b.getAttribute('aria-label') === '新建会话';
        });
        (fresh as HTMLElement | undefined)?.click();
      });
      await sleep(3500);
      const editor = page.locator('[contenteditable="true"]').first();
      await editor.waitFor({ state: 'visible', timeout: 20_000 });
      const send = async (line: string): Promise<void> => {
        await editor.click();
        await page.keyboard.type(line, { delay: 8 });
        await page.keyboard.press('Enter');
      };
      const snapshot = (): Promise<{ rows: RowSnap[]; reminders: { text: string; time: string }[]; marks: number }> => page.evaluate(() => {
        const q = (sel: string): Element[] => [...document.querySelectorAll(sel)];
        const text = (el: Element | null): string => (el?.textContent || '').replace(/\s+/g, ' ').trim();
        const rows = q('[data-chat-node-key]').map((el) => ({
          text: text(el).slice(0, 160),
          rewind: el.querySelectorAll('button.dsh-rewind-action').length,
          mark: el.querySelectorAll('[data-ss-later-mark], .ss-later-mark').length,
          reminder: el.querySelectorAll('[data-ss-later-reminder]').length,
          buttons: [...el.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || text(b)).filter(Boolean).slice(0, 10),
        }));
        return {
          rows,
          // 正文与时刻分两个元素取（issue #20 的官方排布：时刻靠右、降字号）。
          reminders: q('[data-ss-later-reminder]').map((el) => ({
            text: text(el.querySelector('.ss-later-reminder-text')),
            time: text(el.querySelector('.ss-later-reminder-time')),
          })),
          marks: q('[data-ss-later-mark], .ss-later-mark').length,
        };
      });
      const rowWith = (snap: { rows: RowSnap[] }, token: string): RowSnap | undefined =>
        snap.rows.find((row) => row.text.includes(token));
      const copyButton = (row: RowSnap): boolean => row.buttons.some((label) => /复制|Copy/.test(label));
      const nonce = Date.now().toString(36).slice(-6).toUpperCase();
      const normal = `NORMAL-INTEROP-${nonce}`;
      const later = `LATER-INTEROP-${nonce}`;
      const remind = `REMIND-INTEROP-${nonce}`;

      // 1) 普通用户消息：官方操作区（复制 + 可选 rewind）必须在，且没有标记
      await send(normal);
      await sleep(6000);
      let snap = await snapshot();
      await page.screenshot({ path: join(OUT, `${VERSION}-1-normal.png`) });
      const normalRow = rowWith(snap, normal);
      report.checks.normalRow = normalRow !== undefined;
      report.checks.normalOfficialCopy = normalRow !== undefined && copyButton(normalRow);
      report.checks.normalNoMarker = normalRow !== undefined && normalRow.mark === 0;
      if (report.rewind.installed) report.checks.normalRewind = normalRow !== undefined && normalRow.rewind >= 1;

      // 2) /later +4s：到点后该行有定时标记；官方操作区（复制 + 可选 rewind）仍在。
      // 注意 `/later` 命令会立刻产生一条带 prompt 的 `[SCHEDULE CHANGE]` 上下文行
      // （「上下文注入 schedule …」），它也含同一个 token —— 必须按「带标记的那条」选，
      // 否则会错认成尚未投递时的上下文行（issue #19 验证里踩过）。
      await send(`/later +4s ${later}`);
      let laterRow: RowSnap | undefined;
      for (let i = 0; i < 30; i += 1) {
        await sleep(500);
        snap = await snapshot();
        laterRow = snap.rows.find((row) => row.text.includes(later) && row.mark >= 1);
        if (laterRow !== undefined) break;
      }
      await page.screenshot({ path: join(OUT, `${VERSION}-2-later.png`) });
      report.checks.laterRow = laterRow !== undefined;
      report.checks.laterMarker = laterRow !== undefined && laterRow.mark >= 1;
      report.checks.laterOfficialCopy = laterRow !== undefined && copyButton(laterRow);
      if (report.rewind.installed) report.checks.laterRewind = laterRow !== undefined && laterRow.rewind >= 1;

      // 3) /schedule +4s：到点后出现「定时提醒 · 内容」行 + 右侧 HH:MM
      //    （不得是折叠的「自动化任务」；时刻从正文里挪到右侧是 issue #20 的对齐项）
      await send(`/schedule +4s ${remind}`);
      let reminder: { text: string; time: string } | undefined;
      for (let i = 0; i < 40; i += 1) {
        await sleep(500);
        snap = await snapshot();
        reminder = snap.reminders.find((row) => row.text.includes(remind));
        if (reminder !== undefined) break;
      }
      await page.screenshot({ path: join(OUT, `${VERSION}-3-reminder.png`) });
      const reminderText = reminder?.text ?? '';
      const reminderTime = reminder?.time ?? '';
      report.reminderText = reminderText;
      report.reminderTime = reminderTime;
      report.checks.reminderRow = reminderText !== '';
      report.checks.reminderText = new RegExp(`^定时提醒 · ${remind}$`).test(reminderText);
      report.checks.reminderTime = /^\d{1,2}:\d{2}$/.test(reminderTime);
      report.rows = snap.rows;
    } finally {
      await browser.close().catch(() => {});
    }
  } catch (error) {
    report.error = String(error instanceof Error ? error.message : error);
  } finally {
    if (started !== undefined) {
      stopInstance(HOME);
      stopped = true;
      await sleep(800);
    }
    if (stopped && !KEEP_HOME) rmSync(HOME, { recursive: true, force: true });
  }
  const checks = report.checks as Record<string, boolean>;
  report.checks.consoleErrors = report.consoleErrors.length === 0;
  const pass = report.error === undefined
    && Object.values(checks).every((value) => value === true);
  report.pass = pass;
  const resultPath = join(OUT, 'result.json');
  writeFileSync(resultPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({
    version: VERSION,
    rewind: report.rewind,
    credentials: report.credentials,
    checks,
    reminderText: report.reminderText ?? null,
    reminderTime: report.reminderTime ?? null,
    consoleErrors: report.consoleErrors,
    consoleWarns: report.consoleWarns.length,
    pass,
    result: resultPath,
  }, null, 2));
  process.exit(pass ? 0 : 1);
}

warnOnSilentExit({ name: 'verify-interop' });
if (isScriptEntry(import.meta.url, process.argv[1])) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
