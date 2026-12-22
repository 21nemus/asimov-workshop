// Warnings and hints an owner should see before touching anything, by what is at stake.
import { h } from './dom.ts';
import { icon } from './components.ts';
import type { IconName } from './icons.ts';
import type { Advice, AdviceKind } from '../build/guide.ts';

const KINDS: Record<AdviceKind, { label: string; icon: IconName }> = {
  undo: { label: 'Cannot be undone', icon: 'lock' },
  warn: { label: 'Careful', icon: 'warn' },
  side: { label: 'Left or right', icon: 'sides' },
  tip: { label: 'Tip', icon: 'info' },
};
const ORDER: AdviceKind[] = ['undo', 'side', 'warn', 'tip'];

/** The gravest first; hints of the same kind share one box. `each` sees every hint with its text. */
export function adviceList(list: Advice[], each?: (el: HTMLElement, text: string) => void): HTMLElement | null {
  if (!list.length) return null;
  return h('ul', { class: 'advice' }, ...ORDER.filter((k) => list.some((a) => a.kind === k)).map((k) => h('li', { class: `advice__item advice__item--${k}` },
    icon(KINDS[k].icon), h('div', null, h('b', null, KINDS[k].label), ...list.filter((a) => a.kind === k).map((a) => { const p = h('p', null, a.text); each?.(p, a.text); return p; })))));
}
