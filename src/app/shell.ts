// The persistent interface shell: brand, top actions, primary navigation, captions and hints.
import { h } from '../ui/dom.ts';
import { SongPlayer } from '../audio/song.ts';
import { button, Drawer, icon, Panel, toast } from '../ui/components.ts';
import { songButton } from '../ui/song-button.ts';
import type { ModeId, Ui } from './context.ts';
import type { IconName } from '../ui/icons.ts';
import { sourcesContent } from '../ui/sources.ts';
import { LINKS } from '../config/links.ts';

const NAV: { id: ModeId; label: string; sub: string; icon: IconName; key: string }[] = [
  { id: 'build', label: 'BUILD', sub: 'kit, steps, cables', icon: 'build', key: 'B' },
  { id: 'understand', label: 'UNDERSTAND', sub: 'how it works', icon: 'understand', key: 'U' },
  { id: 'test', label: 'TEST', sub: 'run the policy', icon: 'test', key: 'T' },
  { id: 'watch', label: 'WATCH', sub: 'guided tour', icon: 'watch', key: 'W' },
];

export interface Shell extends Ui {
  setActive(mode: ModeId): void;
  nav: HTMLElement;
  setChromeHidden(hidden: boolean): void;
}

export function createShell(root: HTMLElement, go: (m: ModeId) => void): Shell {
  const brand = h('button', { type: 'button', class: 'brand', title: 'Back to the workshop (Esc)' }, h('span', { class: 'brand__mark' }, 'ASIMOV WORKSHOP'), h('span', { class: 'brand__line' }, 'Menlo Research’s open-source Asimov 1, from parts to policy'));
  brand.addEventListener('click', () => go('explore'));
  const drawer = new Drawer(root);
  const openSources = () => drawer.openWith('Sources', sourcesContent());
  const sources = button('Sources', { icon: 'sources', kind: 'ghost', onClick: openSources });
  sources.classList.add('chip-btn');
  // Local sharing only: copies a link to the current view (mode and step live in the URL).
  const share = button('Copy link', { icon: 'share', kind: 'ghost', title: 'Copy a link to this view', onClick: () => {
    const url = location.href;
    const done = () => toast(root, 'Link to this view copied.');
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done, () => toast(root, url, 6000));
    else toast(root, url, 6000);
  } });
  share.classList.add('chip-btn');
  const song = songButton(new SongPlayer(), () => toast(root, 'The song could not be played. Check the connection and try again.'));
  const top = h('div', { class: 'top-actions' }, song, share, sources);
  const navButtons = new Map<ModeId, HTMLButtonElement>();
  const nav = h('nav', { class: 'nav', 'aria-label': 'Workshop areas' }, ...NAV.map((n) => {
    const b = h('button', { type: 'button', class: 'nav__btn', 'aria-label': `${n.label}: ${n.sub}`, title: `${n.label} (${n.key})` }, icon(n.icon), h('span', null, h('span', { class: 'nav__label' }, n.label), h('span', { class: 'nav__sub' }, n.sub)));
    b.addEventListener('click', () => go(n.id));
    navButtons.set(n.id, b);
    return b;
  }));
  // The second line often carries live numbers: it is there to read, not to be announced on every change.
  const line = document.createTextNode(''), fine = h('small', { 'aria-live': 'off' });
  const caption = h('div', { class: 'caption', role: 'status', 'aria-live': 'polite' }, line, fine);
  const hint = h('div', { class: 'hint' });
  // The maker's and the robot maker's accounts on X, as on the Vibe A1 page.
  const xLink = (href: string, handle: string, label: string) => h('a', { class: 'social__link', href, target: '_blank', rel: 'noopener', title: label, 'aria-label': label }, icon('x'), h('span', null, handle));
  const social = h('div', { class: 'social' },
    xLink(LINKS.makerX, '@21nemus', '@21nemus on X, who made this workshop'),
    xLink(LINKS.asimovX, '@asimovinc', '@asimovinc on X, Asimov 1 by Menlo Research'),
  );
  // Tab order: brand, the song, Sources, areas, then the panel's content, then the X links.
  root.append(brand, top, nav);
  const panel = new Panel(root, 'mode-panel');
  root.append(caption, hint, social);
  return {
    root, panel, drawer, nav, openSources,
    toast: (t) => toast(root, t),
    caption(text, small) {
      if (!text) { caption.classList.remove('caption--in'); return; }
      if (line.data !== text) line.data = text;
      if (fine.textContent !== (small ?? '')) fine.textContent = small ?? '';
      caption.classList.add('caption--in');
    },
    hint(text) {
      hint.textContent = text ?? '';
      hint.style.display = text ? '' : 'none';
    },
    setActive(mode) {
      for (const [id, b] of navButtons) {
        if (id === mode) b.setAttribute('aria-current', 'page');
        else b.removeAttribute('aria-current');
      }
    },
    setChromeHidden(hidden) {
      for (const el of [brand, nav, hint, social]) el.style.visibility = hidden ? 'hidden' : '';
      // The song's button stays, in the corner: it can play along with the tour.
      for (const el of [share, sources]) el.style.display = hidden ? 'none' : '';
    },
  };
}
