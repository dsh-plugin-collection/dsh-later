import { readEventAt, readLogCursor, readOwnEvents } from './upstream-compat.js';
export const DELIVERY_CONFIRM_TIMEOUT_MS = 2000;
const CONFIRM_POLL_INTERVAL_MS = 25;
const sleep = (ms) => new Promise((resolve) => {
    setTimeout(resolve, ms);
});
function eventCarriesMessage(event, messageId) {
    const data = event.data;
    if (data === null || typeof data !== 'object')
        return false;
    const record = data;
    if (record.id === messageId)
        return true;
    const nested = record.message;
    return nested !== null && typeof nested === 'object' && nested.id === messageId;
}
export function hasMessageInLog(session, messageId) {
    try {
        for (const event of readOwnEvents(session)) {
            if (eventCarriesMessage(event, messageId))
                return true;
        }
    }
    catch {
        return false;
    }
    return false;
}
function isInboxTarget(value) {
    return value === 'next-turn' || value === 'next-step';
}
function newFate() {
    return { pendingIn: undefined, pendingPos: undefined, claimedFrom: undefined, journaled: false };
}
function applySpliceFate(fate, messageId, raw) {
    if (raw === null || typeof raw !== 'object')
        return;
    const splice = raw;
    if (!isInboxTarget(splice.target))
        return;
    const target = splice.target;
    const start = typeof splice.start === 'number' && Number.isSafeInteger(splice.start) && splice.start >= 0
        ? splice.start
        : 0;
    const removed = typeof splice.removedCount === 'number' && Number.isSafeInteger(splice.removedCount) && splice.removedCount > 0
        ? splice.removedCount
        : 0;
    const inserted = Array.isArray(splice.inserted) ? splice.inserted : [];
    if (fate.pendingIn === target && fate.pendingPos !== undefined) {
        const pos = fate.pendingPos;
        if (pos >= start && pos < start + removed) {
            fate.pendingIn = undefined;
            fate.pendingPos = undefined;
            if (splice.outcome === 'canceled') {
                fate.claimedFrom = undefined;
            }
            else if (fate.claimedFrom === undefined) {
                fate.claimedFrom = target;
            }
        }
        else if (pos >= start + removed) {
            fate.pendingPos = pos - removed + inserted.length;
        }
    }
    if (fate.pendingIn === undefined) {
        const index = inserted.findIndex((message) => eventCarriesMessage({ data: message }, messageId));
        if (index >= 0) {
            fate.pendingIn = target;
            fate.pendingPos = start + index;
            fate.claimedFrom = undefined;
        }
    }
}
function applyFate(fate, messageId, event) {
    if (event === undefined || event === null)
        return;
    const type = event.type;
    if (type === 'agent/inbox/spliced') {
        applySpliceFate(fate, messageId, event.data);
        return;
    }
    if (eventCarriesMessage(event, messageId))
        fate.journaled = true;
}
function verdictOf(fate) {
    if (fate.journaled)
        return 'delivered';
    if (fate.pendingIn !== undefined)
        return 'queued';
    if (fate.claimedFrom === 'next-turn')
        return 'queued';
    return 'unconfirmed';
}
function foldFate(session, messageId) {
    const fate = newFate();
    try {
        for (const event of readOwnEvents(session))
            applyFate(fate, messageId, event);
    }
    catch {
    }
    return fate;
}
export function classifyDelivery(session, messageId) {
    if (messageId.length === 0)
        return 'unconfirmed';
    return verdictOf(foldFate(session, messageId));
}
export async function confirmDelivery(session, messageId, timeoutMs = DELIVERY_CONFIRM_TIMEOUT_MS) {
    if (messageId.length === 0)
        return 'unconfirmed';
    const fate = foldFate(session, messageId);
    const initial = verdictOf(fate);
    if (initial !== 'unconfirmed')
        return initial;
    let cursorSeq = readLogCursor(session).tail;
    const deadline = Date.now() + Math.max(0, timeoutMs);
    while (Date.now() < deadline) {
        await sleep(CONFIRM_POLL_INTERVAL_MS);
        const cursor = readLogCursor(session);
        if (cursor.tail < cursorSeq) {
            const refolded = foldFate(session, messageId);
            const refoldedVerdict = verdictOf(refolded);
            if (refoldedVerdict !== 'unconfirmed')
                return refoldedVerdict;
            cursorSeq = cursor.tail;
            continue;
        }
        while (cursorSeq < cursor.tail) {
            const at = cursorSeq;
            cursorSeq += 1;
            let event;
            try {
                event = readEventAt(session, at);
            }
            catch {
                cursorSeq = at;
                break;
            }
            applyFate(fate, messageId, event);
            const verdict = verdictOf(fate);
            if (verdict !== 'unconfirmed')
                return verdict;
        }
    }
    return 'unconfirmed';
}
export function messageIdOf(message) {
    const id = message.id;
    return typeof id === 'string' ? id : '';
}
