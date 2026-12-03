/**
 * 本地暂存的身份判据（架构评审 C-9）。
 *
 * ## 被锁的行为
 *
 * 旧判据把「投影里出现过同 prompt」当成「这条暂存已同步」，于是：
 *
 * ```
 * 用户建「喝水」+30m  → 网络断 → 暂存 clientSeq=1
 * 用户建「喝水」+2h   → 网络断 → 暂存 clientSeq=2
 * 网络恢复 → 只有 +30m 那条送达并被投影看见
 * → 两条暂存的 prompt 都是「喝水」→ 两条都被判「已同步」→ +2h 那条被静默删除
 * ```
 *
 * 删掉的那条还在等重投，用户的提醒就此**永久消失且不报错**。本文件先钉住这个形状。
 *
 * ## 为什么直接执行判据而不是读源码
 *
 * 判据原本内联在 `useSchedules.ts` 的 `useMemo` 里。正则能钉住「某行还在」，钉不住
 * 「两条同 prompt 不同时刻的暂存会剩几条」——而那正是本缺陷的全部内容。所以判据被抽成
 * 纯函数（`pendingMatchesSchedule` / `remainingPendingAfterSync`）并在这里**真的跑一遍**。
 *
 * ## 为什么经 esbuild 打包加载而不是 `import '../src/...'`
 *
 * `useSchedules.ts` 的 `import { useCallback, … } from 'react'` 是**裸模块说明符**，
 * 而 react 不是本仓依赖（它是宿主客户端的外部依赖）。node 直接 import 该 `.ts`
 * 会在解析 `react` 时 ERR_MODULE_NOT_FOUND。本仓既有做法（`pending-sync-idempotent.test.mjs`）
 * 是 esbuild 现场编译 + `react` 走 external + `new Function` 注入桩，这里照同一形态。
 * 判据本身不碰 react（只用 `useMemo`/`useEffect` 那一层才碰），桩只求模块能装起来。
 *
 * ## 宿主没有 id 回执通道（本判据为什么只能从载荷反推）
 *
 * 理想做法是拿 `user_schedule_create` 回执里的 schedule id 对账。宿主不提供：
 * `@deepseek-ai/dsh-commands` 的 `normalizeResult`（`lib/index.js:184-204`）对 success
 * **只保留 `{kind, text, sourceEventSeq}`**，handler 返回的 id 在这一层就被丢掉；
 * 更上游的 `@deepseek-ai/dsh-api-session-controller` 把整个 `CommandExecution` 压成
 * `{matched: result.value !== void 0}`（`lib/client.js` 的 `async command(line)`），
 * 客户端连 `commandId` 都拿不到。所以判据只能从**载荷**推：`at` 类能推出精确瞬时，
 * `after` 类只能给单边下界。失效面写在 `useSchedules.ts` 的模块注释里。
 * @module tests/client-pending-identity
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const canBuild = existsSync(join(repoRoot, 'node_modules/esbuild'));
const skip = canBuild ? false : 'node_modules/esbuild 不在（本测需要在内存里编译客户端 hook）';

/** 被测模块的导出面（只声明本文件用到的部分）。 */
interface PendingIdentityExports {
  PENDING_SYNC_TOLERANCE_MS: number;
  pendingMatchesSchedule(pending: PendingSchedule, schedule: ClientSchedule): boolean;
  remainingPendingAfterSync(
    pending: readonly PendingSchedule[],
    schedules: readonly ClientSchedule[],
  ): PendingSchedule[];
}

/** 本地暂存（与 `local-store.ts` 的 `PendingSchedule` 同形）。 */
interface PendingSchedule {
  readonly clientSeq: number;
  readonly createdAt: number;
  readonly payload: CreateCommandPayload;
}

/** 创建载荷（与 `client/types.ts` 同形）。 */
interface CreateCommandPayload {
  readonly prompt: string;
  readonly at?: { readonly date: string; readonly time: string; readonly time_zone: string };
  readonly after_seconds?: number;
}

/** 投影 wire 项（只声明判据会读的字段）。 */
interface ClientSchedule {
  readonly id: string;
  readonly kind: 'after' | 'at' | 'every';
  readonly prompt: string;
  readonly after_seconds?: number;
  readonly scheduled_at: string;
  readonly delivery_mode: 'session-local';
  readonly status?: 'active' | 'paused';
}

