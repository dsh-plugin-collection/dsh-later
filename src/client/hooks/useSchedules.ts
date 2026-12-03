/**
 * `useSchedules` hook：封装投影读取、命令调用、面板定位与 localStorage 降级。
 *
 * 职责：
 *  - 读取 `userSchedules` 会话投影（实时任务列表）
 *  - 计算下次任务时间、任务数量、按钮启用状态
 *  - 提供创建/删除/取消全部的命令通道
 *  - 提供面板定位（相对视口底部）
 *  - 网络降级：命令失败时暂存 localStorage，网络恢复后自动同步
 *
 * 这样 `SchedButton` 只需负责渲染，逻辑复用（v1.1 跨 session 聚合视图可复用此 hook）。
 * @module dsh-later/client/hooks/useSchedules
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ClientSchedule, CreateCommandPayload } from '../types.js';
import type { CommandOutcome } from '../command-outcome.js';
import { detectTimeZone } from '../../time-utils.js';
import { epochFromLocal } from '../../smart-window.js';
import {
  appendPending,
  readPending,
  removePending,
  writePending,
  type PendingSchedule,
} from '../local-store.js';
import { CLIENT_ERR } from '../strings.js';
import { useStableHook } from './useStableHook.js';

/** 应用层注入的调用能力。 */
export interface UseSchedulesInject {
  /** 向宿主执行一条 slash 命令；返回是否受理（`matched`）。 */
  callCommand: (sessionId: string, line: string) => Promise<CommandOutcome>;
  /** 会话 id。 */
  sessionId?: string;
  /** 输入动作：清空输入框。 */
  inputActions?: { setDraft(text: string): void };
  /** 会话作用域标准 hook：读取草稿。 */
  useInput?: (selector: (state: { draft: string }) => string) => string;
  /** 会话作用域标准 hook：读取投影。 */
  useProjection?: (key: string) => { schedules?: readonly ClientSchedule[] } | undefined;
  /** InputZone owner 提供的输入快照。 */
  input?: { readonly draft: string };
}

/** 解析投影值为任务数组（容错）。 */
function schedulesOf(projection: { schedules?: readonly ClientSchedule[] } | undefined): ClientSchedule[] {
  return (projection?.schedules ?? []) as ClientSchedule[];
}

/** 构造创建/删除命令行（序列化全部非空选择器字段）。 */
const createLine = (input: CreateCommandPayload): string => {
  const body: Record<string, unknown> = { prompt: input.prompt, time_zone: detectTimeZone() };
  if (input.at !== undefined) body['at'] = input.at;
  if (input.after_seconds !== undefined) body['after_seconds'] = input.after_seconds;
  return `/user-schedule-create ${JSON.stringify(body)}`;
};
const deleteLine = (id: string): string => `/user-schedule-delete ${JSON.stringify({ id })}`;

