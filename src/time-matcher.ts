/**
 * 时间文法的**匹配层**：归一化 → 最长匹配扫描 → 语言无关语法。
 *
 * ## 为什么从 `schedule-parser.ts` 拆出来
 *
 * 解析器原先把「归一化、词法、语法」揉在十几条互相重叠的正则里：字形变体要复制进
 * 每条正则（`点`/`點`/`時`/`时`），单位靠 alternation 匹配（`分钟?` 会先吃掉 `分`，
 * 把 `鐘後` 剩给正文），正文从归一化串上切（归一化改了什么正文就变什么）。issue #16
 * 的繁体输入、以及 `30分鐘後` 内容被污染，都是这三件事挤在一起的果。
 *
 * 拆成三层之后每层只回答一个问题：
 *
 *  1. **归一化**（{@link normalizeForMatch}）：NFKC + 少量折叠表，把全角/兼容字符折成
 *     半角，并记住**每个归一化字符来自原文哪一段**（`rawSlice`）。正文永远从原文切，
 *     于是「归一只折算语法字符、正文原样保留」从约定变成结构事实。
 *  2. **扫描**（{@link scanAt} + 词典索引）：逐位置做**最长匹配**——`分鐘` 是一个完整
 *     词条，`分` 永远不可能抢先；繁简、异体、缩写都是同一词条的 `forms`（见
 *     `time-words.ts`），扫描器不认识「中文」，只认识语义原子。
 *  3. **语法**（{@link matchTimeExpr}）：token 流上的递归下降，产生式与语言无关：
 *
 * ```
 * expr     = relChain | relSingle | chain
 * relChain = '+' duration ('+' duration)* (repeat)?
 * relSingle= relPrefix? (num | half) unit suffixAfter? (repeat)?
 * chain    = at ('+' (duration | at))*
 * at       = day? date? period? clock
 * clock    = num clockMark (half | num minuteMark?)? meridiem?
 *          | num ':' num meridiem? clockMark?
 *          | num meridiem
 *          | num{4}            （仅无任何日期/时段成分时）
 * ```
 *
 * 时段词（`早上/上午/下午/晚上`）、am/pm、繁体、德语 `Uhr` 都落在同一条产生式上：
 * 加一种写法 = 词典加一行，不加一条正则。
 *
 * ## 契约
 *
 * - `matchTimeExpr` 是纯函数：输入归一化文本 + locale，输出 `{consumed, target}` 或
 *   `undefined`。`consumed` 是**归一化坐标**，调用方用 {@link MatchText.rawSlice} 换回原文。
 * - 残片（`residual`）由扫描器回答「表达式后面还跟着一段没吃干净的时间 token 吗」，
 *   替代旧的 `DANGLING_TIME_RE` 黑名单：`15:32:10`、`+1h+15:32`、`9点30分30秒` 都走同一条路。
 * - 语法只产出 `Target`（after / repeats / sequence / chain / at），落定、上界、展开
 *   仍住在 `schedule-parser.ts`——这一层不碰日期推算。
 *
 * @module dsh-later/time-matcher
 */
import { ZH_GRAMMAR, lexiconFor, lexiconIdFor, MERIDIEM, normalizeNumber } from './time-words.js';
import type { Lexeme } from './time-words.js';

// ── 目标类型（从 schedule-parser 迁来，导出面不变） ────────────────────────────

/** 绝对时刻锚点的原始匹配形状（日期/时刻成分，尚未落定成 epoch）。 */
export interface AtTargetSpec {
  kind: 'at';
  date?: string;
  month?: number;
  day?: number;
  year?: number;
  dayOffset?: number;
  hour: number;
  minute: number;
}

/** 锚点序列里的一步：又一个墙钟时刻，或 `+1d` 这类时长（日历日与瞬时秒分开存）。 */
export type ChainStep =
  | { kind: 'at'; target: AtTargetSpec }
  | { kind: 'duration'; days: number; seconds: number };

/** 匹配层产出的目标：相对时长 / 等间隔重复 / 链式序列 / 锚点序列 / 绝对时刻。 */
export type Target =
  | { kind: 'after'; afterSeconds: number }
  | { kind: 'repeats'; baseSeconds: number; count: number }
  | { kind: 'sequence'; segments: readonly number[] }
  | { kind: 'chain'; anchor: AtTargetSpec; steps: readonly ChainStep[] }
  | AtTargetSpec;

