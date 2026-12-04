/**
 * 语言作用域的**唯一实现**：一次调用钉一个 locale，跨 `await` 不串味。
 *
 * ## 为什么必须有它（架构评审 A-1）
 *
 * 本仓曾有**两套互不相通的栈**：`user-tools.ts` 的 `hostLocaleStack`（工具面）与
 * `schedule-parser.ts` 的 `localeStack`（命令面）。同一进程里两边可以停在不同的
 * 语言上，而「回执该用哪种语言」的判据是「此刻栈顶是什么」——于是出现了两类错：
 *
 *  - **跨 await 串味**：宿主的 `CommandService.execute` 逐调用独立 `await`，两个标签页
 *    同时发 `/later` 就是真并发。A 压 en → 挂起 → B 压 zh → A 恢复后读到 B 的 zh。
 *    回执语言随机跳、不报错（安静失败，最难查）。
 *  - **口径分叉**：命令层包着工具层时，内层读到外层强加的语言，遮蔽它自己本该取的那份。
 *
 * 病根是**用一个进程级栈表达「这次调用属于哪种语言」**——栈只能描述「此刻谁在最上面」，
 * 描述不了「哪一次调用」。所以合并后的实现从栈换成 `AsyncLocalStorage`：它按**异步调用链**
 * 保存值，一次 `run()` 覆盖该链上全部 `await` 之后的部分，链与链之间互不可见。
 * 一个输入（语言 id），一个落点（本模块），一处判据（{@link currentLocale}）。
 *
 * ## 为什么 body 拿到的是钉住的字典，而不是「再读一次作用域」
 *
 * 跨 await 的读写路径（读改写事务体排在微任务里）在旧实现下踩过 issue #197：入口
 * `return` 那个 promise 之后 `finally` 立刻弹栈，事务体起跑时栈已空 ⇒ 回执恒为中文。
 * `AsyncLocalStorage` 已经消除了这个时间差，但**显式把字典交到 body 手上**仍然保留：
 * 它让「这段代码用哪种语言」在签名上可见，读代码的人不必去追「此刻作用域里是什么」。
 * 语言是这次调用的属性，不是某种全局环境——值随调用走，这才是正确的形状。
 *
 * 仍然不引入「按 agent / 按会话」的 locale 缓存：语言是**人**的属性，可在任意两颗调用
 * 之间改变；把它绑到长生命周期对象上，只会把「此刻人类选了哪门语言」冻结成旧值。
 *
 * ## 回退链（一处，所有消费方同源）
 *
 * `undefined` 的 locale 有两种含义，必须区分：
 *  - **入口没传**（`withHostLocale(undefined)` / 命令 handler 的 `getLocale()` 拿不到值）：
 *    沿用**当前作用域**的语言。命令层已经钉了 en，它调用的工具层就不该翻回 zh——
 *    那正是「命令面英文、工具面中文」的分叉。
 *  - **整个作用域都没进**（测试直接调导出函数、后台路径）：回退 `zh`，即 v1 的默认
 *    语言，历史断言逐字不变。
 *
 * {@link enterLocale} 保留「`undefined` 一律按 zh」的旧语义：它是兼容旧调用点的
 * 强制进入口，调用方明确表示「从这里开始是哪个语言」，不该猜。
 *
 * @module dsh-later/locale-scope
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { hostDictFor, hostFormat } from './strings.js';
import type { HostUIKey } from './locales/host.js';

/**
 * 当前异步调用链的语言 id。
 *
 * 存 `undefined` 而不是删键，是为了让「没进过作用域」与「进了但语言未知」共用同一个
 * 读法：两者对回退链的结果相同（都落到 zh），区分它们没有消费方。
 */
const scope = new AsyncLocalStorage<string | undefined>();

/** 一次调用钉住的文案来源：字典 + 渲染器都取自**进调用那一刻**的语言。 */
export interface HostText {
  readonly dict: ReturnType<typeof hostDictFor>;
  /** 无参键的回执文案。 */
  readonly t: (key: HostUIKey) => string;
  /** 带 `{name}` 占位符的回执文案。 */
  readonly tf: (key: HostUIKey, params: Record<string, string | number>) => string;
}

