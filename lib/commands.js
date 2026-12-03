import { DEFAULT_MAX_PROMPT_CHARS, userScheduleCreate, userScheduleDelete, userScheduleEditPrompt, userScheduleList, userSchedulePause, userScheduleResume, resolvePromptLimits, } from './user-tools.js';
import { DEFAULT_MAX_SCHEDULES } from './user-tools.js';
import { localFieldsOf } from './smart-window.js';
import { detectTimeZone, formatAbsolute, formatHhmm, formatRelative } from './time-utils.js';
import { hostDictFor } from './strings.js';
import { activeLocale, currentCommandLocale, enterCommandLocale, parseScheduleInput, tr, tf, } from './schedule-parser.js';
export { MAX_OCCURRENCES, MIN_OCCURRENCE_INTERVAL_SECONDS, currentCommandLocale, enterCommandLocale, parseScheduleInput, parseScheduleSpec, resetCommandLocaleForTest, } from './schedule-parser.js';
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
