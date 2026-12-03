/**
 * 测试共享工具：从源码文本里抓一段的**类型安全**取法。
 *
 * ## 为什么需要它
 *
 * 本仓有大量「读源码文本 + 正则抠一段 + 断言那一段」的结构断言。写法一律是：
 *
 * ```js
 * const m = /\.ss-panel \{([\s\S]*?)\n\}/.exec(css);
 * assert.ok(m !== null, '应能找到 .ss-panel 规则');
 * return m[1];
 * ```
 *
 * 在 `strict` + `noUncheckedIndexedAccess` 下这有两处类型问题：
 *
 * 1. `assert.ok()` 声明的是 `asserts value`，**只能收窄标识符**，`m !== null` 这种
 *    属性/比较表达式收窄不了 —— 所以后面 `m[1]` 仍被当成可能为 null；
 * 2. `m[1]` 这类下标访问在 `noUncheckedIndexedAccess` 下是 `string | undefined`，
 *    直接传给 `assert.match()` / `.includes()` 就报 TS2345。
 *
 * 这两条都是**测试脚手架的机械噪音**，会淹没真问题。与其在每个文件里各写一次
 * `as RegExpExecArray`，不如把「抓不到就当场红」这件事收在这里：
 * `matchOnce()` 断言命中并返回 `RegExpExecArray`，`capture()` 再断言该捕获组存在
 * 并返回 `string`。失败信息仍带调用方给的 label，诊断质量不降。
 *
 * 这是**断言**，不是掩盖：`capture()` 在捕获组缺席时抛测试失败，与原来
 * `assert.ok(m !== null)` 的意图一致，只是把类型收窄一并做掉。
 *
 * @module tests/helpers/source-text
 */

/**
 * 执行正则并要求**必须命中**，返回 `RegExpExecArray`。
 *
 * @param pattern - 要在 `haystack` 里找的正则。
 * @param haystack - 源码文本。
 * @param label - 失败时写进断言消息的说明（例如「.ss-panel 规则」）。
 * @returns 命中的 `RegExpExecArray`（已断言非 null）。
 */
export function matchOnce(pattern: RegExp, haystack: string, label: string): RegExpExecArray {
  const match = pattern.exec(haystack);
  if (match === null) {
    // 用 throw 而不是 assert.ok：这里的用途是「拿不到就别往下走」，
    // 抛出的消息与原先 assert 的失败信息同形，node --test 会把它记成该用例失败。
    throw new Error(`源码里找不到：${label}（正则失配？）`);
  }
  return match;
}

/**
 * 执行正则并返回第 `group` 个捕获组的字符串。
 *
 * 捕获组缺席（含 `undefined`）按测试失败处理——与 `assert.ok(m !== null)` 的
 * 原意一致，只是同时把 `string | undefined` 收窄成 `string`。
 *
 * @param pattern - 要在 `haystack` 里找的正则。
 * @param haystack - 源码文本。
 * @param label - 失败时写进消息的说明。
 * @param group - 捕获组序号，默认 1。
 * @returns 该捕获组的内容（已断言存在）。
 */
export function capture(pattern: RegExp, haystack: string, label: string, group = 1): string {
  const value = matchOnce(pattern, haystack, label)[group];
  if (value === undefined) {
    throw new Error(`源码里的 ${label} 没有第 ${group} 捕获组内容（正则漏了分组？）`);
  }
  return value;
}