/**
 * `matchTimeExpr` 的结果。
 *
 * - `ok: 'match'`：正常匹配。`consumed` 是归一化坐标；`residual` 表示后面还跟着残片。
 * - `ok: 'conflict'`：时段词与 24 小时制数字打架（`下午15点`），由调用方翻成回执。
 */
export type TimeMatch =
  | { ok: 'match'; consumed: number; residual: boolean; target: Target }
  | { ok: 'conflict'; consumed: number; residual: boolean };

// ── 归一化 ───────────────────────────────────────────────────────────────────

/** NFKC 折不动、但文法要用的字符（长破折号在中文输入法里是「减号」的常见替身）。 */
const CHAR_FOLDS: Readonly<Record<string, string>> = { '—': '-', '–': '-' };

/** 归一化文本 + 「归一化下标 → 原文下标」的映射。 */
export interface MatchText {
  readonly text: string;
  /** 原文里从 `normEnd` 起的剩余部分（正文就从这里切）。 */
  rawSlice(normEnd: number): string;
}

/**
 * 把原文折成匹配用文本：NFKC（全角字母数字、兼容字符、表意空格）+ `CHAR_FOLDS`。
 *
 * 与旧 `normalizeInput` 的差别是**带位置映射**：归一化可以改变长度（一个字符折成
 * 多个），而正文必须从原文切，所以每个归一化字符都记住自己来自原文的哪一段。
 */
export function normalizeForMatch(raw: string): MatchText {
  let text = '';
  const ends: number[] = [];
  for (let i = 0; i < raw.length; ) {
    const codePoint = raw.codePointAt(i);
    if (codePoint === undefined) break;
    const ch = String.fromCodePoint(codePoint);
    const folded = CHAR_FOLDS[ch] ?? ch.normalize('NFKC');
    for (const f of folded) {
      text += f;
      ends.push(i + ch.length);
    }
    i += ch.length;
  }
  return {
    text,
    rawSlice: (normEnd: number) => raw.slice(normEnd <= 0 ? 0 : ends[normEnd - 1]),
  };
}

// ── 扫描 ─────────────────────────────────────────────────────────────────────

/** token 的语义类别（语法只认这些，不认语言）。 */
type Cat =
  | 'num'
  | 'day'
  | 'unit'
  | 'relPrefix'
  | 'meridiem'
  | 'period'
  | 'clockMark'
  | 'minuteMark'
  | 'monthMark'
  | 'dayMark'
  | 'suffixAfter'
  | 'half'
  | 'repeat'
  | 'op';

interface Token {
  cats: readonly Cat[];
  /** 归一化文本里的 [start, end)。 */
  start: number;
  end: number;
  text: string;
  /** num 的数值 / day 的偏移 / unit 的秒数 / meridiem・period 的 0|1 / repeat 的次数。 */
  value: number;
  unitKind?: 'day' | 'time';
}

interface IndexEntry {
  cats: Cat[];
  value: number;
  unitKind?: 'day' | 'time';
}

interface LexemeIndex {
  map: Map<string, IndexEntry>;
  maxLen: number;
}

const ARABIC_NUM_RE = /^\d+(?:[.,]\d+)?/;
const ZH_NUM_RE = /^[零〇一二两三四五六七八九十兩]+/;
/** 次数后缀：`*3` / `×3` / `x3`，可带量词（`次/回/遍`）。 */
const REPEAT_RE = /^([*×xX])\s*(\d+)(?:\s*(?:次|回|遍))?/;
const OP_CHARS = new Set(['+', '-', ':', '/', '.', '…', '*', '×', '年']);

const CN_DIGIT: Readonly<Record<string, number>> = {
  零: 0, 一: 1, 二: 2, 两: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};

/** 中文数词 → 数值（`十` / `十五` / `二十三` / `两`）。 */
function cnToNumber(text: string): number | undefined {
  if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text);
  const tenIdx = text.indexOf('十');
  if (tenIdx >= 0) {
    const head = text.slice(0, tenIdx);
    const tail = text.slice(tenIdx + 1);
    const headVal = head === '' ? 1 : CN_DIGIT[head];
    if (headVal === undefined) return undefined;
    let total = headVal * 10;
    if (tail !== '') {
      const tailVal = CN_DIGIT[tail];
      if (tailVal === undefined) return undefined;
      total += tailVal;
    }
    return total;
  }
  let total = 0;
  for (const ch of text) {
    const d = CN_DIGIT[ch];
    if (d === undefined) return undefined;
    total = total * 10 + d;
  }
  return total;
}

