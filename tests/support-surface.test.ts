/**
 * 支持面护栏：`engines.dsh` 必须由 KERNEL_GENERATIONS 推导，且 tuple 上界的判定符合预期。
 *
 * ## 这条守卫挡的是哪一种事故
 *
 * `engines.dsh` 此前是手写常量，而加新一代只重写了 peer 枚举 —— 两处各说各话，实测后果是
 * 一批**从没跑过的预发布**被判「支持」（`0.1.3-alpha.2`、`0.1.6-alpha.1`、`0.1.7-alpha.1`、
 * `0.2.2-alpha.2`、`0.1.5-rc.1/rc.2`）：node-semver 不把预发布算进普通范围，`>=0.1.2-rc.1 <0.2.0-0`
 * 这种写法兜不住。现在这一行由 `enginesDshRange()` 生成、`npm run sync:peers`（`sync-peer-matrix`）落地，本文件钉住
 * 「package.json 与本表不再可能漂移」＋「收口形状确实是逐 tuple」。
 *
 * ## 判定用的是谁
 *
 * 本仓自带的 `compareVersions`（semver §11 实现，含预发布比较）。**不是** node-semver：
 * 它在本插件的依赖树里不可解析（实测 ERR_MODULE_NOT_FOUND），装它进 devDependencies 只为
 * 跑一条断言不值。与被测内核（`semver.satisfies(..., {includePrerelease:true})`）的一致性
 * 不是本文件证明的，是靠真内核逐代实测得出的（见 docs/verification.md 与本目录 git log）。
 * 所以这里断言的是**内部自洽 + 形状正确**；跨实现等价性请复跑 `verify-across-kernels`。
 *
 * ## 一条不许被误读成「白名单」的边界
 *
 * range 语法表达不出「只认已验证的那几个版本」：同 tuple 的更晚 rc 与正式版都会一起放行。
 * 下面 `同 tuple 向后放行` 那组断言是**刻意把这个行为钉成契约**，不是把它当漏洞——
 * 谁哪天改成精确版本列表，这组会红，那时要一并决定「每个新 rc 都要重发插件」的代价。
 * @module tests/support-surface
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compareVersions, enginesDshRange, KERNEL_GENERATIONS, versionAtLeast } from '../lib/upstream-compat.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

/** 把 `>=a <b || >=c <d` 解析成条款数组。 */
const clauses = (range: any) =>
  range.split('||').map((part: any) => {
    const m = /^\s*>=([\w.\-+]+)\s+<([\w.\-+]+)\s*$/.exec(part);
    assert.ok(m, `范围条款形状不认识：${JSON.stringify(part)}`);
    return { floor: m[1], ceiling: m[2] };
  });

/** 版本是否落在范围串里（逐条款比对上下界，含下界、不含上界）。 */
const admitted = (version: string, range: string) =>
  clauses(range).some(
    ({ floor, ceiling }: { floor: string; ceiling: string }) =>
      (versionAtLeast(version, floor) ?? false) && (compareVersions(version, ceiling) ?? 1) < 0,
  );

/**
 * tuple → 台账显式声明的排他上界（issue #257 的末段放宽）。
 *
 * 上界 override 是台账里的**数据**（`ceiling` 字段）而不是推导逻辑：测试读同一份
 * 数据、重算其余部分。没有声明的 tuple 仍是「下一 patch `-0`」。
 */
const DECLARED_CEILINGS: ReadonlyMap<string, string> = (() => {
  const out = new Map<string, string>();
  for (const gen of KERNEL_GENERATIONS) {
    const base = gen.id.split('-')[0];
    if ('ceiling' in gen && typeof gen.ceiling === 'string') out.set(base, gen.ceiling);
  }
  return out;
})();

test('engines.dsh 必须由 KERNEL_GENERATIONS 推导，不许再手抄（防两处漂移）', () => {
  assert.equal(
    pkg.engines.dsh,
    enginesDshRange(),
    'package.json 的 engines.dsh 与本表推导结果不一致——跑 npm run sync:peers（node scripts/sync-peer-matrix.mjs）',
  );
});

/**
 * 报错消息里指的必须是**一条能直接敲的命令**（issue #208 卫生第 3 条）。
 *
 * 原来写的是 `node scripts/sync-peer-matrix.mjs`：路径没错，但它是**实现细节**——
 * 读者还得自己确认脚本参数、cwd；而 `package.json` 里根本没有对应入口，等于这条
 * 「怎么修」的指路只能靠人肉转译。加 `sync:peers` 并把消息改指它，两处消费
 * （`support-surface` 与 `upstream-compat`）才对得上同一句话。
 */
