/**
 * `/schedule` 与 `/later` 的时间文法：一句时间写法 → 1..N 个具体的未来时刻。
 *
 * ## 为什么单独成文件
 *
 * 解析器是**纯函数**：输入是「时间写法 + now + 时区 + 长度上限」，输出是落定时刻或
 * 一句可读回执，不碰会话日志、不碰插件运行时、不做任何 I/O。它原先与命令通道
 * （7 条 `CommandDefinition`、handler 注册、载荷归一）挤在 `commands.ts` 里，
 * 两个职责的 churn 互相踩：解析修复是本仓最集中的一类改动，每轮却要在那个 1800 行的
 * 文件里穿行一遍命令注册代码。拆开后本文件可独立演进、独立被 `tests/` 的解析用例覆盖，
 * 命令层只剩「归一载荷 → 调工具 → 拼回执」。
 *
 * ## 依赖面
 *
 * import 匹配器（`time-matcher.ts`：归一化 / 扫描 / 语法）与词典（`time-words.ts`）、
 * 时间工具（`time-utils.ts` / `smart-window.ts`）与时长常量（`due.ts` 的 `MAX_AFTER_SECONDS`）；
 * 另有两个符号留在
 * `user-tools.ts`（`isValidIanaZone` 的时区守卫、`DEFAULT_MAX_PROMPT_CHARS` 的缺省上限）
 * ——它们无状态、不反向 import 本模块，所以 `user-tools → schedule-parser → user-tools`
 * 不成环（ESM 允许，命令层在模块求值阶段也不读对方的值）。`user-tools` 若将来反过来
 * import 解析器，这条边就成了真环，届时该把那两个符号挪到 `time-utils` / `domain`。
 *
 * **不** import `commands.ts` —— 那个方向必然成环（命令层要 import 解析器）。语言作用域
 * 也不是本模块私有的状态：实现住在 `locale-scope.ts`，与 `user-tools.ts` 共用同一份，
 * 见下方那段注释。命令层从本模块 import `tr` / `tf` / `activeLocale` 渲染自己的回执，
 * 于是「文案从哪张字典取」只有一份实现。
 *
 * @module dsh-later/schedule-parser
 */
import { addLocalDays, epochFromLocal, localDateOf, localFieldsOf } from './smart-window.js';
import type { TextLocale } from './time-utils.js';
import { hostDictFor, hostFormat } from './strings.js';
import { DEFAULT_MAX_PROMPT_CHARS, isValidIanaZone } from './user-tools.js';
import type { PromptLimits } from './user-tools.js';
import { matchTimeExpr, normalizeForMatch } from './time-matcher.js';
import type { AtTargetSpec, ChainStep, Target } from './time-matcher.js';
import { MAX_AFTER_SECONDS } from './due.js';
import type { HostUIKey } from './locales/host.js';
import { isLocaleId } from './locales/locale-id.js';
import {
  currentLocale,
  enterLocale,
  resetLocaleScopeForTest,
} from './locale-scope.js';

/**
 * 本模块读语言的入口：实现住在 `locale-scope.ts`，与 `user-tools.ts` **同一份**。
 *
 * ## 为什么曾有两套栈，以及为什么那样是错的
 *
 * 这里原先有一个私有 `localeStack`，`user-tools.ts` 另有一个 `hostLocaleStack`，
 * 两个模块各持一份「活动语言」。当时的理由是「避免反向 import / 各持一份责任边界清楚」，
 * 那个理由只说对了一半：**责任边界清楚 ≠ 状态可以有两份**。同一个进程里，「命令面读到
 * 的 en」与「工具面读到的 zh」可以并存，而两边的回执都按各自那份渲染——用户看到的是
 * 一段英文里夹一句中文，且没有任何断言会红。
 *
 * 更贵的是它掩盖了并发缺陷：栈只能回答「此刻谁在最上面」，回答不了「这次调用属于哪种
 * 语言」。两个标签页同时发 `/later` 时，A 压 en、挂起、B 压 zh、A 恢复后读到 B 的 zh，
 * 回执语言随机跳。现在语言由 `AsyncLocalStorage` 按**异步调用链**保存，这两个问题在
 * 实现层面一起消失。
 *
 * ## 为什么解析器这边不需要自己「进入作用域」
 *
 * `parseScheduleInput` 的 `options.locale` 仍然会进入作用域（它可以从工具/测试直接调用，
 * 那里没有外层作用域），这个入口保留原样。而 `parseScheduleSpec` 依赖**调用方**已经
 * 进好作用域：它是旧调用方的兼容面，自己没有任何 locale 形参，凭空选一门语言反而会
 * 遮蔽外层（旧实现正是踩了这个：词表回退 zh、回执读外层，于是 de 作用域下 `morgen 9 Uhr`
 * 被中文词表拒掉，再回一句举着德语示例的「格式不认识」）。
 *
 * ⚠️ `tr()` / `tf()` / `activeLocale()` 只在**同步**段里读：作用域随异步链走，跨 `await`
 * 不会串味，但把「此刻语言」存进变量再跨 await 使用，读到的是那次调用自己的语言——
 * 正确，只是没有额外收益。回执要跨异步边界时，走 `withLocaleScope` 钉住的字典。
 */
