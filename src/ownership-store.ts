/**
 * 用户任务所有权的 sidecar 存储层。
 *
 * 为什么存在（2026-09 缺口事故的根治）：此前所有权经伴生会话事件
 * `session-scheduler/user-schedule` 写进会话日志——但该类型不在宿主事件
 * 词汇表内，持久化层在特定时序下会「seq 已消费但行未落盘」，在日志里留下
 * 永久 seq 缺口，任何读方（含格式迁移）都会拒读整份历史。根治 = 所有权
 * 完全移出会话日志，存到插件自己的 sidecar 文件：
 *
 *   <DSH_HOME>/plugin-state/later/<sessionId>.json
 *
 * 改名迁移：插件旧名 `session-scheduler` 的 sidecar 目录在首次启动时自动
 * 迁移（整个目录 rename；rename 失败则逐文件复制）。不写「一次性迁移
 * 标记」——重复执行天然幂等，且不引入新的丢失路径。
 *
 * - 原子写：临时文件 + rename；
 * - 容错读：JSON 损坏时把坏文件改名保留（.corrupt-<ts>），按空表继续；
 * - 进程内缓存：按 (mtimeMs, size) 校验，避免热路径反复读盘；
 * - 路径解析：`DSH_LATER_STATE_DIR`（测试/便携）> 旧名
 *   `DSH_SESSION_SCHEDULER_STATE_DIR`（升级过渡）> `$DSH_HOME` > `~/.dsh`
 *   （与 dsh-home-paths 的默认解析一致）。
 *
 * 注意：本模块只被 host 端引用；client bundle 不得引入（依赖 node:fs）。
 * @module dsh-later/ownership-store
 */
