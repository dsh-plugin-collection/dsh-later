/**
 * 上游跨代兼容矩阵护栏。
 *
 * 锁两件事：
 *  1. Session API 双轨探测（0.1.1 events/seedLength ↔ 0.1.2 ownEvents/inheritedEventCount）
 *     在 foldUserState / read* 上行为一致，且 seedLength 回退不再缺失。
 *  2. package.json peer 枚举与 src/upstream-compat.ts 的 KERNEL_GENERATIONS 同步
 *     ——新 rc 只改一处后跑 npm run sync:peers，这里挡住漏同步。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ScheduleInputError } from '@deepseek-ai/dsh-schedule';
import { createAfterRecord as createAfterScheduleRecord } from '../lib/schedule-compat.js';
import {
  KERNEL_GENERATIONS,
  KERNEL_SCOPED_PACKAGES,
  compareVersions,
  detectSessionApi,
  genPeerRange,
  peerMatrixEntries,
  peerRangeFor,
  readInheritedEventCount,
  readOwnEvents,
  versionAtLeast,
} from '../lib/upstream-compat.js';
import { foldUserState, toInputError } from '../lib/user-tools.js';
import { Config } from '../lib/index.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** 0.1.1 形状：.events 数组 + header.seedLength（无 ownEvents / inheritedEventCount）。 */
function legacySession(events: any, seedLength = 0) {
  return {
    header: { id: 'session-legacy', seedLength },
    events,
    append(type: any, data: any) {
      this.events.push({ type, data, seq: this.events.length, time: Date.now() });
    },
  };
}

/** 0.1.2 形状：ownEvents() + inheritedEventCount。 */
function modernSession(events: any, inheritedEventCount = 0) {
  const log = [...events];
  return {
    header: { id: 'session-modern' },
    inheritedEventCount,
    ownEvents() {
      return log;
    },
    append(type: any, data: any) {
      log.push({ type, data, seq: log.length, time: Date.now() });
    },
  };
}

/** 合法 schedule/change create 事件（严格解码：荷载仅 version/operation/schedule）。 */
function createChangeEvent(id: any) {
  const now = Date.now();
  // 走 compat 包装器：0.1.7 的 create*Record 需要 title，由包装器按 prompt 派生。
  const schedule = createAfterScheduleRecord(id, 'x', 3600, now);
  return {
    type: 'schedule/change',
    seq: 0,
    time: 0,
    data: { version: 1, operation: 'create', schedule },
  };
}

/**
 * 轻量 semver 比较（不引依赖：`semver` 不在 devDependencies 里）。
 *
 * 形状是 `major.minor.patch-<tag>[.N]`，tag 可能是 `alpha`、`rc`、`beta`。
 *
 * 旧实现只认 `rc.N`，把别的预发布标签一律当成 `pre = -1`、且**不区分标签**——
 * `0.2.2-alpha.3` 与 `0.2.2-alpha.2` 因此比不出先后（都为 -1），`0.2.2-alpha.3`
 * 对 `0.2.2-alpha.2` 被判成「不递增」，把一个真实存在、且导出面确实变化了的代次
 * 挡在代次表外（GitHub issue #12 就卡在这条断言上）。
 *
 * 现按 semver §11 的两段比较：先比数字段；同为预发布则**先比 tag 的字典序**
 * （`alpha` < `beta` < `rc`），tag 相同再比序号。数字段缺省视为 0
 * （`-alpha` 等价 `-alpha.0`）。
 */
const PRE_TAGS = { alpha: 0, beta: 1, rc: 2 };

function parseVer(v: any) {
  const [core, pre = ''] = v.split('-');
  const [major, minor, patch] = core.split('.').map(Number);
  const m = /^([a-z]+)(?:\.(\d+))?$/.exec(pre);
  if (m === null) return { major, minor, patch, tagRank: -1, pre: -1, hasPre: pre.length > 0 };
  return {
    major,
    minor,
    patch,
    // `m[1]` 在 noUncheckedIndexedAccess 下是 string | undefined；PRE_TAGS 只认三个标签。
    tagRank: PRE_TAGS[(m[1] ?? '') as keyof typeof PRE_TAGS] ?? -1,
    pre: m[2] === undefined ? 0 : Number(m[2]),
    hasPre: true,
  };
}

/** a > b 时返回 true。 */
function verGt(a: any, b: any) {
  const x = parseVer(a);
  const y = parseVer(b);
  for (const k of ['major', 'minor', 'patch'] as const) {
    if (x[k] !== y[k]) return x[k] > y[k];
  }
  // 正式版 > 预发布版
  if (x.hasPre !== y.hasPre) return !x.hasPre;
  if (!x.hasPre) return false;
  // 同为预发布：先比标签序（alpha < beta < rc），再比序号
  if (x.tagRank !== y.tagRank) return x.tagRank > y.tagRank;
  return x.pre > y.pre;
}