/**
 * 建词典索引：`小写拼法 → {类别, 数值}`。
 *
 * 同一拼法可能身兼两类（`分` 既是单位又是分钟标记、`日` 既是单位又是日标记），
 * 合并类别、保留第一个数值——单位先入表，所以 `分` 的 60 不会被标记的 0 冲掉。
 */
function buildIndex(locale: string | undefined): LexemeIndex {
  const map = new Map<string, IndexEntry>();
  let maxLen = 0;
  const add = (form: string, entry: IndexEntry) => {
    const key = form.toLowerCase();
    maxLen = Math.max(maxLen, key.length);
    const prev = map.get(key);
    if (prev === undefined) {
      map.set(key, entry);
      return;
    }
    prev.cats = [...new Set([...prev.cats, ...entry.cats])] as Cat[];
  };
  const addLexemes = (lexemes: readonly Lexeme[], cats: Cat[]) => {
    for (const lexeme of lexemes) {
      for (const form of lexeme.forms) {
        add(form, { cats: [...cats] as Cat[], value: lexeme.value, unitKind: lexeme.unitKind });
      }
    }
  };
  const lex = lexiconFor(locale);
  // 单位先入（带数值），标记后入（只并类别）：`分`=60 秒、`日`=86400 秒。
  // 拉丁缩写与中文单位不随 locale 关闭（旧文法里它们本来就不分语言），
  // 与 `ZH_GRAMMAR` 的取舍同侧：en 界面下 `+1h` 与 `30分钟` 都认。
  addLexemes(BASE_UNITS, ['unit']);
  addLexemes(zhUnits, ['unit']);
  addLexemes(lex.units, ['unit']);
  addLexemes(lex.day, ['day']);
  addLexemes(lex.relPrefix, ['relPrefix']);
  addLexemes(MERIDIEM, ['meridiem']);
  for (const form of lex.clockMarks) add(form, { cats: ['clockMark'], value: 0 });
  for (const form of ZH_GRAMMAR.clockMarks) add(form, { cats: ['clockMark'], value: 0 });
  for (const form of ZH_GRAMMAR.minuteMarks) add(form, { cats: ['minuteMark'], value: 0 });
  for (const form of ZH_GRAMMAR.monthMarks) add(form, { cats: ['monthMark'], value: 0 });
  for (const form of ZH_GRAMMAR.dayMarks) add(form, { cats: ['dayMark'], value: 0 });
  for (const [form, value] of ZH_GRAMMAR.periods) add(form, { cats: ['period'], value });
  for (const form of ZH_GRAMMAR.suffixAfter) add(form, { cats: ['suffixAfter'], value: 0 });
  for (const form of ZH_GRAMMAR.half) add(form, { cats: ['half'], value: 0.5 });
  return { map, maxLen };
}

/**
 * 语言无关的拉丁单位：`+30m` / `+1h30m` / `+1w` 的 `s/m/h/d/w`。
 *
 * 旧文法里它们是 `LATIN_SEGMENT_RE` 的字符类，不属任何语言的词表；
 * 词典化之后必须显式入表，否则 zh 索引里没有 `h`，`+1h` 直接断在 `1` 上。
 */
const BASE_UNITS: readonly Lexeme[] = [
  { forms: ['s'], value: 1 },
  { forms: ['m'], value: 60 },
  { forms: ['h'], value: 3600 },
  { forms: ['d'], value: 86400, unitKind: 'day' },
  { forms: ['w'], value: 604800, unitKind: 'day' },
];

/** 中文单位（`分钟`/`小时`/`天`…）：任何界面语言下都认（`30分钟后` 的既有取舍）。 */
const zhUnits: readonly Lexeme[] = lexiconFor('zh').units;

const indexCache = new Map<string, LexemeIndex>();

/** 某 locale 的扫描索引（`ja` 与未收录 locale 都落到 zh，见 {@link lexiconIdFor}）。 */
function indexFor(locale: string | undefined): LexemeIndex {
  const id = lexiconIdFor(locale);
  let index = indexCache.get(id);
  if (index === undefined) {
    index = buildIndex(id);
    indexCache.set(id, index);
  }
  return index;
}