/**
 * 编译并加载 `useSchedules.ts`。
 *
 * `react` 走 external，由这里的桩满足——被测的是纯判据，`useSchedules` 组件本身不在
 * 本文件的断言范围（那条由 `pending-sync-idempotent.test.mjs` 的迷你运行时覆盖）。
 */
async function loadIdentityExports(): Promise<PendingIdentityExports> {
  const { build } = await import('esbuild');
  const result = await build({
    entryPoints: ['src/client/hooks/useSchedules.ts'],
    absWorkingDir: repoRoot,
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    write: false,
    logLevel: 'silent',
    loader: { '.ts': 'ts', '.tsx': 'tsx' },
    external: ['react'],
  });
  const code = (result.outputFiles as Array<{ text: string }>)[0]!.text;
  /** 最小 react 桩：只需让模块顶层求值通过（判据不调用任何 hook）。 */
  const reactStub = {
    useCallback: (fn: unknown) => fn,
    useEffect: () => undefined,
    useMemo: (factory: () => unknown) => factory(),
    useRef: (initial: unknown) => ({ current: initial }),
    useState: (initial: unknown) => [typeof initial === 'function' ? (initial as () => unknown)() : initial, () => undefined],
  };
  const module = { exports: {} as Record<string, unknown> };
  const require = (id: string): unknown => {
    if (id === 'react') return reactStub;
    throw new Error(`unexpected host require: ${id}`);
  };
  // eslint-disable-next-line no-new-func
  new Function('require', 'module', 'exports', code)(require, module, module.exports);
  return module.exports as unknown as PendingIdentityExports;
}

/** 造一条暂存。`createdAt` 默认给一个固定基准，便于算期望 `scheduled_at`。 */
const BASE_CREATED_AT = Date.parse('2026-12-03T12:00:00.000Z');

function pendingItem(
  clientSeq: number,
  payload: CreateCommandPayload,
  createdAt: number = BASE_CREATED_AT,
): PendingSchedule {
  return { clientSeq, createdAt, payload };
}

/** 造一条投影 wire 项（只填判据会读的字段）。 */
function wireItem(overrides: Partial<ClientSchedule> & Pick<ClientSchedule, 'prompt' | 'scheduled_at'>): ClientSchedule {
  return {
    id: `sched-${overrides.scheduled_at}`,
    kind: 'after',
    delivery_mode: 'session-local',
    status: 'active',
    ...overrides,
  };
}

/**
 * 两个固定的 after 期望时刻：`createdAt + afterSeconds`。
 *
 * 宿主算 `scheduledAt = 宿主 now + afterSeconds`，这里把「宿主 now」取成与暂存落盘时刻
 * 相同（最紧凑的合法情形）。
 */
const afterInstant = (seconds: number, from: number = BASE_CREATED_AT): string =>
  new Date(from + seconds * 1000).toISOString();

/* ── 1. 主形状：同 prompt、不同时刻，只被受理一条 ─────────────────────────────── */

test('C-9：同 prompt 的两条暂存，投影只出现 +30m 那条时，+2h 那条必须留下', { skip }, async () => {
  const { remainingPendingAfterSync } = await loadIdentityExports();
  const first = pendingItem(1, { prompt: '喝水', after_seconds: 1800 });
  const second = pendingItem(2, { prompt: '喝水', after_seconds: 7200 });
  const schedules: ClientSchedule[] = [
    wireItem({ prompt: '喝水', after_seconds: 1800, scheduled_at: afterInstant(1800) }),
  ];

  const remaining = remainingPendingAfterSync([first, second], schedules);

  assert.equal(remaining.length, 1, '只该清掉被投影证明的那一条，另一条仍在等重投');
  assert.equal(remaining[0]!.clientSeq, 2, '留下的是 +2h 那条（clientSeq=2）');
});

test('C-9：旧判据（prompt 集合）在同一输入上会清掉两条——反向自证', { skip }, async () => {
  // 没有这一条，上面的断言可能只是因为「判据永远不清」而碰巧成立。
  const { remainingPendingAfterSync } = await loadIdentityExports();
  const first = pendingItem(1, { prompt: '喝水', after_seconds: 1800 });
  const second = pendingItem(2, { prompt: '喝水', after_seconds: 7200 });
  const schedules: ClientSchedule[] = [
    wireItem({ prompt: '喝水', after_seconds: 1800, scheduled_at: afterInstant(1800) }),
  ];

  // 旧实现逐字：`new Set(schedules.map(s => s.prompt))` 然后 filter。
  const syncedPrompts = new Set(schedules.map((item) => item.prompt));
  const legacyRemaining = [first, second].filter((item) => !syncedPrompts.has(item.payload.prompt));
  assert.equal(legacyRemaining.length, 0, '旧判据确实会把两条一起清掉（本缺陷的根因）');

  // 新判据在同一份输入上给出 1。
  assert.equal(remainingPendingAfterSync([first, second], schedules).length, 1);
});

