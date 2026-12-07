/**
 * 进度条几何：活动 ↔ 暂停 ↔ 恢复 的条长必须连续、自洽。
 *
 * 锁死的历史缺陷：
 *  1. 冻结比由 `remaining_seconds`（整数秒、ceil）反推 → 非整秒暂停变长；
 *  2. 冻结帧直接用宿主 `paused_at`（比点击晚）→ 暂停瞬间跳增；
 *  3. 冻结帧用 `scheduled_at` 反推 → 暂停后该字段换成 originalScheduledAt，
 *     窗口基准跳变，条长剧烈塌缩（实测 25.7% → 3.3%）；
 *  4. 冻结上界随时间前进 → 条越缩越短（实测 29% → 2.9%）；
 *  5. **ceil 零头累积（#233）**：每次暂停都比前一帧短 0.375–0.922px，
 *     快速连点「暂停/恢复」时进度条反复闪缩（真机实测暂停值恒定 67.625）。
 *
 * 现模型：冻结比 = (窗口 - 剩余) / 窗口，纯算术；剩余优先取精确毫秒
 * （`scheduled_at - paused_at`，两者都在 wire 上），`remaining_seconds`
 * 只作字段缺失时的兜底——见 `frozenBarSegments` 的文档。
 *
 * ⚠️ 因此测试夹具必须让 `scheduled_at` 与 `paused_at` **彼此自洽**（相差 = 真实剩余）。
 * 缺陷 3 那条「scheduled_at 与冻结比无关」的旧约定已被 #233 反转为
 * 「scheduled_at 参与精确剩余计算」：那条测试现在要表达的是
 * **窗口基准**不受影响，而不是 `scheduled_at` 完全不被读。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTranspiledTree } from '../scripts/transpile-module.mjs';

// 从 src/ 读而不是从 lib/ 读：该模块只被客户端用，tsconfig.client.json 是 noEmit、tsconfig.json 又 exclude 了 src/client，lib/ 下没有它的产物。
const { barSegments, frozenBarSegments, barWindow, planBarAnimation, BAR_UNIT_MS } = await loadTranspiledTree('src/client/bar-geometry.ts');

const firstSeen = new Map();
const t0 = 1_700_000_000_000;

/** 活动中的 after 任务（2 分钟窗口）。 */
function activeAfter(scheduledAtMs: any, windowSec = 120) {
  return {
    id: 'u1',
    kind: 'after',
    scheduled_at: new Date(scheduledAtMs).toISOString(),
    after_seconds: windowSec,
    window_seconds: windowSec,
  };
}

/** 暂停后的 wire 形状：scheduled_at 换成 originalScheduledAt，window 仍是原窗口。 */
function pausedAfter(originalScheduledAtMs: any, windowSec: any, remainingSec: any, pausedAtMs: any, id = 'u1') {
  return {
    id,
    kind: 'after',
    scheduled_at: new Date(originalScheduledAtMs).toISOString(),
    after_seconds: windowSec,
    window_seconds: windowSec,
    paused_at: new Date(pausedAtMs).toISOString(),
    remaining_seconds: remainingSec,
  };
}

test('窗口基准不随 scheduled_at 变义而跳变（核心回归 3）', () => {
  // 缺陷 3 的原貌：暂停后 scheduled_at 换成 originalScheduledAt，若拿它当**窗口起点**
  // （end - window）就会让基准整体跳变、条长塌缩。
  //
  // #233 之后 scheduled_at 确实参与计算了 —— 但只参与「精确剩余」
  // （scheduled_at - paused_at），**不参与窗口**。窗口始终取 window_seconds。
  // 所以这里要表达的是「同一个窗口下，换成自洽的 scheduled_at 结果一致」，
  // 而不是「scheduled_at 完全不被读」。
  const windowSec = 120;
  const pausedAt = t0 + 36_000;
  const sameRemaining = pausedAfter(t0 + pausedAt + 84_000 - t0, windowSec, 84, pausedAt);
  const a = frozenBarSegments(sameRemaining, 84_000, firstSeen).totalRatio;
  assert.ok(Math.abs(a - 0.3) < 1e-9, `应为 30%，实际 ${(a * 100).toFixed(2)}%`);

  // 把原目标挪走（remaining_seconds 仍是 84，与新的 scheduled_at 不再自洽）：
  // 精确剩余变得很大 → 被窗口钳住，进度归 0。这正说明 scheduled_at 现在**是**数据源，
  // 不再是"随便填不影响"的字段 —— 该条约定的旧写法到此作废（见文件头注释）。
  const moved = { ...sameRemaining, scheduled_at: new Date(t0 + 999_999).toISOString() };
  const b = frozenBarSegments(moved, 84_000, firstSeen).totalRatio;
  assert.ok(b <= a, '原目标被挪远时进度只会更小（剩余被窗口钳住），不会是同一个值');
});