/** `^major.minor.patch(-pre)` 是否覆盖 `version`。 */
function caretCovers(range: any, version: any) {
  const m = /^\^(\d+\.\d+\.\d+(?:-rc\.\d+)?)$/.exec(range.trim());
  if (m === null) return false;
  const lo = parseVer(m[1]);
  const v = parseVer(version);
  // caret 语义：major>0 锁 major；major=0 锁 minor（`^0.1.2` = >=0.1.2 <0.2.0）。
  // 本项目全部是 0.x，故次版本必须**相等**，不能只比大小 —— 否则
  // `^0.1.2-rc.1` 会误判为覆盖 `0.1.5-rc.1`，护栏就形同虚设。
  if (lo.major > 0) {
    if (v.major !== lo.major) return false;
  } else {
    if (v.major !== lo.major || v.minor !== lo.minor) return false;
  }
  if (v.patch !== lo.patch) return v.patch > lo.patch;
  if (v.hasPre !== lo.hasPre) return !v.hasPre; // 同版本正式版 > 预发布版
  return v.pre >= lo.pre;
}

/**
 * 独立重算某代的排他上界。**故意不复用实现里的同名逻辑** —— 测试拿实现算期望值，
 * 实现写错时测试会跟着一起错（这类"自我确认的守卫"本仓已经吃过一次教训）。
 *
 * 例外是**末段的显式声明**（issue #257）：上界 override 是台账里的**数据**
 * （`ceiling` 字段）而不是推导逻辑，测试读同一份数据、重算其余部分——
 * 数据同源不算自证，折叠逻辑（`segFoldedPeerRanges`）才是被守卫的对象。
 */
/**
 * tuple → 台账显式声明的排他上界。现状是 `0.3.0` 段（`rc.1` 至 `rc.5`）与 `0.4.0` 段
 * 都声明 `0.5.0-0`：前者的推导值是 `0.4.0-0`（#257 要拆的那道门），后者的推导值是
 * `0.4.1-0`（比前者更窄，不声明就会凭空多出一条被包含的条款）。
 */
const DECLARED_CEILINGS: ReadonlyMap<string, string> = (() => {
  const out = new Map<string, string>();
  for (const gen of KERNEL_GENERATIONS) {
    const base = gen.id.split('-')[0];
    if ('ceiling' in gen && typeof gen.ceiling === 'string') out.set(base, gen.ceiling);
  }
  return out;
})();

function expectedCeiling(id: any) {
  const base = id.split('-')[0];
  const declared = DECLARED_CEILINGS.get(base);
  if (declared !== undefined) return declared;
  const [major, minor, patch] = base.split('.').map((part: any) => Number(part));
  return `${major}.${minor}.${patch + 1}-0`;
}

/** `>=<floor> <ceiling>` 单条款判定，含预发布（semver §11，用本仓比较器）。 */
function clauseSatisfied(clause: any, version: any) {
  const m = /^>=(\S+) <(\S+)$/.exec(clause.trim());
  if (m === null) return false;
  return (versionAtLeast(version, m[1]) ?? false) && (compareVersions(version, m[2]) ?? 1) < 0;
}

/**
 * 独立重算 peer 串：同段内只保留该段**最早**的下界，段间空洞原样保留。
 *
 * 期望值由测试自己算（不调 `peerRangeFor`），实现把两段合并或漏掉空洞时这里会红。
 * 语义等价性本身在 `tests/peer-range-fold.test.mjs` 里按版本逐点核对。
 *
 * **按 tuple 分组，不是按上界分组**：`0.3.0` 与 `0.4.0` 两段的上界都是 `0.5.0-0`，
 * 按上界分组会把它们并成一条，而实现不会——semver 默认不放行「tuple 与任何比较子都
 * 不同」的预发布，合掉 `>=0.4.0-alpha.1` 就丢了 `0.4.0-rc.1` 的可安装面。
 */
function segFoldedPeerRanges(ids: any) {
  const segments = new Map();
  for (const id of ids) {
    const base = id.split('-')[0];
    const floor = segments.get(base);
    if (floor === undefined || verGt(floor, id)) segments.set(base, id);
  }
  return [...segments.entries()]
    .sort((a, b) => (verGt(a[0], b[0]) ? 1 : -1))
    .map(([base, floor]) => `>=${floor} <${expectedCeiling(floor)}`)
    .join(' || ');
}

