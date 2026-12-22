// WATCH: a guided tour of about a minute and a half through the real workshop, in the order an
// owner meets it: the kit, the build, the cables, the first start, how it works, and the published
// policy walking. This file runs the timeline; the beats are in src/tour/.
import { h } from '../../ui/dom.ts';
import { supportReady } from '../../config/support.ts';
import { button, icon } from '../../ui/components.ts';
import { HOME } from '../../scene/layout.ts';
import { view, wholeRobot, type Beat, type Tour } from '../../tour/beat.ts';
import { assemblyBeat, cablesBeat, gantryBeat, kitBeat, robotBeat } from '../../tour/build-beats.ts';
import { PARADE, ankleBeat, gripperBeat, skinsBeat, walkBeat } from '../../tour/lab-beats.ts';
import type { AppContext, Mode, ModeId, ModeParams } from '../context.ts';

export class WatchMode implements Mode, Tour {
  readonly id = 'watch' as const;
  readonly ctx: AppContext;
  visit = 0;
  private readonly beats: Beat[];
  private index = 0;
  private t = 0;
  private paused = false;
  private active = false;
  private bar: { el: HTMLElement; play: HTMLButtonElement; title: HTMLElement; segments: HTMLElement[] } | null = null;
  private endCard: HTMLElement | null = null;
  /** Costumes of the last beat that are ready. */
  private sewn = 0;

  constructor(ctx: AppContext) {
    this.ctx = ctx;
    this.beats = [robotBeat, kitBeat, assemblyBeat, cablesBeat, gantryBeat, ankleBeat, gripperBeat, walkBeat, skinsBeat].map((beat) => beat(this));
  }

  get reduce(): boolean { return this.ctx.reducedMotion(); }

  enter(_from: ModeId | null, params?: ModeParams): void {
    const { ctx } = this;
    if (this.active) this.leave(); // sent to another beat while the tour is on
    this.active = true;
    ctx.ui.panel.hide();
    ctx.ui.hint(null);
    ctx.ui.setChromeHidden(true);
    // What later beats need starts loading now: first the kit, then the physics engine.
    void ctx.kit().catch(() => undefined).then(() => (this.active ? ctx.sim() : undefined)).catch(() => undefined);
    this.begin(Math.max(0, this.beats.findIndex((b) => b.id === params?.step)));
  }

  exit(): void {
    this.leave();
    this.active = false;
    this.bar?.el.remove();
    this.bar = null;
    this.endCard?.remove();
    this.endCard = null;
    this.ctx.ui.caption(null);
    this.ctx.ui.setChromeHidden(false);
  }

  update(dt: number): void {
    if (!this.active || this.index >= this.beats.length) return;
    const beat = this.beats[this.index];
    // Paused, the scene stands still, but one can look around it: tags stay on their parts.
    if (this.paused) { beat.update(this.t, 0); return; }
    this.t += dt;
    const done = beat.update(this.t, dt);
    if (done === true || (done === undefined && this.t >= beat.duration)) this.go(this.index + 1);
    else if (this.bar) this.bar.segments[this.index].style.width = `${Math.min(100, (this.t / beat.duration) * 100)}%`;
  }

  key(e: KeyboardEvent): boolean {
    if (this.index >= this.beats.length) return false;
    if (e.key === ' ') this.togglePause();
    else if (e.key === 'ArrowRight') this.go(this.index + 1);
    else if (e.key === 'ArrowLeft') this.go(Math.max(0, this.index - 1));
    else return false;
    return true;
  }

  caption(text: string, small?: string): void {
    this.ctx.ui.caption(text, small);
  }

  // ---------- timeline ----------
  private begin(k: number): void {
    this.endCard?.remove();
    this.endCard = null;
    this.bar ??= this.makeBar();
    this.play(k);
    this.showPause(false);
  }

  private play(k: number): void {
    this.index = k;
    this.t = 0;
    this.visit++;
    this.bar!.title.textContent = this.beats[k].title;
    this.bar!.segments.forEach((s, i) => { s.style.width = i < k ? '100%' : '0'; s.parentElement!.classList.toggle('tourbar__seg--done', i < k); });
    void this.beats[k].enter();
    // Sewing a costume takes a moment, so each one is made at a cut, before its beat comes up.
    if (k >= 3 && this.sewn < PARADE.length) this.ctx.wardrobe.prepare(PARADE[this.sewn++]).catch(() => undefined);
  }

