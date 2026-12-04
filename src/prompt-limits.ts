/**
 * 用户工具的**入参校验层**：提示字符上限策略，与 `user_schedule_create` 的三选一校验
 * （含时区、`at` 文法归一化、时长上下界、`every_seconds` 地板）。
 *
 * 本文件从 `user-tools.ts` 拆出（**纯搬运，逐字未改**）。这一层全是**无状态纯函数**：
 * 不碰 I/O、不碰事务、不读 sidecar。它唯一的隐式输入是当前语言作用域，那是
 * `locale-scope.ts` 的实现，本文件只经 `user-errors.ts` 的 `hostT` / `hostTf` 读它。
 *
 * ## 为什么默认语言仍是「无作用域 ⇒ zh」
 *
 * `validatePrompt` / `validateCreateInput` 是导出的纯函数，测试按**中文字面量**断言
 * message；把 locale 做成必填形参会让每条断言都得带上 locale，而且「某个调用点忘了传」
 * 不会编译期报错，只会悄悄退回中文 —— 正是那次要修的缺陷。所以未进作用域时按 zh 渲染，
 * 那是「测试直接调用」的语境，也是 v1 的默认语言。**这条默认值跟着代码一起搬**，
 * 不因为换了文件而变。
 *
 * ## 为什么这些常量/类型也搬到这里
 *
 * `PromptLimits` / `DEFAULT_MAX_PROMPT_CHARS` / `UserScheduleCreateInput` 是校验层的
 * 输入输出形状；`DEFAULT_MAX_SCHEDULES` 不是，它留在 `user-tools.ts`。`user-tools.ts`
 * 与 `schedule-parser.ts` 仍按**原来的路径**（`./user-tools.js`）import 它们，
 * 由 `user-tools.ts` 再导出，导出名逐字不变。
 *
 * @module dsh-later/prompt-limits
 */

import { MAX_AFTER_SECONDS, MIN_EVERY_SECONDS } from './due.js';
import { epochFromLocal } from './smart-window.js';
import {
  canonicalInstantString,
  canonicalLocalClock,
  canonicalLocalDate,
  detectTimeZone,
} from './time-utils.js';
import type { UserScheduleError } from './user-errors.js';
import { hostT, hostTf } from './user-errors.js';

/**
 * 经过 trim 后允许的默认最大提示字符数（P0：注入防护的保守下限）。
 *
 * 当 settings 中 `allowLongPrompts=false` 时此值始终生效；为 `true` 时
 * 由 `maxPromptChars` 字段接管实际字符上限。用户必须显式 opt-in 才解除
 * 该硬上限——保持默认安全的姿态。
 */
export const DEFAULT_MAX_PROMPT_CHARS = 1000;

/** 用户工具的提示字符上限策略（来自插件 settings）。 */
export interface PromptLimits {
  /** 是否解除 `DEFAULT_MAX_PROMPT_CHARS` 硬上限；未开启时 maxChars 始终等于默认值。 */
  readonly allowLong: boolean;
  /** 当前允许的最大字符数（已根据 allowLong 解析过）。 */
  readonly maxChars: number;
}

/**
 * 从 settings 解析出实际生效的 PromptLimits。
 * 容错非法值（NaN / 负数 / 非数）回落 DEFAULT_MAX_PROMPT_CHARS。
 */
export function resolvePromptLimits(settings: {
  readonly allowLongPrompts?: boolean;
  readonly maxPromptChars?: number;
} | undefined): PromptLimits {
  const allowLong = settings?.allowLongPrompts === true;
  const raw = settings?.maxPromptChars;
  const valid = typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 && Math.floor(raw) === raw;
  if (allowLong && valid) return { allowLong: true, maxChars: raw };
  return { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS };
}

/** 单条提示的字符校验（纯函数）。返回 trim 后的字符串或闭包错误。 */
export function validatePrompt(
  raw: unknown,
  limits: PromptLimits,
): { ok: true; value: string } | UserScheduleError {
  const prompt = typeof raw === 'string' ? raw : '';
  const trimmed = prompt.trim();
  if (trimmed.length === 0) {
    return { ok: false, code: 'invalid_prompt', message: hostT().errToolPromptEmpty };
  }
  if (trimmed.length > limits.maxChars) {
    return {
      ok: false,
      code: 'invalid_prompt',
      message: hostTf('errToolPromptTooLong', { maxChars: limits.maxChars }),
    };
  }
  return { ok: true, value: trimmed };
}