/* ── 本地暂存 ↔ 投影对账 ───────────────────────────────────────────────────
 *
 * ## 为什么不能用 prompt 文本判「已同步」
 *
 * 旧判据是 `new Set(schedules.map((s) => s.prompt))`：投影里出现过同 prompt 就当
 * 这条暂存已经同步、从 localStorage 删掉。它错在**把弱关联当身份**——
 * 「喝水」+30m 与「喝水」+2h 的 prompt 逐字相同，前者被投影看见，后者也被判已同步
 * 而静默删除。删掉的那条如果还在等重投，用户的提醒就**永久消失且不报错**。
 *
 * ## 为什么也不用宿主回执里的 id
 *
 * 理想判据是 `user_schedule_create` 的宿主回执带新建 schedule id，客户端按 id 对账。
 * **宿主没有这条通道**，证据在三层，一层比一层上游：
 *  1. `@deepseek-ai/dsh-commands` 的 `normalizeResult`（`lib/index.js:184-204`）：success
 *     分支**只保留** `kind` / `text` / `sourceEventSeq`，handler 返回的 schedule id 在
 *     这里就被结构性丢弃；
 *  2. 同文件的 `settle()`（`:340-351`）：回给调用方的是 `{commandId, result}`，其中
 *     `commandId` 是 `command/run`/`command/done` 的**配对 id**（`cmd-<token>-<seq>`，
 *     见 `:333` `mintCommandId()`），不是 schedule id；
 *  3. 真正的根因层在更上游——`@deepseek-ai/dsh-api-session-controller` 的
 *     `async command(line)`（`lib/client.js`）把整个 `CommandExecution` 压成
 *     `{matched: result.value !== void 0}`，连 `commandId` 都到不了客户端；
 *     契约类型同口径：`lib/types/client/contract/session.d.ts:169-175`。
 * 所以判据只能从**载荷**反推身份。
 *
 * ## 判据（按载荷种类分支，两类来源不同，可靠性也不同）
 *
 * - `at`（绝对时刻）：载荷里的 `date`/`time`/`time_zone` 经 `epochFromLocal` 能算出
 *   与宿主**逐位相同**的 UTC 瞬时（宿主走 `formatFourDigitYearInstant` =
 *   `new Date(epoch).toISOString()`，本模块的 `epochFromLocal` 与内核同为
 *   「候选偏移里取字段完全吻合的较小瞬点」，见 smart-window 的注释），所以对
 *   `scheduled_at` 做**精确字符串相等**。这一类**不依赖宿主时钟**，是最稳的一半。
 * - `after`（相对延时）：载荷只有 `after_seconds`，而宿主的 `scheduled_at` =
 *   宿主 `Date.now()` + afterSeconds。宿主创建时刻**无法预知**（暂存可能离线躺几天，
 *   重投发生在任意时刻），所以只能给一条**单边下界**：投影项的 `scheduled_at` 不得早于
 *   「本暂存落盘时刻 + afterSeconds」——宿主创建必然晚于我们那次被拒，这是真不变式。
 *   容差 {@link PENDING_SYNC_TOLERANCE_MS} 吸收浏览器与宿主进程之间的时钟偏差，
 *   **不是**对一个猜测值的宽容。
 *
 * ## 剩余失效面（如实列出，不要假装解决了）
 *
 * 1. **同 prompt + 同 after_seconds 的两次创建**：客户端可见数据里没有任何字段能分开
 *    它们（这正是没有 id 回执的直接后果）。此时只清掉与投影条数相同的那几条
 *    （{@link remainingPendingAfterSync} 的**一对一配对**），多出来的保留。
 * 2. **下界挡不住的「后建同名同延时」**：暂存 10:00 落盘、14:00 用户又手动建了一条
 *    同名同延时的，那条的 `scheduled_at` 也满足下界，暂存会被误清。`at` 类不受此影响
 *    （精确相等），这是 `at` 判据对 `after` 的补偿。
 * 3. **错判方向刻意偏向「保留」**：误留不会丢数据（下一次投递被受理时
 *    {@link consumePending} 才是权威清理点）；误清才会静默丢失。所以任何不确定情形
 *    一律返回「未同步」。
 */

/**
 * `after` 类对账的容差（毫秒）。
 *
 * 取 10s：它吸收的是「浏览器时钟 vs 宿主进程时钟」的偏差，以及一次进程内写 sidecar
 * 的毫秒级抖动。宿主与客户端通常同在用户机器上，10s 已远大于实测偏差；
 * **不要**把它当「往返延迟预算」调小到几百毫秒——那会把正常的时钟偏差变成误清。
 */
export const PENDING_SYNC_TOLERANCE_MS = 10_000;

/** `at` 载荷换算出的宿主 UTC 瞬时文本；墙钟不存在（夏令时跳过）时 undefined。 */
function expectedAtInstant(at: NonNullable<CreateCommandPayload['at']>): string | undefined {
  const epoch = epochFromLocal(at.date, at.time, at.time_zone);
  if (epoch === undefined || Number.isNaN(epoch)) return undefined;
  return new Date(epoch).toISOString();
}