/* ── 2. 一对一配对：同 prompt 同延时也不能批量清 ─────────────────────────────── */

test('C-9：两条完全相同的暂存，投影只出现一条时只清一条（一对一配对）', { skip }, async () => {
  // 「同 prompt + 同 after_seconds」是已知失效面（没有 id 回执就直接无法分开），
  // 但至少不能把 N 条一起清掉。
  const { remainingPendingAfterSync } = await loadIdentityExports();
  const first = pendingItem(1, { prompt: '交周报', after_seconds: 600 });
  const second = pendingItem(2, { prompt: '交周报', after_seconds: 600 });
  const schedules: ClientSchedule[] = [
    wireItem({ prompt: '交周报', after_seconds: 600, scheduled_at: afterInstant(600) }),
  ];

  const remaining = remainingPendingAfterSync([first, second], schedules);
  assert.equal(remaining.length, 1, '一条投影项最多认领一条暂存');
  assert.equal(remaining[0]!.clientSeq, 2, '留下的应是尚未被认领的那条');
});

/* ── 3. 真的已同步时必须清掉（否则暂存永远不会被回收） ───────────────────────── */

test('C-9：唯一一条暂存被投影证明后必须清掉（防止判据退化成「永不清」）', { skip }, async () => {
  const { remainingPendingAfterSync } = await loadIdentityExports();
  const only = pendingItem(7, { prompt: '喝水', after_seconds: 1800 });
  const schedules: ClientSchedule[] = [
    wireItem({ prompt: '喝水', after_seconds: 1800, scheduled_at: afterInstant(1800) }),
  ];
  assert.deepEqual(remainingPendingAfterSync([only], schedules), [], '已同步的暂存必须被回收');
});

test('C-9：投影为空 / 未装配时，一条都不清', { skip }, async () => {
  const { remainingPendingAfterSync } = await loadIdentityExports();
  const items = [
    pendingItem(1, { prompt: '甲', after_seconds: 600 }),
    pendingItem(2, { prompt: '乙', after_seconds: 900 }),
  ];
  assert.equal(remainingPendingAfterSync(items, []).length, 2, '没有投影就没有「已同步」的证据');
});

/* ── 4. prompt 比较按宿主落库口径（trim） ───────────────────────────────────── */

test('C-9：prompt 按 trim 后比较（宿主 createXRecord 会 trim 再落库）', { skip }, async () => {
  const { pendingMatchesSchedule } = await loadIdentityExports();
  const item = pendingItem(1, { prompt: '  喝水  ', after_seconds: 1800 });
  const schedule = wireItem({ prompt: '喝水', after_seconds: 1800, scheduled_at: afterInstant(1800) });
  assert.equal(pendingMatchesSchedule(item, schedule), true, '两侧 trim 后同串应判匹配');
});

test('C-9：prompt 不同一律不匹配（哪怕时刻与延时都相同）', { skip }, async () => {
  const { pendingMatchesSchedule } = await loadIdentityExports();
  const item = pendingItem(1, { prompt: '喝水', after_seconds: 1800 });
  const schedule = wireItem({ prompt: '吃饭', after_seconds: 1800, scheduled_at: afterInstant(1800) });
  assert.equal(pendingMatchesSchedule(item, schedule), false);
});

/* ── 5. after 类的单边下界：投影早于「落盘 + 延时」就不算这条 ────────────────── */

test('C-9：投影 scheduled_at 早于下界时不算匹配（那是更早就存在的别的任务）', { skip }, async () => {
  const { pendingMatchesSchedule } = await loadIdentityExports();
  const item = pendingItem(1, { prompt: '喝水', after_seconds: 600 });
  // 比下界还早 1 分钟：不可能是「这条暂存在被受理时」建的。
  const tooEarly = wireItem({
    prompt: '喝水',
    after_seconds: 600,
    scheduled_at: new Date(BASE_CREATED_AT + 600_000 - 60_000).toISOString(),
  });
  assert.equal(pendingMatchesSchedule(item, tooEarly), false, '早于下界必须判未同步');
});