test('暂停瞬间不跳增：paused_at 比点击晚时钳回点击前进度（回归 2）', () => {
  const windowSec = 120;
  const clickAt = t0 + 36_000;
  const pausedAt = clickAt + 500; // 命令往返 500ms
  const remainingMs = (windowSec * 1000) - (pausedAt - t0);
  const item = pausedAfter(t0 + windowSec * 1000, windowSec, remainingMs / 1000, pausedAt);
  const withClamp = frozenBarSegments(item, remainingMs, firstSeen, clickAt).totalRatio;
  const without = frozenBarSegments(item, remainingMs, firstSeen).totalRatio;
  assert.ok(Math.abs(withClamp - 0.3) < 1e-9, `钳制后应回到 30%，实际 ${(withClamp * 100).toFixed(2)}%`);
  assert.ok(without > withClamp, '未钳制时会多走一截（这正是用户看到跳增的原因）');
});

test('冻结比不随时间漂移（回归 4）', () => {
  const item = pausedAfter(t0 + 120_000, 120, 80, t0 + 40_000);
  const a = frozenBarSegments(item, 80_000, firstSeen).totalRatio;
  const b = frozenBarSegments(item, 80_000, firstSeen).totalRatio;
  assert.equal(a, b);
  assert.ok(Math.abs(a - 1 / 3) < 1e-9, `应为 33.3%，实际 ${(a * 100).toFixed(2)}%`);
});

test('ceil 零头不再污染冻结帧：精确剩余优先于 remaining_seconds（#233）', () => {
  const windowSec = 120;
  const pausedAt = t0 + 36_400; // 非整秒：真实已过 36.4s
  const trueLeftMs = windowSec * 1000 - (pausedAt - t0); // 83600
  const ceilLeftSec = Math.ceil(trueLeftMs / 1000); // 84 → 多算 0.4s
  const item = pausedAfter(t0 + windowSec * 1000, windowSec, ceilLeftSec, pausedAt);

  // 精确路径：用 scheduled_at - paused_at = 83600ms → 恰好 36.4/120 = 30.333%
  const exact = frozenBarSegments(item, ceilLeftSec * 1000, firstSeen).totalRatio;
  assert.ok(Math.abs(exact - 36_400 / 120_000) < 1e-9, `应精确到 30.333%，实际 ${(exact * 100).toFixed(3)}%`);

  // 旧行为（只用 ceil 后的整秒）会落在 30.0%，比精确值少 0.55px（1200px 轨道上约 3.3px）。
  // 这里断言「精确值严格大于 ceil 值」，即 ceil 零头确实被消掉了。
  const ceilOnly = (120_000 - ceilLeftSec * 1000) / 120_000;
  assert.ok(exact > ceilOnly, `精确值应大于 ceil 值：${exact} vs ${ceilOnly}`);

  // 字段缺失（paused_at 不可解析）时仍走 remaining_seconds 兜底，不炸。
  const noPausedAt = { ...item, paused_at: 'not-a-date' };
  const fallback = frozenBarSegments(noPausedAt, ceilLeftSec * 1000, firstSeen).totalRatio;
  assert.ok(Math.abs(fallback - ceilOnly) < 1e-9, '缺 paused_at 时退回整秒口径（兜底不变）');
});