test('KERNEL_GENERATIONS 结构不变量（只登记能过类型面的代次，范围自洽）', () => {
  assert.ok(KERNEL_GENERATIONS.length >= 2, '至少覆盖两代');
  // issue #95（2026-10-26）先用跨代 tsc 量了一遍：0.1.1 / 0.1.2 / 0.1.5 三代都红，于是先把下界
  // 收到 0.1.7-rc.1（PR #98）；随后按同一份测量把能兼容的补回来（PR #101）：
  //   · 0.1.5：图标改名 / Tooltip 无 portal / 无 fileMediaUrl —— 兼容层兜住；
  //   · 0.1.2：再加 FileTypeIcon/fileSizeText/attachments/FileBlock/ContentBlock 无 file 变体 —— 降级兜住；
  //   · 0.1.1：`dsh-util-workspace-path@0.1.1-rc.2` 在 registry 未发布 ⇒ 装不出 ⇒ **无法自证**，仍不入表。
  // 入表标准因此写死为「装配功能 + 跨代 tsc 两面都过」，而不是「跑现成 lib 产物能挂上」。
  assert.equal(KERNEL_GENERATIONS[0]?.id, '0.1.2-rc.1', '下界是 0.1.2-rc.1（0.1.1 无法自证，未入表）');

  for (const gen of KERNEL_GENERATIONS) {
    // 0.1.1 出表后表里不应再有 legacy-events 的一代；read* 的兜底分支保留为防御。
    assert.equal(gen.sessionApi, 'own-events', `${gen.id} 应为 own-events（0.1.2 起形状未变，0.1.1 已出表）`);
    /**
     * 单代条款必须**自满足**：范围的下界高于自身 id 就等于声明了一个自己都不满足的区间。
     * 下界也必须**恰为该代次本身**（不借更早下界），否则"这一代验证过"这条记录就没了。
     *
     * 注意这条只校验单代形状（`genPeerRange`）；package.json 里的 peer 串是**按段合并**
     * 之后的形状，同段更晚的 rc 由区间一并覆盖，不要求字面出现 `>=<每个 rc>`。
     * 合并的等价性由 `tests/peer-range-fold.test.mjs` 逐点核对。
     */
    const clause = genPeerRange(gen.id);
    assert.ok(
      clauseSatisfied(clause, gen.id),
      `${gen.id} 不满足自己的 peer 条款 ${clause}`,
    );
    assert.ok(clause.startsWith(`>=${gen.id} `), `${gen.id} 的条款下界必须恰为该代：${clause}`);
    /**
     * 且**必须带上界**。这条是 2026-10-28 补的：此前写成 `^<id>`，而 caret 在 0.x 上锁的是
     * minor（`^0.1.2-rc.1` = `>=0.1.2-rc.1 <0.2.0-0`），于是六枚逐代 caret 的并集照样放行
     * `0.1.3-alpha.2`/`0.1.6-alpha.1`/`0.1.7-alpha.1`/`0.1.5-rc.1`（真内核评估器实测全 pass）。
     * 这些运行时只读 peer、不读 engines —— 少了这条断言，"收紧支持面"会只在没人走的那侧生效。
     *
     * 接 issue #118（2026-10-30）：上面「六枚」是写下这句当时的数量，保留原文当证据台账；
     * 现状是**8 枚逐代 caret 对应的代次已全部改成逐段收口**，代次表此时 9 条
     * （`0.2.2-alpha.2` 入表后），这一整块断言已由代次表驱动、不再手抄任何数量。
     */
    assert.ok(
      clause.endsWith(` <${expectedCeiling(gen.id)}`),
      `${gen.id} 的条款缺该段排他上界（应为 <${expectedCeiling(gen.id)}）：${clause}`,
    );
    assert.ok(!clause.includes('^'), `${gen.id} 的条款不应再用 caret（上界会漏整条 minor）`);
    // 合并后的 peer 串必须覆盖每一代（合并不许把某一代收窄掉）。
    assert.ok(
      peerRangeFor('@deepseek-ai/dsh-session')
        .split('||')
        .some((part) => clauseSatisfied(part, gen.id)),
      `${gen.id} 不在合并后的 peer 串里`,
    );
  }

  // 有序（递增）
  const ids = KERNEL_GENERATIONS.map((g) => g.id);
  for (let i = 1; i < ids.length; i += 1) {
    assert.ok(verGt(ids[i], ids[i - 1]), `代次表应递增：${ids[i - 1]} → ${ids[i]}`);
  }

  // 下界一致性：engines.dsh 必须与表的下界同一句，别让两处各说一套（issue #95 的验收项之一）
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const lower = '>=0.1.2-rc.1';
  assert.ok(String(pkg.engines?.dsh ?? '').includes(lower), `engines.dsh 应以 ${lower} 起：${pkg.engines?.dsh}`);
  assert.ok(!String(pkg.engines?.dsh ?? '').includes('0.1.1'), 'engines.dsh 不得再声称 0.1.1 起（该代无法自证）');
});