test('C-9：下界容差必须吸收客户端/宿主时钟偏差（默认 10s）', { skip }, async () => {
  const { pendingMatchesSchedule, PENDING_SYNC_TOLERANCE_MS } = await loadIdentityExports();
  const item = pendingItem(1, { prompt: '喝水', after_seconds: 600 });
  // 宿主时钟比客户端**慢** 8s：scheduled_at 落在下界之下 8s 的位置，仍应判匹配。
  const skew = 8_000;
  const skewed = wireItem({
    prompt: '喝水',
    after_seconds: 600,
    scheduled_at: new Date(BASE_CREATED_AT + 600_000 - skew).toISOString(),
  });
  assert.equal(pendingMatchesSchedule(item, skewed), true, `容差 ${PENDING_SYNC_TOLERANCE_MS}ms 应吸收 8s 偏差`);
  // 反向自证：偏差超过容差就必须判未同步——否则容差就是「无限宽容」的同义词。
  const beyond = PENDING_SYNC_TOLERANCE_MS + 1_000;
  const tooSkewed = wireItem({
    prompt: '喝水',
    after_seconds: 600,
    scheduled_at: new Date(BASE_CREATED_AT + 600_000 - beyond).toISOString(),
  });
  assert.equal(pendingMatchesSchedule(item, tooSkewed), false, '超出容差不算匹配');
});

test('C-9：after_seconds 不同的投影项不匹配（+2h 的暂存不会被 +30m 的项认领）', { skip }, async () => {
  const { pendingMatchesSchedule } = await loadIdentityExports();
  const item = pendingItem(1, { prompt: '喝水', after_seconds: 7200 });
  const schedule = wireItem({ prompt: '喝水', after_seconds: 1800, scheduled_at: afterInstant(1800) });
  assert.equal(pendingMatchesSchedule(item, schedule), false);
});

/* ── 6. at 类：精确瞬时相等（不依赖宿主时钟，最稳的一半） ─────────────────────── */

test('C-9：at 类按精确 UTC 瞬时对账（同 prompt 不同日期不误判）', { skip }, async () => {
  const { pendingMatchesSchedule, remainingPendingAfterSync } = await loadIdentityExports();
  // 宿主的 `scheduled_at` 是 `formatFourDigitYearInstant` = `new Date(epoch).toISOString()`，
  // 与这里 `epochFromLocal` → `toISOString()` 同一口径，所以可以逐字符串相等。
  const item = pendingItem(1, {
    prompt: '站会',
    at: { date: '2026-12-04', time: '09:00:00', time_zone: 'Asia/Shanghai' },
  });
  // 2026-12-04 09:00 +08:00 = 01:00Z
  const same = wireItem({ prompt: '站会', kind: 'at', scheduled_at: '2026-12-04T01:00:00.000Z' });
  assert.equal(pendingMatchesSchedule(item, same), true, '同一瞬时必须匹配');

  const otherDay = wireItem({ prompt: '站会', kind: 'at', scheduled_at: '2026-12-05T01:00:00.000Z' });
  assert.equal(pendingMatchesSchedule(item, otherDay), false, '同 prompt 不同瞬时不得匹配');

  // 这正是 at 类对 after 类的补偿：时刻由客户端给出，不经过宿主时钟。
  assert.deepEqual(remainingPendingAfterSync([item], [otherDay]), [item]);
  assert.deepEqual(remainingPendingAfterSync([item], [same]), []);
});

test('C-9：at 类的墙钟在夏令时被跳过时无法推算 → 一律判未同步（宁可保留）', { skip }, async () => {
  const { pendingMatchesSchedule, remainingPendingAfterSync } = await loadIdentityExports();
  // 2026-03-08 02:30 在 America/New_York 不存在（春令时跳过 02:00-03:00）。
  const item = pendingItem(1, {
    prompt: '夜班',
    at: { date: '2026-03-08', time: '02:30:00', time_zone: 'America/New_York' },
  });
  const anySchedule = wireItem({ prompt: '夜班', kind: 'at', scheduled_at: '2026-03-08T07:30:00.000Z' });
  assert.equal(pendingMatchesSchedule(item, anySchedule), false, '推不出期望时刻就无法证明已同步');
  assert.deepEqual(remainingPendingAfterSync([item], [anySchedule]), [item], '不确定时保留');
});
