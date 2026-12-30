import { compareVersions } from './kernel-version.js';
export const KERNEL_GENERATIONS = [
    {
        id: '0.1.2-rc.1',
        sessionApi: 'own-events',
    },
    {
        id: '0.1.5-rc.3',
        sessionApi: 'own-events',
    },
    {
        id: '0.1.7-rc.1',
        sessionApi: 'own-events',
    },
    {
        id: '0.1.7-rc.2',
        sessionApi: 'own-events',
    },
    {
        id: '0.2.0-rc.2',
        sessionApi: 'own-events',
    },
    {
        id: '0.2.1-rc.2',
        sessionApi: 'own-events',
    },
    {
        id: '0.2.1-rc.3',
        sessionApi: 'own-events',
    },
    {
        id: '0.2.1-rc.4',
        sessionApi: 'own-events',
    },
    {
        id: '0.2.2-alpha.2',
        sessionApi: 'own-events',
    },
    {
        id: '0.2.2-alpha.3',
        sessionApi: 'own-events',
    },
    {
        id: '0.2.2-rc.1',
        sessionApi: 'own-events',
    },
    {
        id: '0.2.2-rc.2',
        sessionApi: 'own-events',
    },
    {
        id: '0.2.2-rc.3',
        sessionApi: 'own-events',
    },
    {
        id: '0.2.2-rc.4',
        sessionApi: 'own-events',
    },
    {
        id: '0.2.2-rc.5',
        sessionApi: 'own-events',
    },
    {
        id: '0.3.0-rc.1',
        sessionApi: 'own-events',
        ceiling: '0.5.0-0',
    },
    {
        id: '0.3.0-rc.2',
        sessionApi: 'own-events',
        ceiling: '0.5.0-0',
    },
    {
        id: '0.3.0-rc.3',
        sessionApi: 'own-events',
        ceiling: '0.5.0-0',
    },
    {
        id: '0.3.0-rc.4',
        sessionApi: 'own-events',
        ceiling: '0.5.0-0',
    },
    {
        id: '0.3.0-rc.5',
        sessionApi: 'own-events',
        ceiling: '0.5.0-0',
    },
    {
        id: '0.4.0-alpha.1',
        sessionApi: 'own-events',
        ceiling: '0.5.0-0',
    },
    {
        id: '0.4.0-alpha.3',
        sessionApi: 'own-events',
        ceiling: '0.5.0-0',
    },
    {
        id: '0.4.0-rc.1',
        sessionApi: 'own-events',
        ceiling: '0.5.0-0',
    },
    {
        id: '0.4.0-rc.2',
        sessionApi: 'own-events',
        ceiling: '0.5.0-0',
    },
    {
        id: '0.4.1-alpha.1',
        sessionApi: 'own-events',
        ceiling: '0.5.0-0',
    },
];
export const KERNEL_SCOPED_PACKAGES = [
    '@deepseek-ai/dsh-agent',
    '@deepseek-ai/dsh-commands',
    '@deepseek-ai/dsh-llm',
    '@deepseek-ai/dsh-schedule',
    '@deepseek-ai/dsh-session',
    '@deepseek-ai/dsh-session-projection',
    '@deepseek-ai/dsh-settings',
    '@deepseek-ai/dsh-tools',
];
const EXTRA_PEER_GENERATIONS = {
    '@deepseek-ai/dsh-commands': ['0.0.1-rc.1'],
};
function declaredSegmentCeiling(base) {
    let found;
    for (const gen of KERNEL_GENERATIONS) {
        if (gen.id.split('-')[0] !== base || !('ceiling' in gen))
            continue;
        found ??= gen.ceiling;
    }
    return found;
}
function segmentCeiling(base) {
    const declared = declaredSegmentCeiling(base);
    if (declared !== undefined)
        return declared;
    const [major, minor, patch] = base.split('.').map((part) => Number(part));
    return `${major}.${minor}.${patch + 1}-0`;
}
export function genPeerRange(id) {
    return `>=${id} <${segmentCeiling(id.split('-')[0])}`;
}
function foldSegmentClauses(clauses) {
    const out = [];
    for (const clause of clauses) {
        const previous = out.at(-1);
        const parts = previous === undefined ? null : /^>=(\S+) <(\S+)$/.exec(previous);
        const inside = parts !== null &&
            parts[2] === clause.ceiling &&
            parts[1].split('-')[0] === clause.floor.split('-')[0] &&
            (compareVersions(clause.floor, parts[1]) ?? -1) > 0;
        if (inside)
            continue;
        out.push(`>=${clause.floor} <${clause.ceiling}`);
    }
    return out;
}
export function peerRangeFor(packageName) {
    const extras = EXTRA_PEER_GENERATIONS[packageName] ?? [];
    const clauses = [...extras, ...KERNEL_GENERATIONS.map((g) => g.id)].map((id) => {
        const [floor, ceiling] = genPeerRange(id).split(' ');
        return { floor: floor.slice(2), ceiling: ceiling.slice(1) };
    });
    return foldSegmentClauses(clauses).join(' || ');
}
export function peerMatrixEntries() {
    return KERNEL_SCOPED_PACKAGES.map((packageName) => ({
        packageName,
        range: peerRangeFor(packageName),
    }));
}
export function enginesDshRange() {
    const floors = new Map();
    for (const gen of KERNEL_GENERATIONS) {
        const base = gen.id.split('-')[0];
        const held = floors.get(base);
        if (held === undefined || (compareVersions(gen.id, held) ?? 0) < 0)
            floors.set(base, gen.id);
    }
    return [...floors.entries()]
        .sort((a, b) => (compareVersions(`${a[0]}-0`, `${b[0]}-0`) ?? 0))
        .map(([base, floor]) => `>=${floor} <${segmentCeiling(base)}`)
        .join(' || ');
}