/**
 * 从 `i` 起扫一个 token：**最长匹配**优先（先 `分鐘` 后 `分`），其次数字，
 * 最后单字符运算符。扫不到返回 null。
 */
function scanAt(text: string, i: number, index: LexemeIndex): Token | null {
  const rest = text.slice(i);
  const repeat = REPEAT_RE.exec(rest);
  if (repeat !== null) {
    return {
      cats: ['repeat'],
      start: i,
      end: i + repeat[0].length,
      text: repeat[0],
      value: Number(repeat[2]),
    };
  }
  const arabic = ARABIC_NUM_RE.exec(rest);
  if (arabic !== null) {
    return {
      cats: ['num'],
      start: i,
      end: i + arabic[0].length,
      text: arabic[0],
      value: normalizeNumber(arabic[0] ?? '') ?? 0,
    };
  }
  const zh = ZH_NUM_RE.exec(rest);
  if (zh !== null) {
    return {
      cats: ['num'],
      start: i,
      end: i + zh[0].length,
      text: zh[0],
      value: cnToNumber(zh[0] ?? '') ?? 0,
    };
  }
  for (let len = Math.min(index.maxLen, rest.length); len >= 1; len -= 1) {
    const hit = index.map.get(rest.slice(0, len).toLowerCase());
    if (hit !== undefined) {
      return {
        cats: hit.cats,
        start: i,
        end: i + len,
        text: rest.slice(0, len),
        value: hit.value,
        unitKind: hit.unitKind,
      };
    }
  }
  const ch = rest[0];
  if (ch !== undefined && OP_CHARS.has(ch)) {
    return { cats: ['op'], start: i, end: i + 1, text: ch, value: 0 };
  }
  return null;
}

/** 把整段文本切成 token 流（跳过空白；遇到第一个扫不到的字符就停）。 */
function tokenize(text: string, index: LexemeIndex): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  for (;;) {
    for (;;) {
      const ch = text[i];
      if (ch === undefined || !/\s/.test(ch)) break;
      i += 1;
    }
    const token = scanAt(text, i, index);
    if (token === null) break;
    tokens.push(token);
    i = token.end;
  }
  return tokens;
}

// ── 语法 ─────────────────────────────────────────────────────────────────────

interface Ctx {
  toks: Token[];
  text: string;
  i: number;
}

const isCat = (token: Token | undefined, cat: Cat): boolean =>
  token !== undefined && token.cats.includes(cat);
const isOp = (token: Token | undefined, op: string): boolean =>
  token !== undefined && token.cats.includes('op') && token.text === op;

/** 次数后缀后面必须是空白或结尾（`+1h*3号楼见` 的 `*3` 属于正文，宁可报错不猜）。 */
function repeatAtBreak(ctx: Ctx, token: Token | undefined): boolean {
  if (token === undefined || !token.cats.includes('repeat')) return false;
  const next = ctx.text[token.end];
  return next === undefined || /\s/.test(next);
}

/** `(num unit)+`：一个时长段。返回总秒数（相对路径用）与 日/秒 拆分（链式步用）。 */
function parseDurationUnits(ctx: Ctx): { totalSeconds: number; textEnd: number; step: { days: number; seconds: number } } | undefined {
  let total = 0;
  let days = 0;
  let secs = 0;
  let pairs = 0;
  for (;;) {
    const num = ctx.toks[ctx.i];
    const unit = ctx.toks[ctx.i + 1];
    if (num === undefined || unit === undefined || !num.cats.includes('num') || !unit.cats.includes('unit')) break;
    if (unit.unitKind === 'day') {
      days += unit.value === 604800 ? num.value * 7 : num.value;
    } else {
      secs += num.value * unit.value;
    }
    total += num.value * unit.value;
    ctx.i += 2;
    pairs += 1;
  }
  if (pairs === 0 || total <= 0) return undefined;
  const last = ctx.toks[ctx.i - 1] as Token;
  const wholeDays = Math.floor(days);
  return {
    totalSeconds: Math.round(total),
    textEnd: last.end,
    step: { days: wholeDays, seconds: Math.round(secs + (days - wholeDays) * 86400) },
  };
}

interface PartialMatch {
  consumed: number;
  target: Target;
}