/**
 * 一条本地暂存能否对上投影里的某条任务。
 *
 * 判据是**纯函数**，与渲染无关：抽出公开导出是为了让对账逻辑能被直接执行断言
 * （`tests/client-pending-identity.test.ts`），而不是靠读源码正则猜。
 */
export function pendingMatchesSchedule(pending: PendingSchedule, schedule: ClientSchedule): boolean {
  // 宿主在 `createAfterScheduleRecord` / `createAtScheduleRecord` 里对 prompt 做了
  // `trim()` 后落库，所以这里也必须按 trim 后比较，否则结尾空格会让真匹配落空。
  if (pending.payload.prompt.trim() !== schedule.prompt.trim()) return false;
  const at = pending.payload.at;
  if (at !== undefined) return schedule.scheduled_at === expectedAtInstant(at);
  const afterSeconds = pending.payload.after_seconds;
  if (afterSeconds === undefined) return false;
  // 相对延时在两处 wire 上都叫 `after_seconds`；暂停项带的是**原间隔**（见
  // `pausedWireItemOf` 的 `originalAfterSeconds ?? remainingSeconds`），所以口径一致。
  if (schedule.after_seconds !== afterSeconds) return false;
  const projectedAt = Date.parse(schedule.scheduled_at);
  if (Number.isNaN(projectedAt)) return false;
  return projectedAt >= pending.createdAt + afterSeconds * 1000 - PENDING_SYNC_TOLERANCE_MS;
}

/**
 * 从暂存队列里筛出「投影已经能证明它到了」的那些，返回**应保留的**部分。
 *
 * 一对一配对：每条投影项最多认领一条暂存。没有这条，N 条暂存会被**同一条**投影项
 * 全部判成已同步（同 prompt + 同延时窗口时正是这个形状），等于把「批量误清」
 * 从判据层又请了回来。
 */
export function remainingPendingAfterSync(
  pending: readonly PendingSchedule[],
  schedules: readonly ClientSchedule[],
): PendingSchedule[] {
  const claimed: boolean[] = schedules.map(() => false);
  const remaining: PendingSchedule[] = [];
  for (const item of pending) {
    let matched = -1;
    for (let index = 0; index < schedules.length; index += 1) {
      if (claimed[index] === true) continue;
      if (pendingMatchesSchedule(item, schedules[index]!)) {
        matched = index;
        break;
      }
    }
    if (matched >= 0) claimed[matched] = true;
    else remaining.push(item);
  }
  return remaining;
}

export interface UseSchedulesResult {
  /** 当前草稿。 */
  draft: string;
  /** 当前任务列表。 */
  schedules: ClientSchedule[];
  /** 下次任务目标 epoch；undefined 表示无任务。 */
  nextEpoch: number | undefined;
  /** 按钮是否启用。 */
  enabled: boolean;
  /** 是否正在执行命令。 */
  busy: boolean;
  /** 面板底部定位（相对视口）。 */
  anchorBottom: number;
  /** 重新计算面板定位。 */
  reposition: () => void;
  /** 创建任务（带 localStorage 降级）。 */
  handleCreate: (input: CreateCommandPayload) => Promise<void>;
  /** 删除单个任务。 */
  handleDelete: (id: string) => Promise<void>;
  /** 取消全部任务。 */
  handleCancelAll: () => Promise<void>;
  /** 清空输入框。 */
  handleClearDraft: () => void;
  /** 行内 ref（用于定位）。 */
  rowRef: React.RefObject<HTMLSpanElement | null>;
}

/**
 * 草稿选择器：模块级常量，不是每帧新建的箭头函数。
 *
 * `useInput` 把选择器的**引用**当作订阅依赖（`useSyncExternalStore` 家族的路由），
 * 每帧新闭包会让它每帧重订阅。与 {@link draftOf} 的判据无关，纯粹是稳定性。
 */