/**
 * 每段的排他上界：有声明的必须**严格宽于**推导值，没声明的必须**等于**推导值，
 * 且声明都要真的落到单代条款上（`genPeerRange` 与 engines 同走 `segmentCeiling`）。
 *
 * 为什么不再写「只挂在末代 tuple 上」：0.4.0-alpha.1 入表后末代变成了 `0.4.0` 段，
 * 而带声明的是 `0.3.0` 段——两段的值恰好都是 `0.5.0-0`（前者是推导、后者是声明）。
 * 按位置断言会随「又登记一代」而失效，按段断言才不会。
 */
test('每段的排他上界：声明严格宽于推导值，声明过的段是点名的（issue #257 / #17）', () => {
  for (const gen of KERNEL_GENERATIONS) {
    const base = gen.id.split('-')[0] as string;
    const declared = 'ceiling' in gen ? gen.ceiling : undefined;
    const [maj, min, pat] = base.split('.').map(Number);
    const derived = `${maj}.${min}.${(pat ?? 0) + 1}-0`;
    const clause = genPeerRange(gen.id);
    if (declared === undefined) {
      assert.ok(
        clause.endsWith(` <${derived}`),
        `${gen.id} 没有声明，上界就该是推导值 <${derived}>：${clause}`,
      );
      continue;
    }
    // 收紧方向（<0.3.1-0）就是 #257 要拆的那道门，声明必须比它宽。
    assert.ok(
      (compareVersions(declared, derived) ?? 0) > 0,
      `${gen.id} 的声明上界 ${declared} 并不宽于 <${derived}>`,
    );
    assert.ok(
      clause.endsWith(` <${declared}`),
      `${gen.id} 的 peer 条款没带上声明的上界：${clause}`,
    );
  }
  // 声明过哪些段是**点名**的：`0.3.0` 段显式放宽到 `0.5.0-0`（#257 收 0.3.x 补丁线、
  // #17 放行 0.4 线），`0.4.0` / `0.4.1` 段对齐到同一上界（推导值分别只有 `0.4.1-0` /
  // `0.4.2-0`，不声明会比前段更窄）。多一段少一段都得有人回来改这条断言——免得
  // 「上界悄悄变宽」，也免得「末代换了却没人动声明」。其余段仍逐 tuple 收紧，
  // 声明不得外溢成全表一个松上界。
  assert.deepEqual([...DECLARED_CEILINGS.keys()].sort(), ['0.3.0', '0.4.0', '0.4.1']);
  assert.equal(DECLARED_CEILINGS.get('0.3.0'), '0.5.0-0');
  assert.equal(DECLARED_CEILINGS.get('0.4.1'), '0.5.0-0');
});

test('verGt / caretCovers 自身行为正确（防护栏本身失效）', () => {
  assert.equal(verGt('0.1.5-rc.1', '0.1.2-rc.1'), true);
  assert.equal(verGt('0.1.2-rc.1', '0.1.5-rc.1'), false);
  assert.equal(verGt('0.1.5-rc.2', '0.1.5-rc.1'), true);
  assert.equal(verGt('0.1.5-rc.1', '0.1.5-rc.1'), false);

  assert.equal(caretCovers('^0.1.5-rc.1', '0.1.5-rc.1'), true);
  assert.equal(caretCovers('^0.1.5-rc.1', '0.1.5-rc.3'), true);
  // caret 在 0.x 上锁**次**版本、放开补丁号：^0.1.2 覆盖 0.1.5（同 minor）
  assert.equal(caretCovers('^0.1.2-rc.1', '0.1.5-rc.1'), true);
  // 但跨次版本不覆盖 —— 这才是要挡的错配
  assert.equal(caretCovers('^0.1.5-rc.1', '0.2.0-rc.1'), false);
  // 反向：范围下界高于目标版本时不覆盖
  assert.equal(caretCovers('^0.1.5-rc.1', '0.1.2-rc.1'), false);
  assert.equal(caretCovers('^0.1.5-rc.3', '0.1.5-rc.1'), false);
});

test('peerRangeFor：commands 额外并上 0.0.1 线，其余仅内核代次（逐段一条 + 各带上界）', () => {
  const kernelRanges = segFoldedPeerRanges(KERNEL_GENERATIONS.map((g) => g.id));
  assert.equal(
    peerRangeFor('@deepseek-ai/dsh-commands'),
    `>=0.0.1-rc.1 <0.0.2-0 || ${kernelRanges}`,
  );
  assert.equal(peerRangeFor('@deepseek-ai/dsh-session'), kernelRanges);
  // 整串里不该再有 caret：那会把上界漏到整条 minor（本轮修复的正是这个）。
  for (const { packageName, range } of peerMatrixEntries()) {
    assert.ok(!range.includes('^'), `${packageName} 的 peer 串里仍有 caret`);
    // 同 tuple 的多代合成一条，所以条款数 = 该包覆盖的版本段数。
    // 段的身份证是**下界的 tuple**：`0.3.0` 与 `0.4.0` 两段的上界同为 `0.5.0-0`，
    // 拿上界当身份证会把两段误判成一段。
    const segments = new Set(
      peerRangeFor(packageName)
        .split('||')
        .map((clause) => (clause.trim().split(' ')[0] ?? '').slice(2).split('-')[0]),
    );
    assert.equal(
      range.split('||').length,
      segments.size,
      `${packageName} 的逐段条款数不对（同段应合成一条，段间空洞保留）`,
    );
  }
  // 反例保护：非 commands 的包不得混入 0.0.1
  for (const { packageName, range } of peerMatrixEntries()) {
    if (packageName === '@deepseek-ai/dsh-commands') continue;
    assert.doesNotMatch(range, /0\.0\.1/, `${packageName} 不应带 0.0.1 范围`);
  }
});

