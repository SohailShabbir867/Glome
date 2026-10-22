// Makes user text safe to put inside a RegExp (stops regex injection and slow patterns).
export const escapeRegex = (text = '') => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