test('错误消息指向 `npm run sync:peers`，且该入口真的存在', () => {
  assert.equal(
    pkg.scripts['sync:peers'],
    'node scripts/sync-peer-matrix.mjs',
    'package.json 要有 sync:peers 入口：否则报错消息指的是一条不存在的命令',
  );
  // 读**本文件**（后缀随迁移走：这里要断言的是「报错消息指向同一入口」，
  // 不是「文件叫什么后缀」）。`import.meta.url` 就是本文件，比手写路径稳。
  const self = readFileSync(fileURLToPath(import.meta.url), 'utf8');
  assert.match(self, /跑 npm run sync:peers/, '本文件的报错消息也要指同一入口');
});

test('形状：每个 tuple 一条款，上界是下一 patch 的 `-0`（末段按台账声明放宽）', () => {
  const list = clauses(pkg.engines.dsh);
  const tuples = [...new Set(KERNEL_GENERATIONS.map((g) => g.id.split('-')[0]))];
  assert.equal(list.length, tuples.length, '条款数应等于 tuple 数（同 tuple 的多个 rc 合成一条）');

  for (const { floor, ceiling } of list) {
    const [base, pre] = floor.split('-');
    assert.ok(pre !== undefined, `下界应带预发布标记（逐代留痕），却是 ${floor}`);
    const [major, minor, patch] = base.split('.').map(Number);
    // 末段例外（issue #257）：台账带 `ceiling` 声明的 tuple 用声明值，其余仍逐 tuple 收紧。
    const expected =
      DECLARED_CEILINGS.get(base) ?? `${major}.${minor}.${patch + 1}-0`;
    assert.equal(
      ceiling,
      expected,
      `上界必须是下一 patch 的 -0（它低于该版任何预发布；末段例外见台账 ceiling 声明，issue #257），实际 ${ceiling}`,
    );
    // 下界必须是**该 tuple 里最早已验证的那一代**，不是借来的更早范围。
    const inTuple = KERNEL_GENERATIONS.filter((g) => g.id.split('-')[0] === base).map((g) => g.id);
    assert.ok(inTuple.includes(floor), `${floor} 不是已验证代次：${inTuple.join(', ')}`);
    for (const id of inTuple) {
      assert.ok((compareVersions(floor, id) ?? 1) <= 0, `${floor} 高于同 tuple 已验证的 ${id}`);
    }
  }
});

test('六个已验证代次必须全部放行（收紧不能把自己收出门）', () => {
  for (const gen of KERNEL_GENERATIONS) {
    assert.ok(admitted(gen.id, pkg.engines.dsh), `已验证代次 ${gen.id} 被 engines.dsh 拒绝`);
  }
});

test('别的 tuple 上的预发布必须被拦住（这次收紧的实际内容）', () => {
  const rejected = [
    '0.1.1-rc.2',      // 已出表的下界之外
    '0.1.2-alpha.5',
    '0.1.3-alpha.2',   // 全新 tuple
    '0.1.4-rc.1',
    '0.1.5-rc.1',      // 同 tuple 但早于已验证的 rc.3
    '0.1.5-rc.2',
    '0.1.6-alpha.1',
    '0.1.7-alpha.1',   // alpha 低于 rc：同 tuple 的更早预发布也拦
    '0.2.0-rc.1',
    '0.2.3-alpha.1',   // 新 tuple：0.2.2-alpha.2 已入表，但上界照样拦到 0.2.3-0
    // `0.3.0-rc.1` 曾在这一列里（issue #255 之前）：那时 0.3.0 整条线都在上界之外。
    // 它入表后移到下面那条「同 tuple 放行」的用例里，这里补上**同 tuple 更早的预发布**——
    // 入表的是 rc.1，alpha.1 低于它，照样拦。拦的不是 tuple，是"没验过的那一代"。
    '0.3.0-alpha.1',
    // `0.4.0-0` / `0.4.0-rc.1` / `0.4.0` 曾在这一列里：`<0.4.0-0` 时代整条 0.4 线被挡在
    // 门外（issue #17 的现场）。2026-12-25 上界抬到 `<0.5.0-0` 后它们移进下面的放行用例，
    // 这里换成 0.5 线——换线成本没有消失，只是推到了下一段。
    '0.5.0-0',
    '0.5.0-rc.1',
    '0.5.0',
  ];
  for (const version of rejected) {
    assert.equal(admitted(version, pkg.engines.dsh), false, `${version} 不该被判「支持」`);
  }
});