/**
 * peer 与 dev 的**意图不同**，守卫也据此分开：
 *
 *  - `peerDependencies` = 声明「支持哪些代次」→ 必须等于 KERNEL_GENERATIONS 拼出的
 *    完整范围，由 `npm run sync:peers`（`scripts/sync-peer-matrix.mjs`）单一事实来源生成。
 *  - `devDependencies` = 本地编译/测试**实际跑在哪一代** → 必须是**某一个具体代次**，
 *    且该代次在已验证列表里。
 *
 * 为什么 dev 不再跟随完整范围：范围串会让 npm 解析到**满足条件的最老可用版本**
 * （实测解析到 0.1.2-rc.1），于是测试环境与真实运行环境（0.1.5-rc.3）长期脱节 ——
 * 之前 peer 缺口漏掉正是这个原因。dev 固定在**已验证的最新代次**，才能让 tsc 与
 * 测试在接近运行时的 API 面上执行，提前暴露漂移。
 */
test('peerDependencies 与 KERNEL_GENERATIONS 完整范围一致', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  for (const { packageName, range } of peerMatrixEntries()) {
    assert.equal(
      pkg.peerDependencies?.[packageName],
      range,
      `peerDependencies.${packageName} 与 KERNEL_GENERATIONS 不同步——改 upstream-compat 后跑 npm run sync:peers`,
    );
  }
  for (const name of KERNEL_SCOPED_PACKAGES) {
    assert.ok(name.startsWith('@deepseek-ai/'), name);
  }
});

test('devDependencies 固定到某个已验证代次（不与 peer 范围混同）', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const generationIds = KERNEL_GENERATIONS.map((g) => g.id);
  const latest = generationIds[generationIds.length - 1];
  const pinned = [];

  for (const name of KERNEL_SCOPED_PACKAGES) {
    const dev = pkg.devDependencies?.[name];
    assert.ok(dev !== undefined, `devDependencies.${name} 缺失`);
    // 必须是精确版本（可带 ^ 前缀），不能是范围串
    assert.doesNotMatch(dev, /\|\|/, `devDependencies.${name} 不应是范围串（当前 ${dev}）`);
    const version = dev.replace(/^[\^~]/, '');
    assert.ok(
      generationIds.includes(version),
      `devDependencies.${name} = ${dev} 不在已验证代次 [${generationIds.join(', ')}] 内`,
    );
    pinned.push(version);
  }

  // 全部 kernel-scoped 包应固定在同一代次（混代次会让类型面自相矛盾）
  assert.equal(
    new Set(pinned).size,
    1,
    `devDependencies 代次不一致：${JSON.stringify(pinned)}`,
  );
  /**
   * dev 固定代次**允许落后于**表里最新一代，但落后必须是显式的。
   *
   * 这里原先断言「必须是最新已验证代次」，与下方那条把 dev 代次硬记成常量的断言相冲：
   * 一旦代次表新增一代（本轮就加了 `0.2.1-rc.3/rc.4`），两条就会同时失败 —— 一条要 dev 跟上，
   * 一条把 dev 钉在旧值上。这不是「哪条写错了」，而是它们在假装同一件事：
   * 「表里有几代验过」和「本地开发装的是哪一代」是两回事，混成一条就会互相打脸。
   *
   * 真正的覆盖面在别处：比 dev 更新的代次由 `verify-across-kernels --steps type` 逐代换线跑
   * tsc（本轮 rc.3/rc.4 即如此，两代都绿），不依赖本地装的是哪一代。所以这里的正确要求是
   * **dev 必须属于表内某一代**（上面已断言）+ **落后必须被显式记下**（下面那条常量断言）。
   */
  if (pinned[0] !== latest) {
    console.log(
      `ℹ️ dev 固定代次 ${pinned[0]} 落后于最新已验证代次 ${latest}：` +
        '更新的代次由 `verify-across-kernels --steps type` 覆盖；落后的事实由下方常量断言显式记录。',
    );
  }
});

