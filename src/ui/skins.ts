// The skin picker shown in EXPLORE and TEST.
import { h } from './dom.ts';
import { button, sectionTitle, stamp } from './components.ts';
import { SKINS, type SkinId } from '../skins/catalog.ts';
import type { AppContext } from '../app/context.ts';

/** Returns the picker and a function that stops it listening (call it when the panel is redrawn). */
export function skinPicker(ctx: AppContext, where: 'explore' | 'test', onWear?: () => void): { el: HTMLElement; dispose: () => void } {
  const { wardrobe } = ctx;
  const choices: { id: SkinId | null; label: string }[] = [{ id: null, label: 'No skin' }, ...SKINS];
  const wear = (id: SkinId | null) => {
    wardrobe.wear(id).then(() => { ctx.syncUrl(); if (id) onWear?.(); }, () => ctx.ui.toast('This skin could not be loaded. Check the connection and try again.'));
  };
  const chips = choices.map((s) => {
    const b = h('button', { type: 'button', class: 'chip' }, s.label);
    b.addEventListener('click', () => wear(s.id));
    return { id: s.id, b };
  });
  const text = h('p', { class: 'lede' });
  const dim = button('Dim the lights', { kind: 'ghost', onClick: () => wardrobe.setDim(!wardrobe.state.value.dim) });
  const walk = where === 'explore' ? button('Walk it in TEST', { icon: 'test', kind: 'primary', onClick: () => void ctx.go('test') }) : null;
  const note = h('p', { class: 'note' }, where === 'explore'
    ? 'A costume drawn for this project, not a Menlo accessory. Take it off to click on parts. '
    : 'Costume only: it has no mass and no collisions here, and the walking policy knows nothing about it. ', stamp('ILLUSTRATIVE'));
  const more = h('div', { class: 'skins__more' }, text, h('div', { class: 'row' }, walk, dim), note);
  const el = h('div', { class: 'skins' }, sectionTitle('Skins'), h('div', { class: 'chips', role: 'group', 'aria-label': 'Skin' }, ...chips.map((c) => c.b)), more);
  const dispose = wardrobe.state.subscribe((s) => {
    for (const c of chips) c.b.setAttribute('aria-pressed', String(c.id === s.skin));
    el.setAttribute('aria-busy', String(s.busy));
    more.hidden = !s.skin;
    text.textContent = SKINS.find((k) => k.id === s.skin)?.text ?? '';
    dim.setAttribute('aria-pressed', String(s.dim));
  });
  return { el, dispose };
}
