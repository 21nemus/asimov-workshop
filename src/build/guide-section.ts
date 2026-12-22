// BUILD, before and after the assembly: a guide in stages. Each stage says what to do, what to
// watch out for and what it looks like on the robot, with tasks to tick off.
import type { Raycaster } from 'three';
import { h } from '../ui/dom.ts';
import { adviceList } from '../ui/advice.ts';
import { button, icon, sectionTitle, stamp } from '../ui/components.ts';
import { partCard } from '../ui/part-card.ts';
import { HEX_KEYS } from '../catalog/bolts.ts';
import { ASSEMBLY } from '../catalog/catalog.ts';
import { WIRING, type WiringActuator } from '../catalog/wiring.ts';
import type { PartHit, PartInfo } from '../robot/robot-model.ts';
import type { CableSet } from './cables.ts';
import { pageUrl, partsIn, type Guide, type Stage, type Task } from './guide.ts';
import { GuideView } from './guide-view.ts';
import { KitStore } from './kit-store.ts';
import { Ticks } from './ticks.ts';
import type { BuildHost, Section, SectionId } from './section.ts';

const idTick = (id: number) => `id/${id}`;

export interface GuideEnd { label: string; section?: SectionId; at?: string; run?: () => void; note: string }

export class GuideSection implements Section {
  private readonly host: BuildHost;
  private readonly guide: Guide;
  private readonly end: GuideEnd;
  private readonly view: GuideView;
  private readonly ticks: Ticks;
  private index = 0;
  /** Hex key picked in the tools stage. */
  private hex: number | null = null;

  constructor(host: BuildHost, guide: Guide, cables: () => CableSet, end: GuideEnd) {
    this.host = host;
    this.guide = guide;
    this.end = end;
    this.view = new GuideView(host.ctx, cables);
    this.ticks = new Ticks(`asimov-workshop.${guide.id}.v1`, [
      ...guide.stages.flatMap((s) => s.tasks.map((t) => this.tick(s, t))),
      ...(guide.stages.some((s) => s.extra === 'ids') ? WIRING.actuators.map((a) => idTick(a.id)) : []),
    ]);
  }

  private tick(s: Stage, t: Task): string { return `${s.id}/${t.id}`; }
  private get stage(): Stage { return this.guide.stages[this.index]; }
  private idsOf(s: Stage): string[] {
    return [...s.tasks.map((t) => this.tick(s, t)), ...(s.extra === 'ids' ? WIRING.actuators.map((a) => idTick(a.id)) : [])];
  }
  private complete(s: Stage): boolean { const ids = this.idsOf(s); return this.ticks.count(ids) === ids.length; }

  // ---------- section ----------
  enter(at: string | undefined, { again, camera }: { again: boolean; camera: number }): void {
    const k = this.guide.stages.findIndex((s) => s.id === at);
    if (k >= 0) this.index = k;
    else if (!again) {
      // Back to the first stage that still has something to do.
      const open = this.guide.stages.findIndex((s) => !this.complete(s));
      this.index = Math.max(0, open);
    }
    this.host.ctx.ui.hint('← → stages · Click a part to read its tag');
    this.open(camera);
  }

  exit(): void {
    this.view.hide();
  }

  update(dt: number): void {
    this.view.update(dt);
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return false;
    const to = this.index + (e.key === 'ArrowRight' ? 1 : -1);
    if (to >= 0 && to < this.guide.stages.length) this.go(to);
    return true;
  }

  pick(hit: PartHit | null, _ray?: Raycaster): void {
    if (!hit) return;
    const a = this.stage.extra === 'ids' ? WIRING.actuators.find((x) => x.part === hit.part.i) : null;
    if (a) this.row(a.id)?.scrollIntoView({ block: 'center', behavior: this.host.ctx.reducedMotion() ? 'auto' : 'smooth' });
    if (a) this.row(a.id)?.querySelector('input')?.focus({ preventScroll: true });
    else this.host.ctx.ui.drawer.openWith('Part tag', partCard(hit.part));
  }