export const currentCommandLocale = currentLocale;
export const enterCommandLocale = enterLocale;
export const resetCommandLocaleForTest = resetLocaleScopeForTest;

/**
 * 当前作用域下**已校验**的语言 id。
 *
 * 字典与时间格式化是两套机制：`hostDictFor` 自己会回退，而 `formatRelative` 的
 * `locale` 形参只认这 8 个 id，传进去一个未收录的串会落到「非 en 即中文」分支。
 * 所以在边界上先归一，两套机制读同一个值，不会出现「文案英文、相对时间中文」。
 */
export function activeLocale(): TextLocale {
  const id = currentCommandLocale();
  return isLocaleId(id) ? id : 'zh';
}

/** 当前作用域的宿主字典。 */
export function tr(): ReturnType<typeof hostDictFor> {
  return hostDictFor(currentCommandLocale());
}

/**
 * 按当前作用域渲染一条带占位符的回执。
 *
 * 用 `{name}` 占位符而**不是**模板字符串拼接：拼接把语序固化进代码（中文
 * 「{date} 的 {hhmm} 在 {timeZone} 不存在」与德语「{date} {hhmm} gibt es in
 * {timeZone} nicht」语序相反），那正是多语言最常见的错法。参数名逐字保留，
 * 位置由各语言译文自己决定。
 */
export function tf(key: HostUIKey, params: Record<string, string | number> = {}): string {
  return hostFormat(tr()[key], params);
}

/** `parseScheduleSpec` 的结果。 */
export type ParsedScheduleSpec =
  | { ok: true; kind: 'after'; afterSeconds: number }
  | { ok: true; kind: 'at'; at: { date: string; time: string; time_zone: string }; epoch: number }
  | { ok: false; error: string };

/**
 * `parseScheduleInput` 的结果：时间目标 + 剩余内容。
 *
 * `targets` 恒为 1..MAX_OCCURRENCES 个未来时刻：单条写法就是 1 个；
 * `+1h*3` / `+1h+30m` 这类多次写法给出多个，由命令层展开成同等数量的任务。
 *
 * ## `target` 与 `targets[0]` 的关系（契约，不是巧合）
 *
 * `target` 是 `targets[0]` 的**别名**，为多次写法落地之前的旧调用方保留：那时一次
 * 只可能有一个目标，字段就叫 `target`。加 `targets` 以后两个字段同时存在，
 * 于是多了一条没人写下来的约定 —— 它由 `tests/occurrences.test.mjs` 的
 * 「target 恒等于 targets[0]」那条断言钉着，改成不等价就会立刻红。
 *
 * 生产代码只用 `targets`（命令 handler 按它逐条建任务）；`target` 只被测试与旧调用方读。
 * 之所以不删：它在对外导出的类型里，删掉是 breaking change；而保留一个"必须是另一个
 * 字段首元素"的冗余字段，代价是**必须有一条断言守住**，否则某次重构只更新一侧，
 * 两个字段会在无声处指向不同时刻。这条注释与那条断言是同一个决定的两半。
 */
export type ParsedScheduleInput =
  | {
      ok: true;
      target: ResolvedTarget;
      targets: readonly ResolvedTarget[];
      content: string;
    }
  | { ok: false; error: string };

/** 语法开关（来自 settings.advancedSyntax）。 */
export interface ScheduleSyntaxOptions {
  /**
   * 高级语法（Beta）是否可用。
   *
   * `undefined` 与 `true` 都按开启处理——只有显式 `false` 才关闭，
   * 与 schema 的 `default(true)` 及旧调用方（不传第三参）的行为一致。
   */
  readonly advancedSyntax?: boolean;
  /**
   * 用户界面语言，决定**接受哪些自然语言时间写法**（`src/time-words.ts`）。
   *
   * 不是界面文案：它只影响「这个写法认不认」，不影响任何显示字符串。
   * 缺省（`undefined`）回退中文，与 `hostDictFor` 的回退同规则 —— 旧调用方行为不变。
   *
   * ⚠️ 刻意**不**做成「8 门全认」：让德语用户写 `mot` 时不会被法语 `mot` 抢走，
   * 也让错误提示能说清「你这门语言支持哪些写法」。
   */
  readonly locale?: string;
}

