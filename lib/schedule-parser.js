import { addLocalDays, epochFromLocal, localDateOf, localFieldsOf } from './smart-window.js';
import { hostDictFor, hostFormat } from './strings.js';
import { DEFAULT_MAX_PROMPT_CHARS, isValidIanaZone } from './user-tools.js';
import { matchTimeExpr, normalizeForMatch } from './time-matcher.js';
import { MAX_AFTER_SECONDS } from './due.js';
import { isLocaleId } from './locales/locale-id.js';
import { currentLocale, enterLocale, resetLocaleScopeForTest, } from './locale-scope.js';
export const currentCommandLocale = currentLocale;
export const enterCommandLocale = enterLocale;
export const resetCommandLocaleForTest = resetLocaleScopeForTest;
export function activeLocale() {
    const id = currentCommandLocale();
    return isLocaleId(id) ? id : 'zh';
}
export function tr() {
    return hostDictFor(currentCommandLocale());
}
export function tf(key, params = {}) {
    return hostFormat(tr()[key], params);
}
function isMultiForm(target) {
    return target.kind === 'repeats' || target.kind === 'sequence' || target.kind === 'chain';
}
export const MAX_OCCURRENCES = 10;
export const MIN_OCCURRENCE_INTERVAL_SECONDS = 60;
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
function resolveTarget(t, now, timeZone) {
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
    const landed = resolveTarget(chain.anchor, now, timeZone);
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
            const next = resolveTarget(step.target, epoch, timeZone);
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
    const norm = normalizeForMatch(raw);
    if (norm.text.trim().length === 0)
        return { ok: false, error: tr().parseUsage };
    const matched = matchTimeExpr(norm.text, options.locale);
    if (matched === undefined) {
        return {
            ok: false,
            error: tr().parseUnrecognized,
        };
    }
    if (matched.ok === 'conflict') {
        return { ok: false, error: tr().parseInvalidField };
    }
    if (matched.residual) {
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
        const resolved = resolveTarget(matched.target, now, timeZone);
        if (resolved.status === 'error')
            return { ok: false, error: resolved.error };
        targets = [resolved.target];
    }
    const outOfRange = upperBoundViolation(targets, now);
    if (outOfRange !== undefined)
        return { ok: false, error: outOfRange };
    const content = norm.rawSlice(matched.consumed).trim();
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
    const norm = normalizeForMatch(spec);
    const matched = matchTimeExpr(norm.text, currentCommandLocale());
    if (matched === undefined) {
        return { ok: false, error: tr().parseUnrecognizedSpec };
    }
    if (matched.ok === 'conflict') {
        return { ok: false, error: tr().parseInvalidField };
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
    const resolved = resolveTarget(matched.target, now, timeZone);
    if (resolved.status === 'error')
        return { ok: false, error: resolved.error };
    const outOfRange = upperBoundViolation([resolved.target], now);
    if (outOfRange !== undefined)
        return { ok: false, error: outOfRange };
    if (norm.rawSlice(matched.consumed).trim().length > 0) {
        return { ok: false, error: tr().parseUnrecognizedSpec };
    }
    if (resolved.target.kind === 'after') {
        return { ok: true, kind: 'after', afterSeconds: resolved.target.afterSeconds };
    }
    return { ok: true, kind: 'at', at: resolved.target.at, epoch: resolved.target.epoch };
}