test('dev 与运行时代次的对齐说明（防止再次悄悄脱节）', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const dev = pkg.devDependencies['@deepseek-ai/dsh-agent'].replace(/^[\^~]/, '');
  // 这条断言记录「本地开发用的代次」；升级依赖时同步更新此常量，
  // 使代次变更在 diff 中显式可见，而不是被 install 悄悄改掉。
  assert.equal(dev, '0.4.1-alpha.1', 'devDependency 代次变更需同时更新本断言');
});

/**
 * `dsh-schedule@0.2.1-rc.2` 把 `ScheduleInputError.code` 扩了一个
 * `subagent_session`（目标 Session 属于委派子代理 → 投递永远到不了）。
 *
 * 本插件不经过 `ScheduleService` 的写路径，因此自身不会产生该码；但
 * `toInputError` 是上游闭包的**直通翻译器**，上游一多码、本地联合没跟上，
 * 升级依赖时就会变成编译错误。这条测试把「翻译器不吞码」钉在运行期
 * （类型面由 tsc 保证，运行期别把码改写成 internal_error 才算真兼容）。
 */
test('toInputError：上游 0.2.1 新增的 subagent_session 码原样透出', () => {
  const upstream = new ScheduleInputError(
    'subagent_session',
    'This Session belongs to subagent routing, which never receives reminder delivery.',
  );
  const result = toInputError(upstream);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'subagent_session');
  // 非 ScheduleInputError 仍收敛到稳定的内部错误，不泄露异常细节
  assert.equal(toInputError(new Error('boom')).code, 'internal_error');
});

test('readOwnEvents：legacy 读 .events，modern 优先 ownEvents()', () => {
  const events = [createChangeEvent('schedule-1')];
  const a = legacySession(events);
  // modernSession 内部拷贝 log，引用身份不同——断言 deepEqual + 长度
  const b = modernSession(events);
  assert.equal(readOwnEvents(a), events);
  assert.deepEqual(readOwnEvents(b), events);
  assert.equal(readOwnEvents(b).length, 1);
  assert.equal(detectSessionApi(a), 'legacy-events');
  assert.equal(detectSessionApi(b), 'own-events');
});

test('readInheritedEventCount：modern 字段优先，legacy 回退 header.seedLength', () => {
  const events = [createChangeEvent('schedule-1'), createChangeEvent('schedule-2')];
  assert.equal(
    readInheritedEventCount({
      header: { seedLength: 99 },
      inheritedEventCount: 1,
    }),
    1,
  );
  // legacy：只有 seedLength（此前实现漏回退 → 恒 0）
  assert.equal(readInheritedEventCount(legacySession(events, 2)), 2);
  assert.equal(readInheritedEventCount({}), 0);
  assert.equal(readInheritedEventCount(legacySession(events, 0)), 0);
  assert.equal(readInheritedEventCount(modernSession(events, 0)), 0);
});

test('readInheritedEventCount：拒绝非 safe integer / 负数，回落下一档', () => {
  assert.equal(readInheritedEventCount({ inheritedEventCount: -1 }), 0);
  assert.equal(readInheritedEventCount({ inheritedEventCount: 1.5 }), 0);
  assert.equal(
    readInheritedEventCount({ inheritedEventCount: -1, header: { seedLength: 3 } }),
    3,
  );
});

test('foldUserState：两代形状对同一 live 日志 fold 结果一致', () => {
  const seedPayload = createChangeEvent('schedule-seed');
  const livePayload = createChangeEvent('schedule-live');

  const modern = modernSession([livePayload], 0);
  const modernState = foldUserState(modern);

  const legacy = legacySession([seedPayload, livePayload], 1);
  const legacyState = foldUserState(legacy);

  const ids = (state: any) => state.folded.active.map((r: any) => r.id).sort();
  assert.deepEqual(ids(modernState), ['schedule-live']);
  assert.deepEqual(ids(legacyState), ['schedule-live'], 'seedLength 切片必须排除继承前缀');
});

test('foldUserState：legacy 仅含 seed 时 active 为空（回归：seedLength 曾恒 0）', () => {
  const seedPayload = createChangeEvent('schedule-inherited');
  const session = legacySession([seedPayload], 1);
  const state = foldUserState(session);
  assert.deepEqual(state.folded.active, [], '继承前缀必须被排除');
});

/**
 * 0.2.0 settings 轨道的静态护栏。
 *
 * 背景：0.2.0 的 `ctx.settings` 是 `SettingsForms`（无 `register()`），设置页
 * 表单由 `describe()` 从 `entry.fiber.runtime.Config` 生成。有三处**静默失效**
 * 的坑，本测试逐一锁住：
 *
 * 1. `Config` 未标 `volatile` → `volatileForm()` 返回 undefined → 宿主认为
 *    「无 live 字段」→ 设置页不生成（且不报错，见 dsh-settings
 *    `if (form === void 0) throw new Error(...has no volatile fields)` 仅在
 *    写入路径抛，读取路径静默跳过）。
 * 2. 表单字段只放在别处（如旧的 SchedulerSettingsSchema）而不在 `Config` 上 →
 *    0.2.0 读不到。
 * 3. 客户端用 settings namespace（'dsh-later'）而非**条目 id**（'later'）寻址 →
 *    `whileServed` 永不命中 → 卡片不挂载。
 */
