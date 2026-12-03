import { AsyncLocalStorage } from 'node:async_hooks';
import { hostDictFor, hostFormat } from './strings.js';
const scope = new AsyncLocalStorage();
export function hostTextFor(locale) {
    const dict = hostDictFor(locale);
    return {
        dict,
        t: (key) => dict[key],
        tf: (key, params) => hostFormat(dict[key], params),
    };
}
export function currentLocale() {
    return scope.getStore();
}
export function enterLocale(locale) {
    const previous = scope.getStore();
    scope.enterWith(locale ?? 'zh');
    let exited = false;
    return () => {
        if (exited)
            return;
        exited = true;
        scope.enterWith(previous);
    };
}
export function withLocaleScope(locale, body) {
    const pinned = locale ?? currentLocale() ?? 'zh';
    const text = hostTextFor(pinned);
    return scope.run(pinned, () => body(text));
}
export function resetLocaleScopeForTest() {
    scope.enterWith(undefined);
}
