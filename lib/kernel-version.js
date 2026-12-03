import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
export const PLUGIN_KIND_RETIRED_SINCE = '0.1.7-rc.1';
export const KERNEL_VERSION_SPECIFIERS = [
    '@deepseek-ai/dsh',
    '@deepseek-ai/dsh-schedule',
    '@deepseek-ai/dsh-llm',
    '@deepseek-ai/dsh-session',
];
function resolveSpecifierDefault(specifier) {
    return import.meta.resolve(specifier);
}
export function packageNameOf(specifier) {
    return specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
}
export function versionNearEntry(specifier, entry, readFile) {
    const url = entry.startsWith('file:') ? fileURLToPath(entry) : entry;
    const packageName = packageNameOf(specifier);
    let dir = dirname(url);
    for (let depth = 0; depth < 12; depth += 1) {
        let raw;
        try {
            raw = readFile(join(dir, 'package.json'));
        }
        catch {
        }
        if (raw !== undefined) {
            try {
                const parsed = JSON.parse(raw);
                if (parsed.name === packageName && typeof parsed.version === 'string')
                    return parsed.version;
            }
            catch {
            }
        }
        const parent = dirname(dir);
        if (parent === dir)
            break;
        dir = parent;
    }
    return undefined;
}
export function readKernelVersion(sources = {}) {
    const resolve = sources.resolve ?? resolveSpecifierDefault;
    const readFile = sources.readFile ?? ((filePath) => readFileSync(filePath, 'utf8'));
    for (const specifier of sources.specifiers ?? KERNEL_VERSION_SPECIFIERS) {
        let entry;
        try {
            entry = resolve(specifier);
        }
        catch {
            continue;
        }
        const version = versionNearEntry(specifier, entry, readFile);
        if (typeof version === 'string' && version.length > 0)
            return { version, specifier };
    }
    return undefined;
}
const VERSION_PATTERN = /^\s*v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?\s*$/;
export function parseVersion(raw) {
    if (typeof raw !== 'string')
        return undefined;
    const m = VERSION_PATTERN.exec(raw);
    if (m === null)
        return undefined;
    const pre = m[4] === undefined
        ? []
        : m[4].split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part));
    return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre };
}
function comparePreIdentifier(a, b) {
    const aNum = typeof a === 'number';
    const bNum = typeof b === 'number';
    if (aNum && bNum)
        return a < b ? -1 : a > b ? 1 : 0;
    if (aNum)
        return -1;
    if (bNum)
        return 1;
    return a < b ? -1 : a > b ? 1 : 0;
}
export function compareVersions(left, right) {
    const a = parseVersion(left);
    const b = parseVersion(right);
    if (a === undefined || b === undefined)
        return undefined;
    for (const key of ['major', 'minor', 'patch']) {
        if (a[key] !== b[key])
            return a[key] < b[key] ? -1 : 1;
    }
    if (a.pre.length === 0 || b.pre.length === 0) {
        if (a.pre.length === b.pre.length)
            return 0;
        return a.pre.length === 0 ? 1 : -1;
    }
    const shared = Math.min(a.pre.length, b.pre.length);
    for (let i = 0; i < shared; i += 1) {
        const c = comparePreIdentifier(a.pre[i], b.pre[i]);
        if (c !== 0)
            return c;
    }
    if (a.pre.length === b.pre.length)
        return 0;
    return a.pre.length > b.pre.length ? 1 : -1;
}
export function versionAtLeast(raw, threshold) {
    const c = compareVersions(raw, threshold);
    return c === undefined ? undefined : c >= 0;
}
