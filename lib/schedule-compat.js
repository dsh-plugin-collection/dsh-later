import * as sched from '@deepseek-ai/dsh-schedule';
import { randomUUID } from 'node:crypto';
import { PLUGIN_KIND_RETIRED_SINCE, readKernelVersion, versionAtLeast, } from './upstream-compat.js';
import { withLaterReminderMarker } from './later-message-source.js';
const { ScheduleId } = sched;
export const SCHEDULE_TITLE_MAX = 120;
export function pickUpstreamExport(name) {
    return sched[name];
}
const pick = pickUpstreamExport;
export function allocateScheduleIdCompat(_folded) {
    return ScheduleId(`schedule-${randomUUID()}`);
}
export function deriveScheduleTitle(prompt) {
    const normalized = prompt.trim();
    if (normalized.length === 0)
        return '定时提醒';
    if (normalized.length <= SCHEDULE_TITLE_MAX)
        return normalized;
    const clipped = normalized.slice(0, SCHEDULE_TITLE_MAX - 1);
    const lastBreak = Math.max(clipped.lastIndexOf(' '), clipped.lastIndexOf('　'));
    const body = lastBreak >= SCHEDULE_TITLE_MAX * 0.6 ? clipped.slice(0, lastBreak) : clipped;
    return `${body.trimEnd()}…`;
}
function createRecord(name, id, prompt, selector, now) {
    const fn = pick(name);
    if (typeof fn !== 'function') {
        throw new Error(`dsh-later: dsh-schedule does not export ${name} — unsupported kernel generation.`);
    }
    return fn.length >= 5
        ? fn(id, prompt, selector, now, deriveScheduleTitle(prompt))
        : fn(id, prompt, selector, now);
}
export function createAfterRecord(id, prompt, afterSeconds, now) {
    return createRecord('createAfterScheduleRecord', id, prompt, afterSeconds, now);
}
export function createAtRecord(id, prompt, scheduledAt, now) {
    return createRecord('createAtScheduleRecord', id, prompt, scheduledAt, now);
}
export function createEveryRecord(id, prompt, everySeconds, now) {
    return createRecord('createEveryScheduleRecord', id, prompt, everySeconds, now);
}
export function renderRecurringBatchFraming(reminders) {
    const render = pick('renderEveryReminderBatchFraming') ??
        pick('renderRecurringReminderBatchFraming');
    if (typeof render !== 'function') {
        throw new Error('dsh-later: dsh-schedule exposes neither renderEveryReminderBatchFraming ' +
            'nor renderRecurringReminderBatchFraming — unsupported kernel generation.');
    }
    return render(reminders);
}
let decisionCache;
let warnedFallback = false;
export function resetMessageSourceDecision() {
    decisionCache = undefined;
    warnedFallback = false;
}
export function messageSourceDecision(options = {}) {
    if (decisionCache !== undefined)
        return decisionCache;
    const readKernel = options.readKernel ?? readKernelVersion;
    const kernel = readKernel();
    if (kernel !== undefined) {
        const retired = versionAtLeast(kernel.version, PLUGIN_KIND_RETIRED_SINCE);
        if (retired !== undefined) {
            decisionCache = {
                kind: retired ? 'schedule' : 'plugin',
                via: 'kernel-version',
                detail: `内核 ${kernel.version}（读自 ${kernel.specifier}），plugin kind ${retired ? '已淘汰' : '仍受支持'}（阈值 ${PLUGIN_KIND_RETIRED_SINCE}）`,
            };
            return decisionCache;
        }
    }
    const hasModernRenderName = options.hasModernRenderName
        ?? (() => pick('renderRecurringReminderBatchFraming') !== undefined);
    const kind = hasModernRenderName() ? 'schedule' : 'plugin';
    if (!warnedFallback) {
        warnedFallback = true;
        const warn = options.warn ?? ((message) => console.warn(message));
        warn('dsh-later: 读不到内核版本，退回符号探测判定消息 source kind。在 0.1.7-rc.1 这类'
            + '「旧符号仍在、plugin kind 已淘汰」的组合代上这会选错（issue #75），表现为提醒到点'
            + '不投递且无报错。排查：确认插件的解析根能解析到 @deepseek-ai/dsh 或 dsh-schedule 的 package.json。');
    }
    const decision = {
        kind,
        via: 'symbol-probe',
        detail: `符号探测（内核版本读不到，阈值 ${PLUGIN_KIND_RETIRED_SINCE} 无法应用）`,
    };
    decisionCache = decision;
    return decision;
}
export function scheduleMessageSource(boundedSummary, options) {
    const plain = { form: 'notice', summary: boundedSummary };
    const base = options?.reminder === true
        ? withLaterReminderMarker(plain, { prompt: options.prompt })
        : plain;
    const { kind } = messageSourceDecision();
    return kind === 'schedule'
        ? { kind, ...base }
        : { kind, plugin: PLUGIN_LABEL, ...base };
}
export function asLegacySchedules(folded) {
    return folded;
}
export function withScheduleTitle(record) {
    const raw = record.title;
    if (typeof raw === 'string' && raw.trim().length > 0)
        return record;
    const prompt = record.prompt;
    return { ...record, title: deriveScheduleTitle(typeof prompt === 'string' ? prompt : '') };
}
const REQUIRED_TITLE_MESSAGE = 'title is required and must be non-empty after trimming.';
const TITLE_TOO_LONG = /^title must be at most \d+ characters/;
const TITLE_NOT_TRIMMED = 'title must be a trimmed string';
function isTitleRejection(record, error) {
    const raw = record['title'];
    const hasTitleKey = 'title' in record;
    const invalid = !hasTitleKey && !upstreamRequiresTitle()
        ? false
        : raw === undefined ||
            typeof raw !== 'string' ||
            raw.trim().length === 0 ||
            raw.length > SCHEDULE_TITLE_MAX ||
            raw.trim() !== raw;
    if (!invalid)
        return false;
    const message = error instanceof Error ? error.message : '';
    if (message === TITLE_NOT_TRIMMED || TITLE_TOO_LONG.test(message))
        return true;
    return message === (pick('REQUIRED_TITLE_MESSAGE') ?? REQUIRED_TITLE_MESSAGE);
}
function upstreamRequiresTitle() {
    return pick('REQUIRED_TITLE_MESSAGE') !== undefined;
}
export function decodeRecordTolerant(value) {
    const decode = pick('decodeScheduleRecord');
    if (typeof decode !== 'function')
        return value;
    try {
        return decode(value);
    }
    catch (error) {
        if (typeof value !== 'object' || value === null || Array.isArray(value))
            throw error;
        const record = value;
        if (!isTitleRejection(record, error))
            throw error;
        const patched = withScheduleTitle(record);
        return decode(patched);
    }
}
const PLUGIN_LABEL = '定时提醒';
const upstreamScheduleChangeDecode = pickUpstreamExport('decodeScheduleChange');
export function decodeScheduleChangeCompat(data) {
    const upstream = upstreamScheduleChangeDecode;
    if (upstream !== undefined)
        return upstream(data);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        throw new TypeError('schedule change must be an object');
    }
    const payload = data;
    const operation = payload['operation'];
    if (operation === 'create') {
        const raw = payload['schedule'];
        const record = decodeRecordTolerant(raw);
        if (typeof record?.id !== 'string') {
            throw new TypeError('schedule change create requires a record with a string id');
        }
        return { operation: 'create', schedule: record };
    }
    if (operation === 'delete') {
        const id = payload['id'];
        if (typeof id !== 'string')
            throw new TypeError('schedule change delete requires a string id');
        return { operation: 'delete', id };
    }
    if (operation === 'dispatch') {
        const id = payload['id'];
        if (typeof id !== 'string')
            throw new TypeError('schedule change dispatch requires a string id');
        const acceptedAt = payload['acceptedAt'];
        return typeof acceptedAt === 'string'
            ? { operation: 'dispatch', id, acceptedAt }
            : { operation: 'dispatch', id };
    }
    throw new TypeError(`unknown schedule change operation ${String(operation)}`);
}
export function toChangePayload(record) {
    return record;
}