test('0.2.0：Config 标了 volatile 且字段齐全（否则设置页不生成）', () => {
  const json = Config.toJSON();
  const refs = json.refs;
  const root = (refs as Record<string, any>)[String(json.uid)] ??
    (Object.values(refs) as any[]).find((r) => r.type === 'object' && r.dict);
  assert.ok(root, 'Config.toJSON() 应能取到根对象节点');
  assert.equal(root.type, 'object');
  assert.equal(
    root.meta?.volatile,
    true,
    "Config 必须 .volatile()：否则 dsh-settings 的 volatileForm() 返回 undefined，0.2.0 设置页静默不生成",
  );

  // 与 docs / 设置卡一致的可编辑字段集合
  const expected = [
    'maxSchedules',
    'allowLongPrompts',
    'maxPromptChars',
    'showButton',
    // 按钮挂左侧还是右侧（两档）。默认 right = 历史行为；漏进这张表的话，
    // 0.2.0 上「设置页不生成该字段」——用户以为插件没这个选项。
    'buttonPlacement',
    'showInGroupBadge',
    'steerDelivery',
    'confirmDelivery',
    'onUnconfirmed',
    'clockIconStyle',
    // 定时消息气泡标记（issue #112）：四档 + off。
    'bubbleMarker',
    // 进度条风格：官方同步（默认）/ 原效果。默认 official 也要求这里声明。
    'progressBarStyle',
    // 侧栏 presence 开关（issue #193）：现状 / 全关两档。
    // 这一条是这张手抄表的**存在理由**之一：新字段只在设置卡里加、忘了加进 Config，
    // 在 0.2.0 上就是「设置页不生成该字段」——静默、无错、用户以为插件没有这个选项。
    'presence',
    // 智能时段的五个 HH:mm 边界（issue #19）：它们**曾经只在这份清单里缺席**，
    // 卡片却一直写着这五个 key —— 于是改动永远落不进设置层。反向门禁（渲染出来的
    // 可写字段 ⊆ Config）见 tests/settings-schema-coverage.test.mjs，那条不靠这张手抄表。
    'workStart',
    'workEnd',
    'lunchStart',
    'lunchEnd',
    'eveningEnd',
    'advancedSyntax',
  ];
  assert.deepEqual(
    Object.keys(root.dict ?? {}).sort(),
    [...expected].sort(),
    '可编辑字段必须全部声明在 Config 上（0.2.0 只读 Config 生成表单）',
  );
});

