/**
 * `styles.ts` 的 CSS 提取与规则解析（两份看守共用）。
 *
 * 为什么要有这个模块：`dock-official-css` 与 `reminder-row-official-css` 断言的是
 * **同一个东西** —— `src/client/styles.ts` 里那个数组拼出来、真正注入浏览器的 CSS。
 * 提取口径错过一次就别再错过第二次：
 *
 *  - 只取**数组元素**（带引号的行），注释不算规则。`styles.ts` 的就地注释会引用被判据
 *    断言的写法，在原文上跑正则等于「注释里提到过就算绿」；
 *  - 剥掉 `/* … *\/` 注释块后再解析；
 *  - 用花括号配对扫描而不是逐行状态机：`@keyframes` 的帧体里也有花括号，逐行写法会先把
 *    帧收成顶层规则，再让后面的真实规则错位；
 *  - **保留 `@media` 嵌套**：「hover 规则在不在媒体查询里」这类判据压平成一排规则就永远
 *    读不到（判据会退化成「文件里有没有这串字符」）。
 *
 * 与 `tests/helpers/hover-capture.mjs` 同一层：都是给看守供料的纯函数，不进产物。
 * @module tests/helpers/css-rules
 */
import assert from 'node:assert/strict';

/** 一条规则：选择器（单条选择器）、声明体、以及它所在的 `@media` 前导（顶层是 `null`）。 */
export interface Rule {
  /** 单条选择器（逗号分隔的选择器组会被拆成多条同名规则）。 */
  selector: string;
  /** 声明体（原样，未归一空白）。 */
  body: string;
  /** 所在 `@media` 的前导文本（如 `hover: hover`）；不在媒体查询里则为 `null`。 */
  media: string | null;
}

/** 取 `styles.ts` 里 CSS 数组的字符串元素，拼成注入浏览器的 CSS，并剥掉注释块。 */
export function cssFrom(source: string): string {
  return source
    .split('\n')
    .filter((line) => /^\s*['"]/.test(line))
    .map((line) => {
      const text = line.trim().replace(/,$/, '');
      const quote = text[0];
      return (quote === "'" || quote === '"') && text.length > 1 && text.endsWith(quote)
        ? text.slice(1, -1)
        : text;
    })
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, ' ');
}

/**
 * 把 CSS 拆成 {@link Rule} 列表，**保留 `@media` 嵌套关系**。
 * @param css - {@link cssFrom} 的输出。
 * @returns 规则列表；花括号不闭合时直接断言失败（解析器取不到完整规则表）。
 */
export function parseRules(css: string): Rule[] {
  const rules: Rule[] = [];
  /** 未闭合的容器（`@media` / `@keyframes` 等 at-rule）前导栈。 */
  const containers: string[] = [];
  /** 当前规则：选择器 + 体起点 + 建立时所在的媒体前导。 */
  let open: { selectors: string; bodyStart: number; media: string | null } | null = null;
  /** 上一个 `{` / `}` 之后的位置，用于取当前规则的「前导」（选择器或 at-rule）。 */
  let segmentStart = 0;

  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === '{') {
      const prelude = css.slice(segmentStart, i).trim();
      if (/^@media/i.test(prelude)) {
        containers.push(prelude.replace(/^@media\s*/i, '').trim());
        open = null;
      } else if (prelude.startsWith('@')) {
        // `@keyframes` / `@supports` 一类：内容不是我们要的规则，整段跳过匹配。
        containers.push(prelude);
        open = null;
      } else {
        open = { selectors: prelude, bodyStart: i + 1, media: containers.length > 0 ? lastMedia(containers) : null };
      }
      segmentStart = i + 1;
    } else if (ch === '}') {
      if (open !== null) {
        const body = css.slice(open.bodyStart, i).trim();
        for (const selector of open.selectors.split(',')) {
          rules.push({ selector: selector.trim(), body, media: open.media });
        }
        open = null;
      } else {
        containers.pop();
      }
      segmentStart = i + 1;
    }
  }

  assert.equal(containers.length, 0, 'styles.ts 的 CSS 花括号未闭合（解析器取不到完整规则表）');
  assert.equal(open, null, 'styles.ts 的 CSS 有未闭合的规则体（解析器取不到完整规则表）');
  return rules;
}

/** 最内层的 `@media` 前导（`@media (hover: hover)` → `hover: hover`）。 */
function lastMedia(containers: string[]): string | null {
  for (let i = containers.length - 1; i >= 0; i -= 1) {
    const value = containers[i];
    if (value !== undefined && !value.startsWith('@')) return value.replace(/^\(|\)$/g, '').trim();
  }
  return null;
}

/** 规则声明体的空白归一（`a: b;  c: d` → `a: b; c: d`）。 */
export const norm = (body: string): string => body.replace(/\s+/g, ' ').trim();

/** 取某条声明的值（`gap: 10px;` → `10px`）；没有该声明则返回 `undefined`。 */
export function declOf(body: string, prop: string): string | undefined {
  const match = new RegExp(`${prop}:\\s*([^;]+);`).exec(body);
  return match?.[1]?.trim();
}