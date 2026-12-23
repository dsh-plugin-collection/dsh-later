import { ScheduleId } from '@deepseek-ai/dsh-schedule';
import { allocateScheduleIdCompat as allocateScheduleId, createAfterRecord as createAfterScheduleRecord, createAtRecord as createAtScheduleRecord, createEveryRecord as createEveryScheduleRecord, toChangePayload, } from './schedule-compat.js';
import { findScheduleIdByUid, getOwnership, getPaused, newTaskUid, recordOwnership, recordPaused, removeOwnership, removePaused, sanitizeAttachments, } from './ownership-store.js';
import { currentLocale, enterLocale, hostTextFor, resetLocaleScopeForTest, withLocaleScope, } from './locale-scope.js';
import { DEFAULT_MAX_PROMPT_CHARS, validateCreateInput, validatePrompt, } from './prompt-limits.js';
import { foldOrFail } from './user-folds.js';
import { internalError, isValidScheduleId, persistenceError, toInputError } from './user-errors.js';
import { buildScheduleRecord, compensateAppend, flushSession, restoreEditedRecord, runUserScheduleTransaction, scheduleViewCompat, serializeScheduleView, } from './user-persistence.js';
export { DEFAULT_MAX_PROMPT_CHARS, isValidIanaZone, resolvePromptLimits, validateCreateInput, validatePrompt, } from './prompt-limits.js';
export { internalError, isValidScheduleId, persistenceError, toInputError, } from './user-errors.js';
export { foldOrFail, foldOwnedDelivery, foldOwnedIds, foldScheduleEventsLikeUpstream, foldUserState, } from './user-folds.js';
export { runUserScheduleTransaction, serializeScheduleView } from './user-persistence.js';
export const DEFAULT_MAX_SCHEDULES = 100;
export const currentHostLocale = currentLocale;
export const enterHostLocale = enterLocale;
export const resetHostLocaleForTest = resetLocaleScopeForTest;
export { hostTextFor };
export function withHostLocale(locale, body) {
    return withLocaleScope(locale, body);
}
export async function userScheduleCreate(input, agent, ctx, maxSchedules = DEFAULT_MAX_SCHEDULES, options, limits) {
    return withHostLocale(options?.locale, async (text) => {
        const validated = validateCreateInput(input, limits);
        if (!validated.ok)
            return validated;
        const trustedDelivery = options?.trustedDelivery === 'user' ? 'user' : 'context';
        const trustedAttachments = sanitizeAttachments(options?.attachments);
        return runUserScheduleTransaction(agent, async () => {
            const now = Date.now();
            const folded = foldOrFail(agent, text);
            if (!folded.ok)
                return folded;
            const { folded: state, owned } = folded.state;
            const activeCount = state.active.filter((record) => owned.has(record.id)).length;
            if (activeCount >= maxSchedules) {
                return {
                    ok: false,
                    code: 'quota_exceeded',
                    message: text.tf('errToolQuotaFull', { maxSchedules }),
                };
            }
            const id = allocateScheduleId(folded);
            let record;
            try {
                record = buildScheduleRecord(validated.value, id, now);
            }
            catch (error) {
                return toInputError(error, text);
            }
            const sessionId = agent.session.header?.id;
            recordOwnership(sessionId, id, trustedDelivery, newTaskUid(), record.kind === 'after' ? record.afterSeconds : undefined, trustedAttachments, Date.parse(record.scheduledAt));
            try {
                agent.session.append('schedule/change', {
                    version: 1,
                    operation: 'create',
                    schedule: toChangePayload(record),
                });
            }
            catch {
                removeOwnership(sessionId, id);
                return internalError(text);
            }
            if (!(await flushSession(ctx, agent.session))) {
                compensateAppend(ctx, agent.session, agent, [
                    {
                        type: 'schedule/change',
                        data: { version: 1, operation: 'delete', id: ScheduleId(id) },
                    },
                ], 'create 失败回滚');
                removeOwnership(sessionId, id);
                return persistenceError(text);
            }
            const view = scheduleViewCompat(record, Date.now());
            return {
                ok: true,
                ...serializeScheduleView(view),
            };
        });
    });
}
export async function userScheduleList(agent, locale) {
    return withHostLocale(locale, async (text) => {
        return runUserScheduleTransaction(agent, async () => {
            const foldedState = foldOrFail(agent, text);
            if (!foldedState.ok)
                return foldedState;
            const { folded, owned } = foldedState.state;
            const now = Date.now();
            const schedules = folded.active
                .filter((record) => owned.has(record.id))
                .map((record) => serializeScheduleView(scheduleViewCompat(record, now)));
            return { ok: true, schedules };
        });
    });
}
export async function userScheduleDelete(id, agent, ctx, locale) {
    return withHostLocale(locale, async (text) => {
        if (!isValidScheduleId(id)) {
            return { ok: false, code: 'invalid_rule', message: text.t('errToolScheduleIdInvalid') };
        }
        return runUserScheduleTransaction(agent, async () => {
            const sessionId = agent.session.header?.id;
            const foldResult = foldOrFail(agent, text);
            if (!foldResult.ok)
                return foldResult;
            const folded = foldResult.state.folded;
            const activeId = resolveActiveScheduleId(sessionId, id);
            const activeRecord = folded.active.find((record) => record.id === activeId);
            if (activeRecord !== undefined) {
                try {
                    agent.session.append('schedule/change', {
                        version: 1,
                        operation: 'delete',
                        id: ScheduleId(activeId),
                    });
                }
                catch {
                    return internalError(text);
                }
                if (!(await flushSession(ctx, agent.session)))
                    return persistenceError(text);
                removeOwnership(sessionId, activeId);
                return {
                    ok: true,
                    id,
                    deleted: true,
                    schedule_id: activeRecord.id,
                    prompt: activeRecord.prompt,
                    scheduled_at: activeRecord.scheduledAt,
                };
            }
            const paused = getPaused(sessionId, id);
            if (paused !== undefined) {
                removePaused(sessionId, id);
                return { ok: true, id, deleted: true, schedule_id: id, prompt: paused.prompt };
            }
            return { ok: true, id, deleted: false, code: 'schedule_not_found' };
        });
    });
}
export async function userScheduleEditPrompt(id, newPrompt, agent, ctx, limits = { allowLong: false, maxChars: DEFAULT_MAX_PROMPT_CHARS }, locale) {
    return withHostLocale(locale, async (text) => {
        if (!isValidScheduleId(id)) {
            return { ok: false, code: 'invalid_rule', message: text.t('errToolScheduleIdInvalid') };
        }
        const promptResult = validatePrompt(newPrompt, limits);
        if (!promptResult.ok)
            return promptResult;
        const trimmed = promptResult.value;
        return runUserScheduleTransaction(agent, async () => {
            const sessionId = agent.session.header?.id;
            const scheduleId = ScheduleId(resolveActiveScheduleId(sessionId, id));
            const foldResult = foldOrFail(agent, text);
            if (!foldResult.ok)
                return foldResult;
            const { folded, delivery: deliveries } = foldResult.state;
            const existing = folded.active.find((record) => record.id === scheduleId);
            if (existing === undefined) {
                const paused = getPaused(sessionId, id);
                if (paused !== undefined) {
                    recordPaused(sessionId, { ...paused, prompt: trimmed });
                    return {
                        ok: true,
                        ...serializeScheduleView(scheduleViewCompat({
                            id: paused.lastScheduleId,
                            kind: 'after',
                            prompt: trimmed,
                            afterSeconds: paused.originalAfterSeconds ?? paused.remainingSeconds,
                            scheduledAt: paused.originalScheduledAt,
                        }, Date.now())),
                    };
                }
                return {
                    ok: false,
                    code: 'schedule_not_found',
                    message: text.tf('errToolScheduleNotFoundById', { id }),
                };
            }
            if (existing.kind === 'at' &&
                Date.parse(existing.scheduledAt) <= Date.now()) {
                return {
                    ok: false,
                    code: 'already_overdue',
                    message: text.tf('errToolEditOverdue', { id: scheduleId }),
                };
            }
            const now = Date.now();
            let record;
            try {
                if (existing.kind === 'after') {
                    record = createAfterScheduleRecord(allocateScheduleId(folded), trimmed, existing.afterSeconds, now);
                }
                else if (existing.kind === 'at') {
                    record = createAtScheduleRecord(allocateScheduleId(folded), trimmed, existing.scheduledAt, now);
                }
                else {
                    const everySeconds = existing.kind === 'every' && typeof existing.everySeconds === 'number'
                        ? existing.everySeconds
                        : 300;
                    record = createEveryScheduleRecord(allocateScheduleId(folded), trimmed, everySeconds, now);
                }
            }
            catch (error) {
                return toInputError(error, text);
            }
            const delivery = deliveries.get(scheduleId) ?? 'context';
            const previousEntry = getOwnership(sessionId, scheduleId);
            recordOwnership(sessionId, record.id, delivery, previousEntry?.uid, record.kind === 'after' ? record.afterSeconds : undefined, previousEntry?.attachments, Date.parse(record.scheduledAt));
            try {
                agent.session.append('schedule/change', { version: 1, operation: 'delete', id: scheduleId });
                agent.session.append('schedule/change', { version: 1, operation: 'create', schedule: toChangePayload(record) });
            }
            catch {
                removeOwnership(sessionId, record.id);
                return internalError(text);
            }
            if (!(await flushSession(ctx, agent.session))) {
                compensateAppend(ctx, agent.session, agent, [
                    {
                        type: 'schedule/change',
                        data: { version: 1, operation: 'delete', id: ScheduleId(record.id) },
                    },
                ], 'edit 失败回滚（删新记录）');
                const restored = restoreEditedRecord(folded, existing, Date.now());
                if (restored !== undefined) {
                    compensateAppend(ctx, agent.session, agent, [
                        {
                            type: 'schedule/change',
                            data: { version: 1, operation: 'create', schedule: toChangePayload(restored) },
                        },
                    ], 'edit 失败回滚（重建旧记录）');
                }
                else {
                    ctx.logger?.warn(`later: 编辑回滚重建失败 agent "${agent.id}"，日志侧只剩 delete，面板可能少一条提醒`);
                }
                removeOwnership(sessionId, record.id);
                removeOwnership(sessionId, scheduleId);
                if (restored !== undefined && previousEntry !== undefined) {
                    recordOwnership(sessionId, restored.id, previousEntry.delivery, previousEntry.uid, previousEntry.windowSeconds, previousEntry.attachments, Date.parse(restored.scheduledAt));
                }
                return persistenceError(text);
            }
            removeOwnership(sessionId, scheduleId);
            const view = scheduleViewCompat(record, Date.now());
            return { ok: true, ...serializeScheduleView(view) };
        });
    });
}
function resolveActiveScheduleId(sessionId, id) {
    if (getOwnership(sessionId, id) !== undefined)
        return id;
    const byUid = findScheduleIdByUid(sessionId, id);
    return byUid ?? id;
}
export async function userSchedulePause(id, agent, ctx, locale) {
    return withHostLocale(locale, async (text) => {
        if (!isValidScheduleId(id)) {
            return { ok: false, code: 'invalid_rule', message: text.t('errToolScheduleIdInvalid') };
        }
        return runUserScheduleTransaction(agent, async () => {
            const sessionId = agent.session.header?.id;
            const foldResult = foldOrFail(agent, text);
            if (!foldResult.ok)
                return foldResult;
            const { folded, owned, delivery: deliveryMap } = foldResult.state;
            const scheduleId = resolveActiveScheduleId(sessionId, id);
            const existing = folded.active.find((record) => record.id === scheduleId);
            if (existing === undefined || !owned.has(scheduleId)) {
                return {
                    ok: false,
                    code: 'schedule_not_found',
                    message: text.tf('errToolPauseNotFoundById', { id }),
                };
            }
            if (existing.kind !== 'after') {
                return { ok: false, code: 'unsupported_kind', message: text.t('errToolPauseUnsupportedKind') };
            }
            const now = Date.now();
            const target = Date.parse(existing.scheduledAt);
            if (!Number.isFinite(target) || target <= now) {
                return {
                    ok: false,
                    code: 'already_overdue',
                    message: text.t('errToolPauseOverdue'),
                };
            }
            const remainingSeconds = Math.max(1, Math.ceil((target - now) / 1000));
            const ownership = getOwnership(sessionId, scheduleId);
            const uid = ownership?.uid ?? newTaskUid();
            const delivery = deliveryMap.get(scheduleId) ?? ownership?.delivery ?? 'context';
            if (ownership?.uid === undefined) {
                recordOwnership(sessionId, scheduleId, delivery, uid, ownership?.windowSeconds, ownership?.attachments, ownership?.scheduledAt ?? target);
            }
            const windowSeconds = ownership?.windowSeconds ?? existing.afterSeconds;
            const pausedEntry = {
                uid,
                prompt: existing.prompt,
                delivery,
                kind: 'after',
                remainingSeconds,
                originalScheduledAt: existing.scheduledAt,
                ...(windowSeconds !== undefined ? { originalAfterSeconds: windowSeconds } : {}),
                lastScheduleId: scheduleId,
                pausedAt: now,
                ...(ownership?.attachments !== undefined ? { attachments: ownership.attachments } : {}),
            };
            recordPaused(sessionId, pausedEntry);
            try {
                agent.session.append('schedule/change', {
                    version: 1,
                    operation: 'delete',
                    id: ScheduleId(scheduleId),
                });
            }
            catch {
                removePaused(sessionId, uid);
                return internalError(text);
            }
            if (!(await flushSession(ctx, agent.session))) {
                removePaused(sessionId, uid);
                return persistenceError(text);
            }
            removeOwnership(sessionId, scheduleId);
            return {
                ok: true,
                uid,
                schedule_id: scheduleId,
                remaining_seconds: remainingSeconds,
                scheduled_at: existing.scheduledAt,
                prompt: existing.prompt,
            };
        });
    });
}
export async function userScheduleResume(uid, agent, ctx, maxSchedules = DEFAULT_MAX_SCHEDULES, locale) {
    return withHostLocale(locale, async (text) => {
        if (!isValidScheduleId(uid)) {
            return { ok: false, code: 'invalid_rule', message: text.t('errToolUidInvalid') };
        }
        return runUserScheduleTransaction(agent, async () => {
            const sessionId = agent.session.header?.id;
            const paused = getPaused(sessionId, uid);
            if (paused === undefined) {
                return {
                    ok: false,
                    code: 'not_paused',
                    message: text.tf('errToolResumeNotFound', { uid }),
                };
            }
            const foldResult = foldOrFail(agent, text);
            if (!foldResult.ok)
                return foldResult;
            const { folded, owned } = foldResult.state;
            const activeCount = folded.active.filter((record) => owned.has(record.id)).length;
            if (activeCount >= maxSchedules) {
                return {
                    ok: false,
                    code: 'quota_exceeded',
                    message: text.tf('errToolQuotaFull', { maxSchedules }),
                };
            }
            const now = Date.now();
            let record;
            try {
                record = createAfterScheduleRecord(ScheduleId(allocateScheduleId(folded)), paused.prompt, Math.max(1, paused.remainingSeconds), now);
            }
            catch (error) {
                return toInputError(error, text);
            }
            removePaused(sessionId, uid);
            recordOwnership(sessionId, record.id, paused.delivery, uid, paused.originalAfterSeconds ?? paused.remainingSeconds, paused.attachments, Date.parse(record.scheduledAt));
            try {
                agent.session.append('schedule/change', {
                    version: 1,
                    operation: 'create',
                    schedule: toChangePayload(record),
                });
            }
            catch {
                removeOwnership(sessionId, record.id);
                recordPaused(sessionId, paused);
                return internalError(text);
            }
            if (!(await flushSession(ctx, agent.session))) {
                removeOwnership(sessionId, record.id);
                recordPaused(sessionId, paused);
                return persistenceError(text);
            }
            return {
                ok: true,
                uid,
                schedule_id: record.id,
                remaining_seconds: Math.max(1, paused.remainingSeconds),
                prompt: paused.prompt,
            };
        });
    });
}