const SELECT_DRAFT = (state: { draft: string }): string => state.draft;

/** 从草稿投影里取字符串；形状不对按空串（`useInput` 的返回值也可能是 undefined）。 */
function draftOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function useSchedules(inject: UseSchedulesInject): UseSchedulesResult {
  const { callCommand, sessionId, inputActions, input, useProjection, useInput } = inject;

  /**
   * 两个可选 hook 的身份**在首挂载时冻结**（#203）。
   *
   * 旧写法是 `typeof useInput === 'function' ? useInput(select) : ''`：判据本身没问题，
   * 问题是它**按帧求值**——宿主某帧不给 input 快照（或 `useProjection` 那一项没装配），
   * 槽位数就从 N 掉到 N-1，React 抛 `Rendered more/fewer hooks`，按钮与面板整棵子树
   * 被卸载。冻结身份后分支结果逐帧一致，槽位恒定，而「缺失时安静降级」照旧。
   *
   * 配套约定：**有值就无条件调用**，不得再叠加第二重条件（见 `useStableHook` 的注释）。
   */
  const stableInputHook = useStableHook(useInput);
  const stableProjectionHook = useStableHook(useProjection);

  const [busy, setBusy] = useState(false);
  const [anchorBottom, setAnchorBottom] = useState<number>(80);
  const rowRef = useRef<HTMLSpanElement | null>(null);
  /**
   * 这里原本有一行裸的 `useNow`（间隔 1 秒，返回值不读）：纯粹把「消费本 hook 的组件」
   * 每秒重渲染一次，注释写的是「让列表里的相对时间/紧急度随时间重渲染」。删掉它，因为那个
   * 职责已经有两处更准确的落点，而这条是第三条、且相位与它们不同：
   *  - 面板：`SchedPanel` 自己 tick，`TaskList` 的 `now` 是它传的 prop
   *    （TaskListProps 上就写着「倒计时刷新由上层驱动」）；
   *  - dock：`ScheduleDock` 自己 tick，进度条与 `canPause` 都读它。
   * 唯一的消费方 `SchedButton` 不渲染任何随时间变化的东西——按钮里只有 `IconClock`，
   * `nextEpoch` 根本没被解构使用。留着它的净效果只是让面板开着时整棵树每秒被渲染两遍。
   */

  /*
   * 两个 hook 都**无条件调用**（冻结后可能是 undefined，调用点只在有值时调）。
   *
   * 注意 `input?.draft ?? …` 这条链的语义没变：owner 给的快照优先，没有才问 hook。
   * 变的只是「问不问 hook」这件事不再取决于这一帧有没有快照。
   */
  const hookDraft = stableInputHook === undefined ? '' : draftOf(stableInputHook(SELECT_DRAFT));
  const draft = input?.draft ?? hookDraft;

  const projection = stableProjectionHook === undefined ? undefined : stableProjectionHook('userSchedules');
  const schedules = useMemo(() => schedulesOf(projection), [projection]);

  const nextEpoch = useMemo(() => {
    return schedules
      .map((item) => Date.parse(item.scheduled_at))
      .filter((value) => !Number.isNaN(value))
      .sort((a, b) => a - b)[0];
  }, [schedules]);

  const enabled = draft.trim().length > 0 || schedules.length > 0;

  // 注意：这里【有意没有】「草稿变更 → 自动取消任务」的逻辑（AC-06 已废弃）。
  // 该逻辑曾把「提交 /schedule 后输入框被清空」误判为草稿变更，导致刚创建的
  // 提醒在 ~40ms 内被自动删除；且与 README 的既定取舍冲突（已排定的提醒不因
  // 草稿变化而静默取消）。取消只能通过 dock ✕ / 面板列表 / 取消全部 显式触发。

  const reposition = useCallback(() => {
    const el = rowRef.current;
    if (el === null) return;
    const rect = el.getBoundingClientRect();
    setAnchorBottom(Math.max(12, window.innerHeight - rect.top + 10));
  }, []);

  /* ── 本地暂存队列（#203）────────────────────────────────────────────────
   *
   * 队列与「在途集合」都放在 **ref** 里，不放 state。旧实现把它们放进 `pendingSync`
   * 这个 state 并让它成为投递 effect 的依赖，于是同一条链上出现了自噬：
   *
   *   一条投递成功 → setPendingSync → 重渲染 → effect 依赖变了 → cleanup 把
   *   `cancelled` 置真 → 正在 `await` 的下一条回来时 `if (matched && !cancelled)` 不成立
   *   → 它的 clientSeq 没被 removePending（**但命令已经送达**）→ 下一轮再投一次。
   *
   * 三处修正，缺一处都还会漏：
   *  1. 队列放 ref：投递过程不再依赖自己写出去的 state，也就不会自噬；
   *  2. **受理即清本地**（{@link consumePending}）不再看「本轮是否被取消」——送达是事实，
   *     与 effect 有没有被重跑无关；
   *  3. 在途 clientSeq 进 {@link inFlightRef}：effect 因新增/成交而重跑时，重入的投递
   *     循环跳过正在飞的那几条，不会同一条投两遍。
   *
   * 与 'online' 订阅的拆分见下面两个 effect：**监听活到组件卸载，投递活到本轮**。
   * 合在一个 effect 里是旧实现的写法，cleanup 一跑连「监听还在不在」都变得含混。
   */
  // 初值用 `useState` 的惰性初始化器求一次：`useRef(readPending())` 会在**每次渲染**都
  // 读一遍 localStorage 并 JSON.parse（结果被丢弃），白白把一个同步 IO 放进渲染路径。
  const [initialPending] = useState<PendingSchedule[]>(() => readPending());
  const pendingRef = useRef<PendingSchedule[]>(initialPending);
  /** 正在投递中的 clientSeq（去重键，见上面第 3 条）。 */
  const inFlightRef = useRef<ReadonlySet<number>>(new Set());
  /** 队列版本号：变化即让投递 effect 重跑一轮（它是 effect 依赖里唯一的「队列」信号）。 */
  const [pendingTick, setPendingTick] = useState(0);
  const bumpPending = useCallback((): void => {
    setPendingTick((value) => value + 1);
  }, []);

  /**
   * 一条暂存被宿主受理后的本地收尾（**幂等**：重复调用无副作用）。
   *
   * 先写盘再改 ref：localStorage 是跨页面重载的唯一记忆，进程内 ref 只是它的镜像。
   * 页面上同时开着两个 tab 时谁先写谁赢——这与旧实现同口径，不是本次要解决的。
   */
  const consumePending = useCallback(
    (clientSeq: number): void => {
      removePending(clientSeq);
      pendingRef.current = pendingRef.current.filter((item) => item.clientSeq !== clientSeq);
      const nextInFlight = new Set(inFlightRef.current);
      nextInFlight.delete(clientSeq);
      inFlightRef.current = nextInFlight;
      bumpPending();
    },
    [bumpPending],
  );

  useEffect(() => {
    const pending = pendingRef.current;
    if (pending.length === 0) return;
    // 判据本身抽成纯函数（`remainingPendingAfterSync`），这里只保留副作用顺序：
    // 先算 → 有变化才写盘 → 再 bump。与旧实现逐行同序，改的只有判据口径。
    const remaining = remainingPendingAfterSync(pending, schedules);
    if (remaining.length === pending.length) return;
    pendingRef.current = remaining;
    writePending(remaining);
    bumpPending();
  }, [schedules, bumpPending]);

  /**
   * 网络恢复：**只负责「提醒该重投了」**（版本号 +1），不自己投。
   *
   * 拆成两个 effect 的理由是生命周期不同：监听要活到组件卸载（重投机会不该随某轮
   * 投递结束而消失），而投递循环只活到本轮结束。合成一个时 cleanup 同时管两件事，
   * 「cancelled 置真」这种写法就是那么长出来的。
   */
  useEffect(() => {
    const onOnline = (): void => bumpPending();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [bumpPending]);

  /**
   * 投递循环：挂载时跑一轮，`pendingTick` 变化时再跑一轮。
   *
   * 循环体内所有判据都读 ref 的**当下值**，不用闭包里的快照——旧实现 `const items =
   * [...pendingSync]` 拿的是本轮 effect 成立那一刻的数组，中途成交的条目仍在循环里。
   */
  useEffect(() => {
    if (!sessionId) return;
    const flush = async (): Promise<void> => {
      // 快照的是「要试哪些序号」，每条是否还在队列里/是否在途，循环内再查。
      const seqs = pendingRef.current.map((item) => item.clientSeq);
      for (const seq of seqs) {
        if (inFlightRef.current.has(seq)) continue;
        const item = pendingRef.current.find((entry) => entry.clientSeq === seq);
        if (item === undefined) continue; // 投影对账已经把它清掉了
        inFlightRef.current = new Set(inFlightRef.current).add(seq);
        let accepted = false;
        try {
          accepted = (await callCommand(sessionId, createLine(item.payload))).matched;
        } catch {
          accepted = false;
        }
        if (accepted) {
          consumePending(seq);
          continue;
        }
        // 未被受理（断网 / 宿主异常）：撤掉在途标记并**停下**，剩下的等下一次 'online'。
        // 继续往下投只会把同一批错误重放一遍，而队列顺序（先建先投）是用户可观察的。
        const nextInFlight = new Set(inFlightRef.current);
        nextInFlight.delete(seq);
        inFlightRef.current = nextInFlight;
        return;
      }
    };
    void flush();
  }, [pendingTick, sessionId, callCommand, consumePending]);

  const handleCreate = useCallback(async (inputPayload: CreateCommandPayload): Promise<void> => {
    if (!sessionId) {
      // 抛稳定令牌（P1-7）：UI 层按当前 locale 翻译，hook 不依赖 locale 服务。
      throw new Error(CLIENT_ERR.NO_SESSION);
    }
    setBusy(true);
    try {
      const accepted = await callCommand(sessionId, createLine(inputPayload));
      if (!accepted.matched) {
        /*
         * 命令未被受理（网络/宿主异常）→ 降级暂存本地。
         *
         * 必须用 `appendPending` 交回来的那条记录：它身上的 `clientSeq` 是**写进
         * localStorage 的那一个**（自增序号）。旧实现在这里另造了一个
         * `clientSeq: Date.now()` 塞进 state，于是内存里的去重键与盘上的对不上——
         * 即便投递成功，`removePending(clientSeq)` 也删不掉盘上那条，下次重载又活。
         */
        const item = appendPending(inputPayload);
        pendingRef.current = [...pendingRef.current, item];
        bumpPending();
        throw new Error(CLIENT_ERR.NOT_ACCEPTED);
      }
    } finally {
      setBusy(false);
    }
  }, [sessionId, callCommand, bumpPending]);

  const handleDelete = useCallback(async (id: string): Promise<void> => {
    if (!sessionId) return;
    await callCommand(sessionId, deleteLine(id));
  }, [sessionId, callCommand]);

  const handleCancelAll = useCallback(async (): Promise<void> => {
    if (!sessionId) return;
    await Promise.all(schedules.map((item) => callCommand(sessionId, deleteLine(item.id))));
  }, [sessionId, schedules, callCommand]);

  const handleClearDraft = useCallback((): void => {
    inputActions?.setDraft('');
  }, [inputActions]);

  return {
    draft,
    schedules,
    nextEpoch,
    enabled,
    busy,
    anchorBottom,
    reposition,
    handleCreate,
    handleDelete,
    handleCancelAll,
    handleClearDraft,
    rowRef,
  };
}
