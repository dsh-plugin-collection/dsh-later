export function readOwnEvents(session) {
    const surface = session;
    if (typeof surface.ownEvents === 'function') {
        return surface.ownEvents();
    }
    return surface.events ?? [];
}
export function readInheritedEventCount(session) {
    const surface = session;
    const modern = surface.inheritedEventCount;
    if (typeof modern === 'number' && Number.isSafeInteger(modern) && modern >= 0) {
        return modern;
    }
    const seed = surface.header?.seedLength;
    if (typeof seed === 'number' && Number.isSafeInteger(seed) && seed >= 0) {
        return seed;
    }
    return 0;
}
export function readLogCursor(session) {
    const surface = session;
    const offset = readInheritedEventCount(session);
    const seq = surface.seq;
    if (typeof seq === 'number' && Number.isSafeInteger(seq) && seq >= 0) {
        return { offset, tail: seq };
    }
    return { offset, tail: readOwnEvents(session).length };
}
export function readFoldInput(session) {
    const surface = session;
    if (typeof surface.ownEvents === 'function') {
        return { events: surface.ownEvents(), inheritedEventCount: 0 };
    }
    return { events: surface.events ?? [], inheritedEventCount: readInheritedEventCount(session) };
}
export function readEventAt(session, seq) {
    const surface = session;
    if (typeof surface.eventAt === 'function') {
        return surface.eventAt(seq);
    }
    const events = readOwnEvents(session);
    const index = typeof surface.ownEvents === 'function'
        ? seq - readInheritedEventCount(session)
        : seq;
    return index >= 0 ? events[index] : undefined;
}
export function detectSessionApi(session) {
    return typeof session.ownEvents === 'function'
        ? 'own-events'
        : 'legacy-events';
}
function finiteDepth(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}
export function readDelegationDepth(agent) {
    const surface = (agent ?? {});
    return Math.max(finiteDepth(surface.session?.header?.delegationDepth), finiteDepth(surface.options?.subagentDepth));
}
export function isRootAgentShape(agent) {
    try {
        if (readDelegationDepth(agent) > 0)
            return false;
        const origin = (agent ?? {}).session?.header?.origin;
        return origin !== 'subagent';
    }
    catch {
        return false;
    }
}
export function isRootAgent(agents, agent) {
    if (agents === undefined || agents === null || agent === undefined || agent === null)
        return false;
    try {
        const roots = agents.roots;
        if (typeof roots === 'function') {
            return roots.call(agents).includes(agent);
        }
        const list = agents.list;
        if (typeof list !== 'function')
            return false;
        return list.call(agents).includes(agent) && isRootAgentShape(agent);
    }
    catch {
        return false;
    }
}
export function liveRootAgents(agents) {
    if (agents === undefined || agents === null)
        return [];
    try {
        const roots = agents.roots;
        if (typeof roots === 'function')
            return [...roots.call(agents)];
        const list = agents.list;
        if (typeof list !== 'function')
            return [];
        return list.call(agents).filter((candidate) => isRootAgentShape(candidate));
    }
    catch {
        return [];
    }
}
