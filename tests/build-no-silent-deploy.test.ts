/**
 * issue #46：`npm run build` 不得静默部署到 ~/.dsh/profiles。
 *
 * 原先重链是 build 的**默认副作用**，后果有两层：
 *  1. 未合并分支只要 build 一次，代码就进到运行中的 host；
 *  2. 多个 worktree 经 profile 共享 inode，彼此静默覆盖 —— 实测发生过：
 *     主 worktree 的 build 把未合并的修复写进了另一个会话的工作树。
 *  3. 更糟的是 `watch.mjs` 每次改动都跑 `npm run build`，等于**持续自动部署**。
 *
 * 本文件两层都要钉住：纯策略（快、穷举）+ 端到端（真的用假 HOME 跑一次构建，
 * 证明默认路径碰不到 profile）。
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { shouldRelink, RELINK_SKIP_NOTICE } from '../scripts/relink-policy.mjs';
import { canBuild, runBuildIn } from './helpers/staged-build.ts';

const repoRoot = realpathSync(new URL('..', import.meta.url).pathname);
const read = (rel: any) => readFileSync(join(repoRoot, rel), 'utf8');

/* ---------------- 1. 策略：默认关，开要显式 ---------------- */

test('默认不重链（这是本 issue 的全部意义，别改成开）', () => {
  assert.equal(shouldRelink([], {}), false);
  assert.equal(shouldRelink([], { DSH_LATER_RELINK: '' }), false);
  assert.equal(shouldRelink(['--silent'], {}), false);
});

test('--deploy / --relink-profiles 显式开启', () => {
  assert.equal(shouldRelink(['--deploy'], {}), true);
  assert.equal(shouldRelink(['--relink-profiles'], {}), true);
  // 同时给出时 --no-deploy 胜出（见下一条：显式拒绝优先级最高）
  assert.equal(shouldRelink(['--no-deploy', '--deploy'], {}), false);
});

test('DSH_LATER_RELINK 环境变量可开启，取值宽松', () => {
  for (const v of ['1', 'true', 'TRUE', ' yes ', 'on']) {
    assert.equal(shouldRelink([], { DSH_LATER_RELINK: v }), true, `${v} 应视为开`);
  }
  for (const v of ['0', 'false', 'no', '', 'banana']) {
    assert.equal(shouldRelink([], { DSH_LATER_RELINK: v }), false, `${v} 应视为关`);
  }
});

test('--no-deploy 优先级最高（可在脚本里强制关掉环境的影响）', () => {
  assert.equal(shouldRelink(['--no-deploy'], { DSH_LATER_RELINK: '1' }), false);
  assert.equal(shouldRelink(['--no-relink-profiles'], { DSH_LATER_RELINK: 'true' }), false);
});

test('跳过部署时必须打印提示，并给出显式路径（否则会被当成「构建没生效」）', () => {
  assert.match(RELINK_SKIP_NOTICE, /npm run deploy/);
  assert.match(RELINK_SKIP_NOTICE, /--deploy/);
  assert.match(RELINK_SKIP_NOTICE, /DSH_LATER_RELINK/);
});

/* ---------------- 2. 接线：build/watch 都必须走同一策略 ---------------- */

test('build.mjs 的重链块由 shouldRelink 把关', () => {
  const src = read('build.ts');
  // 后缀跟着 scripts 的 mjs→ts 迁移走（守的是「重链决策由纯函数策略模块提供」）。
  assert.match(
    src,
    /import \{ shouldRelink, RELINK_SKIP_NOTICE \} from '\.\/scripts\/relink-policy\.(?:mjs|ts)'/,
  );
  assert.match(src, /if \(!shouldRelink\(process\.argv\.slice\(2\)\)\)/, '重链必须挂在策略后面');
  // linkSync 只能出现在被把关的那个分支里
  const gate = src.indexOf('if (!shouldRelink(');
  const link = src.indexOf('linkSync(src, dst)');
  assert.ok(gate > 0 && link > gate, 'linkSync 必须位于策略判断之后');
});

