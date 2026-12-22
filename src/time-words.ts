/**
 * 时间写法的**词典**（解析器用，不是界面文案）。
 *
 * ## 为什么单独一个模块
 *
 * 解析器原来把中文词表硬编码在 `commands.ts` 的正则里（`明天|后天|半小时` 等约 30 个词）。
 * 界面补齐 8 门之后，出现一个荒谬的不对称：非中文用户的界面上写着「中文形式也接受」，
 * 而**他们自己语言的自然写法反而不认**——德语用户写 `morgen 9 Uhr` 得到的是解析失败。
 *
 * 这类词条必须能被逐语言审阅、扩展、测试，塞在 `commands.ts` 的大函数里既看不见也改不动。
 * 因此抽到这里，每个语言一个纯数据对象。
 *
 * ## 词典是「写法 → 语义原子」，不是「写法 → 写法」
 *
 * 一个 `Lexeme` 的 `forms` 里放的是**同一语义原子的所有拼法**：繁体（`分鐘`/`分钟`、
 * `後天`/`后天`）、异体（`uebermorgen`/`übermorgen`）、缩写（`mins`/`minutes`）。
 * 扫描器（`time-matcher.ts`）做最长匹配时把它们当作同一个 token，于是：
 *
 *  - **加繁体写法 = 加一个拼法**，不需要第二套正则、也不需要繁简转换表；
 *  - 语法只认语义原子（`day` / `unit` / `period` / `clockMark` …），**不认识中文**，
 *    8 门语言与繁简共用同一条文法（issue #16 的「繁体被当成内容」由此消失）。
 *
 * ## 边界：解析用 vs 界面用
 *
 * 本文件的词**不是**界面文案，不进 `src/locales/`：
 *  - 界面文案要翻译给人看，8 门必须齐全，缺失就是 bug；
 *  - 词典是**额外接受的输入**，某语言缺条目只意味着「那个写法不支持」，
 *    用户仍可用语言无关的 `+30m` / `1532` / `15:32`。
 *
 * 所以这里刻意**不求 8 门齐全**：只收各语言真正高频、无歧义的写法。
 * 宁可少收，也不收一个会导致误解析的词。
 *
 * ## 中文语法机器为什么不在某个 locale 里，而在 `ZH_GRAMMAR`
 *
 * 汉字时刻（`9点`/`9時`）、汉字单位（`30分鐘`）、时段词（`下午3點`）与中文数词
 * （`两小時`/`半`）**不随界面语言关闭**——en 用户写 `9点` 也认，这是既有取舍
 * （见 `docs/design-decisions.md` §13 与 `tests/locale-isolation-scope.test.ts`）。
 * 它们描述的是「写法」而不是「语言」，所以住在与 locale 无关的那一份里；
 * locale 词典只收**真正分语言**的东西：日词（`tomorrow`/`morgen`）、相对前缀
 * （`in`/`dans`/`через`）与各单位词（`minutes`/`Minuten`）。
 * @module dsh-later/time-words
 */
import type { LocaleId } from './locales/locale-id.js';

/** 单位词的两种语义：`day` 参与日历日推进（链式序列的 `+1d`），`time` 是纯瞬时累加。 */
export type UnitKind = 'day' | 'time';

/**
 * 一组同义词条：`forms` 里每个拼法都解析成同一个语义原子。
 *
 * - `day`：`value` = 相对今天的天数偏移（`明天`=1、`後天`=2）。
 * - `unit`：`value` = 秒数；`unitKind` 决定它在链式序列里走日历日还是瞬时。
 * - `relPrefix`：`value` 不用（`in` / `dans` / `через` 只是引导词）。
 */
export interface Lexeme {
  readonly forms: readonly string[];
  readonly value: number;
  readonly unitKind?: UnitKind;
}

/** 一门语言的词典。`clockMarks` 是该语言额外的「时刻标记词」（德语 `Uhr`）。 */
export interface Lexicon {
  readonly day: readonly Lexeme[];
  readonly relPrefix: readonly Lexeme[];
  readonly units: readonly Lexeme[];
  readonly clockMarks: readonly string[];
}

/**
 * 中文语法机器：**所有 locale 共享、不随界面语言关闭**。
 *
 * 收录判据与 `time-words` 相同（只收高频无歧义的写法），差别只在归属：
 * 这些词在 en/de/ru 界面下也认（`9点`、`30分鐘後`），因为它们是汉字文法本身，
 * 不是「中文这门语言的日词」。时段词（`早上/上午/下午/晚上`）也在这里——
 * 繁体界面写 `下午3點` 与简体 `下午3点` 走同一条产生式。
 */