test('同 tuple 向后放行是**契约**而非漏洞（range 写不出白名单）', () => {
  // 0.2.1-rc.3 / rc.4 已经在 KERNEL_GENERATIONS 里（各自走了四面入表），这里保留它们
  // 作为「同 tuple 更晚的版本也会被放行」的例子：放行靠的是 range 的区间语义，不是把它们
  // 塞进 engines 字符串。
  // 0.2.2-alpha.3 / 0.2.2 也是同一段：alpha.2 入表后，同 tuple 更晚的预发布与该段正式版一并放行。
  // 0.3.0 同理（issue #255）：入表的是 `0.3.0-rc.1`，于是同 tuple 更晚的 rc.2 与该段正式版
  // 一并放行——**它们此刻都还没发布**，放行靠的正是区间语义，而不是有人去补一行声明。
  for (const version of ['0.2.1-rc.3', '0.2.1-rc.4', '0.1.7-rc.3', '0.2.0-rc.3', '0.2.2-alpha.3', '0.2.2', '0.3.0-rc.2', '0.3.0']) {
    assert.equal(admitted(version, pkg.engines.dsh), true, `${version} 应随同 tuple 向后放行`);
  }
  // 各 tuple 的正式版同样放行——这是 range 语法的固有结果。
  assert.equal(admitted('0.2.1', pkg.engines.dsh), true);
  assert.equal(admitted('0.1.7', pkg.engines.dsh), true);
});

test('末段上界 <0.5.0-0：0.3.x 补丁线与 0.4 线都放行，0.5 线两侧都拦', () => {
  // 声明侧的事实：engines 逐 tuple 一条，**尾条是 0.4.1 段**（该 tuple 的首代已入表），
  // 上界来自台账的显式 `ceiling` 声明 `0.5.0-0`（推导值本是 `0.4.2-0`，不声明会更窄）；
  // 0.3.0 / 0.4.0 段那条的上界同样来自声明（issue #257 / #17）。
  const enginesClauses = clauses(pkg.engines.dsh);
  const enginesTail = enginesClauses.at(-1);
  assert.equal(enginesTail?.floor, '0.4.1-alpha.1');
  assert.equal(enginesTail?.ceiling, '0.5.0-0', 'engines 尾条上界应是 0.5.0-0');
  const threeClause = enginesClauses.find((clause) => clause.floor === '0.3.0-rc.1');
  assert.ok(threeClause !== undefined, 'engines 应有 0.3.0 段那条');
  assert.equal(threeClause?.ceiling, '0.5.0-0', '0.3.0 段的上界应是台账声明的 0.5.0-0');
  // peer 侧同样按 tuple 分段：`0.4.0-alpha.1` 与 `0.3.0-rc.1` 上界虽同为 `0.5.0-0`，
  // 但**不能**合并——semver 默认不放行「tuple 与任何比较子都不同」的预发布，折掉
  // 0.4 那条就会丢 `0.4.0-rc.1` 的可安装面（`tests/peer-range-fold.test.ts` 逐点钉着）。
  for (const [packageName, rawRange] of Object.entries(pkg.peerDependencies ?? {})) {
    if (!packageName.startsWith('@deepseek-ai/dsh-')) continue;
    const tail = clauses(String(rawRange)).at(-1);
    assert.equal(tail?.floor, '0.4.1-alpha.1', `${packageName} 的 peer 尾条下界应是 0.4.1-alpha.1`);
    assert.equal(tail?.ceiling, '0.5.0-0', `${packageName} 的 peer 末段上界应是 0.5.0-0`);
  }
  // 放行面：0.3.x 的补丁线与预发布（内核还没发，放行靠的正是区间语义）。
  for (const version of ['0.3.0-rc.2', '0.3.0', '0.3.1', '0.3.1-rc.1', '0.3.2-rc.1', '0.3.9']) {
    assert.equal(admitted(version, pkg.engines.dsh), true, `engines 应放行 0.3.x 补丁线 ${version}`);
    const peer = pkg.peerDependencies['@deepseek-ai/dsh-session'];
    assert.equal(admitted(version, String(peer)), true, `peer 应放行 0.3.x 补丁线 ${version}`);
  }
  // 0.4 线整段放行。`0.4.0-alpha.1` 是 issue #17 的现场：semver 里它**大于** `0.4.0-0`，
  // 旧上界 `<0.4.0-0` 恰好把它关在门外，于是 0.4.0-alpha.1 上插件整行被 disable。
  for (const version of ['0.4.0-0', '0.4.0-alpha.1', '0.4.0-rc.1', '0.4.0-rc.2', '0.4.0', '0.4.1-alpha.1', '0.4.1']) {
    assert.equal(admitted(version, pkg.engines.dsh), true, `engines 应放行 0.4 线 ${version}`);
    const peer = pkg.peerDependencies['@deepseek-ai/dsh-session'];
    assert.equal(admitted(version, String(peer)), true, `peer 应放行 0.4 线 ${version}`);
  }
  // 拦洗面：0.5 线在两侧都照旧拦——上界停在那儿，再跨一线要登记 + 重发。
  for (const version of ['0.5.0-0', '0.5.0-rc.1', '0.5.0', '1.0.0']) {
    assert.equal(admitted(version, pkg.engines.dsh), false, `engines 不该放行 ${version}`);
    const peer = pkg.peerDependencies['@deepseek-ai/dsh-session'];
    assert.equal(admitted(version, String(peer)), false, `peer 不该放行 ${version}`);
  }
  // 低段收紧不动：0.1.3 / 0.1.6 这类真没跑过的 tuple 不被末段放宽顺带吃掉。
  for (const version of ['0.1.3-alpha.2', '0.1.6-alpha.1']) {
    assert.equal(admitted(version, pkg.engines.dsh), false, `末段放宽不该顺带放行 ${version}`);
  }
});

