import { hostDictFor } from './strings.js';
import type { HostUIKey } from './locales/host.js';
export interface HostText {
    readonly dict: ReturnType<typeof hostDictFor>;
    readonly t: (key: HostUIKey) => string;
    readonly tf: (key: HostUIKey, params: Record<string, string | number>) => string;
}
export declare function hostTextFor(locale: string | undefined): HostText;
export declare function currentLocale(): string | undefined;
export declare function enterLocale(locale: string | undefined): () => void;
export declare function withLocaleScope<T>(locale: string | undefined, body: (text: HostText) => T): T;
export declare function resetLocaleScopeForTest(): void;