/** 该时间写法是否属于高级语法（等间隔重复 / 相对序列 / 绝对锚点序列）。 */
function isMultiForm(target: Target): boolean {
  return target.kind === 'repeats' || target.kind === 'sequence' || target.kind === 'chain';
}

/** 一次命令最多展开出的任务条数（`+1h*11`、11 段序列一律拒绝）。 */
export const MAX_OCCURRENCES = 10;

/**
 * 多次写法下相邻两次之间的最小间隔（秒）。
 *
 * 只约束「多次」：单条 `/later +5s` 是既有合法用法（README 演示与测试都依赖它），
 * 不因这道地板失效。`every` 的 ≥300s 口径在本仓 `MIN_EVERY_SECONDS`（`due.ts`，不随
 * 内核代次漂）；多次写法走的是
 * 「展开成 N 条 one-shot」，不经过 `every`，所以这里自带一道 60s 防护，
 * 免得 `+1s*10` 一行命令把 dock 刷成瀑布。
 */
export const MIN_OCCURRENCE_INTERVAL_SECONDS = 60;

/** 把已落定的目标折算成 epoch 毫秒（after 相对 `now`，at 直接取解析出的时刻）。 */
function epochOfTarget(target: ResolvedTarget, now: number): number {
  return target.kind === 'after' ? now + target.afterSeconds * 1000 : target.epoch;
}

/**
 * 多次写法的校验+展开结果。
 */
type OccurrenceExpansion = { ok: true; segments: readonly number[] } | { ok: false; error: string };

/**
 * 校验并展开「重复 / 序列」写法；不是多次写法时返回 undefined（走原单条路径）。
 *
 * 语义（产品决策）：
 * - 首次落在第一个间隔之后：`+1h*3` → t+1h、t+2h、t+3h；
 * - 序列**链式累加**：`+1h+1h+0.5h` → t+1h、t+2h、t+2.5h（表达「提前 2h→1h→30m」的梯度催办）；
 * - 展开成 N 条 one-shot（`after`），而不是 1 条 `every`：宿主 `EveryScheduleRecord`
 *   没有次数字段，而 one-shot 天然带 pause/resume、行内编辑、单条取消、到点自动清理，
 *   且时刻锚定可预测，不会因会话忙碌而漂移。
 */
function expandOccurrences(target: Target): OccurrenceExpansion | undefined {
  if (target.kind !== 'repeats' && target.kind !== 'sequence') return undefined;

  // ⚠️ `tooMany` / `tooTight` 是**被拼进别的句子**的半句（`重复次数过多（N 次）。{detail}`），
  // 所以它们自己也是带占位符的模板，而不是先拼好的成品串——把 `MAX_OCCURRENCES`
  // 直接插进模板，`{max}` 就永远填不上。
  const tooMany = tf('parseOccurrencesTooMany', { max: MAX_OCCURRENCES });
  const tooTight = tf('parseOccurrencesTooTight', { minSeconds: MIN_OCCURRENCE_INTERVAL_SECONDS });

  if (target.kind === 'repeats') {
    const { baseSeconds, count } = target;
    if (!Number.isInteger(count) || count < 1) {
      return { ok: false, error: tr().parseRepeatNotPositive };
    }
    if (count > MAX_OCCURRENCES) {
      return { ok: false, error: tf('parseRepeatTooMany', { count, detail: tooMany }) };
    }
    if (count > 1 && baseSeconds < MIN_OCCURRENCE_INTERVAL_SECONDS) return { ok: false, error: tooTight };
    return { ok: true, segments: Array.from({ length: count }, () => baseSeconds) };
  }

  const { segments } = target;
  if (segments.length > MAX_OCCURRENCES) {
    return { ok: false, error: tf('parseSegmentsTooMany', { count: segments.length, detail: tooMany }) };
  }
  if (segments.some((seconds) => seconds < MIN_OCCURRENCE_INTERVAL_SECONDS)) return { ok: false, error: tooTight };
  return { ok: true, segments };
}

