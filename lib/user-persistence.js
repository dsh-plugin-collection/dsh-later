import { ScheduleId } from '@deepseek-ai/dsh-schedule';
import { allocateScheduleIdCompat as allocateScheduleId, createAfterRecord as createAfterScheduleRecord, createAtRecord as createAtScheduleRecord, createEveryRecord as createEveryScheduleRecord, pickUpstreamExport, toChangePayload, } from './schedule-compat.js';
import { foldUserState } from './user-folds.js';
const upstreamView = pickUpstreamExport('scheduleView');
export function scheduleViewCompat(record, now) {
    if (upstreamView !== undefined)
        return upstreamView(record, now);
    return Object.freeze({
        ...record,
        state: now >= Date.parse(record.scheduledAt) ? 'overdue' : 'scheduled',
        deliveryMode: 'host',
    });
}
export function serializeScheduleView(view) {
    return {
        id: view.id,
        kind: view.kind,
        prompt: view.prompt,
        ...(view.kind === 'after' ? { after_seconds: view.afterSeconds } : {}),
        ...(view.kind === 'every' ? { every_seconds: view.everySeconds } : {}),
        scheduled_at: view.scheduledAt,
        state: view.state,
        delivery_mode: 'session-local',
        source: 'user-tool',
    };
}
const tails = new WeakMap();
export function runUserScheduleTransaction(agent, operation) {
    const run = (tails.get(agent) ?? Promise.resolve()).then(operation);
    const tail = run.then(() => undefined, () => undefined);
    tails.set(agent, tail);
    tail.then(() => {
        if (tails.get(agent) === tail)
            tails.delete(agent);
    });
    return run;
}
export async function flushSession(ctx, session) {
    try {
        return (await ctx.sessions.flush(session)) === true;
    }
    catch {
        return false;
    }
}
export function compensateAppend(ctx, session, agent, events, reason) {
    for (const event of events) {
        try {
            session.append(event.type, event.data);
        }
        catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            ctx.logger?.warn(`later: ${reason}补偿追加失败 agent "${agent.id}": ${detail}`);
        }
    }
}
export function restoreEditedRecord(folded, existing, now) {
    const id = allocateScheduleId(folded);
    try {
        if (existing.kind === 'after') {
            const target = Date.parse(existing.scheduledAt);
            const remaining = Number.isFinite(target) ? Math.max(1, Math.ceil((target - now) / 1000)) : existing.afterSeconds;
            return createAfterScheduleRecord(id, existing.prompt, remaining, now);
        }
        if (existing.kind === 'at') {
            return createAtScheduleRecord(id, existing.prompt, existing.scheduledAt, now);
        }
        const everySeconds = existing.kind === 'every' && typeof existing.everySeconds === 'number' ? existing.everySeconds : 300;
        return createEveryScheduleRecord(id, existing.prompt, everySeconds, now);
    }
    catch {
        return undefined;
    }
}
export function buildScheduleRecord(input, id, now) {
    if (input.at !== undefined) {
        return createAtScheduleRecord(id, input.prompt, input.at, now);
    }
    if (input.after_seconds !== undefined) {
        return createAfterScheduleRecord(id, input.prompt, input.after_seconds, now);
    }
    return createEveryScheduleRecord(id, input.prompt, input.every_seconds, now);
}
