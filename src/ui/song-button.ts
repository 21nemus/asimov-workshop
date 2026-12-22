// The play button of the workshop's Christmas song, with the words while it plays.
import { SONG, type SongPlayer } from '../audio/song.ts';
import { icon } from './components.ts';
import { h } from './dom.ts';

export function songButton(player: SongPlayer, failed: () => void): HTMLElement {
  const label = h('span', { class: 'song__label' }, SONG.title), bar = h('i', { class: 'song__bar' });
  const face = h('span', { class: 'song__face' }, icon('play'));
  const b = h('button', { type: 'button', class: 'song__btn' }, face, label, bar);
  const words = h('span', { class: 'song__words', 'aria-hidden': 'true' });
  const el = h('div', { class: 'song' }, words, b);
  b.addEventListener('click', () => {
    if (player.playing) player.pause();
    else void player.play().then((ok) => { if (!ok) failed(); });
  });
  let shown: boolean | null = null;
  const show = () => {
    const on = player.playing;
    if (on !== shown) {
      shown = on;
      face.replaceChildren(icon(on ? 'pause' : 'play'));
      const name = `${on ? 'Pause' : 'Play'} ${SONG.title}, a Christmas song for robots`;
      b.setAttribute('aria-label', name);
      b.title = name;
      el.classList.toggle('song--on', on);
    }
    bar.style.width = `${(player.seconds / SONG.seconds) * 100}%`;
    const line = player.line;
    if (words.textContent !== line) words.textContent = line;
    words.hidden = !line;
  };
  player.watch(show);
  show();
  return el;
}