test('watch.mjs 不自建重链，而是复用 npm run build 的策略', () => {
  const src = read('watch.ts');
  assert.doesNotMatch(src, /linkSync|profiles/, 'watch 不得自己重链 profile');
  assert.match(src, /execSync\('npm run build'/, 'watch 必须经由 build 走同一策略');
});

test('package.json 提供显式 deploy 入口', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.build, 'node build.mjs', 'build 保持纯构建');
  assert.equal(pkg.scripts.deploy, 'node build.mjs --deploy');
});

/* ---------------- 3. 端到端：默认构建真的碰不到 profile ---------------- */

/**
 * 本文件建出来的假 HOME。用文件级 `after()` 统一删（见文件末尾）——不是每个用例
 * 自己删，因为**断言失败时用例自己的清理不会跑**，而那正是最容易攒下垃圾的分支：
 * 实测 `/tmp/fake-dsh-home-*` 已积到 200 个，每跑一次 `npm test` 漏 8 个。
 */
const pendingHomes = new Set();

/** 造一个假 HOME，里面放一个装了本插件的 profile。 */
function fakeProfile() {
  const home = mkdtempSync(join(tmpdir(), 'fake-dsh-home-'));
  pendingHomes.add(home);
  const lib = join(home, '.dsh/profiles/web/node_modules/dsh-later/lib');
  mkdirSync(lib, { recursive: true });
  writeFileSync(join(lib, 'index.js'), '// SENTINEL 旧产物，不该被覆盖\n');
  return { home, lib };
}

const buildable = canBuild(repoRoot);

test('端到端：默认 npm run build 不改写 profile；--deploy 才改', { skip: !buildable }, () => {
  // 这里要在**仓库根**跑真构建（它测的是「默认 build 会不会改写 profile」，
  // 路径必须是真仓库那份），所以用 helper 的 `runBuildIn` 而不是暂存树：
  // 环境清空的口径（HOME / DSH_LATER_RELINK / DSH_LATER_BUILD_FALLBACK / PATH）必须与
  // 其余 build 门禁完全一致 —— 那种一致性只能有一处实现（issue #208 卫生第 5 条）。
  //
  // `DSH_LATER_RELINK: ''` 现在是 helper 的默认值；显式传 `--deploy` 只是改 argv。
  const a = fakeProfile();
  runBuildIn(repoRoot, repoRoot, { env: { HOME: a.home } });
  assert.equal(
    readFileSync(join(a.lib, 'index.js'), 'utf8').includes('SENTINEL'),
    true,
    '默认构建不得改写 profile 产物',
  );

  // 显式 --deploy：哨兵应被替换
  const b = fakeProfile();
  runBuildIn(repoRoot, repoRoot, { argv: ['--deploy'], env: { HOME: b.home } });
  assert.equal(
    readFileSync(join(b.lib, 'index.js'), 'utf8').includes('SENTINEL'),
    false,
    '--deploy 应把产物同步进 profile',
  );
});

/**
 * 收尾：删掉本文件建出来的假 HOME。
 *
 * 删之前有一道**自检**：路径必须在 `os.tmpdir()` 下、且 basename 以 `fake-dsh-home-` 开头。
 * 少写这道判断的 `rmSync(..., {recursive:true})` 一旦收到被污染的路径就是不可逆的递归删除，
 * 而这个清理恰恰跑在"用例已经失败"的路上——那时最不该再制造第二个破坏。
 * 不合格的路径跳过并打一行，让问题可见，而不是静默或动手。
 */
after(() => {
  const base = realpathSync(tmpdir());
  for (const home of pendingHomes as Set<string>) {
    const rel = `fake-dsh-home-`;
    const underTmp = home.startsWith(base + '/');
    const namedLikeOurs = home.slice(base.length + 1).split('/')[0] === rel ||
      home.slice(base.length + 1).startsWith(rel);
    if (!underTmp || !namedLikeOurs) {
      console.log(`ℹ️ 跳过非本文件形状的临时目录，不删：${home}`);
      continue;
    }
    rmSync(home, { recursive: true, force: true });
    pendingHomes.delete(home);
  }
});