/** `+1h` / `+1h+30m` / `+1h*3`：以 `+` 开头的相对链。调用时 `ctx.i` 在 `+` 上。 */
function parseRelChain(ctx: Ctx): PartialMatch | undefined {
  ctx.i += 1;
  const segments: number[] = [];
  let consumed = 0;
  for (;;) {
    const duration = parseDurationUnits(ctx);
    if (duration === undefined) {
      // 「+ 后面不是时长段」时退回那个 `+`：残片守卫才能看见它
      // （`+1h+15:32` 报残片，而不是静默建成单条 +1h）。
      const plus = ctx.toks[ctx.i - 1];
      if (isOp(plus, '+')) ctx.i -= 1;
      break;
    }
    segments.push(duration.totalSeconds);
    consumed = duration.textEnd;
    if (!isOp(ctx.toks[ctx.i], '+')) break;
    ctx.i += 1;
  }
  if (segments.length === 0) return undefined;
  // 次数后缀先于边界检查：`+1hx3` 里 `x3` 是次数，不是「边界后的字母」。
  const repeat = ctx.toks[ctx.i];
  if (segments.length === 1 && repeat !== undefined && repeat.cats.includes('repeat') && repeatAtBreak(ctx, repeat)) {
    ctx.i += 1;
    return { consumed: repeat.end, target: { kind: 'repeats', baseSeconds: segments[0] as number, count: repeat.value } };
  }
  // 旧口径：时间写法后面紧跟字母/数字（`+1h3`）整体不认。
  if (/[0-9a-z]/i.test(ctx.text[consumed] ?? '')) return undefined;
  if (segments.length === 1) {
    return { consumed, target: { kind: 'after', afterSeconds: segments[0] as number } };
  }
  return { consumed, target: { kind: 'sequence', segments } };
}

/** `30分钟后` / `in 30 minutes` / `两小時後`：不带 `+` 的相对时长。 */
function parseRelSingle(ctx: Ctx): PartialMatch | undefined {
  const save = ctx.i;
  if (isCat(ctx.toks[ctx.i], 'relPrefix')) ctx.i += 1;
  const first = ctx.toks[ctx.i];
  let value: number;
  if (first !== undefined && first.cats.includes('half')) {
    value = 0.5;
    ctx.i += 1;
  } else if (first !== undefined && first.cats.includes('num')) {
    value = first.value;
    ctx.i += 1;
  } else {
    ctx.i = save;
    return undefined;
  }
  if (!(value > 0)) {
    ctx.i = save;
    return undefined;
  }
  const unit = ctx.toks[ctx.i];
  if (unit === undefined || !unit.cats.includes('unit')) {
    ctx.i = save;
    return undefined;
  }
  ctx.i += 1;
  let consumed = unit.end;
  const baseSeconds = Math.round(value * unit.value);
  if (isCat(ctx.toks[ctx.i], 'suffixAfter')) {
    ctx.i += 1;
    consumed = (ctx.toks[ctx.i - 1] as Token).end;
  }
  const repeat = ctx.toks[ctx.i];
  if (repeat !== undefined && repeat.cats.includes('repeat') && repeatAtBreak(ctx, repeat)) {
    ctx.i += 1;
    return { consumed: repeat.end, target: { kind: 'repeats', baseSeconds, count: repeat.value } };
  }
  return { consumed, target: { kind: 'after', afterSeconds: baseSeconds } };
}

interface DatePart {
  year?: number;
  month?: number;
  day?: number;
  hour?: number;
  minute?: number;
  end: number;
}

const isDateSep = (token: Token | undefined): boolean =>
  isOp(token, '-') || isOp(token, '/') || isOp(token, '年');

