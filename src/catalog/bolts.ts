// The robot's bolts: what the CAD names mean, and which hex key the manual's steps name for each.
import { LESSONS } from './catalog.ts';

export type Head = 'Flat' | 'Socket';
export interface Bolt { thread: number; length: number; head: Head }

/** Reads a CAD fastener ("M4 x 14mm DIN 7991"); null for nuts, washers and inserts. */
export function boltOf(name: string, size: readonly number[]): Bolt | null {
  if (/insert|nut|washer/i.test(name)) return null;
  const m = name.match(/^M(\d(?:\.\d)?)\s*X?\s*x\s*(\d+)\s*m/i);
  if (!m) return null;
  const thread = Number(m[1]), length = Number(m[2]);
  // DIN 7991 is countersunk, DIN 912 a cylinder head. One name carries no standard: there the
  // longest side tells them apart, because only a socket head adds to the length.
  const head: Head = /7991/.test(name) ? 'Flat' : /912/.test(name) ? 'Socket' : Math.max(...size) * 1000 - length > 0.6 * thread ? 'Socket' : 'Flat';
  return { thread, length, head };
}

/** Reads a bolt as the manual writes it ("M4x14 Flat bolt"). */
export function boltNamed(text: string): Bolt | null {
  const m = text.match(/M(\d(?:\.\d)?)x(\d+) (Flat|Socket)/);
  return m && { thread: Number(m[1]), length: Number(m[2]), head: m[3] as Head };
}

export const boltName = (b: Bolt): string => `M${b.thread}x${b.length} ${b.head}`;
const family = (b: Bolt) => `M${b.thread} ${b.head}`;

/** Hex key size (mm) per thread and head, from the tools the manual names in its steps. The one for
 *  the head computer's bolts is named on its own page (Head Compute Unit setup). */
const KEY_OF = new Map<string, number>([['M2.5 Socket', 2]]);
for (const l of LESSONS) for (const s of l.steps) for (const t of s.tools) {
  const mm = t.name.match(/^([\d.]+) mm hex key/);
  if (mm) for (const f of t.for) { const b = boltNamed(f); if (b) KEY_OF.set(family(b), Number(mm[1])); }
}
export const keyFor = (b: Bolt): number | null => KEY_OF.get(family(b)) ?? null;

export interface HexKey { mm: number; families: string[] }
/** Every key the steps use, with the bolts it turns. */
export const HEX_KEYS: HexKey[] = [...new Set(KEY_OF.values())].sort((a, b) => a - b)
  .map((mm) => ({ mm, families: [...KEY_OF].filter(([, k]) => k === mm).map(([f]) => f).sort() }));