test('快速连点暂停/恢复：每次暂停的冻结帧不随轮次递减（#233 真机回归）', () => {
  // 真机现象：3 分钟窗口下每次暂停比前一帧短 0.375–0.922px，暂停值恒定停在同一处。
  // 根因是 ceil 把零头补进剩余。精确路径下，同一 paused_at 永远得到同一个比例。
  const windowSec = 180;
  const target = t0 + windowSec * 1000;
  const pausedAt = t0 + 20_000; // 已过 20s，非整秒边界
  const item = pausedAfter(target, windowSec, Math.ceil((target - pausedAt) / 1000), pausedAt);
  const expected = 20_000 / (windowSec * 1000); // 11.111%

  const rounds = [1, 2, 3, 4, 5, 10].map(() =>
    frozenBarSegments(item, Math.ceil((target - pausedAt) / 1000) * 1000, firstSeen).totalRatio);
  for (const r of rounds) {
    assert.ok(Math.abs(r - expected) < 1e-9, `每轮都必须落在 ${(expected * 100).toFixed(3)}%，实际 ${(r * 100).toFixed(3)}%`);
  }
  assert.ok(rounds.every((r) => r === rounds[0]), '轮次之间不得有任何递减（否则就是用户看到的闪缩）');
});

test('恢复后从冻结处继续（进度不回退、不从 0 重跑）', () => {
  const windowSec = 120;
  // 暂停时已过 40s（33.3%）
  const pausedRatio = frozenBarSegments(
    pausedAfter(t0 + windowSec * 1000, windowSec, 80, t0 + 40_000),
    80_000,
    firstSeen,
  ).totalRatio;
  assert.ok(Math.abs(pausedRatio - 1 / 3) < 1e-9);

  // resume：宿主以 after_seconds=remaining 重建，scheduled_at = now + remaining，
  // window_seconds 仍是原窗口 → 进度接着走
  const resumedAt = t0 + 43_000;
  const resumed = activeAfter(resumedAt + 80_000, windowSec);
  const justAfter = barSegments(resumed, resumedAt, firstSeen).totalRatio;
  assert.ok(Math.abs(justAfter - 1 / 3) < 1e-9, `恢复应从 33.3% 继续，实际 ${(justAfter * 100).toFixed(2)}%`);
  // 再走 10s → 41.7%
  const later = barSegments(resumed, resumedAt + 10_000, firstSeen).totalRatio;
  assert.ok(Math.abs(later - (120 - 70) / 120) < 1e-9);
  assert.ok(later > justAfter, '恢复后应单调前进');
});

test('脏数据不越界：剩余 > 窗口 或为负都被钳住', () => {
  // 精确路径下 `remaining_seconds` 已不是主数据源，所以脏数据要在**兜底路径**上验：
  // paused_at 不可解析时实现回落到 frozenLeftMs（= remaining_seconds * 1000）。
  const item = { ...pausedAfter(t0 + 120_000, 120, 0, t0), paused_at: 'not-a-date' };
  assert.equal(frozenBarSegments({ ...item, remaining_seconds: 999 }, 999_000, firstSeen).totalRatio, 0);
  assert.equal(frozenBarSegments({ ...item, remaining_seconds: -5 }, -5_000, firstSeen).totalRatio, 1);
  // 精确路径同样要钳：原目标远在未来（剩余 > 窗口）→ 0；paused_at 晚于原目标（负剩余）→ 1。
  const futureTarget = { ...pausedAfter(t0 + 120_000, 120, 0, t0), scheduled_at: new Date(t0 + 9_999_999).toISOString() };
  assert.equal(frozenBarSegments(futureTarget, 0, firstSeen).totalRatio, 0, '剩余超窗口应钳到 0');
  const overshoot = { ...pausedAfter(t0 + 120_000, 120, 0, t0), paused_at: new Date(t0 + 999_999).toISOString() };
  assert.equal(frozenBarSegments(overshoot, 0, firstSeen).totalRatio, 1, '负剩余应钳到满');
});

test('barWindow：after 用 window_seconds 反推起点，总时长等于原窗口', () => {
  const scheduledAt = t0 + 60_000;
  const item = activeAfter(scheduledAt, 300);
  const { start, totalMs } = barWindow(item, scheduledAt, t0, firstSeen);
  assert.equal(totalMs, 300_000);
  assert.equal(start, scheduledAt - 300_000);
});

