export function formatPlaceholders(template, params) {
    return template.replace(/\{(\w+)\}/g, (_, key) => key in params ? String(params[key]) : `{${key}}`);
}
export function pickDict(dicts, id) {
    const known = id !== undefined && Object.prototype.hasOwnProperty.call(dicts, id);
    return dicts[known ? id : 'zh'];
}