/**
 * 在入口处钉一份文案来源（`undefined` 同样回退 zh，与 `hostDictFor` 同规则）。
 *
 * 不做 `isLocaleId` 收窄：字典本来就自带回退（未收录的 id 落到 zh），而**时间格式化**
 * 那侧（`formatRelative` / `formatAbsolute`）只认 8 个 id，由 `activeLocale()` 在边界
 * 上归一。两套机制读同一个原始值、各自归一，才不会出现「文案英文、相对时间中文」。
 */
export function hostTextFor(locale: string | undefined): HostText {
  const dict = hostDictFor(locale);
  return {
    dict,
    t: (key) => dict[key],
    tf: (key, params) => hostFormat(dict[key], params),
  };
}

/**
 * 当前作用域的语言 id；没进过作用域返回 `undefined`（调用方据此回退 zh）。
 */
export function currentLocale(): string | undefined {
  return scope.getStore();
}

/**
 * 进入一个语言作用域，返回退出函数（幂等）。
 *
 * 用 `enterWith` + 还原而不是 `run`：这个入口的契约是「调用方自己掌握作用域边界」
 * （`const exit = enterCommandLocale(locale); try { … } finally { exit() }`），
 * 它的作用域必须覆盖调用方**同一段代码**里的后续语句，而不是只包住一个回调。
 * 还原值是**进入前**的存储，所以嵌套进入退出后回到外层，不会把外层一起清掉。
 *
 * ⚠️ 新代码优先用 {@link withLocaleScope}：这个入口作用域靠调用方配对释放，
 * 而 `run` 的形状让「进入」与「体」在语法上不可分，忘记弹栈这件事在语法层面就不成立。
 * @param locale - 强制进入的语言；`undefined` 按 zh（旧语义，见模块头）。
 */
export function enterLocale(locale: string | undefined): () => void {
  const previous = scope.getStore();
  scope.enterWith(locale ?? 'zh');
  let exited = false;
  return () => {
    // 幂等：`finally` 与可能的二次调用都安全。
    if (exited) return;
    exited = true;
    scope.enterWith(previous);
  };
}

/**
 * 在指定语言的作用域里跑 `body`，并把钉住的 {@link HostText} 交给它。
 *
 * **非 async、`try` 里直接 `return body(text)`**：`scope.run` 返回的就是 body 的返回值，
 * 没有额外一层 `finally` 需要等 promise 落定——作用域的边界与 body 的调用边界重合。
 * 写成 `async` + `await` 会把「退出作用域」推到 promise 之后，而在旧栈实现里那意味着
 * 作用域跨着留在某个 locale 上（并发调用互相串味的正主）；`AsyncLocalStorage` 下它不会
 * 串味，但仍然会把 body 之后那段调用方代码的语言也一起改掉。
 *
 * `locale` 为 `undefined` 时**沿用当前作用域**（见模块头的回退链），不是翻回 zh。
 * @param locale - 宿主 locale 服务的 active id；`undefined` 表示本入口没指定。
 * @param body - 作用域内要跑的逻辑；拿到本调用钉住的 {@link HostText}。
 */
export function withLocaleScope<T>(
  locale: string | undefined,
  body: (text: HostText) => T,
): T {
  const pinned = locale ?? currentLocale() ?? 'zh';
  const text = hostTextFor(pinned);
  return scope.run(pinned, () => body(text));
}

/**
 * 清空作用域（仅供测试在用例之间复位）。
 *
 * 不导出成产品 API：生产路径一律走 {@link withLocaleScope} 的 `run` 边界。
 * 之所以需要它，是因为测试进程里多个用例共用同一个模块实例，前一条用例若未配对的
 * `enterLocale` / 未捕获异常，会把语言泄漏给后面的用例，那种失败最难查。
 */
export function resetLocaleScopeForTest(): void {
  scope.enterWith(undefined);
}