/** 目标解析结果（时间 → 具体时刻/时长的落定）。 */
type ResolvedTarget =
  | { kind: 'after'; afterSeconds: number }
  | { kind: 'at'; at: { date: string; time: string; time_zone: string }; epoch: number };
type TargetResolution =
  | { status: 'ok'; target: ResolvedTarget }
  | { status: 'error'; error: string };

/** 把 matchTimeExpr 的原始匹配落定为具体目标（含日期推算与越界校验）。 */
function resolveTarget(t: Target, now: number, timeZone: string): TargetResolution {
  if (t.kind === 'after') {
    return { status: 'ok', target: { kind: 'after', afterSeconds: t.afterSeconds } };
  }
  // 多次写法在 parseScheduleInput 里已展开成 N 个目标，不该走到这里；
  // 这条分支只为收窄下面的 `at` 联合（真到了这里就是调用顺序写错了）。
  if (t.kind === 'repeats' || t.kind === 'sequence' || t.kind === 'chain') {
    return { status: 'error', error: tr().parseInternalUnhandled };
  }

  // 范围校验
  if ((t.month !== undefined && (t.month < 1 || t.month > 12)) ||
      (t.day !== undefined && (t.day < 1 || t.day > 31)) ||
      t.hour > 23 || t.minute > 59) {
    return { status: 'error', error: tr().parseInvalidField };
  }

  const hhmm = `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
  const epochOf = (date: string): number | undefined => {
    const e = epochFromLocal(date, `${hhmm}:00`, timeZone);
    return e === undefined || Number.isNaN(e) ? undefined : e;
  };
  const atOk = (date: string): TargetResolution => ({
    status: 'ok',
    target: { kind: 'at', at: { date, time: `${hhmm}:00`, time_zone: timeZone }, epoch: epochOf(date) as number },
  });

  // 显式完整日期（含年）
  if (t.year !== undefined && t.month !== undefined && t.day !== undefined) {
    const date = `${String(t.year).padStart(4, '0')}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
    // ⚠️ 这里只算**一次** epoch：旧实现先 `epochOf(date)` 判存在性、再 `epochOf(date)` 判
    // 是否已过、`atOk()` 里又算第三遍。同一个日期要三次 `Intl` 投影，纯浪费。
    const epoch = epochOf(date);
    if (epoch === undefined) return { status: 'error', error: tr().parseDateNotExist };
    if (epoch <= now) return { status: 'error', error: tr().parseTimePassed };
    return atOk(date);
  }

  // 显式月日（今年，已过则明年）
  if (t.month !== undefined && t.day !== undefined) {
    const thisYear = localFieldsOf(now, timeZone).year;
    // ⚠️ 失败原因要分开报：`2月30日`、`4月31日` 这类**日期本身不存在**的写法，
    // 两年都 `epochOf → undefined`，旧实现统一落到 `parseTimePassed`，于是用户看到
    // 「目标时间已过去」——他改时刻没用，问题在日期。`parseInvalidField` 又不能直接复用
    // （那个键还承担「13 月」「15:61」这类越界数值），所以新增一个键。
    let sawAnyRealDate = false;
    for (const y of [thisYear, thisYear + 1]) {
      const date = `${y}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
      const epoch = epochOf(date);
      if (epoch === undefined) continue;
      sawAnyRealDate = true;
      if (epoch > now) return atOk(date);
    }
    // 两年都解不出日期 ⇒ 「这个月日本身不存在」；否则只是「今年已过、明年也被挤掉」
    // 这种罕见的双重失败，仍按「已过去」报。
    return {
      status: 'error',
      error: sawAnyRealDate ? tr().parseTimePassed : tr().parseDateNotExist,
    };
  }

  // 今天/明天/后天/大后天（显式指定，不自动顺延）
  //
  // ⚠️ 日期必须由**日历加法**得到，不能写 `localFieldsOf(now + n*86400_000, tz)`。
  // 那个式子把「n 天后」理解成「n*24 小时后」，而夏令时切换当天只有 23 小时
  // （秋季回拨那天 25 小时）：跨过春令时那一刻之后，读出来的日期已经跳到后天，
  // 于是 `明天9点` 在 America/Los_Angeles 上会排成**后天**的 9 点。
  // `addLocalDays` 在纯日历域里做加法，与时区无关，不受这类切换影响。
  if (t.dayOffset !== undefined) {
    const date = addLocalDays(localDateOf(now, timeZone), t.dayOffset);
    const epoch = epochOf(date);
    if (epoch === undefined) return { status: 'error', error: tr().parseTimeUnresolvable };
    if (epoch <= now) return { status: 'error', error: tr().parseTimePassedToday };
    return atOk(date);
  }

  // 仅时刻：从今天起顺延，最多 7 天
  //
  // 同上：走日历加法而不是 `now + add*86400_000`。顺延窗口是「今天起 8 个日历日」，
  // 而不是「8 * 24 小时之内」——后者在夏令时那天会少一天或跨过一天，
  // 表现为用户在 23:59 写 `00:30` 却拿到**后天**的时刻。
  const base = localDateOf(now, timeZone);
  for (let add = 0; add < 8; add += 1) {
    const date = add === 0 ? base : addLocalDays(base, add);
    const epoch = epochOf(date);
    if (epoch !== undefined && epoch > now) return atOk(date);
  }
  return { status: 'error', error: tr().parseTimeUnresolvable };
}

/** 锚点序列的落定结果。 */
type ChainResolution = { ok: true; targets: ResolvedTarget[] } | { ok: false; error: string };

/**
 * 把锚点序列落定成 N 个**绝对墙钟时刻**（`at` 目标）。
 *
 * 落点用 `at` 而不是 `after` 秒数是刻意的：`9:00+1d+1d` 必须三天都落在 9:00，
 * 而按 86400 秒累加在 `America/Los_Angeles`、`Europe/London` 这类有夏令时的时区
 * 会漂成 8:00/10:00。代价是 `at` 任务不支持面板的「暂停」（暂停只认 after），
 * 单条取消、行内编辑、到点自动清理照常可用。
 */
function resolveChain(
  chain: { anchor: AtTargetSpec; steps: readonly ChainStep[] },
  now: number,
  timeZone: string,
): ChainResolution {
  const landed = resolveTarget(chain.anchor, now, timeZone);
  if (landed.status === 'error') return { ok: false, error: landed.error };
  if (landed.target.kind !== 'at') return { ok: false, error: tr().parseAnchorNotAbsolute };

  const targets: ResolvedTarget[] = [landed.target];
  let date = landed.target.at.date;
  let time = landed.target.at.time;
  let epoch = landed.target.epoch;

  for (const step of chain.steps) {
    if (step.kind === 'duration') {
      if (step.days > 0) {
        date = addLocalDays(date, step.days);
        const shifted = epochFromLocal(date, time, timeZone);
        if (shifted === undefined) {
          return {
            ok: false,
            error: tf('parseDstSkipped', {
              date,
              hhmm: time.slice(0, 5),
              timeZone,
            }),
          };
        }
        epoch = shifted;
      }
      if (step.seconds > 0) {
        // 瞬时累加：「一小时后」就是 3600 秒后，墙钟跟着走——跨夏令时时这正是预期
        epoch += step.seconds * 1000;
        date = localDateOf(epoch, timeZone);
        const f = localFieldsOf(epoch, timeZone);
        time = `${String(f.hour).padStart(2, '0')}:${String(f.minute).padStart(2, '0')}:00`;
      }
    } else {
      // 绝对时刻步：把上一次落点当 now 交给 resolveTarget，于是「该时刻今天已过就顺延到
      // 明天」这条既有规则自动作用在每一步上（23:00+01:00 → 次日 01:00）。
      const next = resolveTarget(step.target, epoch, timeZone);
      if (next.status === 'error') return { ok: false, error: next.error };
      if (next.target.kind !== 'at') return { ok: false, error: tr().parseChainStepInvalid };
      date = next.target.at.date;
      time = next.target.at.time;
      epoch = next.target.epoch;
    }
    targets.push({ kind: 'at', at: { date, time, time_zone: timeZone }, epoch });
  }
  return { ok: true, targets };
}

/**
 * 落点上界的**唯一**校验点（`after` 与 `at` 都过这里）。
 *
 * ## 为什么必须集中在一处
 *
 * 产生 `after` 的路径有三条（单条 `resolveTarget`、`repeats` 展开、`sequence` 累加），
 * 产生 `at` 的路径有四五条（显式年、月日顺延、日偏移、时刻顺延、锚点序列）；
 * 逐条拦必然漏。这里是它们**全部汇合之后**、返回之前，一次覆盖。
 *
 * ## 不拦的后果是抛异常，不是给错误
 *
 * `+999999999999m` 折出来的 epoch 超出 `Date` 的合法区间（约 ±8.64e15 ms），
 * 下游 `toISOString()` 抛 `RangeError`，而那条链路上没有任何一处 try 住它。
 * 详见 `MAX_AFTER_SECONDS` 的注释。
 *
 * ## 为什么 `at` 也要拦（原先只拦了 `after`）
 *
 * `at` 侧从来**没有**上界：`9999-12-31 23:59` 能建成（≈291 万天后），而相对时长的
 * 口径是 100 年 —— 同一条产品规则（"最长能排多久"）在两半上取值不同，用户只会
 * 在切到写具体日期时才撞到它。现在两种落点用同一个上界、同一句回执。
 *
 * @param targets - 已落定的目标（1..MAX_OCCURRENCES 个）。
 * @param now - 解析基准时刻（`at` 用它折算剩余天数）。
 * @returns 超界时的回执文本；全部合法返回 undefined。
 */
function upperBoundViolation(targets: readonly ResolvedTarget[], now: number): string | undefined {
  for (const target of targets) {
    if (target.kind === 'after') {
      if (target.afterSeconds > MAX_AFTER_SECONDS) return tf('parseAfterTooLong', { maxDays: Math.floor(MAX_AFTER_SECONDS / 86400) });
      continue;
    }
    // `at`：按「目标时刻距 now 的毫秒差」折算成秒，与 `after` 同一个尺子。
    // 负值（已过去）不在此处判——那条由 resolveTarget 的分支各自报「已过去」。
    const remainingSeconds = (target.epoch - now) / 1000;
    if (remainingSeconds > MAX_AFTER_SECONDS) return tf('parseAfterTooLong', { maxDays: Math.floor(MAX_AFTER_SECONDS / 86400) });
  }
  return undefined;
}

/**
 * 解析 `/schedule` 与 `/later` 的完整输入：开头的时间表达式 + 剩余内容。
 *
 * 支持格式（示例）：
 *  - `+30m` `+1h30m` `+90s` `+1w`
 *  - `30分钟后` `半小时后` `两小时后` `1天以后`
 *  - `1532` `15:32` `15：32` `15时32分` `9点` `9点半`
 *  - `明天 15:32` `后天9点` `大后天 10:00`
 *  - `8月21日 15:32` `08-21 15:32`
 *  - `2026-08-21 15:32` `0821-1532` `20260821-1532`
 *  - 等间隔重复：`+1h*3` `+30m×2` `两小时后x3次` → t+1h、t+2h、t+3h
 *  - 链式序列：`+1h+1h+0.5h` → t+1h、t+2h、t+2.5h（梯度催办）
 *
 * 多次写法一律展开成 N 条 `after` 一次性任务（不是 1 条 `every`），理由见
 * {@link expandOccurrences}。上限 `MAX_OCCURRENCES`，多次写法的最小间隔
 * `MIN_OCCURRENCE_INTERVAL_SECONDS`。
 *
 * `limits` 可选：未传时回落到 `DEFAULT_MAX_PROMPT_CHARS=1000`，错误文案里
 * 的字符数与 settings 实际生效值一致。
 */
export function parseScheduleInput(
  raw: string,
  now: number,
  timeZone: string,
  limits: PromptLimits = { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS },
  options: ScheduleSyntaxOptions = { advancedSyntax: true },
): ParsedScheduleInput {
  /**
   * 传了 `options.locale` 就**进入语言作用域**，让函数体里所有 `tr()` / `tf()` 用对语言。
   *
   * 为什么需要这一步：本函数里几十处错误回执都走 `tr()`，而 `tr()` 读的是**当前作用域**，
   * 不是 `options.locale` 这个形参。命令 handler 那侧有 `withLocale` 包着所以没问题，但
   * **从工具或测试直接调本函数**时作用域是空的 ⇒ 回退中文，于是传了 `locale: 'de'`
   * 仍然吐中文提示。这里补上，作用域与 `options.locale` 就一致了。
   *
   * 用 `try/finally` 还原：本函数可重入（`parseScheduleSpec` 也会调解析逻辑），
   * 漏退出会让后续调用带着上一次的语言。
   */
  const exitLocale = options.locale === undefined ? undefined : enterCommandLocale(options.locale);
  try {
    // 时区守卫：本函数是**导出的纯函数**，对外契约是「返回 ok:false + 一句可读回执」。
    // 但 `Intl.DateTimeFormat` 对非法时区会抛 `RangeError`（"Invalid time zone specified"），
    // 而它是在 `localFieldsOf` 里被间接调用的 —— 于是任何一句带日期的写法都会把异常
    // 泄给调用方（命令 handler 那侧没有 try，会变成一次未捕获的失败）。
    // 放在入口守卫一次，而不是让 `epochFromLocal` 也 try 一遍：这一层不需要知道
    // "时区怎么用"，只需要保证"非法输入不出这个函数"。
    if (!isValidIanaZone(timeZone)) {
      return { ok: false, error: tf('parseTimeZoneInvalid', { timeZone }) };
    }
    return parseScheduleInputIn(raw, now, timeZone, limits, options);
  } finally {
    exitLocale?.();
  }
}

/** `parseScheduleInput` 的本体（语言作用域已由外层进入）。 */
function parseScheduleInputIn(
  raw: string,
  now: number,
  timeZone: string,
  limits: PromptLimits,
  options: ScheduleSyntaxOptions,
): ParsedScheduleInput {
  const norm = normalizeForMatch(raw);
  if (norm.text.trim().length === 0) return { ok: false, error: tr().parseUsage };

  const matched = matchTimeExpr(norm.text, options.locale);
  if (matched === undefined) {
    return {
      ok: false,
      error:
        tr().parseUnrecognized,
    };
  }

  // 时段词与 24 小时制打架（`下午15点`）：匹配层只负责发现，回执在这里取文案。
  if (matched.ok === 'conflict') {
    return { ok: false, error: tr().parseInvalidField };
  }

  // 残片守卫：时间写法「没被吞干净」的形态（`15:32*3`、`+1h+1h*2`、`+1h*3号楼`）。
  // 旧版正则的负向断言放过了 `*` 与 `+`，于是这类输入被静默解析成「单条 +1h，
  // 内容里带着 *3」——用户以为设了 3 次，实际只收到一条乱码提醒。宁可报错。
  // 现在由匹配层回答（`residual`）：形状判据从黑名单正则换成「后面还跟着时间 token 吗」。
  if (matched.residual) {
    return {
      ok: false,
      error:
        tr().parseDanglingSuffix,
    };
  }

  // Beta 开关：多次写法可关。**关闭 ≠ 回到旧行为**——旧行为是静默建成一条乱码任务，
  // 那是 bug，不在可回退的功能面里；这里只把它从"展开成 N 条"降级为"明确拒绝"。
  if (options.advancedSyntax === false && isMultiForm(matched.target)) {
    return { ok: false, error: tr().parseAdvancedDisabled };
  }

  const occurrences = expandOccurrences(matched.target);
  if (occurrences !== undefined && !occurrences.ok) return { ok: false, error: occurrences.error };

  let targets: readonly ResolvedTarget[];
  if (matched.target.kind === 'chain') {
    const { steps } = matched.target;
    if (steps.length + 1 > MAX_OCCURRENCES) {
      return { ok: false, error: tf('parseChainTooMany', { count: steps.length + 1, max: MAX_OCCURRENCES }) };
    }
    const chain = resolveChain(matched.target, now, timeZone);
    if (!chain.ok) return { ok: false, error: chain.error };
    // 相邻落点的最小间隔：`9:00+1s` 这类瞬时步会绕过时长段的地板，在这里兜住
    for (let index = 1; index < chain.targets.length; index += 1) {
      const prev = chain.targets[index - 1] as ResolvedTarget;
      const cur = chain.targets[index] as ResolvedTarget;
      const gapSeconds = (epochOfTarget(cur, now) - epochOfTarget(prev, now)) / 1000;
      if (gapSeconds < MIN_OCCURRENCE_INTERVAL_SECONDS) {
        return {
          ok: false,
          error: tf('parseGapTooTight', {
            gapSeconds: Math.round(gapSeconds),
            minSeconds: MIN_OCCURRENCE_INTERVAL_SECONDS,
          }),
        };
      }
    }
    targets = chain.targets;
  } else if (occurrences !== undefined) {
    const expanded: ResolvedTarget[] = [];
    let cumulative = 0;
    for (const seconds of occurrences.segments) {
      cumulative += seconds;
      expanded.push({ kind: 'after', afterSeconds: cumulative });
    }
    targets = expanded;
  } else {
    const resolved = resolveTarget(matched.target, now, timeZone);
    if (resolved.status === 'error') return { ok: false, error: resolved.error };
    targets = [resolved.target];
  }

  /**
   * 时长上界的**唯一**校验点。
   *
   * 为什么放在这里而不是各条构造 `after` 的分支里：产生 `after` 的路径有三条
   * （单条 `resolveTarget`、`repeats` 展开、`sequence` 累加），逐条拦容易漏；
   * 而这里是它们**全部汇合之后**、返回之前，一次覆盖。
   *
   * 不拦的后果是抛异常而不是给错误：`+999999999999m` 折出来的 epoch 超出 `Date` 的
   * 合法区间（约 ±8.64e15 ms），下游 `toISOString()` 抛 `RangeError`，而那条链路上
   * 没有任何一处 try 住它。详见 `MAX_AFTER_SECONDS` 的注释。
   */
  const outOfRange = upperBoundViolation(targets, now);
  if (outOfRange !== undefined) return { ok: false, error: outOfRange };

  // 正文从**原文**切：归一化只用于匹配（NFKC 会改长度，偏移由 `rawSlice` 记住）。
  const content = norm.rawSlice(matched.consumed).trim();
  // ⚠️ 这条与 `user-tools.ts` 的 `errToolPromptEmpty` 是**同一句话的两处实现**：
  // 前者给 `/schedule`、`/later` 的解析器，后者给工具。故意不合并成一次调用，
  // 因为两条路径的语言作用域是各自进入的（见文件头 localeStack 注释）。
  if (content.length === 0) return { ok: false, error: tf('parseContentEmpty') };
  if (content.length > limits.maxChars) {
    return { ok: false, error: tf('parseContentTooLong', { chars: limits.maxChars }) };
  }

  return { ok: true, target: targets[0] as ResolvedTarget, targets, content };
}

/**
 * 兼容旧签名：解析纯时间描述（不含内容），**只支持单条**。
 *
 * 多次/序列写法会被明确拒绝：本函数的消费方（GUI 单次通道）一次只能落一条记录，
 * 静默取第一条等于把用户的「3 次」吃掉。
 */
export function parseScheduleSpec(spec: string, now: number, timeZone: string): ParsedScheduleSpec {
  // 同 {@link parseScheduleInput} 的时区守卫：这个导出面同样是纯函数契约。
  if (!isValidIanaZone(timeZone)) {
    return { ok: false, error: tf('parseTimeZoneInvalid', { timeZone }) };
  }
  const norm = normalizeForMatch(spec);
  // ⚠️ 词表必须与回执走同一个语言作用域。
  //
  // 旧实现这里是 `matchTimeExpr(s)`，词表回退 zh，而错误回执 `tr()` 读当前作用域 ——
  // 于是 de 作用域下 `morgen 9 Uhr` 被 zh 词表拒掉，再回一句**德语**的
  // `parseUnrecognizedSpec`。那句德语提示里列的示例（`in 30 Minuten`、`morgen 9 Uhr`）
  // 恰恰是解析器自己在那个作用域下不认的：提示承诺了做不到的写法。
  // `parseScheduleInput` 一直是正确的（它显式传 `options.locale`），
  // 只有这个兼容入口漏了这一步。
  const matched = matchTimeExpr(norm.text, currentCommandLocale());
  if (matched === undefined) {
    return { ok: false, error: tr().parseUnrecognizedSpec };
  }
  if (matched.ok === 'conflict') {
    return { ok: false, error: tr().parseInvalidField };
  }
  const occurrences = expandOccurrences(matched.target);
  if (occurrences !== undefined && !occurrences.ok) return { ok: false, error: occurrences.error };
  if (matched.target.kind === 'chain') {
    return {
      ok: false,
      error: tr().parseSpecChainOnly,
    };
  }
  if (occurrences !== undefined && occurrences.segments.length > 1) {
    return {
      ok: false,
      error: tr().parseSpecMultiOnly,
    };
  }
  const resolved = resolveTarget(matched.target, now, timeZone);
  if (resolved.status === 'error') return { ok: false, error: resolved.error };
  // 上界与 `parseScheduleInput` 共用同一个校验点：这个导出面也是对外契约，
  // 不拦的话 `parseScheduleSpec('+999999999999m')` 会回 `{ok:true}` 而下游
  // `toISOString()` 抛 RangeError（实测过）。
  const outOfRange = upperBoundViolation([resolved.target], now);
  if (outOfRange !== undefined) return { ok: false, error: outOfRange };
  if (norm.rawSlice(matched.consumed).trim().length > 0) {
    return { ok: false, error: tr().parseUnrecognizedSpec };
  }
  if (resolved.target.kind === 'after') {
    return { ok: true, kind: 'after', afterSeconds: resolved.target.afterSeconds };
  }
  return { ok: true, kind: 'at', at: resolved.target.at, epoch: resolved.target.epoch };
}