test('peer 侧按段收口且**每段都带上界**（peer 是老内核唯一有执行力的声明）', () => {
  for (const [packageName, rawRange] of Object.entries(pkg.peerDependencies ?? {})) {
    if (!packageName.startsWith('@deepseek-ai/dsh-')) continue;
    // `Object.entries` 把 `peerDependencies` 的 value 推成 `unknown`（schema 里允许任意形状）。
    // peer 枚举只可能是字符串，这里显式收口。
    const range = String(rawRange);
    // 上一轮只收紧了 engines，但 0.1.7-rc.1~0.2.0-rc.2 根本不读 engines：peer 是它们唯一的门。
    // 而 `^0.1.2-rc.1` 展开成 `>=0.1.2-rc.1 <0.2.0-0`，整条 minor 都命中 —— 拿真内核评估器实测，
    // `0.1.3-alpha.2`/`0.1.6-alpha.1`/`0.1.7-alpha.1`/`0.1.5-rc.1` 在 peer 语义下全 pass。
    assert.ok(!range.includes('^'), `${packageName} 仍在用 caret：上界会漏整条 minor`);
    for (const clause of range.split('||')) {
      const trimmed = clause.trim();
      assert.match(trimmed, /^>=\S+ <\S+$/, `${packageName} 有条款缺排他上界：${trimmed}`);
    }
    // 同一版本段只留一条。**段的身份证是下界的 tuple，不是上界**：`0.3.0` 与 `0.4.0`
    // 两段的上界都是 `0.5.0-0`，拿上界判重会在 0.4 入表后误报。
    const tuples = range
      .split('||')
      .map((clause: string) => (clause.trim().split(' ')[0] ?? '').slice(2).split('-')[0]);
    assert.equal(
      new Set(tuples).size,
      tuples.length,
      `${packageName} 同一版本段写了多条条款（同段应合并成一条，见 src/kernel-matrix.ts 的 foldSegmentClauses）`,
    );
  }
  // 合并不许把任何已入表代次收窄掉；同段更晚的 rc 由区间一并覆盖，不要求字面出现下界。
  const peer = pkg.peerDependencies['@deepseek-ai/dsh-session'];
  for (const gen of KERNEL_GENERATIONS) {
    assert.ok(admitted(gen.id, peer), `peer 漏了已入表代次 ${gen.id}`);
    assert.ok(
      (versionAtLeast(gen.id, clauses(peer)[0].floor) ?? false),
      `${gen.id} 低于 peer 下界`,
    );
  }
});

test('peer 语义下别的版本段的预发布也必须被拒绝（收紧必须在两侧都成立）', () => {
  const peer = pkg.peerDependencies['@deepseek-ai/dsh-schedule'];
  // 0.2.2-alpha.2 已入表且 peer 收在同一条区间里，不能再列在这儿（否则等于要求「入表了还得被拒」）。
  for (const version of ['0.1.3-alpha.2', '0.1.6-alpha.1', '0.1.7-alpha.1', '0.1.5-rc.1', '0.2.3-alpha.1']) {
    assert.equal(admitted(version, peer), false, `peer 语义仍放行 ${version} —— 这些运行时只读 peer`);
  }
  for (const gen of KERNEL_GENERATIONS) {
    assert.equal(admitted(gen.id, peer), true, `peer 拒绝了自己的已验证代次 ${gen.id}`);
  }
});