/** `user_schedule_create` 的规范化输入。 */
export interface UserScheduleCreateInput {
  readonly prompt: string;
  readonly time_zone: string;
  readonly after_seconds?: number;
  readonly at?: string | { readonly date: string; readonly time: string; readonly time_zone: string };
  readonly every_seconds?: number;
}

/** 校验 `user_schedule_create` 参数（纯函数，含 TRIM 非空、长度、三选一）。
 *
 * `limits` 可选：未传时回落到 `DEFAULT_MAX_PROMPT_CHARS`（保持向后兼容）；
 * 命令与工具的注册路径会按当前 settings 传入实际 limits，校验消息会反映
 * 当前生效的字符上限（与模型可见的 tool description 同步）。
 */
export function validateCreateInput(
  input: unknown,
  limits: PromptLimits = { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS },
): { ok: true; value: UserScheduleCreateInput } | UserScheduleError {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, code: 'invalid_rule', message: hostT().errToolCreateNotObject };
  }
  const args = input as Record<string, unknown>;
  const promptResult = validatePrompt(args['prompt'], limits);
  if (!promptResult.ok) return promptResult;
  const trimmed = promptResult.value;
  const selectorCount =
    Number(args['after_seconds'] !== undefined) +
    Number(args['at'] !== undefined) +
    Number(args['every_seconds'] !== undefined);
  if (selectorCount !== 1) {
    return {
      ok: false,
      code: 'invalid_selector',
      message: hostT().errToolSelectorExactlyOne,
    };
  }
  const time_zone =
    typeof args['time_zone'] === 'string' && (args['time_zone'] as string).length > 0
      ? (args['time_zone'] as string)
      : // P1-8：时区可选——缺省用检测到的会话时区，降低模型/客户端漏传导致的失败。
        detectTimeZone();
  if (!isValidIanaZone(time_zone)) {
    return { ok: false, code: 'invalid_time_zone', message: hostT().errToolTimeZoneInvalid };
  }
  /**
   * `at` 走「**规范化后**再交给上游」，而不是原样透传（issue #76）。
   *
   * 上游 `createAtScheduleRecord` 的文法比这里严得多：本地时间必须两位小时 + 必带秒，
   * 绝对串必须 `T` 分隔 + 显式 `Z`/`±HH:mm`。而面板 `<input type="time">` 的原生输出是
   * `HH:mm`，模型也常写 `9:00:00` —— 过去原样透传的结果是**上游抛一句英文文法错**
   * （`Local at requires date YYYY-MM-DD and time HH:mm:ss …`），用户只看到「自定义时间有问题」，
   * 而插件自己的预览层（`epochFromLocal`）却判这些形状合法：同一个时刻，预览 OK、提交必挂。
   *
   * 三条规矩：
   *  1. **只补拼法，不猜语义**：补秒、`9:00` → `09:00:00`、空格分隔 → `T`、`+0800` → `+08:00`
   *     都不改变所指时刻；而**没有偏移**的串一律拒绝——替用户猜时区得到的是静默错值，
   *     比一次可读的拒绝坏得多。
   *  2. **畸形形状在这里就拒**，并给中文、可执行的文案；不要让上游的英文文法错成为用户所见。
   *  3. 交给上游的 `at` 只有本函数产出的这一份（多余键一并收掉：上游要求本地对象**恰好**
   *     `date`/`time`/`time_zone`，夹带别的键同样是一句英文拒绝）。
   */
  let atNormalized: UserScheduleCreateInput['at'];
  if (args['at'] !== undefined) {
    const at = args['at'];
    if (typeof at === 'string') {
      atNormalized = canonicalInstantString(at);
      if (atNormalized === undefined) {
        return {
          ok: false,
          code: 'invalid_rule',
          message: hostT().errToolAtNeedsZone,
        };
      }
    } else if (typeof at === 'object' && at !== null && !Array.isArray(at)) {
      const obj = at as Record<string, unknown>;
      if (typeof obj['date'] !== 'string' || typeof obj['time'] !== 'string' || typeof obj['time_zone'] !== 'string') {
        return { ok: false, code: 'invalid_rule', message: hostT().errToolAtObjectMissing };
      }
      const date = canonicalLocalDate(obj['date']);
      if (date === undefined) {
        return { ok: false, code: 'invalid_rule', message: hostT().errToolAtBadDate };
      }
      const time = canonicalLocalClock(obj['time']);
      if (time === undefined) {
        return {
          ok: false,
          code: 'invalid_rule',
          message: hostT().errToolAtBadTime,
        };
      }
      if (!isValidIanaZone(obj['time_zone'])) {
        return { ok: false, code: 'invalid_time_zone', message: hostT().errToolAtTimeZoneInvalid };
      }
      // 形状对了还要问「这个墙钟在这一天真的存在吗」：夏令时前拨会跳过一段钟面
      // （America/New_York 2026-03-08 02:30 就没有）。上游同样拒，但给的是英文
      // `The local at time does not exist in the selected time zone.`。在这里拦一道，
      // 用户看到的就是一句中文；更重要的是**预览层用的就是同一个 `epochFromLocal`**，
      // 于是「面板不让选 ⇔ 提交被拒」也同源了。
      if (epochFromLocal(date, time, obj['time_zone']) === undefined) {
        return {
          ok: false,
          code: 'invalid_rule',
          message: hostTf('errToolAtLocalGap', {
            date,
            time,
            timeZone: String(obj['time_zone']),
          }),
        };
      }
      atNormalized = { date, time, time_zone: obj['time_zone'] };
    } else {
      return { ok: false, code: 'invalid_rule', message: hostT().errToolAtShape };
    }
  }
  /**
   * 数值上界：`after_seconds` / `every_seconds` 都要拦。
   *
   * 为什么不能只依赖上游：上游把这两个数直接折成 epoch，超出 `Date` 合法区间
   * （约 ±8.64e15 ms）后 `toISOString()` 会**抛 `RangeError`**，这条链路上没有一处
   * try 住它 —— `/schedule +999999999999m` 与工具传 `after_seconds: 1e15`
   * 是同一个洞的两个入口。上界与解析器共用 `MAX_AFTER_SECONDS`，避免两边漂移。
   */
  const maxDays = Math.floor(MAX_AFTER_SECONDS / 86400);
  const tooLong = (): UserScheduleError => ({
    ok: false,
    code: 'invalid_rule',
    message: hostTf('errToolAfterTooLong', { maxDays }),
  });
  for (const key of ['after_seconds', 'every_seconds'] as const) {
    const raw = args[key];
    if (raw === undefined) continue;
    // 形状错（非正整数 / 0 / 负数 / NaN / 无穷）与「太长」是**两种错误**，
    // 文案也要分开：否则用户填 `-5` 会被告知「延时太长」，摸不着头脑。
    if (typeof raw !== 'number' || !Number.isFinite(raw) || !Number.isInteger(raw) || raw <= 0) {
      return { ok: false, code: 'invalid_rule', message: hostT().errToolAfterBadNumber };
    }
    if (raw > MAX_AFTER_SECONDS) return tooLong();
  }
  /**
   * `every_seconds` 的**地板**单独判：`after_seconds` 没有下限（「10 秒后提醒我」是
   * 合理用例，也是 README 演示），而固定间隔是**持续成本**，必须有准入下限。
   *
   * 为什么不交给上游的 `createEveryScheduleRecord`：上游那条地板在 0.1.7-rc.2 前后
   * 从 300 掉到 60（见 `MIN_EVERY_SECONDS` 的注释），跟它走 = 同一次调用在不同内核上
   * 结论不同，而 8 门字典早写着 ≥300。取严一侧，本仓自己兜。
   *
   * 与上一条用**两个** code/键：`frequency_too_high`（`errFrequencyTooHigh`）说的正是
   * 「频率太高」，而复用 `invalid_rule` 会让用户以为形状写错了。
   */
  const everyRaw = args['every_seconds'];
  if (typeof everyRaw === 'number' && Number.isInteger(everyRaw) && everyRaw < MIN_EVERY_SECONDS) {
    return { ok: false, code: 'frequency_too_high', message: hostT().errFrequencyTooHigh };
  }

  return { ok: true, value: { prompt: trimmed, time_zone, ...remainingSelectors(args, atNormalized) } };
}

/**
 * 挑出三选一的 selector。
 *
 * `at` 收**规范化后的值**（第二个入参）而不是 `args['at']`：规范化只发生在这里一次，
 * 下游 `buildScheduleRecord` 拿到的必然满足上游文法。
 */
function remainingSelectors(
  args: Record<string, unknown>,
  at: UserScheduleCreateInput['at'],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (args['after_seconds'] !== undefined) out['after_seconds'] = args['after_seconds'];
  if (at !== undefined) out['at'] = at;
  if (args['every_seconds'] !== undefined) out['every_seconds'] = args['every_seconds'];
  return out;
}

/** 校验 IANA 时区（与 dsh-schedule canonicalize 同源，容错）。 */
export function isValidIanaZone(value: string): boolean {
  if (typeof value !== 'string' || value.length === 0) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
