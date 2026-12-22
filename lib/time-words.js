export const ZH_GRAMMAR = {
    clockMarks: ['点', '點', '时', '時'],
    minuteMarks: ['分'],
    monthMarks: ['月'],
    dayMarks: ['日', '号'],
    periods: [
        ['早上', 0],
        ['上午', 0],
        ['下午', 1],
        ['晚上', 1],
    ],
    suffixAfter: ['后', '後', '以后', '以後', '之后', '之後'],
    half: ['半'],
};
export const MERIDIEM = [
    { forms: ['am'], value: 0 },
    { forms: ['pm'], value: 1 },
];
const zh = {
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
const en = {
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
const de = {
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
const es = {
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
const fr = {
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
const ru = {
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
const pt = {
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
const TABLES = { zh, en, de, es, fr, ru, pt };
export function lexiconIdFor(locale) {
    if (locale === 'ja')
        return 'zh';
    return locale !== undefined && TABLES[locale] !== undefined ? locale : 'zh';
}
export function lexiconFor(locale) {
    return TABLES[lexiconIdFor(locale)] ?? zh;
}
const wordsCache = new Map();
export function wordsFor(locale) {
    const id = lexiconIdFor(locale);
    let cached = wordsCache.get(id);
    if (cached === undefined) {
        const lex = lexiconFor(id);
        cached = {
            day: lex.day.flatMap((entry) => entry.forms.map((form) => [form, entry.value])),
            unit: Object.fromEntries(lex.units.flatMap((entry) => entry.forms.map((form) => [form, entry.value]))),
        };
        wordsCache.set(id, cached);
    }
    return cached;
}
export function normalizeNumber(raw) {
    const normalized = raw.replace(',', '.');
    const value = Number(normalized);
    return Number.isFinite(value) ? value : undefined;
}