test('0.2.0：客户端寻址键为条目 id（later），非 settings namespace', () => {
  const src = readFileSync(join(root, 'src', 'client', 'index.tsx'), 'utf8');
  assert.match(src, /const ENTRY_ID = 'later'/);
  // configForms.get / whileServed 必须用 ENTRY_ID
  assert.match(src, /forms\.get\(ENTRY_ID\)/, 'configForms.get 必须用条目 id');
  assert.match(src, /whileServed\(\[ENTRY_ID\]/, 'whileServed 必须用条目 id');
  assert.doesNotMatch(
    src,
    /forms\.get\(SETTINGS_NS\)|whileServed\(\[SETTINGS_NS\]/,
    '不得用 settings namespace 寻址 configForms（0.2.0 会静默拿到空表单）',
  );
});

test('0.2.0：条目 id 与 cordis.patch.yml 的 id 一致', () => {
  const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8');
  const idMatch = /-\s*insert:\s*\n\s*-\s*id:\s*(\S+)/.exec(patch);
  assert.ok(idMatch, 'cordis.patch.yml 应有 insert[].id');
  const entryId = idMatch[1];

  const hostSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
  const clientSrc = readFileSync(join(root, 'src', 'client', 'index.tsx'), 'utf8');
  assert.match(hostSrc, new RegExp(`const ENTRY_ID = '${entryId}'`), 'host 的 ENTRY_ID 应与 patch 一致');
  assert.match(clientSrc, new RegExp(`const ENTRY_ID = '${entryId}'`), 'client 的 ENTRY_ID 应与 patch 一致');
});

test('0.2.0：host 侧探测 register 缺失后走 describe() 轨道', () => {
  const src = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
  // 必须存在 describe() 轨道，且用 ENTRY_ID 匹配 ns
  assert.match(src, /typeof forms\.describe === 'function'/, '应探测 SettingsForms.describe');
  assert.match(src, /candidate\.ns === ENTRY_ID/, 'describe() 结果应按条目 id 匹配');
  // 订阅文档更新以维持 live 语义
  assert.match(src, /settings\/document-updated/, '应订阅 settings/document-updated 保持 live');
});

/**
 * Config 里每个可编辑字段都必须真的出现在设置卡里。
 *
 * 为什么需要：0.2.0 的表单由 `Config` 生成，但**渲染哪些行由 SECTIONS 决定**。
 * 只加 Config 字段、忘了加 section 条目时，宿主不会报错——字段就在 schema 里，
 * 却在设置页上无处可点，等于该功能没有开关（本次加 advancedSyntax 时两边都要动，
 * 正是最容易只改一半的组合）。反向（卡片能写、`Config` 没声明）**原先无人校验**，
 * 智能时段的五个 HH:mm 字段就是这么在设置卡上孤立存在的（issue #19）；现在反向由
 * `tests/settings-schema-coverage.test.mjs` 用真实渲染 + 真实 schema 钉住，两条合起来
 * 才是双向闭合。
 */
test('Config 的每个可编辑字段都在设置卡 SECTIONS 中有对应行', () => {
  const json = Config.toJSON();
  const refs = json.refs;
  const root2 =
    (refs as Record<string, any>)[String(json.uid)] ??
    (Object.values(refs) as any[]).find((r) => r.type === 'object' && r.dict);
  const configKeys = Object.keys(root2.dict ?? {});
  assert.ok(configKeys.length >= 9, `Config 字段解析异常：${configKeys.join(',')}`);

  const card = readFileSync(join(root, 'src', 'client', 'components', 'SchedulerSettingsCard.tsx'), 'utf8');
  const renderedKeys = new Set(
    [...card.matchAll(/key:\s*'([A-Za-z]+)'/g)].map((m) => m[1]),
  );
  /**
   * 曾经的缺口（`allowLongPrompts` / `maxPromptChars` 只有 host 侧管线、设置卡
   * 从未渲染，README「在设置里开启长文本」因此是不可达的指引）**已补齐**：
   * 两行现在都在 display section，并带 §6.3 的联动禁用（关闭时禁用+灰显，
   * 切换开关不自动改数值）。豁免名单随之清空。
   *
   * 下面那个循环**保留**：名单空时它恒不进入，但机制还在——日后若某个字段
   * 需要临时豁免，加一项即可；而「Config 声明了却没渲染」始终会被 `missing`
   * 拦住，这条才是本测试的主要价值。
   */
  const KNOWN_UNRENDERED: string[] = [];
  const missing = configKeys.filter((key) => !renderedKeys.has(key) && !KNOWN_UNRENDERED.includes(key));
  assert.deepEqual(missing, [], `这些 Config 字段没有设置卡入口：${missing.join(', ')}`);
  for (const key of KNOWN_UNRENDERED) {
    assert.ok(!renderedKeys.has(key), `${key} 已在设置卡出现——请把它从 KNOWN_UNRENDERED 豁免里删掉`);
    assert.ok(configKeys.includes(key), `Config 不再声明 ${key}，请同步清理豁免列表`);
  }

  // 双语字典也必须覆盖每个渲染字段的 label/hint key，否则界面上直接显示 key 名。
  //
  // 读数位置随结构迁移改过一次，判据没变（每个 key 至少出现两次 = zh + en 各一次）：
  //  - 原先文案有两个来源：入口 `index.tsx` 里内联的 zh/en 两段（历史写法），与
  //    `client/strings.ts` 里的 `schedDicts`；
  //  - 现在两个来源都搬进了独立字典文件：设置卡词条在 `client/locales/settings.ts`，
  //    dock 词条在 `client/locales/ui.ts`，而 `index.tsx` 只剩 `mergedFor()` 调用、
  //    `strings.ts` 只剩 CLIENT_ERR 令牌——在这两处 grep 只会拿到 0 条，是"找不到"不是
  //    "文案没了"。所以两处都要认新的落点。
  const client = readFileSync(join(root, 'src', 'client', 'index.tsx'), 'utf8');
  const dict = readFileSync(join(root, 'src', 'client', 'locales', 'settings.ts'), 'utf8')
    + readFileSync(join(root, 'src', 'client', 'locales', 'ui.ts'), 'utf8');
  const labelKeys = [...card.matchAll(/(?:labelKey|hintKey|titleKey|ariaKey):\s*'([A-Za-z]+)'/g)].map((m) => m[1]);
  const absent = [...new Set(labelKeys)].filter((key) => {
    const re = new RegExp(`\\b${key}:`, 'g');
    const hits = (client.match(re) ?? []).length + (dict.match(re) ?? []).length;
    return hits < 2; // zh 与 en 各一次（可以分布在两个文件里）
  });
  assert.deepEqual(absent, [], `这些文案 key 缺少 zh/en 之一：${absent.join(', ')}`);
});