/** 日期成分：紧凑（`20260821-1532` / `0821-1532`）→ 完整（`2026-08-21`）→ 月日（`8月21日` / `8-21`）。 */
function parseDatePart(ctx: Ctx): DatePart | undefined {
  const at = (k: number): Token | undefined => ctx.toks[ctx.i + k];
  const digits = (k: number): string | undefined => {
    const token = at(k);
    return token !== undefined && /^\d+$/.test(token.text) ? token.text : undefined;
  };
  // 紧凑全日期：8 位数字 + 分隔符 + 4 位数字（`20260821-1532`）。
  const full = digits(0);
  const secondTok = at(2);
  const second = secondTok !== undefined && /^\d+$/.test(secondTok.text) ? secondTok.text : undefined;
  if (full !== undefined && full.length === 8 && isDateSep(at(1)) && second !== undefined && second.length === 4) {
    const end = (secondTok as Token).end;
    ctx.i += 3;
    return {
      year: Number(full.slice(0, 4)),
      month: Number(full.slice(4, 6)),
      day: Number(full.slice(6, 8)),
      hour: Number(second.slice(0, 2)),
      minute: Number(second.slice(2, 4)),
      end,
    };
  }
  // 紧凑短日期：4 位 + 分隔符 + 4 位（`0821-1532`）。
  if (full !== undefined && full.length === 4 && isDateSep(at(1)) && second !== undefined && second.length === 4) {
    const end = (secondTok as Token).end;
    ctx.i += 3;
    return {
      month: Number(full.slice(0, 2)),
      day: Number(full.slice(2, 4)),
      hour: Number(second.slice(0, 2)),
      minute: Number(second.slice(2, 4)),
      end,
    };
  }
  // 完整日期：4 位年 + 分隔 + 1~2 位月 + 分隔/月标记 + 1~2 位日 + 日标记?
  const monthTok = at(2);
  const dayTok = at(4);
  if (
    full !== undefined && full.length === 4 && isDateSep(at(1)) &&
    monthTok !== undefined && /^\d{1,2}$/.test(monthTok.text) &&
    (isDateSep(at(3)) || isCat(at(3), 'monthMark')) &&
    dayTok !== undefined && /^\d{1,2}$/.test(dayTok.text)
  ) {
    let end = dayTok.end;
    ctx.i += 5;
    const dayMark = ctx.toks[ctx.i];
    if (dayMark !== undefined && dayMark.cats.includes('dayMark')) {
      end = dayMark.end;
      ctx.i += 1;
    }
    return { year: Number(full), month: Number(monthTok.text), day: Number(dayTok.text), end };
  }
  // 月日：1~2 位月 + 分隔/月标记 + 1~2 位日 + 日标记?（`8月21日` / `8-21` / `08/21`）
  const m = at(0);
  const d = at(2);
  if (
    m !== undefined && /^\d{1,2}$/.test(m.text) &&
    (isDateSep(at(1)) || isCat(at(1), 'monthMark')) &&
    d !== undefined && /^\d{1,2}$/.test(d.text)
  ) {
    let end = d.end;
    ctx.i += 3;
    const dayMark = ctx.toks[ctx.i];
    if (dayMark !== undefined && dayMark.cats.includes('dayMark')) {
      end = dayMark.end;
      ctx.i += 1;
    }
    return { month: Number(m.text), day: Number(d.text), end };
  }
  return undefined;
}

/** 12 小时制折算：`12am`=0 点、`12pm`=12 点。 */
function applyMeridiem(hour: number, isPm: number): number {
  if (isPm === 1) return hour === 12 ? 12 : hour + 12;
  return hour === 12 ? 0 : hour;
}

/** 时段词与钟点的合并：am 收 12→0；pm 把 1..11 加 12；13..23 与两者打架（conflict）。 */
function foldPeriod(hour: number, isPm: 0 | 1): number | undefined {
  if (isPm === 0) return hour === 12 ? 0 : hour >= 13 ? undefined : hour;
  if (hour <= 11) return hour + 12;
  if (hour === 12 || hour === 0) return hour;
  return undefined;
}

