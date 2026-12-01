import { DEFAULT_MAX_PROMPT_CHARS, userScheduleCreate, userScheduleDelete, userScheduleEditPrompt, userScheduleList, userSchedulePause, userScheduleResume, resolvePromptLimits, } from './user-tools.js';
import { DEFAULT_MAX_SCHEDULES } from './user-tools.js';
import { addLocalDays, epochFromLocal, localDateOf, localFieldsOf } from './smart-window.js';
import { detectTimeZone, formatAbsolute, formatHhmm, formatRelative } from './time-utils.js';
import { hostDictFor, hostFormat } from './strings.js';
import { isValidIanaZone } from './user-tools.js';
import { wordsFor, normalizeNumber } from './time-words.js';
import { MAX_AFTER_SECONDS } from './due.js';
import { isLocaleId } from './locales/locale-id.js';
let localeStack = [];
export function currentCommandLocale() {
    return localeStack.length > 0 ? localeStack[localeStack.length - 1] : undefined;
}
export function enterCommandLocale(locale) {
    localeStack.push(locale ?? 'zh');
    let popped = false;
    return () => {
        if (popped)
            return;
        popped = true;
        localeStack.pop();
    };
}
export function resetCommandLocaleForTest() {
    localeStack = [];
}
function activeLocale() {
    const id = currentCommandLocale();
    return isLocaleId(id) ? id : 'zh';
}
function tr() {
    return hostDictFor(currentCommandLocale());
}
function tf(key, params = {}) {
    return hostFormat(tr()[key], params);
}
const PREFIX = 'user-schedule';
function renderError(message) {
    return { kind: 'error', text: message };
}
function parsePayload(rawInput) {
    const text = rawInput.trim();
    if (text.length === 0)
        return { ok: false, text: tr().replyMissingPayload };
    try {
        const value = JSON.parse(text);
        if (value === null || typeof value !== 'object' || Array.isArray(value)) {
            return { ok: false, text: tr().replyPayloadNotObject };
        }
        return { ok: true, value };
    }
    catch {
        return { ok: false, text: tr().replyPayloadInvalid };
    }
}
const BARE_ID_RE = /^schedule-[\w-]+$/;
export function coercePayload(rawInput) {
    const text = rawInput.trim();
    if (text.length === 0)
        return { ok: false, text: tr().replyMissingPayload };
    if (BARE_ID_RE.test(text))
        return { ok: true, value: { id: text } };
    return parsePayload(text);
}
export const ADVANCED_SYNTAX_DISABLED = hostDictFor('zh').parseAdvancedDisabled;
function isMultiForm(target) {
    return target.kind === 'repeats' || target.kind === 'sequence' || target.kind === 'chain';
}
const CN_DIGIT = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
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
function normalizeInput(raw) {
    return raw
        .replace(/[：]/g, ':')
        .replace(/＋/g, '+')
        .replace(/[－—]/g, '-')
        .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
        .replace(/\s+/g, ' ')
        .trim();
}
const CN_UNIT_SECONDS = wordsFor('zh').unit;
export const MAX_OCCURRENCES = 10;
export const MIN_OCCURRENCE_INTERVAL_SECONDS = 60;
const LATIN_SEGMENT_RE = /^(?:\d+(?:[.,]\d+)?\s*[smhdw]\s*)+/i;
const REPEAT_SUFFIX_RE = /^\s*[*×xX]\s*(\d+)\s*(?:次|回|遍)?(?=\s|$)/;
const DANGLING_TIME_RE = /^\s*(?:[*×]\s*\d|[xX]\s*\d(?![0-9])|\+\s*\d|(?:\.{2,}|…)\s*\d|[::]\d{1,2}|\d{2}\s*[分秒]\s|(?:am|pm)\b)/i;
function latinSegmentSeconds(segment) {
    let total = 0;
    const unitRe = /(\d+(?:[.,]\d+)?)\s*([smhdw])/gi;
    for (const match of segment.matchAll(unitRe)) {
        const n = normalizeNumber(match[1] ?? '');
        if (n === undefined)
            continue;
        const u = (match[2] ?? 'm').toLowerCase();
        total += n * (u === 's' ? 1 : u === 'm' ? 60 : u === 'h' ? 3600 : u === 'd' ? 86400 : 604800);
    }
    return total > 0 ? Math.round(total) : undefined;
}
function scanLatinSegments(s, from) {
    let i = from;
    let lastEnd = from;
    const segments = [];
    for (;;) {
        const match = LATIN_SEGMENT_RE.exec(s.slice(i));
        if (match === null)
            break;
        const seconds = latinSegmentSeconds(match[0] ?? '');
        if (seconds === undefined)
            break;
        segments.push(seconds);
        i += match[0].length;
        lastEnd = trimTrailingSpace(s, i, from);
        const gap = /^\s*\+/.exec(s.slice(i));
        if (gap === null)
            return { consumed: lastEnd - from, segments };
        i += gap[0].length;
    }
    return segments.length > 0 ? { consumed: lastEnd - from, segments } : undefined;
}
function epochOfTarget(target, now) {
    return target.kind === 'after' ? now + target.afterSeconds * 1000 : target.epoch;
}
function expandOccurrences(target) {
    if (target.kind !== 'repeats' && target.kind !== 'sequence')
        return undefined;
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
        if (count > 1 && baseSeconds < MIN_OCCURRENCE_INTERVAL_SECONDS)
            return { ok: false, error: tooTight };
        return { ok: true, segments: Array.from({ length: count }, () => baseSeconds) };
    }
    const { segments } = target;
    if (segments.length > MAX_OCCURRENCES) {
        return { ok: false, error: tf('parseSegmentsTooMany', { count: segments.length, detail: tooMany }) };
    }
    if (segments.some((seconds) => seconds < MIN_OCCURRENCE_INTERVAL_SECONDS))
        return { ok: false, error: tooTight };
    return { ok: true, segments };
}
function trimTrailingSpace(s, i, from) {
    let j = i;
    while (j > from && /\s/.test(s[j - 1] ?? ''))
        j -= 1;
    return j;
}
function latinDurationStep(segment) {
    let days = 0;
    let seconds = 0;
    const unitRe = /(\d+(?:[.,]\d+)?)\s*([smhdw])/gi;
    for (const match of segment.matchAll(unitRe)) {
        const n = normalizeNumber(match[1] ?? '');
        if (n === undefined)
            continue;
        const u = (match[2] ?? 'm').toLowerCase();
        if (u === 'd')
            days += n;
        else if (u === 'w')
            days += n * 7;
        else
            seconds += n * (u === 's' ? 1 : u === 'm' ? 60 : 3600);
    }
    const wholeDays = Math.floor(days);
    seconds += (days - wholeDays) * 86400;
    const roundedSeconds = Math.round(seconds);
    if (wholeDays === 0 && roundedSeconds === 0)
        return undefined;
    return { kind: 'duration', days: wholeDays, seconds: roundedSeconds };
}
function extendAnchorChain(s, base, words = wordsFor('zh')) {
    const anchor = base.target;
    if (anchor.kind !== 'at')
        return undefined;
    const steps = [];
    let i = base.consumed;
    for (;;) {
        const gap = /^\s*\+/.exec(s.slice(i));
        if (gap === null)
            break;
        const from = i + gap[0].length;
        const dur = LATIN_SEGMENT_RE.exec(s.slice(from));
        const durationStep = dur === null ? undefined : latinDurationStep(dur[0] ?? '');
        if (dur !== null && durationStep !== undefined) {
            const rawEnd = from + dur[0].length;
            if (/[0-9a-z]/i.test(s[rawEnd] ?? ''))
                break;
            steps.push(durationStep);
            i = trimTrailingSpace(s, rawEnd, from);
            continue;
        }
        const stepMatch = matchSingleTimeExpr(s.slice(from), words);
        if (stepMatch === undefined || stepMatch.target.kind !== 'at')
            break;
        steps.push({ kind: 'at', target: stepMatch.target });
        i = trimTrailingSpace(s, from + stepMatch.consumed, from);
    }
    if (steps.length === 0)
        return undefined;
    return { consumed: i, target: { kind: 'chain', anchor, steps } };
}
function matchTimeExpr(s, words = wordsFor('zh')) {
    const single = matchSingleTimeExpr(s, words);
    if (single === undefined)
        return undefined;
    if (single.target.kind !== 'at')
        return single;
    return extendAnchorChain(s, single, words) ?? single;
}
function matchWordClock(text, words) {
    for (const re of words.clock) {
        const m = re.exec(text);
        if (m === null)
            continue;
        const rawHour = Number(m[1]);
        const minRaw = m[2];
        const minute = minRaw === undefined ? 0 : Number(minRaw);
        const markerMatch = /(am|pm)\b/i.exec(m[0]);
        const marker = markerMatch === null ? '' : markerMatch[1].toLowerCase();
        let hour = rawHour;
        if (marker === 'am')
            hour = rawHour === 12 ? 0 : rawHour;
        else if (marker === 'pm')
            hour = rawHour === 12 ? 12 : rawHour + 12;
        if (!Number.isInteger(hour) || hour < 0 || hour > 23)
            return undefined;
        if (!Number.isInteger(minute) || minute < 0 || minute > 59)
            return undefined;
        return { hour, minute, consumed: m[0].length };
    }
    return undefined;
}
function matchAmPmSuffix(text) {
    const m = /^(?:(\d{1,2}):(\d{2})|(\d{1,2})|(?:[零一二两三四五六七八九十]+|\d{1,2})\s*[点时時]\s*(?:(?:半|\d{1,2}|[一二三四五]+)\s*[分份]?)?)\s*(am|pm)(?![a-z])/i.exec(text);
    if (m === null)
        return undefined;
    const marker = (m[4] ?? '').toLowerCase();
    const parseClockPart = (raw) => {
        const colon = /^(\d{1,2}):(\d{2})/.exec(raw);
        if (colon !== null)
            return { hour: Number(colon[1]), minute: Number(colon[2]) };
        const pointMatch = /^(?:([零一二两三四五六七八九十]+)|(\d{1,2}))\s*[点时時]\s*(?:(半|\d{1,2}|[一二三四五]+)\s*[分份]?)?/.exec(raw);
        if (pointMatch !== null) {
            const h = pointMatch[1] === undefined ? Number(pointMatch[2]) : cnToNumber(pointMatch[1]);
            if (h === undefined)
                return undefined;
            const minRaw = pointMatch[3];
            const minute = minRaw === undefined ? 0 : minRaw === '半' ? 30 : (cnToNumber(minRaw) ?? -1);
            if (minute < 0)
                return undefined;
            return { hour: h, minute };
        }
        const bare = /^(\d{1,2})/.exec(raw);
        if (bare !== null)
            return { hour: Number(bare[1]), minute: 0 };
        return undefined;
    };
    const clockPart = m[0].replace(/\s*(am|pm)$/i, '');
    const parsed = parseClockPart(clockPart);
    if (parsed === undefined)
        return undefined;
    let hour = parsed.hour;
    if (marker === 'am')
        hour = parsed.hour === 12 ? 0 : parsed.hour;
    else
        hour = parsed.hour === 12 ? 12 : parsed.hour + 12;
    if (!Number.isInteger(hour) || hour < 0 || hour > 23)
        return undefined;
    if (!Number.isInteger(parsed.minute) || parsed.minute < 0 || parsed.minute > 59)
        return undefined;
    return { hour, minute: parsed.minute, consumed: m[0].length };
}
function matchSingleTimeExpr(s, words = wordsFor('zh')) {
    if (s.startsWith('+')) {
        const scan = scanLatinSegments(s, 1);
        if (scan !== undefined && scan.segments.length > 0) {
            let consumed = 1 + scan.consumed;
            let target;
            if (scan.segments.length === 1) {
                const suffix = REPEAT_SUFFIX_RE.exec(s.slice(consumed));
                const baseSeconds = scan.segments[0];
                if (suffix !== null) {
                    consumed += suffix[0].length;
                    target = { kind: 'repeats', baseSeconds, count: Number(suffix[1]) };
                }
                else {
                    target = { kind: 'after', afterSeconds: baseSeconds };
                }
            }
            else {
                target = { kind: 'sequence', segments: scan.segments };
            }
            const boundary = s[consumed];
            if (boundary !== undefined && /[0-9a-z]/i.test(boundary))
                return undefined;
            return { consumed, target };
        }
    }
    const cnRel = /^(半|\d+(?:\.\d+)?|[零一二两三四五六七八九十]+)\s*(个\s*小时|秒钟?|分钟?|小时|钟头|天|日|周)\s*(?:(?:以|之)\s*(?:后|後)|后|後)?/.exec(s);
    if (cnRel !== null) {
        const value = cnRel[1] === '半' ? 0.5 : cnToNumber(cnRel[1] ?? '');
        const unitKey = (cnRel[2] ?? '').replace(/\s+/g, '');
        const unitSeconds = CN_UNIT_SECONDS[unitKey];
        if (value === undefined || value <= 0 || unitSeconds === undefined)
            return undefined;
        const baseSeconds = Math.round(value * unitSeconds);
        let consumed = cnRel[0].length;
        const suffix = REPEAT_SUFFIX_RE.exec(s.slice(consumed));
        if (suffix !== null) {
            consumed += suffix[0].length;
            return { consumed, target: { kind: 'repeats', baseSeconds, count: Number(suffix[1]) } };
        }
        return { consumed, target: { kind: 'after', afterSeconds: baseSeconds } };
    }
    if (words.relative.length > 0) {
        for (const re of words.relative) {
            const m = re.exec(s);
            if (m === null)
                continue;
            const value = normalizeNumber(m[1] ?? '');
            const unitSeconds = words.unit[(m[2] ?? '').toLowerCase()];
            if (value === undefined || value <= 0 || unitSeconds === undefined)
                continue;
            const baseSeconds = Math.round(value * unitSeconds);
            let consumed = m[0].length;
            const suffix = REPEAT_SUFFIX_RE.exec(s.slice(consumed));
            if (suffix !== null) {
                consumed += suffix[0].length;
                return { consumed, target: { kind: 'repeats', baseSeconds, count: Number(suffix[1]) } };
            }
            return { consumed, target: { kind: 'after', afterSeconds: baseSeconds } };
        }
    }
    const compactFull = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(?!\d)/.exec(s);
    if (compactFull !== null) {
        return {
            consumed: compactFull[0].length,
            target: {
                kind: 'at',
                year: Number(compactFull[1]), month: Number(compactFull[2]), day: Number(compactFull[3]),
                hour: Number(compactFull[4]), minute: Number(compactFull[5]),
            },
        };
    }
    const compactShort = /^(\d{2})(\d{2})-(\d{2})(\d{2})(?!\d)/.exec(s);
    if (compactShort !== null) {
        return {
            consumed: compactShort[0].length,
            target: {
                kind: 'at',
                month: Number(compactShort[1]), day: Number(compactShort[2]),
                hour: Number(compactShort[3]), minute: Number(compactShort[4]),
            },
        };
    }
    let i = 0;
    let dayOffset;
    const dayWords = words.day;
    const sLower = s.toLowerCase();
    for (const [word, offset] of dayWords) {
        if (sLower.startsWith(word.toLowerCase())) {
            dayOffset = offset;
            i += word.length;
            break;
        }
    }
    while (s[i] === ' ')
        i += 1;
    let year;
    let month;
    let day;
    const rest1 = s.slice(i);
    const fullDate = /^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})[日号]?/.exec(rest1);
    if (fullDate !== null) {
        year = Number(fullDate[1]);
        month = Number(fullDate[2]);
        day = Number(fullDate[3]);
        i += fullDate[0].length;
    }
    else {
        const shortDate = /^(\d{1,2})[月/-](\d{1,2})[日号]?/.exec(rest1);
        if (shortDate !== null && (shortDate[0].includes('月') || shortDate[0].includes('-') || shortDate[0].includes('/'))) {
            month = Number(shortDate[1]);
            day = Number(shortDate[2]);
            i += shortDate[0].length;
        }
    }
    while (s[i] === ' ')
        i += 1;
    const rest2 = s.slice(i);
    let hour;
    let minute = 0;
    let timeLen = 0;
    const colonTime = /^(\d{1,2}):(\d{2})/.exec(rest2);
    const cnTime = /^(\d{1,2}|[零一二两三四五六七八九十]+)\s*[点时時]\s*(?:(半|\d{1,2}|[一二三四五]+)\s*[分份]?)?\s*整?/.exec(rest2);
    const wordClock = words.clock.length > 0 ? matchWordClock(rest2, words) : undefined;
    const ampm = wordClock === undefined ? matchAmPmSuffix(rest2) : undefined;
    if (wordClock !== undefined) {
        hour = wordClock.hour;
        minute = wordClock.minute;
        timeLen = wordClock.consumed;
    }
    else if (ampm !== undefined) {
        hour = ampm.hour;
        minute = ampm.minute;
        timeLen = ampm.consumed;
    }
    else if (colonTime !== null) {
        hour = Number(colonTime[1]);
        minute = Number(colonTime[2]);
        timeLen = colonTime[0].length;
    }
    else if (cnTime !== null) {
        const h = cnToNumber(cnTime[1] ?? '');
        if (h === undefined)
            return undefined;
        hour = h;
        const minRaw = cnTime[2];
        if (minRaw !== undefined) {
            minute = minRaw === '半' ? 30 : (cnToNumber(minRaw) ?? -1);
            if (minute < 0)
                return undefined;
        }
        timeLen = cnTime[0].length;
    }
    else if (dayOffset === undefined && year === undefined && month === undefined) {
        const bare = /^(\d{2})(\d{2})(?!\d)(?=\s|\+|$)/.exec(rest2);
        if (bare !== null) {
            hour = Number(bare[1]);
            minute = Number(bare[2]);
            timeLen = bare[0].length;
        }
    }
    if (hour === undefined)
        return undefined;
    i += timeLen;
    return {
        consumed: i,
        target: {
            kind: 'at', hour, minute,
            ...(year !== undefined ? { year } : {}),
            ...(month !== undefined ? { month } : {}),
            ...(day !== undefined ? { day } : {}),
            ...(dayOffset !== undefined ? { dayOffset } : {}),
        },
    };
}
function resolveTarget(matched, now, timeZone) {
    const t = matched.target;
    if (t.kind === 'after') {
        return { status: 'ok', target: { kind: 'after', afterSeconds: t.afterSeconds } };
    }
    if (t.kind === 'repeats' || t.kind === 'sequence' || t.kind === 'chain') {
        return { status: 'error', error: tr().parseInternalUnhandled };
    }
    if ((t.month !== undefined && (t.month < 1 || t.month > 12)) ||
        (t.day !== undefined && (t.day < 1 || t.day > 31)) ||
        t.hour > 23 || t.minute > 59) {
        return { status: 'error', error: tr().parseInvalidField };
    }
    const hhmm = `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
    const epochOf = (date) => {
        const e = epochFromLocal(date, `${hhmm}:00`, timeZone);
        return e === undefined || Number.isNaN(e) ? undefined : e;
    };
    const atOk = (date) => ({
        status: 'ok',
        target: { kind: 'at', at: { date, time: `${hhmm}:00`, time_zone: timeZone }, epoch: epochOf(date) },
    });
    if (t.year !== undefined && t.month !== undefined && t.day !== undefined) {
        const date = `${String(t.year).padStart(4, '0')}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
        const epoch = epochOf(date);
        if (epoch === undefined)
            return { status: 'error', error: tr().parseDateNotExist };
        if (epoch <= now)
            return { status: 'error', error: tr().parseTimePassed };
        return atOk(date);
    }
    if (t.month !== undefined && t.day !== undefined) {
        const thisYear = localFieldsOf(now, timeZone).year;
        let sawAnyRealDate = false;
        for (const y of [thisYear, thisYear + 1]) {
            const date = `${y}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
            const epoch = epochOf(date);
            if (epoch === undefined)
                continue;
            sawAnyRealDate = true;
            if (epoch > now)
                return atOk(date);
        }
        return {
            status: 'error',
            error: sawAnyRealDate ? tr().parseTimePassed : tr().parseDateNotExist,
        };
    }
    if (t.dayOffset !== undefined) {
        const date = addLocalDays(localDateOf(now, timeZone), t.dayOffset);
        const epoch = epochOf(date);
        if (epoch === undefined)
            return { status: 'error', error: tr().parseTimeUnresolvable };
        if (epoch <= now)
            return { status: 'error', error: tr().parseTimePassedToday };
        return atOk(date);
    }
    const base = localDateOf(now, timeZone);
    for (let add = 0; add < 8; add += 1) {
        const date = add === 0 ? base : addLocalDays(base, add);
        const epoch = epochOf(date);
        if (epoch !== undefined && epoch > now)
            return atOk(date);
    }
    return { status: 'error', error: tr().parseTimeUnresolvable };
}
function resolveChain(chain, now, timeZone) {
    const landed = resolveTarget({ consumed: 0, target: chain.anchor }, now, timeZone);
    if (landed.status === 'error')
        return { ok: false, error: landed.error };
    if (landed.target.kind !== 'at')
        return { ok: false, error: tr().parseAnchorNotAbsolute };
    const targets = [landed.target];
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
                epoch += step.seconds * 1000;
                date = localDateOf(epoch, timeZone);
                const f = localFieldsOf(epoch, timeZone);
                time = `${String(f.hour).padStart(2, '0')}:${String(f.minute).padStart(2, '0')}:00`;
            }
        }
        else {
            const next = resolveTarget({ consumed: 0, target: step.target }, epoch, timeZone);
            if (next.status === 'error')
                return { ok: false, error: next.error };
            if (next.target.kind !== 'at')
                return { ok: false, error: tr().parseChainStepInvalid };
            date = next.target.at.date;
            time = next.target.at.time;
            epoch = next.target.epoch;
        }
        targets.push({ kind: 'at', at: { date, time, time_zone: timeZone }, epoch });
    }
    return { ok: true, targets };
}
function upperBoundViolation(targets, now) {
    for (const target of targets) {
        if (target.kind === 'after') {
            if (target.afterSeconds > MAX_AFTER_SECONDS)
                return tf('parseAfterTooLong', { maxDays: Math.floor(MAX_AFTER_SECONDS / 86400) });
            continue;
        }
        const remainingSeconds = (target.epoch - now) / 1000;
        if (remainingSeconds > MAX_AFTER_SECONDS)
            return tf('parseAfterTooLong', { maxDays: Math.floor(MAX_AFTER_SECONDS / 86400) });
    }
    return undefined;
}
export function parseScheduleInput(raw, now, timeZone, limits = { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS }, options = { advancedSyntax: true }) {
    const exitLocale = options.locale === undefined ? undefined : enterCommandLocale(options.locale);
    try {
        if (!isValidIanaZone(timeZone)) {
            return { ok: false, error: tf('parseTimeZoneInvalid', { timeZone }) };
        }
        return parseScheduleInputIn(raw, now, timeZone, limits, options);
    }
    finally {
        exitLocale?.();
    }
}
function parseScheduleInputIn(raw, now, timeZone, limits, options) {
    const s = normalizeInput(raw);
    if (s.length === 0)
        return { ok: false, error: tr().parseUsage };
    const words = wordsFor(options.locale);
    const matched = matchTimeExpr(s, words);
    if (matched === undefined) {
        return {
            ok: false,
            error: tr().parseUnrecognized,
        };
    }
    const rest = s.slice(matched.consumed);
    if (DANGLING_TIME_RE.test(rest)) {
        return {
            ok: false,
            error: tr().parseDanglingSuffix,
        };
    }
    if (options.advancedSyntax === false && isMultiForm(matched.target)) {
        return { ok: false, error: tr().parseAdvancedDisabled };
    }
    const occurrences = expandOccurrences(matched.target);
    if (occurrences !== undefined && !occurrences.ok)
        return { ok: false, error: occurrences.error };
    let targets;
    if (matched.target.kind === 'chain') {
        const { steps } = matched.target;
        if (steps.length + 1 > MAX_OCCURRENCES) {
            return { ok: false, error: tf('parseChainTooMany', { count: steps.length + 1, max: MAX_OCCURRENCES }) };
        }
        const chain = resolveChain(matched.target, now, timeZone);
        if (!chain.ok)
            return { ok: false, error: chain.error };
        for (let index = 1; index < chain.targets.length; index += 1) {
            const prev = chain.targets[index - 1];
            const cur = chain.targets[index];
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
    }
    else if (occurrences !== undefined) {
        const expanded = [];
        let cumulative = 0;
        for (const seconds of occurrences.segments) {
            cumulative += seconds;
            expanded.push({ kind: 'after', afterSeconds: cumulative });
        }
        targets = expanded;
    }
    else {
        const resolved = resolveTarget(matched, now, timeZone);
        if (resolved.status === 'error')
            return { ok: false, error: resolved.error };
        targets = [resolved.target];
    }
    const outOfRange = upperBoundViolation(targets, now);
    if (outOfRange !== undefined)
        return { ok: false, error: outOfRange };
    const content = rest.trim();
    if (content.length === 0)
        return { ok: false, error: tf('parseContentEmpty') };
    if (content.length > limits.maxChars) {
        return { ok: false, error: tf('parseContentTooLong', { chars: limits.maxChars }) };
    }
    return { ok: true, target: targets[0], targets, content };
}
export function parseScheduleSpec(spec, now, timeZone) {
    if (!isValidIanaZone(timeZone)) {
        return { ok: false, error: tf('parseTimeZoneInvalid', { timeZone }) };
    }
    const s = normalizeInput(spec);
    const matched = matchTimeExpr(s, wordsFor(currentCommandLocale()));
    if (matched === undefined) {
        return { ok: false, error: tr().parseUnrecognizedSpec };
    }
    const occurrences = expandOccurrences(matched.target);
    if (occurrences !== undefined && !occurrences.ok)
        return { ok: false, error: occurrences.error };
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
    const resolved = resolveTarget(matched, now, timeZone);
    if (resolved.status === 'error')
        return { ok: false, error: resolved.error };
    const outOfRange = upperBoundViolation([resolved.target], now);
    if (outOfRange !== undefined)
        return { ok: false, error: outOfRange };
    if (s.slice(matched.consumed).trim().length > 0) {
        return { ok: false, error: tr().parseUnrecognizedSpec };
    }
    if (resolved.target.kind === 'after') {
        return { ok: true, kind: 'after', afterSeconds: resolved.target.afterSeconds };
    }
    return { ok: true, kind: 'at', at: resolved.target.at, epoch: resolved.target.epoch };
}
function describeEpochs(epochs, timeZone) {
    const first = epochs[0];
    if (first === undefined)
        return '';
    const locale = activeLocale();
    const separator = locale === 'zh' ? '、' : ', ';
    const base = localFieldsOf(first, timeZone);
    return epochs
        .map((epoch, index) => {
        if (index === 0)
            return formatAbsolute(epoch, timeZone, locale);
        const f = localFieldsOf(epoch, timeZone);
        const sameDate = f.year === base.year && f.month === base.month && f.day === base.day;
        return sameDate ? formatHhmm(epoch, timeZone) : formatAbsolute(epoch, timeZone, locale);
    })
        .join(separator);
}
function joinParenthetical(inner, locale) {
    return locale === 'zh' ? `（${inner}）` : ` (${inner})`;
}
export function userScheduleCommands(ctx, getSettings = DEFAULT_MAX_SCHEDULES, onUserChange, onUserSteer, getLocale) {
    const t = hostDictFor(getLocale?.());
    const withLocale = (handler) => async (invocation) => {
        const exit = enterCommandLocale(getLocale?.());
        try {
            return await handler(invocation);
        }
        finally {
            exit();
        }
    };
    const resolveSettings = () => {
        if (typeof getSettings === 'function') {
            const value = getSettings();
            if (typeof value === 'number') {
                return { maxSchedules: value, limits: { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS }, advancedSyntax: true };
            }
            const maxSchedules = value?.maxSchedules ?? DEFAULT_MAX_SCHEDULES;
            const limits = resolvePromptLimits({
                allowLongPrompts: value?.allowLongPrompts,
                maxPromptChars: value?.maxPromptChars,
            });
            return { maxSchedules, limits, advancedSyntax: value?.advancedSyntax !== false };
        }
        return { maxSchedules: getSettings, limits: { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS }, advancedSyntax: true };
    };
    const armScheduler = (agent) => {
        try {
            return onUserChange?.(agent) ?? true;
        }
        catch {
            return false;
        }
    };
    const create = {
        name: `${PREFIX}-create`,
        description: t.cmdLaterDesc,
        input: {
            hint: t.cmdCreateHint,
        },
        recordInput: false,
        handler: withLocale(async (invocation) => {
            const parsed = coercePayload(invocation.rawInput);
            if (!parsed.ok)
                return renderError(parsed.text);
            const { maxSchedules, limits } = resolveSettings();
            const result = await userScheduleCreate(parsed.value, invocation.agent, ctx, maxSchedules, undefined, limits);
            if (!result.ok) {
                return { kind: 'error', text: `${result.code}: ${result.message}` };
            }
            const armed = armScheduler(invocation.agent);
            return {
                kind: 'success',
                text: JSON.stringify(armed ? { ...result } : { ...result, warning: t.warnSchedulerNotArmed }),
            };
        }),
    };
    const list = {
        name: `${PREFIX}-list`,
        description: t.cmdListDesc,
        input: {
            hint: t.cmdListHint,
        },
        recordInput: false,
        handler: withLocale(async (invocation) => {
            const result = await userScheduleList(invocation.agent);
            if (!result.ok) {
                return { kind: 'error', text: `${result.code}: ${result.message}` };
            }
            return { kind: 'success', text: JSON.stringify(result.schedules) };
        }),
    };
    const del = {
        name: `${PREFIX}-delete`,
        description: t.cmdDeleteDesc,
        input: {
            hint: t.cmdIdHint,
        },
        recordInput: false,
        handler: withLocale(async (invocation) => {
            const parsed = coercePayload(invocation.rawInput);
            if (!parsed.ok)
                return renderError(parsed.text);
            const id = parsed.value['id'];
            const result = await userScheduleDelete(id, invocation.agent, ctx);
            if (!result.ok) {
                return { kind: 'error', text: `${result.code}: ${result.message}` };
            }
            if (result.deleted) {
                try {
                    onUserChange?.(invocation.agent);
                }
                catch {
                }
            }
            return { kind: 'success', text: JSON.stringify({ id: result.id, deleted: result.deleted }) };
        }),
    };
    const edit = {
        name: `${PREFIX}-edit`,
        description: t.cmdEditDesc,
        input: {
            hint: t.cmdEditHint,
        },
        recordInput: false,
        handler: withLocale(async (invocation) => {
            const parsed = coercePayload(invocation.rawInput);
            if (!parsed.ok)
                return renderError(parsed.text);
            const value = parsed.value;
            if (value['prompt'] === undefined) {
                const id = value['id'];
                if (typeof id === 'string' && id.length > 0 && id.trim() === id) {
                    return renderError(tr().replyEditMissingPrompt);
                }
            }
            const { limits } = resolveSettings();
            const result = await userScheduleEditPrompt(value['id'], value['prompt'], invocation.agent, ctx, limits);
            if (!result.ok) {
                return { kind: 'error', text: `${result.code}: ${result.message}` };
            }
            try {
                onUserChange?.(invocation.agent);
            }
            catch {
            }
            return { kind: 'success', text: JSON.stringify(result) };
        }),
    };
    const pause = {
        name: `${PREFIX}-pause`,
        description: t.cmdPauseDesc,
        input: {
            hint: t.cmdIdHint,
        },
        recordInput: false,
        handler: withLocale(async (invocation) => {
            const parsed = coercePayload(invocation.rawInput);
            if (!parsed.ok)
                return renderError(parsed.text);
            const id = parsed.value['id'];
            const result = await userSchedulePause(id, invocation.agent, ctx);
            if (!result.ok) {
                return { kind: 'error', text: `${result.code}: ${result.message}` };
            }
            try {
                onUserChange?.(invocation.agent);
            }
            catch {
            }
            return { kind: 'success', text: JSON.stringify(result) };
        }),
    };
    const resume = {
        name: `${PREFIX}-resume`,
        description: t.cmdResumeDesc,
        input: {
            hint: t.cmdResumeHint,
        },
        recordInput: false,
        handler: withLocale(async (invocation) => {
            const parsed = coercePayload(invocation.rawInput);
            if (!parsed.ok)
                return renderError(parsed.text);
            const uid = parsed.value['uid']
                ?? parsed.value['id'];
            const { maxSchedules } = resolveSettings();
            const result = await userScheduleResume(uid, invocation.agent, ctx, maxSchedules);
            if (!result.ok) {
                return { kind: 'error', text: `${result.code}: ${result.message}` };
            }
            try {
                onUserChange?.(invocation.agent);
            }
            catch {
            }
            return { kind: 'success', text: JSON.stringify(result) };
        }),
    };
    const steer = {
        name: `${PREFIX}-steer-now`,
        description: t.cmdSteerDesc,
        input: {
            hint: t.cmdIdHint,
        },
        recordInput: false,
        handler: withLocale(async (invocation) => {
            if (onUserSteer === undefined) {
                return { kind: 'error', text: tr().replySteerNotInjected };
            }
            const parsed = coercePayload(invocation.rawInput);
            if (!parsed.ok)
                return renderError(parsed.text);
            const id = parsed.value['id'];
            if (typeof id !== 'string' || id.length === 0) {
                return { kind: 'error', text: tr().replySteerIdRequired };
            }
            try {
                const result = await onUserSteer(invocation.agent, id);
                if (!result.ok) {
                    return { kind: 'error', text: `${result.code}: ${result.message}` };
                }
                return { kind: 'success', text: JSON.stringify(result) };
            }
            catch (error) {
                return {
                    kind: 'error',
                    text: `steer_failed: ${error instanceof Error ? error.message : String(error)}`,
                };
            }
        }),
    };
    const buildQuickHandler = (delivery) => {
        return withLocale(async (invocation) => {
            const timeZone = detectTimeZone();
            const { maxSchedules, limits, advancedSyntax } = resolveSettings();
            const now = Date.now();
            const parsed = parseScheduleInput(invocation.rawInput, now, timeZone, limits, { advancedSyntax, locale: currentCommandLocale() });
            if (!parsed.ok)
                return renderError(parsed.error);
            const content = parsed.content;
            const attachments = delivery === 'user' ? invocation.attachments : [];
            const epochs = [];
            let failure;
            for (const target of parsed.targets) {
                const input = target.kind === 'after'
                    ? { prompt: content, after_seconds: target.afterSeconds, time_zone: timeZone }
                    : { prompt: content, at: target.at, time_zone: timeZone };
                const result = await userScheduleCreate(input, invocation.agent, ctx, maxSchedules, { trustedDelivery: delivery, attachments }, limits);
                if (!result.ok) {
                    failure = `${result.code}: ${result.message}`;
                    break;
                }
                epochs.push(target.kind === 'after' ? now + target.afterSeconds * 1000 : target.epoch);
            }
            if (epochs.length === 0)
                return renderError(failure ?? tr().replyCreateFailed);
            const armed = armScheduler(invocation.agent);
            const locale = activeLocale();
            const verb = delivery === 'user' ? tr().replyVerbWill : tr().replyVerbSet;
            const hint = epochs.length === 1
                ? delivery === 'user'
                    ? tr().replyHintLaterOneShot
                    : tr().replyHintReminderOneShot
                : delivery === 'user'
                    ? tr().replyHintLaterMulti
                    : tr().replyHintReminderMulti;
            const attachNote = attachments.length > 0
                ? tf('replyWithAttachments', { count: attachments.length })
                : '';
            const times = epochs.length === 1
                ? `${formatAbsolute(epochs[0], timeZone, locale)}${joinParenthetical(formatRelative(epochs[0], now, tr()), locale)}`
                : describeEpochs(epochs, timeZone);
            const head = epochs.length === 1
                ? `${verb}${locale === 'zh' ? '' : ' '}${times}`
                : tf('replyExpanded', { count: epochs.length, times });
            const quoteGap = locale === 'zh' ? '' : ' ';
            const partial = failure !== undefined && epochs.length < parsed.targets.length
                ? tf('replyPartial', {
                    created: epochs.length,
                    total: parsed.targets.length,
                    failure,
                })
                : '';
            const joined = tr().replyPartsJoined;
            const notArmed = armed ? '' : `${joined}${t.warnSchedulerNotArmed}`;
            return {
                kind: 'success',
                text: `${head}${quoteGap}${tf('replyQuoted', { content })}${attachNote}${hint}${partial}${notArmed}`,
            };
        });
    };
    const quick = {
        name: 'schedule',
        description: t.quickScheduleDesc,
        input: {
            hint: t.quickScheduleHint,
        },
        recordInput: false,
        handler: buildQuickHandler('context'),
    };
    const laterInput = {
        hint: t.quickLaterHint,
        attachments: true,
    };
    const later = {
        name: 'later',
        description: t.quickLaterDesc,
        input: laterInput,
        recordInput: false,
        handler: buildQuickHandler('user'),
    };
    return [create, list, del, edit, pause, resume, steer, quick, later];
}
export function registerUserScheduleCommands(ctx, getSettings = DEFAULT_MAX_SCHEDULES, onUserChange, onUserSteer, getLocale) {
    const disposers = userScheduleCommands(ctx, getSettings, onUserChange, onUserSteer, getLocale).map((definition) => {
        try {
            return ctx.commands.register(definition);
        }
        catch (error) {
            ctx.logger.warn(`later: 命令 ${definition.name} 注册失败: ${error instanceof Error ? error.message : String(error)}`);
            return () => undefined;
        }
    });
    return () => {
        for (const dispose of disposers.reverse())
            dispose();
    };
}
