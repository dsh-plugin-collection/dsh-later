import { MAX_AFTER_SECONDS, MIN_EVERY_SECONDS } from './due.js';
import { epochFromLocal } from './smart-window.js';
import { canonicalInstantString, canonicalLocalClock, canonicalLocalDate, detectTimeZone, } from './time-utils.js';
import { hostT, hostTf } from './user-errors.js';
export const DEFAULT_MAX_PROMPT_CHARS = 1000;
export function resolvePromptLimits(settings) {
    const allowLong = settings?.allowLongPrompts === true;
    const raw = settings?.maxPromptChars;
    const valid = typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 && Math.floor(raw) === raw;
    if (allowLong && valid)
        return { allowLong: true, maxChars: raw };
    return { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS };
}
export function validatePrompt(raw, limits) {
    const prompt = typeof raw === 'string' ? raw : '';
    const trimmed = prompt.trim();
    if (trimmed.length === 0) {
        return { ok: false, code: 'invalid_prompt', message: hostT().errToolPromptEmpty };
    }
    if (trimmed.length > limits.maxChars) {
        return {
            ok: false,
            code: 'invalid_prompt',
            message: hostTf('errToolPromptTooLong', { maxChars: limits.maxChars }),
        };
    }
    return { ok: true, value: trimmed };
}
export function validateCreateInput(input, limits = { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS }) {
    if (typeof input !== 'object' || input === null || Array.isArray(input)) {
        return { ok: false, code: 'invalid_rule', message: hostT().errToolCreateNotObject };
    }
    const args = input;
    const promptResult = validatePrompt(args['prompt'], limits);
    if (!promptResult.ok)
        return promptResult;
    const trimmed = promptResult.value;
    const selectorCount = Number(args['after_seconds'] !== undefined) +
        Number(args['at'] !== undefined) +
        Number(args['every_seconds'] !== undefined);
    if (selectorCount !== 1) {
        return {
            ok: false,
            code: 'invalid_selector',
            message: hostT().errToolSelectorExactlyOne,
        };
    }
    const time_zone = typeof args['time_zone'] === 'string' && args['time_zone'].length > 0
        ? args['time_zone']
        :
            detectTimeZone();
    if (!isValidIanaZone(time_zone)) {
        return { ok: false, code: 'invalid_time_zone', message: hostT().errToolTimeZoneInvalid };
    }
    let atNormalized;
    if (args['at'] !== undefined) {
        const at = args['at'];
        if (typeof at === 'string') {
            atNormalized = canonicalInstantString(at);
            if (atNormalized === undefined) {
                return {
                    ok: false,
                    code: 'invalid_rule',
                    message: hostT().errToolAtNeedsZone,
                };
            }
        }
        else if (typeof at === 'object' && at !== null && !Array.isArray(at)) {
            const obj = at;
            if (typeof obj['date'] !== 'string' || typeof obj['time'] !== 'string' || typeof obj['time_zone'] !== 'string') {
                return { ok: false, code: 'invalid_rule', message: hostT().errToolAtObjectMissing };
            }
            const date = canonicalLocalDate(obj['date']);
            if (date === undefined) {
                return { ok: false, code: 'invalid_rule', message: hostT().errToolAtBadDate };
            }
            const time = canonicalLocalClock(obj['time']);
            if (time === undefined) {
                return {
                    ok: false,
                    code: 'invalid_rule',
                    message: hostT().errToolAtBadTime,
                };
            }
            if (!isValidIanaZone(obj['time_zone'])) {
                return { ok: false, code: 'invalid_time_zone', message: hostT().errToolAtTimeZoneInvalid };
            }
            if (epochFromLocal(date, time, obj['time_zone']) === undefined) {
                return {
                    ok: false,
                    code: 'invalid_rule',
                    message: hostTf('errToolAtLocalGap', {
                        date,
                        time,
                        timeZone: String(obj['time_zone']),
                    }),
                };
            }
            atNormalized = { date, time, time_zone: obj['time_zone'] };
        }
        else {
            return { ok: false, code: 'invalid_rule', message: hostT().errToolAtShape };
        }
    }
    const maxDays = Math.floor(MAX_AFTER_SECONDS / 86400);
    const tooLong = () => ({
        ok: false,
        code: 'invalid_rule',
        message: hostTf('errToolAfterTooLong', { maxDays }),
    });
    for (const key of ['after_seconds', 'every_seconds']) {
        const raw = args[key];
        if (raw === undefined)
            continue;
        if (typeof raw !== 'number' || !Number.isFinite(raw) || !Number.isInteger(raw) || raw <= 0) {
            return { ok: false, code: 'invalid_rule', message: hostT().errToolAfterBadNumber };
        }
        if (raw > MAX_AFTER_SECONDS)
            return tooLong();
    }
    const everyRaw = args['every_seconds'];
    if (typeof everyRaw === 'number' && Number.isInteger(everyRaw) && everyRaw < MIN_EVERY_SECONDS) {
        return { ok: false, code: 'frequency_too_high', message: hostT().errFrequencyTooHigh };
    }
    return { ok: true, value: { prompt: trimmed, time_zone, ...remainingSelectors(args, atNormalized) } };
}
function remainingSelectors(args, at) {
    const out = {};
    if (args['after_seconds'] !== undefined)
        out['after_seconds'] = args['after_seconds'];
    if (at !== undefined)
        out['at'] = at;
    if (args['every_seconds'] !== undefined)
        out['every_seconds'] = args['every_seconds'];
    return out;
}
export function isValidIanaZone(value) {
    if (typeof value !== 'string' || value.length === 0)
        return false;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: value });
        return true;
    }
    catch {
        return false;
    }
}