test('count：管数随时长增长，最少 1 段', () => {
  assert.equal(barSegments(activeAfter(t0 + 60_000, 60), t0, firstSeen).count, 1);
  assert.equal(
    barSegments(activeAfter(t0 + 7_200_000, 7_200), t0, firstSeen).count,
    Math.ceil(7_200_000 / BAR_UNIT_MS),
  );
});

/* ==================== 推进平滑（CSS 动画计划） ====================
 * 旧实现：每秒 tick 改一次宽度 + transition 1s 补间 → 1 分钟任务每秒跳约 8px。
 * 新实现：duration=完整窗口 + 负 delay 定位相位，线性走到 100%。
 *
 * 两次踩坑都锁在这里：
 *  1) 参数依赖 now → 每次 tick 重渲染都重启动画 → 每秒一次跳变；
 *  2) 只用"动画自己走"、不用负 delay → 切会话重挂载后 currentTime 归零，
 *     进度条退回 0% 附近（实测 30.7% 显示成 2.55%）。
 */

test('planBarAnimation：duration=完整窗口，delay=-已过去（相位定位）', () => {
  const totalMs = 60_000;
  const elapsedMs = 15_000;
  const p = planBarAnimation(totalMs, elapsedMs);
  assert.ok(p);
  if (!p) return;
  assert.equal(p.durationMs, totalMs, '时长应为完整窗口');
  assert.equal(p.delayMs, -elapsedMs, '负 delay 把播放头定位到已过去处');
});

test('回归：delay 必须随当前时刻推进（固定锚点会让重挂载退回起点）', () => {
  // 曾经的错误实现：把相位锚点取成 created_at 这类**固定值**，导致
  // elapsed 恒为 0、delay 恒为 0；切走会话再切回（dock 重挂载）后动画从头播，
  // 实测一个已过 70s 的 30 分钟任务仍显示 1.96%（应为 7.56%）。
  const totalMs = 1_800_000; // 30 分钟
  const createdAt = 1_700_000_000_000;

  const atCreate = planBarAnimation(totalMs, createdAt - createdAt);       // 刚创建
  const after70s = planBarAnimation(totalMs, createdAt + 70_000 - createdAt); // 同一固定锚点
  assert.ok(atCreate && after70s);
  if (!atCreate || !after70s) return;
  assert.equal(atCreate.delayMs, 0);
  assert.equal(after70s.delayMs, -70_000, 'delay 必须反映真实已过时长');

  // 正确用法：elapsed 由「当前 now - start」算出，故越晚渲染 delay 越负
  const a = planBarAnimation(totalMs, 0);
  const b = planBarAnimation(totalMs, 70_000);
  assert.ok(a && b);
  if (!a || !b) return;
  assert.ok(b.delayMs < a.delayMs, '延迟应随时间变得更负（相位向前）');
});

test('回归：重挂载后相位仍正确（负 delay 抵消 currentTime 归零）', () => {
  // 关键性质：animationDelay 由绝对时间算出，与「何时挂载」无关。
  // 于是「切走再切回」与「一直看着」得到同一相位。
  const totalMs = 600_000; // 10 分钟
  const elapsedMs = 184_000; // 真实已过 184s → 应显示 30.7%
  const p = planBarAnimation(totalMs, elapsedMs);
  assert.ok(p);
  if (!p) return;
  // 挂载瞬间的相位 = -delay / duration
  const phase = -p.delayMs / p.durationMs;
  assert.ok(
    Math.abs(phase - 184 / 600) < 1e-9,
    `相位应为 30.7%，实际 ${(phase * 100).toFixed(2)}%`,
  );
  // 旧 bug：无负 delay 时相位从 0 起算，挂载后只走了 ~15s → 2.55%
  const buggyPhase = 15_300 / totalMs;
  assert.ok(buggyPhase < 0.03, '复现旧 bug 的错值（2.55%），用于对比');
  assert.ok(phase > 0.3, '修复后应立刻落在 30% 量级');
});