  hoverable(p: PartInfo): boolean {
    return this.host.ctx.robot.state.isVisible(p.i);
  }

  private go(k: number): void {
    this.index = k;
    this.open(1.2);
    this.host.ctx.ui.panel.body.scrollTop = 0;
  }

  private open(camera: number): void {
    this.hex = null;
    this.view.show(this.stage.scene);
    if (this.stage.extra === 'ids') this.number();
    this.render();
    this.view.frame(camera);
  }

  // ---------- panel ----------
  private render(): void {
    const { host, guide, stage: s } = this;
    host.at(`${guide.id}/${s.id}`);
    const body = host.page(guide.title);
    const n = guide.stages.length, last = this.index === n - 1;
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Stage' }, ...guide.stages.map((x, k) => {
      const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === this.index), dataset: { k: `stage-${x.id}` } }, h('small', { class: 'chip__n' }, String(k + 1)), x.tab, this.complete(x) ? icon('check') : null);
      b.addEventListener('click', () => this.go(k));
      return b;
    }));
    const nav = h('div', { class: 'row' },
      button('Back', { icon: 'prev', disabled: this.index === 0, onClick: () => this.go(this.index - 1) }),
      last
        ? button(this.end.label, { icon: 'next', kind: 'primary', onClick: () => { if (this.end.run) this.end.run(); else host.open(this.end.section!, this.end.at); } })
        : button(`Next: ${guide.stages[this.index + 1].tab}`, { icon: 'next', kind: 'primary', onClick: () => this.go(this.index + 1) }),
    );
    nav.querySelectorAll('button').forEach((b, k) => { b.dataset.k = k ? 'stage-next' : 'stage-back'; });
    body.append(
      chips,
      h('div', { class: 'stephead' },
        h('p', { class: 'stephead__meta mono' }, `Stage ${this.index + 1} of ${n}${s.time ? ` · ${s.time}` : ''}`),
        h('h3', { class: 'stephead__title' }, s.title),
        h('p', { class: 'pages' }, ...s.pages.map((p) => h('a', { class: 'ext', href: pageUrl(p.path), target: '_blank', rel: 'noopener' }, p.title, icon('link')))),
      ),
      h('p', { class: 'lede' }, s.lede),
    );
    if (this.view.whole !== null) body.append(this.joinButton());
    if (s.extra === 'keys') body.append(...this.keys());
    const advice = adviceList(s.advice ?? [], (el, text) => this.lightNamed(el, text));
    if (advice) body.append(advice);
    if (s.extra === 'stops') body.append(...this.stops());
    body.append(sectionTitle(s.tasksTitle ?? 'To do', this.counter(s)), h('ul', { class: 'tasks' }, ...s.tasks.map((t) => this.task(s, t))));
    if (s.extra === 'kit') body.append(...this.kit());
    if (s.extra === 'ids') body.append(...this.actuators());
    if (s.facts) body.append(sectionTitle('Good to know', stamp('SOURCE SPEC')), h('dl', { class: 'kv' }, ...s.facts.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])));
    if (last) body.append(h('p', { class: 'note' }, this.end.note));
    body.append(nav, h('p', { class: 'fine' }, 'A summary in our own words of Asimov’s manual, read on ', h('span', { class: 'nowrap' }, ASSEMBLY.source.retrievedAt.slice(0, 10)), '. Build from the manual itself: it has the photos, the videos and the latest changes. Ticks are kept in this browser only.'));
  }

  /** Takes the unit of a stage apart and puts it together again. */
  private joinButton(): HTMLElement {
    const whole = this.view.whole;
    const b = button(whole ? 'Take it apart' : 'Put it together', { icon: whole ? 'explode' : 'build', onClick: () => {
      this.view.join(!whole);
      const next = this.joinButton();
      row.replaceWith(next);
      next.querySelector('button')!.focus({ preventScroll: true });
    } });
    const row = h('div', { class: 'row' }, b);
    return row;
  }

  private counter(s: Stage): HTMLElement {
    const ids = s.tasks.map((t) => this.tick(s, t));
    return h('span', { class: 'mono', dataset: { count: s.id } }, `${this.ticks.count(ids)}/${ids.length}`);
  }

  /** Keeps the numbers in step with the ticks, without rebuilding the panel under the pointer. */
  private refresh(): void {
    const { body } = this.host.ctx.ui.panel, s = this.stage;
    body.querySelector(`[data-count="${s.id}"]`)?.replaceWith(this.counter(s));
    this.guide.stages.forEach((x) => {
      const chip = body.querySelector(`[data-k="stage-${x.id}"]`), tick = chip?.querySelector('.icon');
      if (this.complete(x) && !tick) chip?.append(icon('check')); else if (!this.complete(x)) tick?.remove();
    });
  }

  private task(s: Stage, t: Task): HTMLElement {
    const id = this.tick(s, t), box = h('input', { type: 'checkbox', checked: this.ticks.has(id) });
    const li = h('li', { class: `task${this.ticks.has(id) ? ' task--done' : ''}` }, h('label', null, box, h('span', null, h('b', null, t.text), t.detail ? h('small', null, t.detail) : null)));
    box.addEventListener('change', () => { this.ticks.set([id], box.checked); li.classList.toggle('task--done', box.checked); this.refresh(); });
    this.lightNamed(li, `${t.text} ${t.detail ?? ''}`, t.light);
    return li;
  }

  /** Lights the parts a text names while the pointer or the focus is on its element. */
  private lightNamed(el: HTMLElement, text: string, more: string[] = []): void {
    const parts = [...more.flatMap(this.view.named), ...partsIn(text, this.host.ctx.robot.parts)];
    if (parts.length) this.lights(el, () => parts);
  }

  /** Lights parts up while the pointer or the focus is on an element. */
  private lights(el: HTMLElement, parts: () => PartInfo[]): void {
    const on = () => this.view.light(parts()), off = () => this.view.light(this.hex ? this.view.bolts(this.turns(this.hex)) : null);
    el.addEventListener('pointerenter', on);
    el.addEventListener('pointerleave', off);
    el.addEventListener('focusin', on);
    el.addEventListener('focusout', off);
  }

  // ---------- the hex keys ----------
  private turns(mm: number): (family: string) => boolean {
    const list = HEX_KEYS.find((k) => k.mm === mm)!.families;
    return (f) => list.includes(f);
  }

  private keys(): HTMLElement[] {
    const most = Math.max(...HEX_KEYS.map((k) => this.view.bolts(this.turns(k.mm)).length));
    return [
      sectionTitle('Which key turns which bolt', stamp('SOURCE SPEC')),
      h('ul', { class: 'keys' }, ...HEX_KEYS.map((k) => {
        const parts = this.view.bolts(this.turns(k.mm));
        const b = h('button', { type: 'button', class: 'keyrow', 'aria-pressed': String(this.hex === k.mm), dataset: { k: `key-${k.mm}` } },
          h('span', { class: 'keyrow__hex', style: `--s:${8 + k.mm * 3}px` }), h('b', { class: 'mono' }, `${k.mm} mm`), h('span', null, k.families.map((f) => f.toLowerCase().replace('m', 'M')).join(', ')),
          h('i', { class: 'keyrow__bar', style: `--w:${((parts.length / most) * 100).toFixed(0)}%` }), h('small', { class: 'mono' }, String(parts.length)));
        b.addEventListener('click', () => {
          this.hex = this.hex === k.mm ? null : k.mm;
          this.host.ctx.ui.panel.body.querySelectorAll('.keyrow').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.k === `key-${this.hex}`)));
          this.view.light(this.hex ? parts : null);
        });
        this.lights(b, () => parts);
        return h('li', null, b);
      })),
      h('p', { class: 'fine' }, 'Keys from the manual’s steps, bolts counted in the CAD. The set also holds a 6 mm key; no step names it for a bolt.'),
    ];
  }

  // ---------- the kit ----------
  private kit(): HTMLElement[] {
    const t = new KitStore().tally();
    return [
      h('p', { class: 'tally' }, h('b', null, `${t.found} of ${t.of}`), ' items found in your kit list'),
      h('div', { class: 'progress' }, h('span', { style: `width:${(t.found / t.of) * 100}%` })),
      h('div', { class: 'row' }, button('Count the parts', { icon: 'check', onClick: () => this.host.open('kit') })),
    ];
  }

  // ---------- stopping ----------
  private stops(): HTMLElement[] {
    const row = (name: string, text: string, kind = '') => h('li', { class: `stop ${kind}` }, h('b', null, name), h('span', null, text));
    return [sectionTitle('Four ways to stop it', stamp('SOURCE SPEC')), h('ul', { class: 'stops' },
      row('Pause', 'It stops walking and keeps its balance on the spot.'),
      row('E-Stop', 'Every actuator goes limp at once. A robot that stands free falls.', 'stop--red'),
      row('Stop Robot', 'The firmware stops and the actuators go offline. Hold the robot first.'),
      row('Battery button', 'Press it so that it pops out, and unplug the charger. All power is gone, whatever the software does.', 'stop--red'),
    )];
  }

  // ---------- the 25 numbers ----------
  private row(id: number): HTMLElement | null {
    return this.host.ctx.ui.panel.body.querySelector(`[data-actuator="${id}"]`);
  }

  private get next(): WiringActuator | null {
    return WIRING.actuators.find((a) => !this.ticks.has(idTick(a.id))) ?? null;
  }

  private number(): void {
    this.view.number((id) => this.ticks.has(idTick(id)), this.next?.id ?? null);
  }

  private actuators(): HTMLElement[] {
    const bar = h('span'), count = h('b'), progress = h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Actuators done', 'aria-valuemin': '0', 'aria-valuemax': '25' }, bar);
    const sum = () => {
      const n = this.ticks.count(WIRING.actuators.map((a) => idTick(a.id)));
      count.textContent = `${n} of 25`;
      bar.style.width = `${n * 4}%`;
      progress.setAttribute('aria-valuenow', String(n));
    };
    const rows = WIRING.actuators.map((a) => {
      const id = idTick(a.id), box = h('input', { type: 'checkbox', checked: this.ticks.has(id), 'aria-label': `ID ${a.id}, ${a.name}: number set` });
      const li = h('li', { class: `actuator${this.ticks.has(id) ? ' actuator--done' : ''}`, dataset: { actuator: String(a.id) } },
        h('label', null, box, h('b', { class: 'mono' }, String(a.id)), h('span', null, a.name, h('small', null, a.model))));
      box.addEventListener('change', () => {
        this.ticks.set([id], box.checked);
        li.classList.toggle('actuator--done', box.checked);
        sum();
        this.number();
        this.refresh();
      });
      this.lights(li, () => [this.host.ctx.robot.parts[a.part]]);
      return li;
    });
    sum();
    return [
      sectionTitle('For each actuator', stamp('SOURCE SPEC')),
      h('ol', { class: 'loop' }, ...['Plug this one, and only this one, into port LL on the RPU. Any actuator cable will do.', 'Detect Actuator: it shows the ID it has now.', 'Type the number from its label into New ID, then Program & Verify.', 'Wait until it confirms, unplug it, and tick it off here.'].map((t) => h('li', null, t))),
      h('p', { class: 'tally' }, count, ' actuators have their number'), progress,
      h('ul', { class: 'actuators' }, ...rows),
      h('p', { class: 'fine' }, 'You may swap actuators with the battery on: only the one on port LL is live. In the finished robot that is no longer true.'),
    ];
  }
}