/** 钟点：汉字标记（`9點30分`）、冒号（`15:32` / `9:30pm`）、裸 am/pm（`9am`）、裸 HHMM（`1532`）。 */
function parseClock(ctx: Ctx, bareAllowed: boolean): { hour: number; minute: number; end: number } | undefined {
  const start = ctx.i;
  const hourTok = ctx.toks[start];
  if (hourTok === undefined || !hourTok.cats.includes('num')) return undefined;
  const mark = ctx.toks[start + 1];
  // 汉字时刻：`9点` / `9點半` / `9点30分` / `9點pm`。
  if (mark !== undefined && mark.cats.includes('clockMark')) {
    let hour = hourTok.value;
    let minute = 0;
    let end = mark.end;
    let k = start + 2;
    const next = ctx.toks[k];
    if (next !== undefined && next.cats.includes('half')) {
      minute = 30;
      end = next.end;
      k += 1;
    } else if (next !== undefined && next.cats.includes('num')) {
      minute = next.value;
      end = next.end;
      k += 1;
      const minuteMark = ctx.toks[k];
      if (minuteMark !== undefined && minuteMark.cats.includes('minuteMark')) {
        end = minuteMark.end;
        k += 1;
      }
    }
    const meridiem = ctx.toks[k];
    if (meridiem !== undefined && meridiem.cats.includes('meridiem')) {
      const folded = applyMeridiem(hour, meridiem.value);
      if (folded <= 23) {
        hour = folded;
        end = meridiem.end;
        k += 1;
      }
    }
    ctx.i = k;
    return { hour, minute, end };
  }
  // 冒号时刻：`15:32`、`9:30pm`、`9:30 Uhr`。
  const colon = ctx.toks[start + 1];
  const minuteTok = ctx.toks[start + 2];
  if (isOp(colon, ':') && minuteTok !== undefined && minuteTok.cats.includes('num')) {
    let hour = hourTok.value;
    let end = minuteTok.end;
    let k = start + 3;
    const meridiem = ctx.toks[k];
    if (meridiem !== undefined && meridiem.cats.includes('meridiem')) {
      const folded = applyMeridiem(hour, meridiem.value);
      if (folded <= 23) {
        hour = folded;
        end = meridiem.end;
        k += 1;
      }
    }
    const mark2 = ctx.toks[k];
    if (mark2 !== undefined && mark2.cats.includes('clockMark')) {
      end = mark2.end;
      k += 1;
    }
    ctx.i = k;
    return { hour, minute: minuteTok.value, end };
  }
  // 裸 am/pm：`9am` / `9pm`。
  const bareMeridiem = ctx.toks[start + 1];
  if (bareMeridiem !== undefined && bareMeridiem.cats.includes('meridiem')) {
    const folded = applyMeridiem(hourTok.value, bareMeridiem.value);
    if (folded > 23) return undefined;
    ctx.i = start + 2;
    return { hour: folded, minute: 0, end: bareMeridiem.end };
  }
  // 裸 HHMM：仅在没有任何日期/时段成分时，且后面是空白、`+` 或结尾。
  if (bareAllowed && /^\d{4}$/.test(hourTok.text)) {
    const after = ctx.text[hourTok.end];
    if (after === undefined || after === '+' || /\s/.test(after)) {
      ctx.i = start + 1;
      return { hour: Number(hourTok.text.slice(0, 2)), minute: Number(hourTok.text.slice(2, 4)), end: hourTok.end };
    }
  }
  return undefined;
}

interface AtParse {
  consumed: number;
  target: AtTargetSpec;
}

/** `day? date? period? clock`。失败返回 undefined（调用方继续试别的产生式）。 */
function parseAt(ctx: Ctx): AtParse | { conflict: true } | undefined {
  let dayOffset: number | undefined;
  const dayTok = ctx.toks[ctx.i];
  if (dayTok !== undefined && dayTok.cats.includes('day')) {
    dayOffset = dayTok.value;
    ctx.i += 1;
  }
  const date = parseDatePart(ctx);
  let period: 0 | 1 | undefined;
  const periodTok = ctx.toks[ctx.i];
  if (periodTok !== undefined && periodTok.cats.includes('period')) {
    period = periodTok.value as 0 | 1;
    ctx.i += 1;
  }
  const bareAllowed = dayOffset === undefined && date === undefined && period === undefined;
  if (date !== undefined && date.hour !== undefined && date.minute !== undefined) {
    // 紧凑日期自带时刻（`0821-1532`），不再试钟点产生式。
    return {
      consumed: date.end,
      target: { kind: 'at', hour: date.hour, minute: date.minute, day: date.day, month: date.month, year: date.year },
    };
  }
  const clock = parseClock(ctx, bareAllowed);
  if (clock === undefined) return undefined;
  let hour = clock.hour;
  let minute = clock.minute;
  if (period !== undefined) {
    const folded = foldPeriod(hour, period);
    if (folded === undefined) return { conflict: true };
    hour = folded;
  }
  return {
    consumed: clock.end,
    target: {
      kind: 'at',
      hour,
      minute,
      ...(date?.year !== undefined ? { year: date.year } : {}),
      ...(date?.month !== undefined ? { month: date.month } : {}),
      ...(date?.day !== undefined ? { day: date.day } : {}),
      ...(dayOffset !== undefined ? { dayOffset } : {}),
    },
  };
}