import {
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
  existsSync,
  unlinkSync,
  readdirSync,
  copyFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { ImageBlock } from '@deepseek-ai/dsh-llm';
import type { UserScheduleDelivery } from './domain.js';
import type { FileBlockShim } from './upstream-shims.js';

/**
 * 随提醒一起延迟发送的附件块（宿主命令准入后的耐久引用，JSON 可序列化）。
 *
 * `/later` 声明 `input.attachments` 后，命令框架把 composer 附件做耐久化准入
 * （图片→内容寻址存储，文件→staged receipt 解析），以这两种块交给 handler。
 * 块内只持有不透明 `attachmentId` 引用（非路径、非字节），因此可以安全地
 * 落进 sidecar JSON，到点投递时再拼回 user message 的 content。
 *
 * file 一侧用 `FileBlockShim` 而不是宿主的 `FileBlock`：`dsh-llm` 从 **0.1.5-rc.1**
 * 起才导出 `FileBlock`（见 `upstream-shims.ts`）。shim 在有该类型的代次上直接就是宿主
 * 自己的 `FileBlock`、在没有的代次上按当前代形状逐字段声明（含 branded `attachmentId`），
 * 所以新代上这个联合类型仍可直接塞进 `ContentBlock[]`。
 *
 * 注意**存储与投递是两件事**：sidecar 里两代都按块原样存 file 块；而 0.1.2 的
 * `ContentBlock` 联合没有 file 变体，代发时必须降级成 `[附件] <name>` 文本块——
 * 该判定与降级在 `attachment-blocks.ts`。
 */
export type ScheduledAttachment = ImageBlock | FileBlockShim;

/**
 * 校验并收窄任意来源（含磁盘 JSON）的附件块数组。
 *
 * sidecar 是本地文件，可能被外部改写或被旧版本写入半成品；而附件块最终会
 * 拼进**以用户身份代发**的消息 content，故读路径必须视为不可信输入：
 * 只放行 `{type:'image'|'file', attachment:{attachmentId: string}}` 形状的块，
 * 其余一律丢弃（不抛错——单块损坏不应让整份 sidecar 不可读）。
 */
export function sanitizeAttachments(value: unknown): readonly ScheduledAttachment[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const blocks: ScheduledAttachment[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const block = item as { type?: unknown; attachment?: unknown; offloaded?: unknown };
    if (block.type !== 'image' && block.type !== 'file') continue;
    const ref = block.attachment;
    if (typeof ref !== 'object' || ref === null) continue;
    if (typeof (ref as { attachmentId?: unknown }).attachmentId !== 'string') continue;
    blocks.push(item as ScheduledAttachment);
  }
  return blocks.length > 0 ? blocks : undefined;
}

/** 单条所有权记录。 */
export interface OwnedEntry {
  /** 到点注入形态（/later 为 'user'，其余 'context'）。 */
  readonly delivery: UserScheduleDelivery;
  /** 创建时刻（epoch ms，诊断用）。 */
  readonly createdAt: number;
  /**
   * 稳定插件身份（跨 pause/resume/日志 id 变更）。创建时生成；
   * 旧条目可缺省（wire 回退用 scheduleId）。
   */
  readonly uid?: string;
  /**
   * 进度条总窗口（秒）。resume 后日志里的 `afterSeconds` 只是剩余时长，
   * 若直接当窗口会从 0 重跑；此处保留原 after 间隔供 wire/进度条使用。
   */
  readonly windowSeconds?: number;
  /**
   * `/later` 随命令提交的附件（到点代发时拼进消息 content）。
   *
   * 为什么不进会话日志：`schedule/change` 荷载被 dsh-schedule 严格解码
   * （hasExactKeys），追加字段会让整份历史拒读（见 domain.ts 的兼容性说明）；
   * sidecar 是本插件私有存储，加字段天然向后兼容。
   */
  readonly attachments?: readonly ScheduledAttachment[];
  /**
   * 本条提醒的**到期时刻**（epoch ms；issue #11b）。
   *
   * 为什么必须进 sidecar：宿主级扫描器（`src/expiry-sweeper.ts`）要在**任何会话都没被
   * 打开**时判断「哪条到期了」，而它拿不到 runtime 的内存 timer、也不该为了读一个时刻
   * 把每个会话日志都解一遍。sidecar 是进程外唯一能让「一个都没 live」也看得到的索引。
   *
   * v3 起新写入必带；v1/v2 老条目缺这个字段，读路径按日志回算（见 {@link resolveScheduledAt}），
   * 回算不出来的条目**保守跳过**并告警——既不静默丢任务，也绝不把它当成永久逾期去唤醒会话。
   */
  readonly scheduledAt?: number;
  /**
   * **消化标记**：这条条目所代表的那一次投递已经发生（issue #139）。
   *
   * 为什么必须有它：宿主级扫描器的到期视图只能读 sidecar（冷会话的日志读不到，
   * `ctx.sessions.get` 按内核定义只返回 live 会话），而一次性提醒投递完之后日志里那条
   * 记录已经出列、sidecar 里却仍留着同一个过去的时刻。扫描器于是把它永远判成
   * 「到期且未消化」，5 次假失败之后 `gaveUp`，该会话此后不再被冷唤醒。
   *
   * 语义边界（三条都是承重的，改之前读 `src/due.ts` 的 `readDueIndex`）：
   *  - 它**只**由 `mirrorDueIndex` 写入，值 = 镜像那一刻 fold 的端态，不是「投递时刻」的
   *    精确记录（诊断用，不参与判定；判定只看「有没有标」）；
   *  - 它**不**删除条目：`uid` / `attachments` / `windowSeconds` 必须留着——补偿重挂
   *    （`runtime.ts` 的 `rearmOneShot`）在 dispatch **之后**才回读旧条目取这三样，
   *    先摘条目就等于丢稳定身份（面板换 id、按 uid 的 pause/delete 失效、附件消失）；
   *  - 任何**显式写入新到期时刻**的覆盖写（create / edit / resume / 补偿重挂）都会清掉它：
   *    用户动了这条提醒，它就是待投递状态，见 {@link recordOwnership}。
   */
  readonly dispatchedAt?: number;
}

/** 暂停留档（仅 kind==='after'；不进会话日志）。 */
export interface PausedEntry {
  /** 稳定身份；resume 后仍用此 uid。 */
  readonly uid: string;
  readonly prompt: string;
  readonly delivery: UserScheduleDelivery;
  readonly kind: 'after';
  /** 暂停瞬间的剩余秒数（resume 时 after_seconds）。 */
  readonly remainingSeconds: number;
  /** 原目标时刻（仅展示「原点 HH:MM」）。 */
  readonly originalScheduledAt: string;
  readonly originalAfterSeconds?: number;
  /** 暂停前的日志 schedule id（审计/关联）。 */
  readonly lastScheduleId: string;
  readonly pausedAt: number;
  /** 暂停时随条目冻结的附件（resume/插话投递时原样带回）。 */
  readonly attachments?: readonly ScheduledAttachment[];
}

/** sidecar 文件形状（version 3；v1 读入时补空 paused）。 */
interface OwnershipFile {
  readonly version: 1 | 2 | 3;
  /** schedule id → 所有权记录。 */
  readonly entries: Record<string, OwnedEntry>;
  /** uid → 暂停留档（v1 无此字段）。 */
  readonly paused?: Record<string, PausedEntry>;
}

/** 当前写回的 sidecar 版本（v3 = 条目带 `scheduledAt`，供宿主级到期扫描）。 */
const CURRENT_VERSION = 3 as const;

/**
 * 显式状态目录覆盖（测试 / 便携场景）。
 *
 * 两个变量名等价：`DSH_LATER_STATE_DIR` 是当前名，`DSH_SESSION_SCHEDULER_STATE_DIR`
 * 是插件改名前（`session-scheduler`）的旧名，保留以兼容既有脚本与文档。
 *
 * 修复记录：此前两处都写成 `DSH_LATER_STATE_DIR ?? DSH_LATER_STATE_DIR`——
 * 同一个变量自比较，旧名回退实际从未生效。旧名用户会静默落到 `$DSH_HOME`
 * 默认目录，而 `legacyStateDir()` 又因"有 override"直接返回 undefined，
 * 迁移也不会发生。
 */
function stateDirOverride(): string | undefined {
  for (const name of ['DSH_LATER_STATE_DIR', 'DSH_SESSION_SCHEDULER_STATE_DIR']) {
    const value = process.env[name];
    if (value !== undefined && value.trim().length > 0) return value;
  }
  return undefined;
}

/** 解析状态目录（优先级见模块注释）。 */
function resolveStateDir(): string {
  const override = stateDirOverride();
  if (override !== undefined) return override;
  const dshHomeEnv = process.env['DSH_HOME'];
  const home =
    dshHomeEnv !== undefined && dshHomeEnv.trim().length > 0 ? dshHomeEnv : join(homedir(), '.dsh');
  return join(home, 'plugin-state', 'later');
}

/**
 * 旧名 sidecar 目录（仅 `$DSH_HOME` 路径下存在；env 覆盖视为测试/便携场景，
 * 不做迁移以免污染调用方给定的目录语义）。
 */
function legacyStateDir(): string | undefined {
  if (stateDirOverride() !== undefined) return undefined;
  const dshHomeEnv = process.env['DSH_HOME'];
  const home =
    dshHomeEnv !== undefined && dshHomeEnv.trim().length > 0 ? dshHomeEnv : join(homedir(), '.dsh');
  return join(home, 'plugin-state', 'session-scheduler');
}

/** 把旧名目录的 sidecar 文件搬到新目录（目录 rename 优先，失败逐文件复制；幂等）。 */
function migrateLegacyState(newDir: string): void {
  const oldDir = legacyStateDir();
  if (oldDir === undefined || !existsSync(oldDir)) return;
  try {
    renameSync(oldDir, newDir);
    return;
  } catch {
    /* 目标已存在等：退化为逐文件复制 */
  }
  try {
    for (const entry of readdirSync(oldDir)) {
      if (!entry.endsWith('.json')) continue;
      const target = join(newDir, entry);
      if (!existsSync(target)) copyFileSync(join(oldDir, entry), target);
    }
  } catch (error) {
    console.warn(
      `[dsh-later] 旧 sidecar 目录迁移失败（旧目录保留，可手动搬移）: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

let cachedDir: string | undefined;

/** 状态目录（懒创建；目录创建失败时返回原路径，由调用方容错）。 */
function stateDir(): string {
  if (cachedDir === undefined) {
    cachedDir = resolveStateDir();
    try {
      mkdirSync(cachedDir, { recursive: true });
      migrateLegacyState(cachedDir);
    } catch {
      /* 读写时再报错 */
    }
  }
  return cachedDir;
}

function fileOf(sessionId: string): string {
  // sessionId 形如 session-<uuid>，字符安全；仍做一次兜底清洗。
  const safe = sessionId.replace(/[^A-Za-z0-9._-]/g, '_');
  return join(stateDir(), `${safe}.json`);
}

function emptyFile(): OwnershipFile {
  return { version: CURRENT_VERSION, entries: {}, paused: {} };
}

interface CacheRow {
  readonly mtimeMs: number;
  readonly size: number;
  readonly file: OwnershipFile;
}

/** 进程内缓存：sessionId → (mtime, size, file)。写路径同步更新缓存。 */
const cache = new Map<string, CacheRow>();

/**
 * sidecar 变更代数（进程内单调递增）。
 *
 * 为什么需要：`foldUserState` 的结果不只由会话日志决定——`owned` / `delivery`
 * 有一部分来自这份 sidecar（`allOwnership`）。日志是 append-only，可以用尾号当
 * 缓存键；sidecar 不是，它可以在**日志一个事件都不加**的情况下被改写（暂停项插话
 * 清留档就是这种路径）。只认日志尾号的缓存会读到过期的所有权。
 *
 * 所以每次落盘都拨一次这个计数器，读侧把它一并纳入缓存判据。它是**进程全局**的：
 * 任一会话写 sidecar 会让所有会话的 fold 缓存作废，属于「宁可多算一次」的保守取舍
 * ——而写 sidecar 本来就只发生在用户改动提醒的时候，那一刻缓存失效正是我们要的。
 */
let sidecarGeneration = 0;

/**
 * 会话 → 该会话 sidecar 的变更代数（issue #207）。
 *
 * 旧实现只有一个**进程全局**的计数器（本段注释自己承认）：任一会话写 sidecar 会让所有
 * 会话的 fold 缓存作废。修 #139 之前这不算大问题——写 sidecar 只发生在用户改动提醒时。
 * 但 `mirrorDueIndex` 把 sidecar 变成了**每次投递都写**的东西，于是时序变成确定的：
 * 会话 A 投递一次，会话 B 下一次 drive 的 fold 缓存必然 miss，白折一遍全量日志（会话越多
 * 越贵，且全是同步 IO）。改成按会话记账后，A 的投递只作废 A 自己的缓存。
 */
const sessionGenerations = new Map<string, number>();

/**
 * 某个会话的 sidecar 变更代数；与上一次读取不同，说明**这个会话**的所有权/留档可能已变。
 * @param sessionId - 会话 id。取不到时退回进程全局计数（调用方拿不到会话的场景：
 *   广播式失效，语义与旧实现一致，不会漏失效）。
 * @returns 单调递增的代数。
 */
export function ownershipGeneration(sessionId?: string): number {
  if (typeof sessionId !== 'string' || sessionId.length === 0) return sidecarGeneration;
  return sessionGenerations.get(sessionId) ?? 0;
}

function readFresh(sessionId: string): OwnershipFile {
  const path = fileOf(sessionId);
  let stat;
  try {
    stat = statSync(path);
  } catch {
    cache.delete(sessionId);
    return emptyFile();
  }
  const cached = cache.get(sessionId);
  if (cached !== undefined && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.file;
  }
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as OwnershipFile;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      ((parsed as { version?: unknown }).version !== 1 &&
        (parsed as { version?: unknown }).version !== 2 &&
        (parsed as { version?: unknown }).version !== 3) ||
      typeof (parsed as { entries?: unknown }).entries !== 'object' ||
      (parsed as { entries?: unknown }).entries === null
    ) {
      throw new Error('unexpected shape');
    }
    // v1 → v2：补空 paused；v2 → v3：条目补 `scheduledAt`（写回时统一升到 3）。
    // 老条目缺 `scheduledAt` 的**不在这里**回算：回算要读会话日志，而本层（`readFresh`）
    // 是纯磁盘层、没有 session 句柄。回算与「回算不出来就保守跳过」都在读侧
    // `resolveScheduledAt` 里，由需要到期时刻的消费者显式调用。
    //
    // 附件块在**读路径**收窄（sidecar 是本地文件，视同不可信输入）：旧版本
    // 写入的半成品或外部改写在此被滤掉，下游（代发拼 content）只见到合法块。
    const entries: Record<string, OwnedEntry> = {};
    for (const [id, entry] of Object.entries(parsed.entries)) {
      const attachments = sanitizeAttachments((entry as { attachments?: unknown }).attachments);
      entries[id] = attachments === undefined ? entry : { ...entry, attachments };
    }
    const paused: Record<string, PausedEntry> = {};
    for (const [uid, entry] of Object.entries((parsed as { paused?: Record<string, PausedEntry> }).paused ?? {})) {
      const attachments = sanitizeAttachments((entry as { attachments?: unknown }).attachments);
      paused[uid] = attachments === undefined ? entry : { ...entry, attachments };
    }
    const file: OwnershipFile = {
      version: CURRENT_VERSION,
      entries,
      paused,
    };
    cache.set(sessionId, { mtimeMs: stat.mtimeMs, size: stat.size, file });
    return file;
  } catch (error) {
    // 损坏文件：改名保留现场，按空表继续（不静默删除，方便离线排查）。
    try {
      renameSync(path, `${path}.corrupt-${Date.now()}`);
    } catch {
      /* 改名失败也按空表继续 */
    }
    cache.delete(sessionId);
    try {
      // eslint 由库外保证；这里用 console 而非宿主 logger（本层无 ctx 依赖）。
      console.warn(
        `[dsh-later] 所有权 sidecar 解析失败，已按空表继续: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } catch {
      /* 通知失败不影响语义 */
    }
    return emptyFile();
  }
}

/** 读取某会话的全部所有权记录（缓存优先；返回副本语义，调用方不得变更）。 */
export function allOwnership(sessionId: string): Readonly<Record<string, OwnedEntry>> {
  if (typeof sessionId !== 'string' || sessionId.length === 0) return {};
  return readFresh(sessionId).entries;
}

/** 某 schedule id 是否由用户工具创建。 */
export function hasOwnership(sessionId: string, id: string): boolean {
  if (typeof sessionId !== 'string' || sessionId.length === 0 || typeof id !== 'string') return false;
  return Object.prototype.hasOwnProperty.call(readFresh(sessionId).entries, id);
}

/** 某条所有权记录（缺失返回 undefined）。 */
export function getOwnership(sessionId: string, id: string): OwnedEntry | undefined {
  if (typeof sessionId !== 'string' || sessionId.length === 0 || typeof id !== 'string') return undefined;
  return readFresh(sessionId).entries[id];
}

function writeThrough(sessionId: string, file: OwnershipFile): void {
  const path = fileOf(sessionId);
  const dir = stateDir();
  const tmp = join(dir, `.${safeName(sessionId)}.${process.pid}.${Date.now()}.tmp`);
  const payload = `${JSON.stringify(file, null, 2)}\n`;
  writeFileSync(tmp, payload, 'utf8');
  try {
    renameSync(tmp, path);
  } catch {
    // 极端场景（跨设备等）：退化为直接写目标文件。
    writeFileSync(path, payload, 'utf8');
    try {
      if (existsSync(tmp)) unlinkSync(tmp);
    } catch {
      /* 清理失败不影响语义 */
    }
  }
  const stat = statSync(path);
  cache.set(sessionId, { mtimeMs: stat.mtimeMs, size: stat.size, file });
  // 每一次落盘都拨一代：读侧（foldUserState 的缓存）据此知道所有权可能已变，
  // 即使会话日志一条都没加。四个 mutation 入口都汇到这里，所以只需在这一处加。
  //
  // 按会话拨（issue #207）：全局那一枚仍然保留并一起递增——它只管"拿不到 sessionId 的
  // 调用方"（广播式失效），不会漏；而拿到 sessionId 的读侧只看自己那一枚，于是会话 A
  // 的投递不再作废会话 B 的 fold 缓存。
  sidecarGeneration += 1;
  sessionGenerations.set(sessionId, (sessionGenerations.get(sessionId) ?? 0) + 1);
}

function safeName(sessionId: string): string {
  return sessionId.replace(/[^A-Za-z0-9._-]/g, '_');
}

/** 生成稳定插件 uid（pause/resume 跨日志 id 变更）。 */
export function newTaskUid(): string {
  return globalThis.crypto?.randomUUID?.() ?? `uid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 记录（新增或覆盖）一条所有权；幂等。仅显式传入 `uid` 时写入稳定身份。
 *
 * `scheduledAt` 与 `uid`/`windowSeconds`/`attachments` **同一条保留语义**：不传就沿用旧条目
 * 里的值。这不是省事，是正确性——`pause` 回填 uid、`flush` 失败回滚这类「覆盖写」只关心
 * 一个字段，若把其余字段当 `undefined` 抹掉，宿主级扫描器（`src/expiry-sweeper.ts`）就会
 * 突然看不见这条提醒的到期时刻，而那正是「到点了却没人叫醒会话」的静默失败。
 */
export function recordOwnership(
  sessionId: string,
  id: string,
  delivery: UserScheduleDelivery,
  uid?: string,
  windowSeconds?: number,
  attachments?: readonly ScheduledAttachment[],
  scheduledAt?: number,
): OwnedEntry {
  const safeAttachments = sanitizeAttachments(attachments);
  const safeScheduledAt = validTimestamp(scheduledAt);
  if (typeof sessionId !== 'string' || sessionId.length === 0 || typeof id !== 'string' || id.length === 0) {
    const bare: OwnedEntry = {
      delivery,
      createdAt: Date.now(),
      ...(uid !== undefined ? { uid } : {}),
      ...(typeof windowSeconds === 'number' ? { windowSeconds } : {}),
      ...(safeAttachments !== undefined ? { attachments: safeAttachments } : {}),
      ...(safeScheduledAt !== undefined ? { scheduledAt: safeScheduledAt } : {}),
    };
    return bare;
  }
  const file = readFresh(sessionId);
  const entries: Record<string, OwnedEntry> = { ...file.entries };
  const nextUid = uid ?? entries[id]?.uid;
  const nextWindow = windowSeconds ?? entries[id]?.windowSeconds;
  // 附件与 uid/window 同语义：未显式传入时保留旧条目值，保证「pause 回填 uid」
  // 与「flush 失败回滚」等覆盖写不丢附件；显式传入（含 undefined 清空语义由
  // 调用方用 previousEntry?.attachments 表达）以传入值为准。
  const nextAttachments = attachments !== undefined ? safeAttachments : entries[id]?.attachments;
  const nextScheduledAt = safeScheduledAt ?? entries[id]?.scheduledAt;
  /**
   * 消化标记与 `scheduledAt` **反向**联动：显式写了新时刻（create / edit / resume /
   * 补偿重挂）就是「这条重新成为待投递」，标记必须清掉——留着它，扫描器就永远看不见
   * 这条提醒，那正是 #139 的镜像缺陷（一边是永不消化，一边是永不排上）。
   * 没写新时刻的覆盖写（pause 回填 uid 那一类）沿用旧值。
   */
  const nextDispatchedAt = safeScheduledAt === undefined ? entries[id]?.dispatchedAt : undefined;
  const entry: OwnedEntry = {
    delivery,
    createdAt: Date.now(),
    ...(nextUid !== undefined ? { uid: nextUid } : {}),
    ...(typeof nextWindow === 'number' ? { windowSeconds: nextWindow } : {}),
    ...(nextAttachments !== undefined ? { attachments: nextAttachments } : {}),
    ...(nextScheduledAt !== undefined ? { scheduledAt: nextScheduledAt } : {}),
    ...(nextDispatchedAt !== undefined ? { dispatchedAt: nextDispatchedAt } : {}),
  };
  entries[id] = entry;
  writeThrough(sessionId, { version: CURRENT_VERSION, entries, paused: file.paused ?? {} });
  return entry;
}

/**
 * 收窄一个「到期时刻」：只接受**有限且非负**的毫秒数。
 *
 * sidecar 可能在进程外被改坏（本层一贯把磁盘内容视作不可信输入，见 `sanitizeAttachments`）。
 * `NaN`/`Infinity`/负数/非数字一律当缺失——扫描器据此走「回算或跳过」，而不是把 `NaN`
 * 当到期时刻去比大小（那样比较恒为 false，条目会永远被判成"未到期"，也就是静默丢失）。
 */
function validTimestamp(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

/** 一条 sidecar 文件里挂着的全部所有权条目（扫描器用；只读）。 */
export interface SidecarSnapshot {
  /** 会话 id（文件名去 `.json`，可能已被清洗过）。 */
  readonly sessionId: string;
  readonly entries: Readonly<Record<string, OwnedEntry>>;
}

/** 扫描时单文件容量上限：超过这个尺寸的 sidecar 属异常，读它只会拖住整轮扫描。 */
const MAX_SIDECAR_BYTES = 8 * 1024 * 1024;

/**
 * 枚举**全部**会话的 sidecar 条目（宿主级到期扫描的数据源，issue #11b）。
 *
 * 这是本层唯一的「跨会话」读接口：扫描器不知道有哪些会话（冷启动时一个 agent 都没有，
 * 注册表里也就没有 root 可枚举），只能从持久化面自己枚举。两个失败面都**不抛**：
 *  - 目录读不了 → 返回空数组（首启/临时目录被删属正常）；
 *  - 单个文件读不了 / 坏了 → 跳过该文件并 `warn`，绝不让一个坏文件吃掉整轮扫描
 *    （「整轮失败」等于所有会话的提醒一起停摆，那正是要消灭的失败形态）。
 *
 * 返回值是快照：调用方可以边扫描边改，不会看到半更新。
 * @param warn - 告警出口（插件侧是 `ctx.logger.warn`；缺省走 console）。
 * @returns 每个可读 sidecar 的会话 id 与条目快照。
 */
export function listOwnershipSnapshots(warn?: (message: string) => void): readonly SidecarSnapshot[] {
  const notify = warn ?? ((message: string) => console.warn(`[dsh-later] ${message}`));
  const dir = stateDir();
  let names: readonly string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const snapshots: SidecarSnapshot[] = [];
  for (const name of names) {
    if (!name.endsWith('.json') || name.startsWith('.')) continue;
    const sessionId = name.slice(0, -'.json'.length);
    try {
      const path = join(dir, name);
      const stat = statSync(path);
      if (stat.size > MAX_SIDECAR_BYTES) {
        notify(`sidecar "${name}" 体积异常（${stat.size} 字节），本轮扫描跳过该会话。`);
        continue;
      }
      // 走 readFresh 而不是自己解析：缓存、损坏改名、附件收窄都在那一处，扫描面不该有
      // 第二套解析口径（两套口径迟早对同一份文件给出不同结论）。
      const file = readFresh(sessionId);
      if (Object.keys(file.entries).length === 0) continue;
      snapshots.push({ sessionId, entries: file.entries });
    } catch (error) {
      notify(
        `sidecar "${name}" 读取失败，本轮扫描跳过该会话: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
  return snapshots;
}

/**
 * 删掉一个会话的整份 sidecar（文件 + 进程内缓存）。
 *
 * 唯一调用方是扫描器的唤醒路径：`sessionPersistence.stat` 查无此会话（日志已不在），
 * sidecar 就是它留下的最后一件东西。借的是原生 Schedule 对「目标消失」的处理口径
 * （`deleteInactive()` / `archiveAdmission()`：任务随目标会话一起批删），不给一个
 * 再也不会被读到的文件留位置。
 *
 * 幂等：文件不存在返回 false。删除失败（权限等）保持原状——宁可多留一份，不虚报成功。
 * @param sessionId - 会话 id。
 * @returns 本次是否真的删掉了文件。
 */
export function discardSidecar(sessionId: string): boolean {
  if (typeof sessionId !== 'string' || sessionId.length === 0) return false;
  // 与 mirrorDueIndex 的空文件自删同口径：先摘缓存再 unlink，不拨 sidecarGeneration
  // （文件马上要没了，那一代没有任何读者受益）。
  cache.delete(sessionId);
  const file = fileOf(sessionId);
  if (!existsSync(file)) return false;
  try {
    unlinkSync(file);
    return true;
  } catch {
    return false;
  }
}

/** 撤销一条所有权；幂等（不存在时无操作）。 */
export function removeOwnership(sessionId: string, id: string): void {
  if (typeof sessionId !== 'string' || sessionId.length === 0 || typeof id !== 'string' || id.length === 0) return;
  const file = readFresh(sessionId);
  if (!Object.prototype.hasOwnProperty.call(file.entries, id)) return;
  const entries: Record<string, OwnedEntry> = { ...file.entries };
  delete entries[id];
  writeThrough(sessionId, { version: CURRENT_VERSION, entries, paused: file.paused ?? {} });
}

/**
 * 已消化条目的保留期：过了这个窗口就从索引里摘掉（issue #207）。
 *
 * 为什么**不能**在投递那一刻就删（#139 的修法选了"只标记、不出列"）：同一次派发里，
 * `rearmOneShot` 在 dispatch 之后还要按 id 回读这条的 `uid` / `windowSeconds` /
 * `attachments`——删早了，`every` 重排与一次性重挂就失去稳定身份。60s 远大于
 * 「append dispatch → reconcileDueIndex → rearmOneShot 回读」这一整段同步块（毫秒级），
 * 也远小于"下次有人再看这份索引"的量级，于是它既不会撞上回读，也不会永远堆着。
 *
 * 摘掉之后侧写文件里若一条不剩，`mirrorDueIndex` 会顺手把文件删掉（见那边的注释）：
 * 空文件既让扫描轮的 `statSync` 白付，也会在 `listOwnershipSnapshots` 里被跳过——
 * 留着它的唯一作用是让 `readdirSync` 的结果越来越长。
 */
const PRUNE_CONSUMED_AFTER_MS = 60_000;

/**
 * 把 fold 的端态镜像进索引面（issue #139 的唯一写入口）。
 *
 * ## 为什么需要一个专门的镜像函数
 *
 * 扫描器的到期视图只能读 sidecar（冷会话的日志读不到：`ctx.sessions.get` 按内核定义只
 * 返回 live 会话，而「要不要叫醒」的判定恰好发生在会话还冷的时候）。所以「投递真相同源」
 * 只能反过来落地：**由能读日志的那一方（runtime）在 dispatch 之后，把日志端态写回索引**。
 * 本函数就是那一处写回，它自己**不折日志、不推 occurrence**——端态由调用方从已有的 fold
 * 结果里取（本仓两条 fold 通道口径一致，见 `user-tools.ts` 的 `foldScheduleEventsCompat`
 * 与 `projection.ts`；再算第三遍就是这两个月最贵的那类错误）。
 *
 * 每个 id 只有两种端态：
 *  - `number` —— 日志里这条仍 active，它的下一次到期时刻（`every` 的 dispatch 已经把
 *    日志记录推到下一次，所以这个值天然是「下一次」）；
 *  - `undefined` —— 日志里已经没有它（一次性投完出列 / 被删除）⇒ 打消化标记。
 *
 * **只在真的不同时才落盘**：`driveOnce` 每轮都会调这里，无条件写会把 sidecar 变成
 * 每次投递一次的固定磁盘写，并且——更要紧的——每次 `writeThrough` 都拨一代
 * `sidecarGeneration`，而那是 fold 缓存的失效键，无条件写等于让 fold 缓存每轮自毁。
 * 未出现在 `targets` 里的条目**一律不动**：那是别的读者的条目，或本方无法判定的条目，
 * 保守跳过与 `resolveScheduledAt` 那一侧的「绝不猜」是同一条纪律。
 *
 * @param sessionId - 目标会话。
 * @param targets - 日志 id → 端态（见上）。
 * @returns 实际改动的条目数（`0` 表示没碰磁盘）。
 */
export function mirrorDueIndex(
  sessionId: string,
  targets: ReadonlyMap<string, number | undefined>,
): number {
  if (typeof sessionId !== 'string' || sessionId.length === 0) return 0;
  const file = readFresh(sessionId);
  // ⚠️ 空 `targets` 不再早退（issue #207）：空文件删除正落在"这个会话此刻没有任何要镜像
  // 的条目"那一支上。早退会让空 sidecar 永远留着（实测本机 26 个：`listOwnershipSnapshots`
  // 跳过它们，但每一轮扫描仍各付一次 `statSync`，而它们只会在磁盘上越积越多）。
  const entries: Record<string, OwnedEntry> = { ...file.entries };
  let changed = 0;
  for (const [id, target] of targets) {
    const entry = entries[id];
    // 条目不在索引里：它不属于本插件的提醒面（或已经被摘掉），没有任何东西可镜像。
    if (entry === undefined) continue;
    if (target === undefined) {
      // 已消化：补标记。已有标记（含被外部改坏成非法值的）不重复写盘；非法标记由
      // `readDueIndex` 按「没标过」处理，所以这里要把它改写成合法的，不能留着坏值。
      if (validTimestamp(entry.dispatchedAt) !== undefined) continue;
      entries[id] = { ...entry, dispatchedAt: Date.now() };
      changed += 1;
      continue;
    }
    const safe = validTimestamp(target);
    if (safe === undefined) continue; // 端态本身不可信 ⇒ 不动索引（宁可不镜像，也别写坏）
    if (safe === entry.scheduledAt && validTimestamp(entry.dispatchedAt) === undefined) continue;
    const { dispatchedAt: _stale, ...rest } = entry;
    entries[id] = { ...rest, scheduledAt: safe };
    changed += 1;
  }
  // 有界清理（issue #207）：条目只打标记、永不摘除，于是 D2 的代价从"一次"变成"永久"——
  // 一条长期会话每建一条提醒就永久多一行，本机实测 454 条里 103 条（22.7%）是已经投完的
  // 死重，而 `foldUserState` 把这些 id 全塞进 `owned`、投影 `init` 同样全收，`apply` 又对
  // 每个事件跑一次 `owned.includes(...)` ⇒ 会话寿命内 fold 退化 O(n²)。
  //
  // 只摘「早已消化」的：仍在 active 的 `every` 条目 `dispatchedAt` 会被下一次派发清掉
  // （`recordOwnership` 的显式 `scheduledAt` 规则），所以它们永远进不了这一支。
  const cutoff = Date.now() - PRUNE_CONSUMED_AFTER_MS;
  let pruned = 0;
  for (const [id, entry] of Object.entries(entries)) {
    const dispatchedAt = validTimestamp(entry.dispatchedAt);
    if (dispatchedAt === undefined || dispatchedAt >= cutoff) continue;
    delete entries[id];
    pruned += 1;
  }
  changed += pruned;
  const paused = file.paused ?? {};
  if (Object.keys(entries).length === 0 && Object.keys(paused).length === 0) {
    // 一条不剩（而且没有暂停留档）⇒ 文件本身就是死重：`listOwnershipSnapshots` 会跳过它，
    // 但每一轮扫描仍要为它付一次 `statSync`，而它永远不会再长回内容（实测本机 26 个）。
    //
    // 删之前**不再**写一份空表：那会多一次 rename + 一次 `sidecarGeneration`，而文件马上
    // 就要没了，那一代没有任何读者受益。并发面靠 `existsSync` 这一发收住——只在文件真的
    // 还在时才删，而不是"删完等下一次写重建"（同进程单线程，跨进程的另一个宿主 rename
    // 上来的是非空内容，`isEmpty` 就不成立了）。
    if (existsSync(fileOf(sessionId))) {
      try {
        unlinkSync(fileOf(sessionId));
        cache.delete(sessionId);
      } catch {
        /* 删不掉不影响语义（文件已空），下一轮还会再试。 */
      }
    }
    return changed;
  }
  if (changed === 0) return 0;
  writeThrough(sessionId, { version: CURRENT_VERSION, entries, paused });
  return changed;
}

/** 按 uid 找当前仍 active 的 schedule id（缺失 undefined）。 */
export function findScheduleIdByUid(sessionId: string, uid: string): string | undefined {
  if (typeof sessionId !== 'string' || sessionId.length === 0 || typeof uid !== 'string') return undefined;
  for (const [id, entry] of Object.entries(readFresh(sessionId).entries)) {
    if (entry.uid === uid) return id;
  }
  return undefined;
}

/** 全部暂停留档（uid → entry）。 */
export function allPaused(sessionId: string): Readonly<Record<string, PausedEntry>> {
  if (typeof sessionId !== 'string' || sessionId.length === 0) return {};
  return readFresh(sessionId).paused ?? {};
}

/** 一条暂停留档。 */
export function getPaused(sessionId: string, uid: string): PausedEntry | undefined {
  if (typeof sessionId !== 'string' || sessionId.length === 0 || typeof uid !== 'string') return undefined;
  return (readFresh(sessionId).paused ?? {})[uid];
}

/** 按暂停前 schedule id 找留档（pause 刚写完、投影 fold 见 delete 时用）。 */
export function findPausedByScheduleId(sessionId: string, scheduleId: string): PausedEntry | undefined {
  if (typeof sessionId !== 'string' || sessionId.length === 0 || typeof scheduleId !== 'string') return undefined;
  for (const entry of Object.values(readFresh(sessionId).paused ?? {})) {
    if (entry.lastScheduleId === scheduleId) return entry;
  }
  return undefined;
}

/** 写入/覆盖一条暂停留档。 */
export function recordPaused(sessionId: string, entry: PausedEntry): void {
  if (typeof sessionId !== 'string' || sessionId.length === 0 || typeof entry.uid !== 'string') return;
  const file = readFresh(sessionId);
  writeThrough(sessionId, {
    version: CURRENT_VERSION,
    entries: file.entries,
    paused: { ...(file.paused ?? {}), [entry.uid]: entry },
  });
}

/** 移除一条暂停留档；幂等。 */
export function removePaused(sessionId: string, uid: string): void {
  if (typeof sessionId !== 'string' || sessionId.length === 0 || typeof uid !== 'string') return;
  const file = readFresh(sessionId);
  const paused = { ...(file.paused ?? {}) };
  if (!Object.prototype.hasOwnProperty.call(paused, uid)) return;
  delete paused[uid];
  writeThrough(sessionId, { version: CURRENT_VERSION, entries: file.entries, paused });
}

/**
 * 测试辅助：只拨一个会话的缓存（不删文件）。
 *
 * 为什么需要它：`readFresh` 的失效判据是 `mtimeMs === … && size === …`。同一毫秒内以
 * **同样大小**覆写同一个文件时（容器 overlayfs 的 mtime 只有 ms 级，实测两次 stat 完全
 * 相等），缓存不会失效 —— 直接 `writeFileSync` 造 sidecar 的测试会读到旧内容。真实路径
 * 不受影响：进程内所有写都走 `writeThrough`（它同步更新缓存），外部改写不在本插件契约
 * 里。所以这是**夹具**需要的口子，不是运行期语义（运行期不该有人手动拨缓存）。
 * @param sessionId - 要失效的会话。
 */
export function invalidateCacheForTests(sessionId: string): void {
  cache.delete(sessionId);
}

/** 测试辅助：清空进程内缓存（不删文件）。 */
export function resetCacheForTests(): void {
  cache.clear();
  cachedDir = undefined;
  // 代数也一并清（issue #207 之后它是按会话的 Map，跨用例残留会让"改了 sidecar 就必须
  // 失效"那条断言在下一轮假绿：旧值比新值大，读侧以为没变）。
  sessionGenerations.clear();
}