test('关键：动画终点恒等于目标时刻（不会越过、不会卡满）', () => {
  for (const elapsed of [0, 1_000, 30_000, 59_000]) {
    const totalMs = 60_000;
    const p = planBarAnimation(totalMs, elapsed);
    assert.ok(p, `elapsed=${elapsed} 应有计划`);
    if (!p) continue;
    assert.equal(
      p.durationMs + p.delayMs,
      totalMs - elapsed,
      `elapsed=${elapsed}：剩余时长应等于 total - elapsed（终点对齐目标时刻）`,
    );
  }
});

test('planBarAnimation：elapsed 钳在 [0, total]，脏数据不越界', () => {
  const totalMs = 60_000;
  assert.equal(planBarAnimation(totalMs, -5_000)?.delayMs, 0, '负数 → 0（且不是 -0）');
  assert.equal(planBarAnimation(totalMs, NaN)?.delayMs, 0, 'NaN → 0');
  assert.equal(planBarAnimation(totalMs, 999_999), undefined, '超出窗口 → 已到点 → undefined');
});

test('planBarAnimation：非法窗口/已到点返回 undefined（退回静态宽度）', () => {
  assert.equal(planBarAnimation(0, 0), undefined);
  assert.equal(planBarAnimation(-1, 0), undefined);
  assert.equal(planBarAnimation(Number.POSITIVE_INFINITY, 0), undefined);
  assert.equal(planBarAnimation(60_000, 60_000), undefined, '恰好到点 → undefined');
});

test('推进连续性：逐帧增量恒定（视觉匀速、无锯齿）', () => {
  const totalMs = 60_000;
  const elapsedMs = 10_000;
  const p = planBarAnimation(totalMs, elapsedMs);
  assert.ok(p);
  if (!p) return;
  const widthAt = (t: any) => (-p.delayMs + t) / p.durationMs;
  const samples: number[] = [];
  for (let t = 0; t <= 5_000; t += 100) samples.push(widthAt(t));
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i]! >= samples[i - 1]!, '宽度必须单调不减');
  }
  const deltas: number[] = [];
  for (let i = 1; i < samples.length; i++) deltas.push(samples[i]! - samples[i - 1]!);
  assert.ok(Math.max(...deltas) - Math.min(...deltas) < 1e-12, '线性推进的逐帧增量必须恒定');
  assert.ok(Math.max(...deltas) < 0.01, '每 100ms 增量远小于旧实现的每秒跳变量');
});

test('回归：相位参数在挂载后恒定（重算 delay 会让动画每秒多跳）', () => {
  /**
   * 根因：CSS 动画挂上后会自行推进。若每秒 tick 重渲染时把
   * delay = -(now - start) 重算一遍，浏览器会把播放头又前移 1 秒，
   * 而这一秒动画本已走过 → 双倍计数，表现为每秒一次跳变。
   *
   * 实测证据：--ss-bar-delay 每约 1s 精确变化 -1000ms；
   * 宽度增量出现 0.0153 → 0.3485（约 23 倍）的周期尖刺，与 tick 周期一致。
   *
   * 因此调用方必须把「挂载时刻」冻结（见 ScheduleDock 的 `phaseAt`），
   * 而不是每次渲染传新的 now。本测试锁定该契约的数学部分：
   * 同一挂载时刻必须给出同一 delay。
   */
  const totalMs = 600_000;
  const mountAt = 1_700_000_000_000;
  const elapsedAtMount = 60_000; // 挂载时已过 60s

  const first = planBarAnimation(totalMs, elapsedAtMount);
  // 模拟 5 次 tick 重渲染：只要仍传「挂载时刻」，结果必须完全一致
  for (let tick = 1; tick <= 5; tick++) {
    const again = planBarAnimation(totalMs, elapsedAtMount);
    assert.deepEqual(again, first, `第 ${tick} 次重渲染不得改变动画参数`);
  }
  assert.equal(first?.delayMs, -60_000);

  // 反例：若每 tick 用新的 now 重算，delay 会持续变负（= 多跳）
  const drifted = planBarAnimation(totalMs, elapsedAtMount + 5_000);
  assert.notDeepEqual(drifted, first, '用递增的 now 重算会得到不同参数（这正是 bug）');
  assert.equal(drifted?.delayMs, -65_000, '多算了 5 秒 → 动画会多跳 5 秒的量');
});