/**
 * 残片判定：表达式结束后紧跟的第一个 token 是不是「还没吃干净的时间」。
 *
 * 形状与旧 `DANGLING_TIME_RE` 一一对应（`*3` / `+3` / `..3` / `:30` / `30分 ` / `am|pm`），
 * 但由扫描器产出，繁体变体自动覆盖；正文里的数字、汉字、省略号都不算残片。
 */
function isResidual(toks: Token[], text: string, from: number): boolean {
  const token = toks[from];
  if (token === undefined) return false;
  if (isCat(token, 'repeat') || isCat(token, 'meridiem')) return true;
  if (isCat(token, 'op')) {
    if (isOp(token, '+') || isOp(token, ':')) return isCat(toks[from + 1], 'num');
    if (isOp(token, '.') || isOp(token, '…')) {
      let k = from;
      while (isOp(toks[k], '.') || isOp(toks[k], '…')) k += 1;
      return isCat(toks[k], 'num');
    }
    return false;
  }
  // `30分 ` / `10秒 `：两位数字 + 分/秒 + 空白（旧正则的 `\d{2}\s*[分秒]\s`）。
  if (token.cats.includes('num') && /^\d{2}$/.test(token.text)) {
    const next = toks[from + 1];
    if (
      next !== undefined &&
      (next.cats.includes('minuteMark') || (next.cats.includes('unit') && (next.value === 60 || next.value === 1)))
    ) {
      const after = text[next.end];
      return after !== undefined && /\s/.test(after);
    }
  }
  return false;
}

/**
 * 匹配一个时间表达式。`text` 必须是 {@link normalizeForMatch} 的产物。
 *
 * @returns 匹配结果（`consumed` 为归一化坐标）；整串开头没有任何时间写法时 `undefined`。
 */
export function matchTimeExpr(text: string, locale: string | undefined): TimeMatch | undefined {
  const toks = tokenize(text, indexFor(locale));
  if (toks.length === 0) return undefined;
  const ctx: Ctx = { toks, text, i: 0 };
  const first = toks[0];
  if (isOp(first, '+')) {
    const rel = parseRelChain(ctx);
    if (rel === undefined) return undefined;
    return { ok: 'match', consumed: rel.consumed, residual: isResidual(toks, text, ctx.i), target: rel.target };
  }
  const relSingle = parseRelSingle(ctx);
  if (relSingle !== undefined) {
    return { ok: 'match', consumed: relSingle.consumed, residual: isResidual(toks, text, ctx.i), target: relSingle.target };
  }
  const at = parseAt(ctx);
  if (at === undefined) return undefined;
  if ('conflict' in at) {
    return { ok: 'conflict', consumed: ctx.toks[ctx.i - 1]?.end ?? 0, residual: false };
  }
  // 锚点序列：`15:32+16:32`、`9:00+1d+1d`、`明天9点+1h`。
  const steps: ChainStep[] = [];
  let consumed = at.consumed;
  for (;;) {
    const plus = ctx.toks[ctx.i];
    if (!isOp(plus, '+')) break;
    ctx.i += 1;
    const before = ctx.i;
    const duration = parseDurationUnits(ctx);
    if (duration !== undefined) {
      const durationEnd = (ctx.toks[ctx.i - 1] as Token).end;
      if (/[0-9a-z]/i.test(text[durationEnd] ?? '')) {
        ctx.i = before;
        break;
      }
      steps.push({ kind: 'duration', days: duration.step.days, seconds: duration.step.seconds });
      consumed = durationEnd;
      continue;
    }
    const stepAt = parseAt(ctx);
    if (stepAt === undefined || 'conflict' in stepAt) {
      // 「+ 后面不是合法的步」：退回 `+` 之前，让残片守卫看见它
      // （`+1h+15:32` 报残片而不是静默建成单条，与旧 DANGLING 口径一致）。
      ctx.i = before;
      break;
    }
    steps.push({ kind: 'at', target: stepAt.target });
    consumed = stepAt.consumed;
  }
  if (steps.length === 0) {
    return { ok: 'match', consumed: at.consumed, residual: isResidual(toks, text, ctx.i), target: at.target };
  }
  return {
    ok: 'match',
    consumed,
    residual: isResidual(toks, text, ctx.i),
    target: { kind: 'chain', anchor: at.target, steps },
  };
}