// A bolt drawn from its CAD dimensions, with the line you measure it along: a socket head does not
// count towards the length, a flat head does.
import { h } from './dom.ts';
import type { Bolt } from '../catalog/bolts.ts';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag: string, attrs: Record<string, string | number>, text?: string) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, typeof v === 'number' ? v.toFixed(2) : v);
  if (text) e.textContent = text;
  return e;
};

/** Head diameter and height in millimetres, read off a CAD bolt's box: two sides are the head. */
export function headOf(b: Bolt, size: readonly number[]): { d: number; h: number } {
  const mm = [...size].map((v) => v * 1000).sort((p, q) => p - q), length = b.head === 'Socket' ? b.length + b.thread : b.length;
  // The side closest to the full length is the axis; the other two are the head.
  const axis = mm.reduce((best, v, k) => (Math.abs(v - length) < Math.abs(mm[best] - length) ? k : best), 0);
  const d = Math.max(...mm.filter((_, k) => k !== axis));
  return { d, h: b.head === 'Socket' ? mm[axis] - b.length : (d - b.thread) / 2 };
}

/** Pixels per millimetre at which all of these bolts fit into `width`. */
export const boltScale = (bolts: Bolt[], width: number): number => Math.min(5, ...bolts.map((b) => (width - 6) / (b.length + (b.head === 'Socket' ? b.thread : 0))));

export function boltDrawing(b: Bolt, size: readonly number[], scale: number): HTMLElement {
  const { d, h: tall } = headOf(b, size), s = scale;
  const socket = b.head === 'Socket', from = socket ? tall : 0, total = from + b.length;
  const W = total * s + 4, H = d * s + 16, mid = (d * s) / 2 + 1, x = (v: number) => v * s + 2;
  const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W.toFixed(2)} ${H.toFixed(2)}`, 'aria-hidden': 'true', class: 'bolt' });
  const r = (b.thread / 2) * s, R = (d / 2) * s, neck = socket ? tall : tall;
  svg.append(
    el('path', { class: 'bolt__metal', d: socket
      ? `M${x(0)} ${mid - R + 1.5}q0 -1.5 1.5 -1.5H${x(tall)}V${mid + R}H${x(0) + 1.5}q-1.5 0 -1.5 -1.5Z`
      : `M${x(0)} ${mid - R}L${x(tall)} ${mid - r}V${mid + r}L${x(0)} ${mid + R}Z` }),
    el('path', { class: 'bolt__metal', d: `M${x(neck)} ${mid - r}H${x(total) - 2}L${x(total)} ${mid - r + 2}V${mid + r - 2}L${x(total) - 2} ${mid + r}H${x(neck)}Z` }),
  );
  // Thread: slanted lines a pitch apart, at least 3 px so that they stay lines.
  const step = Math.max(3, 0.7 * s);
  let thread = '';
  for (let p = x(neck) + step; p < x(total) - 2; p += step) thread += `M${p.toFixed(1)} ${(mid - r).toFixed(1)}l${(-step * 0.45).toFixed(1)} ${(2 * r).toFixed(1)}`;
  const y = d * s + 8;
  svg.append(
    el('path', { class: 'bolt__thread', d: thread }),
    el('path', { class: 'bolt__measure', d: `M${x(from)} ${y - 4}v8M${x(total)} ${y - 4}v8M${x(from)} ${y}H${x(total)}` }),
  );
  return h('span', { class: 'bolt__box' }, svg as unknown as HTMLElement);
}
