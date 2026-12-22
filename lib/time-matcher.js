import { ZH_GRAMMAR, lexiconFor, lexiconIdFor, MERIDIEM, normalizeNumber } from './time-words.js';
const CHAR_FOLDS = { '—': '-', '–': '-' };
export function normalizeForMatch(raw) {
    let text = '';
    const ends = [];
    for (let i = 0; i < raw.length;) {
        const codePoint = raw.codePointAt(i);
        if (codePoint === undefined)
            break;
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
        rawSlice: (normEnd) => raw.slice(normEnd <= 0 ? 0 : ends[normEnd - 1]),
    };
}
const ARABIC_NUM_RE = /^\d+(?:[.,]\d+)?/;
const ZH_NUM_RE = /^[零〇一二两三四五六七八九十兩]+/;
const REPEAT_RE = /^([*×xX])\s*(\d+)(?:\s*(?:次|回|遍))?/;
const OP_CHARS = new Set(['+', '-', ':', '/', '.', '…', '*', '×', '年']);
const CN_DIGIT = {
    零: 0, 一: 1, 二: 2, 两: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};
function cnToNumber(text) {
    if (/^\d+(?:\.\d+)?$/.test(text))
        return Number(text);
    const tenIdx = text.indexOf('十');
    if (tenIdx >= 0) {
        const head = text.slice(0, tenIdx);
        const tail = text.slice(tenIdx + 1);
        const headVal = head === '' ? 1 : CN_DIGIT[head];
        if (headVal === undefined)
            return undefined;
        let total = headVal * 10;
        if (tail !== '') {
            const tailVal = CN_DIGIT[tail];
            if (tailVal === undefined)
                return undefined;
            total += tailVal;
        }
        return total;
    }
    let total = 0;
    for (const ch of text) {
        const d = CN_DIGIT[ch];
        if (d === undefined)
            return undefined;
        total = total * 10 + d;
    }
    return total;
}
function buildIndex(locale) {
    const map = new Map();
    let maxLen = 0;
    const add = (form, entry) => {
        const key = form.toLowerCase();
        maxLen = Math.max(maxLen, key.length);
        const prev = map.get(key);
        if (prev === undefined) {
            map.set(key, entry);
            return;
        }
        prev.cats = [...new Set([...prev.cats, ...entry.cats])];
    };
    const addLexemes = (lexemes, cats) => {
        for (const lexeme of lexemes) {
            for (const form of lexeme.forms) {
                add(form, { cats: [...cats], value: lexeme.value, unitKind: lexeme.unitKind });
            }
        }
    };
    const lex = lexiconFor(locale);
    addLexemes(BASE_UNITS, ['unit']);
    addLexemes(zhUnits, ['unit']);
    addLexemes(lex.units, ['unit']);
    addLexemes(lex.day, ['day']);
    addLexemes(lex.relPrefix, ['relPrefix']);
    addLexemes(MERIDIEM, ['meridiem']);
    for (const form of lex.clockMarks)
        add(form, { cats: ['clockMark'], value: 0 });
    for (const form of ZH_GRAMMAR.clockMarks)
        add(form, { cats: ['clockMark'], value: 0 });
    for (const form of ZH_GRAMMAR.minuteMarks)
        add(form, { cats: ['minuteMark'], value: 0 });
    for (const form of ZH_GRAMMAR.monthMarks)
        add(form, { cats: ['monthMark'], value: 0 });
    for (const form of ZH_GRAMMAR.dayMarks)
        add(form, { cats: ['dayMark'], value: 0 });
    for (const [form, value] of ZH_GRAMMAR.periods)
        add(form, { cats: ['period'], value });
    for (const form of ZH_GRAMMAR.suffixAfter)
        add(form, { cats: ['suffixAfter'], value: 0 });
    for (const form of ZH_GRAMMAR.half)
        add(form, { cats: ['half'], value: 0.5 });
    return { map, maxLen };
}
const BASE_UNITS = [
    { forms: ['s'], value: 1 },
    { forms: ['m'], value: 60 },
    { forms: ['h'], value: 3600 },
    { forms: ['d'], value: 86400, unitKind: 'day' },
    { forms: ['w'], value: 604800, unitKind: 'day' },
];
const zhUnits = lexiconFor('zh').units;
const indexCache = new Map();
function indexFor(locale) {
    const id = lexiconIdFor(locale);
    let index = indexCache.get(id);
    if (index === undefined) {
        index = buildIndex(id);
        indexCache.set(id, index);
    }
    return index;
}
function scanAt(text, i, index) {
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
function tokenize(text, index) {
    const tokens = [];
    let i = 0;
    for (;;) {
        for (;;) {
            const ch = text[i];
            if (ch === undefined || !/\s/.test(ch))
                break;
            i += 1;
        }
        const token = scanAt(text, i, index);
        if (token === null)
            break;
        tokens.push(token);
        i = token.end;
    }
    return tokens;
}
const isCat = (token, cat) => token !== undefined && token.cats.includes(cat);
const isOp = (token, op) => token !== undefined && token.cats.includes('op') && token.text === op;
function repeatAtBreak(ctx, token) {
    if (token === undefined || !token.cats.includes('repeat'))
        return false;
    const next = ctx.text[token.end];
    return next === undefined || /\s/.test(next);
}
function parseDurationUnits(ctx) {
    let total = 0;
    let days = 0;
    let secs = 0;
    let pairs = 0;
    for (;;) {
        const num = ctx.toks[ctx.i];
        const unit = ctx.toks[ctx.i + 1];
        if (num === undefined || unit === undefined || !num.cats.includes('num') || !unit.cats.includes('unit'))
            break;
        if (unit.unitKind === 'day') {
            days += unit.value === 604800 ? num.value * 7 : num.value;
        }
        else {
            secs += num.value * unit.value;
        }
        total += num.value * unit.value;
        ctx.i += 2;
        pairs += 1;
    }
    if (pairs === 0 || total <= 0)
        return undefined;
    const last = ctx.toks[ctx.i - 1];
    const wholeDays = Math.floor(days);
    return {
        totalSeconds: Math.round(total),
        textEnd: last.end,
        step: { days: wholeDays, seconds: Math.round(secs + (days - wholeDays) * 86400) },
    };
}
function parseRelChain(ctx) {
    ctx.i += 1;
    const segments = [];
    let consumed = 0;
    for (;;) {
        const duration = parseDurationUnits(ctx);
        if (duration === undefined) {
            const plus = ctx.toks[ctx.i - 1];
            if (isOp(plus, '+'))
                ctx.i -= 1;
            break;
        }
        segments.push(duration.totalSeconds);
        consumed = duration.textEnd;
        if (!isOp(ctx.toks[ctx.i], '+'))
            break;
        ctx.i += 1;
    }
    if (segments.length === 0)
        return undefined;
    const repeat = ctx.toks[ctx.i];
    if (segments.length === 1 && repeat !== undefined && repeat.cats.includes('repeat') && repeatAtBreak(ctx, repeat)) {
        ctx.i += 1;
        return { consumed: repeat.end, target: { kind: 'repeats', baseSeconds: segments[0], count: repeat.value } };
    }
    if (/[0-9a-z]/i.test(ctx.text[consumed] ?? ''))
        return undefined;
    if (segments.length === 1) {
        return { consumed, target: { kind: 'after', afterSeconds: segments[0] } };
    }
    return { consumed, target: { kind: 'sequence', segments } };
}
function parseRelSingle(ctx) {
    const save = ctx.i;
    if (isCat(ctx.toks[ctx.i], 'relPrefix'))
        ctx.i += 1;
    const first = ctx.toks[ctx.i];
    let value;
    if (first !== undefined && first.cats.includes('half')) {
        value = 0.5;
        ctx.i += 1;
    }
    else if (first !== undefined && first.cats.includes('num')) {
        value = first.value;
        ctx.i += 1;
    }
    else {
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
        consumed = ctx.toks[ctx.i - 1].end;
    }
    const repeat = ctx.toks[ctx.i];
    if (repeat !== undefined && repeat.cats.includes('repeat') && repeatAtBreak(ctx, repeat)) {
        ctx.i += 1;
        return { consumed: repeat.end, target: { kind: 'repeats', baseSeconds, count: repeat.value } };
    }
    return { consumed, target: { kind: 'after', afterSeconds: baseSeconds } };
}
const isDateSep = (token) => isOp(token, '-') || isOp(token, '/') || isOp(token, '年');
function parseDatePart(ctx) {
    const at = (k) => ctx.toks[ctx.i + k];
    const digits = (k) => {
        const token = at(k);
        return token !== undefined && /^\d+$/.test(token.text) ? token.text : undefined;
    };
    const full = digits(0);
    const secondTok = at(2);
    const second = secondTok !== undefined && /^\d+$/.test(secondTok.text) ? secondTok.text : undefined;
    if (full !== undefined && full.length === 8 && isDateSep(at(1)) && second !== undefined && second.length === 4) {
        const end = secondTok.end;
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
    if (full !== undefined && full.length === 4 && isDateSep(at(1)) && second !== undefined && second.length === 4) {
        const end = secondTok.end;
        ctx.i += 3;
        return {
            month: Number(full.slice(0, 2)),
            day: Number(full.slice(2, 4)),
            hour: Number(second.slice(0, 2)),
            minute: Number(second.slice(2, 4)),
            end,
        };
    }
    const monthTok = at(2);
    const dayTok = at(4);
    if (full !== undefined && full.length === 4 && isDateSep(at(1)) &&
        monthTok !== undefined && /^\d{1,2}$/.test(monthTok.text) &&
        (isDateSep(at(3)) || isCat(at(3), 'monthMark')) &&
        dayTok !== undefined && /^\d{1,2}$/.test(dayTok.text)) {
        let end = dayTok.end;
        ctx.i += 5;
        const dayMark = ctx.toks[ctx.i];
        if (dayMark !== undefined && dayMark.cats.includes('dayMark')) {
            end = dayMark.end;
            ctx.i += 1;
        }
        return { year: Number(full), month: Number(monthTok.text), day: Number(dayTok.text), end };
    }
    const m = at(0);
    const d = at(2);
    if (m !== undefined && /^\d{1,2}$/.test(m.text) &&
        (isDateSep(at(1)) || isCat(at(1), 'monthMark')) &&
        d !== undefined && /^\d{1,2}$/.test(d.text)) {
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
function applyMeridiem(hour, isPm) {
    if (isPm === 1)
        return hour === 12 ? 12 : hour + 12;
    return hour === 12 ? 0 : hour;
}
function foldPeriod(hour, isPm) {
    if (isPm === 0)
        return hour === 12 ? 0 : hour >= 13 ? undefined : hour;
    if (hour <= 11)
        return hour + 12;
    if (hour === 12 || hour === 0)
        return hour;
    return undefined;
}
function parseClock(ctx, bareAllowed) {
    const start = ctx.i;
    const hourTok = ctx.toks[start];
    if (hourTok === undefined || !hourTok.cats.includes('num'))
        return undefined;
    const mark = ctx.toks[start + 1];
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
        }
        else if (next !== undefined && next.cats.includes('num')) {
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
    const bareMeridiem = ctx.toks[start + 1];
    if (bareMeridiem !== undefined && bareMeridiem.cats.includes('meridiem')) {
        const folded = applyMeridiem(hourTok.value, bareMeridiem.value);
        if (folded > 23)
            return undefined;
        ctx.i = start + 2;
        return { hour: folded, minute: 0, end: bareMeridiem.end };
    }
    if (bareAllowed && /^\d{4}$/.test(hourTok.text)) {
        const after = ctx.text[hourTok.end];
        if (after === undefined || after === '+' || /\s/.test(after)) {
            ctx.i = start + 1;
            return { hour: Number(hourTok.text.slice(0, 2)), minute: Number(hourTok.text.slice(2, 4)), end: hourTok.end };
        }
    }
    return undefined;
}
function parseAt(ctx) {
    let dayOffset;
    const dayTok = ctx.toks[ctx.i];
    if (dayTok !== undefined && dayTok.cats.includes('day')) {
        dayOffset = dayTok.value;
        ctx.i += 1;
    }
    const date = parseDatePart(ctx);
    let period;
    const periodTok = ctx.toks[ctx.i];
    if (periodTok !== undefined && periodTok.cats.includes('period')) {
        period = periodTok.value;
        ctx.i += 1;
    }
    const bareAllowed = dayOffset === undefined && date === undefined && period === undefined;
    if (date !== undefined && date.hour !== undefined && date.minute !== undefined) {
        return {
            consumed: date.end,
            target: { kind: 'at', hour: date.hour, minute: date.minute, day: date.day, month: date.month, year: date.year },
        };
    }
    const clock = parseClock(ctx, bareAllowed);
    if (clock === undefined)
        return undefined;
    let hour = clock.hour;
    let minute = clock.minute;
    if (period !== undefined) {
        const folded = foldPeriod(hour, period);
        if (folded === undefined)
            return { conflict: true };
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
function isResidual(toks, text, from) {
    const token = toks[from];
    if (token === undefined)
        return false;
    if (isCat(token, 'repeat') || isCat(token, 'meridiem'))
        return true;
    if (isCat(token, 'op')) {
        if (isOp(token, '+') || isOp(token, ':'))
            return isCat(toks[from + 1], 'num');
        if (isOp(token, '.') || isOp(token, '…')) {
            let k = from;
            while (isOp(toks[k], '.') || isOp(toks[k], '…'))
                k += 1;
            return isCat(toks[k], 'num');
        }
        return false;
    }
    if (token.cats.includes('num') && /^\d{2}$/.test(token.text)) {
        const next = toks[from + 1];
        if (next !== undefined &&
            (next.cats.includes('minuteMark') || (next.cats.includes('unit') && (next.value === 60 || next.value === 1)))) {
            const after = text[next.end];
            return after !== undefined && /\s/.test(after);
        }
    }
    return false;
}
export function matchTimeExpr(text, locale) {
    const toks = tokenize(text, indexFor(locale));
    if (toks.length === 0)
        return undefined;
    const ctx = { toks, text, i: 0 };
    const first = toks[0];
    if (isOp(first, '+')) {
        const rel = parseRelChain(ctx);
        if (rel === undefined)
            return undefined;
        return { ok: 'match', consumed: rel.consumed, residual: isResidual(toks, text, ctx.i), target: rel.target };
    }
    const relSingle = parseRelSingle(ctx);
    if (relSingle !== undefined) {
        return { ok: 'match', consumed: relSingle.consumed, residual: isResidual(toks, text, ctx.i), target: relSingle.target };
    }
    const at = parseAt(ctx);
    if (at === undefined)
        return undefined;
    if ('conflict' in at) {
        return { ok: 'conflict', consumed: ctx.toks[ctx.i - 1]?.end ?? 0, residual: false };
    }
    const steps = [];
    let consumed = at.consumed;
    for (;;) {
        const plus = ctx.toks[ctx.i];
        if (!isOp(plus, '+'))
            break;
        ctx.i += 1;
        const before = ctx.i;
        const duration = parseDurationUnits(ctx);
        if (duration !== undefined) {
            const durationEnd = ctx.toks[ctx.i - 1].end;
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
