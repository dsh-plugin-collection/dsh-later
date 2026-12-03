/**
 * 占位符替换与「按 locale 取字典」的唯一实现 —— 宿主侧与客户端**共用一份**。
 *
 * ## 这个模块为什么存在
 *
 * 三套字典（`locales/host.ts` 的宿主文案、`client/locales/ui.ts` 的 dock/面板文案、
 * `client/locales/settings.ts` 的设置卡文案）各自带着一份逐字相同的 `format` 占位符
 * 替换实现，以及两份同构的「未收录 id 回退 zh」选择函数。三份副本之间没有任何差异，
 * 也不存在「将来会分化」的理由：`{name}` 语法是宿主 locale 服务本来就认的插值语法，
 * 它属于**跨作用域的协议**，不是某一套字典的私事。
 *
 * 所以合并成这里一份，三处改为 import 并各自保留原有导出名（导出面不变，调用方零改动）。
 *
 * ## 零依赖是硬约束，不是风格
 *
 * `client/presence.ts` 当初**主动复制**过一份 `formatTemplate`，理由写在它的注释里：
 * 那个模块要保持零依赖（它是纯逻辑模块，被 `tests/` 用 `loadTranspiledTree` 单独转译
 * 加载，也算客户端 bundle 的一部分）。本模块要消掉那份副本，就必须让那个理由继续成立：
 * 这里**只允许 `import type`**——类型在编译期被擦除，运行时不会产生任何额外模块引用，
 * 于是 `presence.ts` 引它之后仍然是零运行时依赖的叶子。
 *
 * ⚠️ 往这里加任何值导入都会让「零依赖」名不副实，并让 presence 的独立性打折扣 ——
 * 那正是这份副本当初存在的原因。要加依赖，先回去看 `presence.ts` 里保留下来的那段说明。
 *
 * ## 为什么 `pickDict` 收的是「整张表 + id」而不是「一门字典」
 *
 * 三套字典各自的单门类型不同（宿主是 `{ [K in keyof typeof zh]: string }`，客户端是
 * `SchedStrings`，设置卡是 `SettingsStrings`），但**外层容器的形状完全一致**：一个
 * `Record<LocaleId, T>`。泛型抽的就是这个共同形状，因此三处调用都不需要转型，也不
 * 会把三套键集类型搅在一起。
 *
 * @module dsh-later/locale-format
 */

import type { LocaleId } from './locales/locale-id.js';

/**
 * 把 `{name}` 占位符替换为参数值。
 *
 * 语义（三条，都是三份既有实现的逐字语义，改动等于改产品面）：
 *  1. 只认 `{` + 一个及以上 `\w`（字母/数字/下划线）+ `}`，即正则 `\{(\w+)\}`；
 *  2. 参数里**有**这个名字 → 换 `String(value)`（数字直接转字符串，不做本地化）；
 *  3. 参数里**没有** → 原样留下 `{name}`（不删、不置空、不抛错）。
 *
 * 未闭合的 `{`、`{}`、含空格的 `{ a }` 都不是占位符，原样不动；重复占位符各处理各的。
 *
 * ⚠️ 「参数里有没有」沿用 `in`（不是 `hasOwnProperty`）：`in` 会命中原型链的字面量
 * 转换。这是三份既有实现的行为，本模块只做搬运、不顺手收紧——收紧会改变
 * `toString` / `constructor` 这类键的渲染结果。
 *
 * @param template - 模板串（通常来自字典）。
 * @param params - 该模板的参数（数字会被转成字符串）。
 * @returns 替换后的串；缺失的参数以 `{name}` 原样保留。
 */
export function formatPlaceholders(
  template: string,
  params: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in params ? String(params[key]) : `{${key}}`,
  );
}

/**
 * 按 locale id 从一张 `LocaleId → 字典` 的表里取一门；未收录 id 回退中文。
 *
 * 回退规则是既有语义（宿主与客户端两处历来同规则，见两处原 `hostDictFor` / `dictFor`
 * 的注释）：宿主 locale 服务的 active id 类型是 `string`（允许 `addLanguage` 注册任意
 * id），本插件只认自己收录的 8 门，其余（含拿不到 locale 服务的 `undefined`）一律回退
 * `zh` —— v1 默认语言，也是本仓所有测试断言的基准。
 *
 * ## 判据为什么是「表里有没有这个键」，而不是再拿一份 `LOCALE_IDS` 比对
 *
 * `dicts` 的声明类型是 `Record<LocaleId, T>`：**8 门必须齐全**，缺一门是 tsc 报错。
 * 三处调用方传的都是就地写全的对象字面量，所以「表里有这个键」与「`isLocaleId` 判真」
 * 在这三处逐字等价（`pickDict` 与原实现用 28 个 id 场景逐条对比过）。
 *
 * 这样本模块不必**值导入** `locales/locale-id.ts`，零依赖得以成立。
 *
 * ⚠️ 代价是一条**不变量**：`dicts` 必须是全表。若哪天真要放过一张缺门的表，
 * 两侧就不再等价了（原式会返回 `undefined`，本式会回退 `zh`）——那时请改成按
 * `LOCALE_IDS` 比对，并接受多出来的一条值导入。这三处调用点都在本仓内，没有
 * 跨包调用方，不变量守得住。
 *
 * @typeParam T - 单门字典的类型（三套字典各不相同）。
 * @param dicts - 完整 8 门字典表（键集即 `LOCALE_IDS`，缺门不可表示）。
 * @param id - 候选 locale id（可为 `undefined`：locale 服务缺席）。
 * @returns 该语言字典；未收录回退 `zh` 那一门。
 */
export function pickDict<T>(dicts: Record<LocaleId, T>, id: string | undefined): T {
  const known = id !== undefined && Object.prototype.hasOwnProperty.call(dicts, id);
  return dicts[known ? (id as LocaleId) : 'zh'];
}
