/** What every layer does with words and numbers before it prints them. Here because everybody may import the engine. */

/** The first letter in upper case. */
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "a", "a and b", "a, b and c" */
export const list = (items: readonly string[], joint = 'and'): string =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${joint} ${items.at(-1)}`;

/** A whole number with its sign, and with a real minus: "+24", "−48", "0". */
export function signed(x: number): string {
  const n = Math.round(x);
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
}

/** 0.226 → 23: how often in a hundred. */
export const per100 = (share: number): number => Math.round(100 * share);
