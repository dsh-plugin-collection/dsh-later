import { resolveEveryOccurrence } from '@deepseek-ai/dsh-schedule';
import { OWNED_EVENT } from './domain.js';
import { allOwnership, ownershipGeneration } from './ownership-store.js';
import { asLegacySchedules, decodeScheduleChangeCompat, pickUpstreamExport, } from './schedule-compat.js';
import { readFoldInput, readLogCursor } from './upstream-compat.js';
const upstreamFold = pickUpstreamExport('foldScheduleEvents');
function foldScheduleEventsCompat(events, inheritedEventCount = 0) {
    if (upstreamFold !== undefined)
        return upstreamFold(events, inheritedEventCount);
    const start = Number.isSafeInteger(inheritedEventCount) && inheritedEventCount >= 0 && inheritedEventCount <= events.length
        ? inheritedEventCount
        : events.length;
    const active = new Map();
    const seen = new Set();
    for (const event of events.slice(start)) {
        if (event.type !== 'schedule/change')
            continue;
        let change;
        try {
            change = decodeScheduleChangeCompat(event.data);
        }
        catch {
            continue;
        }
        if (change.operation === 'create') {
            if (seen.has(change.schedule.id))
                continue;
            seen.add(change.schedule.id);
            active.set(change.schedule.id, change.schedule);
            continue;
        }
        if (change.operation === 'delete') {
            active.delete(change.id);
            continue;
        }
        const record = active.get(change.id);
        if (record === undefined)
            continue;
        if (record.kind !== 'every') {
            active.delete(change.id);
            continue;
        }
        const acceptedAt = change.acceptedAt;
        if (acceptedAt === undefined)
            continue;
        const occurrence = resolveEveryOccurrence(record, Date.parse(acceptedAt));
        if (occurrence.nextScheduledAt === undefined)
            active.delete(change.id);
        else
            active.set(change.id, Object.freeze({ ...record, scheduledAt: occurrence.nextScheduledAt }));
    }
    return { active: [...active.values()], seenIds: [...seen] };
}
export function foldScheduleEventsLikeUpstream(events, inheritedEventCount) {
    return foldScheduleEventsCompat(events, inheritedEventCount ?? 0);
}
export function foldOwnedIds(events) {
    const owned = new Set();
    for (const event of events) {
        if (event.type !== OWNED_EVENT)
            continue;
        const data = event.data;
        if (typeof data !== 'object' || data === null || data.version !== 1)
            continue;
        if (data.operation === 'add')
            owned.add(data.id);
        else if (data.operation === 'remove')
            owned.delete(data.id);
    }
    return owned;
}
export function foldOwnedDelivery(events) {
    const map = new Map();
    for (const event of events) {
        if (event.type !== OWNED_EVENT)
            continue;
        const data = event.data;
        if (typeof data !== 'object' || data === null || data.version !== 1)
            continue;
        if (data.operation === 'remove') {
            map.delete(data.id);
            continue;
        }
        map.set(data.id, data.delivery ?? 'context');
    }
    return map;
}
const foldCache = new WeakMap();
export function foldUserState(session) {
    const cursor = readLogCursor(session);
    const sessionIdOf = session.header?.id;
    const generation = ownershipGeneration(typeof sessionIdOf === 'string' && sessionIdOf.length > 0 ? sessionIdOf : undefined);
    const cached = foldCache.get(session);
    if (cached !== undefined &&
        cached.offset === cursor.offset &&
        cached.tail === cursor.tail &&
        cached.generation === generation) {
        return cached.state;
    }
    const { events, inheritedEventCount } = readFoldInput(session);
    const folded = asLegacySchedules(foldScheduleEventsCompat(events, inheritedEventCount));
    const sessionId = sessionIdOf;
    const owned = foldOwnedIds(events);
    const delivery = new Map(foldOwnedDelivery(events));
    if (typeof sessionId === 'string' && sessionId.length > 0) {
        for (const [id, entry] of Object.entries(allOwnership(sessionId))) {
            owned.add(id);
            if (!delivery.has(id))
                delivery.set(id, entry.delivery);
        }
    }
    const state = {
        folded,
        owned,
        delivery,
    };
    foldCache.set(session, { offset: cursor.offset, tail: cursor.tail, generation, state });
    return state;
}
export function foldOrFail(agent, text) {
    try {
        return { ok: true, state: foldUserState(agent.session) };
    }
    catch {
        return { ok: false, code: 'internal_error', message: text.t('errToolLogUnreadable') };
    }
}
