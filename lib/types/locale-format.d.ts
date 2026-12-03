import type { LocaleId } from './locales/locale-id.js';
export declare function formatPlaceholders(template: string, params: Record<string, string | number>): string;
export declare function pickDict<T>(dicts: Record<LocaleId, T>, id: string | undefined): T;