export const ZH_GRAMMAR = {
  /** 时刻标记：`9点` / `9點` / `15时` / `15時`。 */
  clockMarks: ['点', '點', '时', '時'],
  /** 分钟标记：`9点30分` 的 `分`（与单位 `分` 同形，扫描器按最长匹配合并标签）。 */
  minuteMarks: ['分'],
  /** 月份标记：`8月21日` 的 `月`。 */
  monthMarks: ['月'],
  /** 日标记：`8月21日` 的 `日`、`8月21号` 的 `号`（与单位 `日` 同形）。 */
  dayMarks: ['日', '号'],
  /** 时段词 → `am`/`pm`。只修饰 12 小时制语义，24 小时制数字自带答案时见语法层裁决。 */
  periods: [
    ['早上', 0],
    ['上午', 0],
    ['下午', 1],
    ['晚上', 1],
  ] as ReadonlyArray<readonly [string, 0 | 1]>,
  /** 相对时长的收尾词：`30分钟後` / `1天以后`。双字形态必须能整体命中（最长匹配）。 */
  suffixAfter: ['后', '後', '以后', '以後', '之后', '之後'],
  /** 「半」：相对时长里是 0.5 个单位（`半小时`），时刻里是 30 分（`9点半`）。 */
  half: ['半'],
} as const;

/** 语言无关的 12 小时制标记：`9:30pm` / `9pm`（任何 locale 都认，与 am/pm 兜底同规则）。 */
export const MERIDIEM: readonly Lexeme[] = [
  { forms: ['am'], value: 0 },
  { forms: ['pm'], value: 1 },
];

/** 中文。繁体写法与简体同列（`分鐘`/`分钟`），`ja` 直接复用本表（见 {@link lexiconFor}）。 */
const zh: Lexicon = {
  day: [
    { forms: ['大后天', '大後天'], value: 3 },
    { forms: ['后天', '後天'], value: 2 },
    { forms: ['明天', '明日'], value: 1 },
    { forms: ['今天', '今日'], value: 0 },
  ],
  relPrefix: [],
  units: [
    { forms: ['秒', '秒钟', '秒鐘'], value: 1 },
    { forms: ['分', '分钟', '分鐘'], value: 60 },
    { forms: ['小时', '小時', '个小时', '個小時'], value: 3600 },
    { forms: ['钟头', '鐘頭', '个钟头', '個鐘頭'], value: 3600 },
    { forms: ['天'], value: 86400, unitKind: 'day' },
    { forms: ['日'], value: 86400, unitKind: 'day' },
    { forms: ['周', '週'], value: 604800, unitKind: 'day' },
  ],
  clockMarks: [],
};

/**
 * 英文。`in 30 minutes`；`tomorrow` / `day after tomorrow`。
 * 不接受 `half an hour`：这类表达歧义大，且与中文的「半小时」不对称，宁可少收。
 */
const en: Lexicon = {
  day: [
    { forms: ['day after tomorrow'], value: 2 },
    { forms: ['tomorrow'], value: 1 },
    { forms: ['today'], value: 0 },
  ],
  relPrefix: [{ forms: ['in'], value: 0 }],
  units: [
    { forms: ['sec', 'secs', 'second', 'seconds'], value: 1 },
    { forms: ['min', 'mins', 'minute', 'minutes'], value: 60 },
    { forms: ['h', 'hr', 'hrs', 'hour', 'hours'], value: 3600 },
    { forms: ['d', 'day', 'days'], value: 86400, unitKind: 'day' },
    { forms: ['wk', 'week', 'weeks'], value: 604800, unitKind: 'day' },
  ],
  clockMarks: [],
};

/** 德语。`in 30 Minuten`；`morgen` / `übermorgen`；`9 Uhr` 的 `Uhr` 是时刻标记。 */
const de: Lexicon = {
  day: [
    { forms: ['übermorgen', 'uebermorgen'], value: 2 },
    { forms: ['morgen'], value: 1 },
    { forms: ['heute'], value: 0 },
  ],
  relPrefix: [{ forms: ['in'], value: 0 }],
  units: [
    { forms: ['sek', 'sekunde', 'sekunden'], value: 1 },
    { forms: ['min', 'minute', 'minuten'], value: 60 },
    { forms: ['std', 'stunde', 'stunden'], value: 3600 },
    { forms: ['tag', 'tage', 'tagen'], value: 86400, unitKind: 'day' },
    { forms: ['woche', 'wochen'], value: 604800, unitKind: 'day' },
  ],
  clockMarks: ['uhr'],
};

/** 西语。`en 30 minutos`；`mañana` / `pasado mañana`。 */
const es: Lexicon = {
  day: [
    { forms: ['pasado mañana', 'pasado manana'], value: 2 },
    { forms: ['mañana', 'manana'], value: 1 },
    { forms: ['hoy'], value: 0 },
  ],
  relPrefix: [{ forms: ['en'], value: 0 }],
  units: [
    { forms: ['seg', 'segundo', 'segundos'], value: 1 },
    { forms: ['min', 'minuto', 'minutos'], value: 60 },
    { forms: ['h', 'hora', 'horas'], value: 3600 },
    { forms: ['dia', 'dias', 'día', 'días'], value: 86400, unitKind: 'day' },
    { forms: ['semana', 'semanas'], value: 604800, unitKind: 'day' },
  ],
  clockMarks: [],
};

