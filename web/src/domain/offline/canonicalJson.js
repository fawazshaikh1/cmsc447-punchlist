/**
 * The same value always written the same way: object keys sorted, at every
 * depth, after a round trip through JSON.
 *
 * Used to ask "is the server's copy still the one this change was made from?"
 * Postgres keeps a markup's payload as `jsonb`, which reorders keys, so the
 * server's copy of an untouched markup can differ from ours in key order
 * alone — and a byte comparison would call that someone else's edit.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function canonicalJson(value) {
  if (value === undefined || value === null) return 'null';
  return JSON.stringify(sortKeys(JSON.parse(JSON.stringify(value))));
}

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeys(value[key])]),
    );
  }
  return value;
}

/**
 * Plain JSON, deep-copied: what this device stores, and what a change carries.
 * Dates become ISO strings and class instances lose their prototypes here,
 * once, rather than differently in each store.
 *
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function plainJson(value) {
  return value === undefined || value === null ? null : JSON.parse(JSON.stringify(value));
}