  private go(k: number): void {
    this.leave();
    if (k < this.beats.length) this.play(k); else this.finish();
    this.showPause(false);
  }

  /** Ends the beat on screen. Whatever it did, the robot stands whole on its mat again. */
  private leave(): void {
    if (this.index >= this.beats.length) return;
    const { ctx } = this;
    this.visit++;
    this.beats[this.index].exit();
    ctx.robot.state.resetPlacement();
    ctx.robot.setGhostPass(false);
    ctx.highlights.clear('watch');
    ctx.contact.visible = true;
    ctx.lighting.follow(HOME.x, HOME.z);
    ctx.camera.follow(null);
    ctx.camera.drift(0);
    ctx.pose.display();
  }

  private finish(): void {
    const { ctx } = this;
    this.index = this.beats.length;
    this.bar?.el.remove();
    this.bar = null;
    ctx.ui.caption(null);
    const go = (m: ModeId, step?: string) => () => void ctx.go(m, step ? { step } : undefined);
    this.endCard = h('section', { class: 'endcard', 'aria-label': 'Tour finished' },
      h('p', { class: 'endcard__title' }, 'Build it. Bring it up. Test it.'),
      h('p', { class: 'endcard__text' }, 'Everything in the tour is in the workshop, ready to take apart.'),
      h('div', { class: 'row' },
        button('Explore the workshop', { icon: 'understand', kind: 'primary', onClick: go('explore') }),
        button('Unpack the kit', { icon: 'hardware', onClick: go('build', 'kit') }),
        button('Start building', { icon: 'build', onClick: go('build', 'left-leg/01') }),
        button('Trace the cables', { icon: 'link', onClick: go('build', 'cables') }),
        button('Ankle microscope', { icon: 'ankle', onClick: go('understand', 'ankle') }),
        button('Run TEST yourself', { icon: 'test', onClick: go('test') }),
      ),
      h('div', { class: 'row', style: 'margin-top:6px' },
        button('Sources', { icon: 'sources', kind: 'quiet', onClick: () => ctx.ui.openSources() }),
        // Shown only when the maintainer has configured verified support links (off by default).
        supportReady() ? button('Support', { icon: 'heart', kind: 'quiet', onClick: () => ctx.ui.openSources() }) : null,
        button('Watch again', { icon: 'replay', kind: 'quiet', onClick: () => this.begin(0) }),
      ),
    );
    ctx.ui.root.append(this.endCard);
    (this.endCard.querySelector('.btn') as HTMLElement | null)?.focus();
    // The robot stands above the card.
    void ctx.camera.goTo(view(ctx, wholeRobot(ctx), [0.8, 0.22, 0.56]), this.reduce ? 0 : 1.6);
  }

  // ---------- the bar ----------
  private makeBar(): NonNullable<WatchMode['bar']> {
    const play = button('Pause', { icon: 'pause', kind: 'quiet', onClick: () => this.togglePause(), key: 'Space' });
    const title = h('span', { class: 'tourbar__title' });
    const segments = this.beats.map(() => h('i'));
    const el = h('div', { class: 'tourbar', role: 'group', 'aria-label': 'Guided tour' },
      play,
      h('div', { class: 'tourbar__track' }, ...this.beats.map((b, k) => h('span', { class: 'tourbar__seg', style: `flex:${b.duration}`, title: b.title }, segments[k]))),
      title,
      button('Skip', { icon: 'skip', kind: 'quiet', onClick: () => this.go(this.index + 1), key: '→' }),
      button('Exit tour', { icon: 'close', kind: 'quiet', onClick: () => void this.ctx.go('explore'), key: 'Esc' }),
    );
    this.ctx.ui.root.append(el);
    return { el, play, title, segments };
  }

  private togglePause(): void {
    this.showPause(!this.paused);
  }

  private showPause(paused: boolean): void {
    this.paused = paused;
    this.ctx.camera.hold(paused);
    const b = this.bar?.play;
    if (!b) return;
    const label = paused ? 'Play' : 'Pause';
    b.firstElementChild!.replaceWith(icon(paused ? 'play' : 'pause'));
    b.lastElementChild!.textContent = label;
    b.setAttribute('aria-label', label);
    b.title = `${label} (Space)`;
  }
}