/** 法语。`dans 30 minutes`；`demain` / `après-demain`。 */
const fr: Lexicon = {
  day: [
    { forms: ['après-demain', 'apres-demain'], value: 2 },
    { forms: ['demain'], value: 1 },
    { forms: ["aujourd'hui", 'aujourdhui'], value: 0 },
  ],
  relPrefix: [{ forms: ['dans'], value: 0 }],
  units: [
    { forms: ['sec', 'seconde', 'secondes'], value: 1 },
    { forms: ['min', 'minute', 'minutes'], value: 60 },
    { forms: ['h', 'heure', 'heures'], value: 3600 },
    { forms: ['jour', 'jours'], value: 86400, unitKind: 'day' },
    { forms: ['semaine', 'semaines'], value: 604800, unitKind: 'day' },
  ],
  clockMarks: [],
};

/** 俄语。`через 30 минут`；`завтра` / `послезавтра`。注意复数变化（минуту/минуты/минут）。 */
const ru: Lexicon = {
  day: [
    { forms: ['послезавтра', 'после завтра'], value: 2 },
    { forms: ['завтра'], value: 1 },
    { forms: ['сегодня'], value: 0 },
  ],
  relPrefix: [{ forms: ['через'], value: 0 }],
  units: [
    { forms: ['сек', 'секунда', 'секунды', 'секунд'], value: 1 },
    { forms: ['мин', 'минута', 'минуты', 'минут'], value: 60 },
    { forms: ['ч', 'час', 'часа', 'часов'], value: 3600 },
    { forms: ['день', 'дня', 'дней', 'сутки'], value: 86400, unitKind: 'day' },
    { forms: ['неделя', 'недели', 'недель'], value: 604800, unitKind: 'day' },
  ],
  clockMarks: [],
};

/** 葡语。`em 30 minutos`；`amanhã` / `depois de amanhã`。 */
const pt: Lexicon = {
  day: [
    { forms: ['depois de amanhã', 'depois de amanha'], value: 2 },
    { forms: ['amanhã', 'amanha'], value: 1 },
    { forms: ['hoje'], value: 0 },
  ],
  relPrefix: [{ forms: ['em'], value: 0 }],
  units: [
    { forms: ['seg', 'segundo', 'segundos'], value: 1 },
    { forms: ['min', 'minuto', 'minutos'], value: 60 },
    { forms: ['h', 'hora', 'horas'], value: 3600 },
    { forms: ['dia', 'dias'], value: 86400, unitKind: 'day' },
    { forms: ['semana', 'semanas'], value: 604800, unitKind: 'day' },
  ],
  clockMarks: [],
};

const TABLES: Partial<Record<LocaleId, Lexicon>> = { zh, en, de, es, fr, ru, pt };

/**
 * 把 locale 解析到词典 id：`ja` 与未收录的 locale 都回退 `zh`（与 `hostDictFor` 同规则）。
 *
 * `ja` 复用中文表：两者都用汉字，`9時` / `9:30` 这类写法的处理一致，
 * 分开维护只会让两边的改动漂移。
 */
export function lexiconIdFor(locale: string | undefined): string {
  if (locale === 'ja') return 'zh';
  return locale !== undefined && TABLES[locale as LocaleId] !== undefined ? locale : 'zh';
}

/** 取某语言的词典（扫描器与 {@link wordsFor} 的唯一事实来源）。 */
export function lexiconFor(locale: string | undefined): Lexicon {
  return TABLES[lexiconIdFor(locale) as LocaleId] ?? zh;
}

/**
 * 向后兼容的只读视图：`day` 是 `[写法, 偏移]` 列表、`unit` 是 `[写法 → 秒]` 记录。
 *
 * 旧调用方（`CN_UNIT_SECONDS`、`tests/unit-table-sources`、`tests/multilang-time-words`）
 * 读的是这个形状；新代码请直接读 {@link lexiconFor}（它带 `unitKind` 与多拼法）。
 * 两者出自同一份词典，不会漂。
 */
export interface TimeWords {
  readonly day: ReadonlyArray<readonly [string, number]>;
  readonly unit: Readonly<Record<string, number>>;
}

const wordsCache = new Map<string, TimeWords>();

/** 取某语言的兼容视图。`wordsFor('ja') === wordsFor('zh')`（同一对象，测试钉着）。 */
export function wordsFor(locale: string | undefined): TimeWords {
  const id = lexiconIdFor(locale);
  let cached = wordsCache.get(id);
  if (cached === undefined) {
    const lex = lexiconFor(id);
    cached = {
      day: lex.day.flatMap((entry) => entry.forms.map((form) => [form, entry.value] as const)),
      unit: Object.fromEntries(lex.units.flatMap((entry) => entry.forms.map((form) => [form, entry.value]))),
    };
    wordsCache.set(id, cached);
  }
  return cached;
}

/** 把 `30,5` 这类小数逗号写法归一（德语/俄语/法语都用逗号作小数点）。 */
export function normalizeNumber(raw: string): number | undefined {
  const normalized = raw.replace(',', '.');
  const value = Number(normalized);
  return Number.isFinite(value) ? value : undefined;
}