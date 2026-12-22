// BUILD, your kit: the robot taken apart onto printed sheets, one per module, with a checklist to
// tick off and the step that uses each item.
import { h } from '../ui/dom.ts';
import { button, icon, sectionTitle, stamp } from '../ui/components.ts';
import { roleOf } from '../catalog/catalog.ts';
import { cableShort, cablesFrom, endName } from '../catalog/wiring.ts';
import { KIT, isRequired, kitModule, type KitModule, type KitRow, type KitSection as Kind } from '../catalog/kit.ts';
import { HOME } from '../scene/layout.ts';
import type { PartHit, PartInfo } from '../robot/robot-model.ts';
import { MODULE_NAMES } from './build-plan.ts';
import { KitStore } from './kit-store.ts';
import { LAYOUT_TIME, type KitView } from './kit-view.ts';
import type { Raycaster } from 'three';
import type { BuildHost, Section } from './section.ts';

const HEADINGS: Record<Kind, string> = { actuators: 'Actuators', parts: 'Parts', fasteners: 'Bolts, nuts and washers', cables: 'Cables' };

export class KitSection implements Section {
  private readonly host: BuildHost;
  private readonly store = new KitStore();
  private view: KitView | null = null;
  private open = false;
  /** Module on show; null is the overview. */
  private module: string | null = null;
  private selected: string | null = null;
  private t = 0;
  private items = new Map<string, HTMLElement>();
  private readonly tallies: (() => void)[] = [];

  constructor(host: BuildHost) {
    this.host = host;
  }

  enter(at: string | undefined, { again, camera }: { again: boolean; camera: number }): void {
    const { ctx } = this.host;
    this.module = KIT.modules.find((m) => m.id === at)?.id ?? null;
    this.open = true;
    this.selected = null;
    ctx.ui.hint('← → sheets · Click a part to find it in the list');
    this.render();
    if (again && this.view) { this.look(camera); return; }
    this.t = 0;
    ctx.kit().then((view) => {
      this.view = view;
      if (this.open) this.start(camera);
    }, () => {
      if (this.open) ctx.ui.toast('The kit could not be laid out. Check the connection and try again.');
    });
  }

  private start(camera: number): void {
    const { ctx } = this.host;
    const view = this.view!;
    ctx.robot.state.resetPlacement();
    ctx.robot.rig.root.updateWorldMatrix(true, true);
    view.aim();
    view.group.visible = true;
    view.paper.mark(this.store.has, true);
    ctx.contact.visible = false;
    if (ctx.reducedMotion()) this.t = 1;
    view.set(this.t);
    this.look(camera ? 2.2 : 0);
  }

  exit(): void {
    const { ctx } = this.host;
    this.open = false;
    ctx.contact.visible = true;
    ctx.lighting.follow(HOME.x, HOME.z);
    ctx.highlights.clear('kit');
    if (this.view) this.view.group.visible = false;
  }

  update(dt: number): void {
    if (!this.view || !this.open) return;
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / LAYOUT_TIME);
      this.view.set(this.t);
    }
    this.view.paper.update(dt);
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return false;
    const list = [null, ...KIT.modules.map((m) => m.id)];
    const k = list.indexOf(this.module) + (e.key === 'ArrowRight' ? 1 : -1);
    this.go(list[(k + list.length) % list.length]);
    return true;
  }

  pick(hit: PartHit | null, ray?: Raycaster): void {
    if (!this.view || this.t < 1) return;
    const field = (hit && this.view.fieldOf(hit.part)) ?? (ray && this.view.cellAt(ray.ray));
    if (!field) return;
    if (this.module !== field.sheet.module.id) this.go(field.sheet.module.id);
    this.select(field.cell.row, false);
  }

  hoverable(p: PartInfo): boolean {
    return this.t >= 1 && this.host.ctx.robot.state.isVisible(p.i);
  }

  // ---------- moving around ----------
  private go(module: string | null): void {
    if (module === this.module) return;
    this.module = module;
    this.selected = null;
    this.host.ctx.highlights.clear('kit');
    this.render();
    this.host.ctx.ui.panel.body.scrollTop = 0;
    this.look(1.1);
  }

  private look(duration: number): void {
    const { ctx } = this.host;
    if (!this.view) return;
    const sheet = this.view.sheets.find((s) => s.module.id === this.module) ?? null;
    void ctx.camera.goTo(this.view.shot(sheet, ctx.stage), duration);
    if (sheet) { const c = this.view.point(sheet, 0, 0); ctx.lighting.follow(c.x, c.z, 1.05); } else ctx.lighting.follow(0.62, 0, 2.3);
  }

  /** Shows one item on the sheet and in the list. */
  private select(row: KitRow, fly = true): void {
    const { ctx } = this.host;
    this.selected = this.selected === row.id && fly ? null : row.id;
    for (const [id, el] of this.items) el.classList.toggle('kitrow--on', id === this.selected);
    if (!this.selected) { ctx.highlights.clear('kit'); this.look(0.8); return; }
    ctx.highlights.set('kit', row.cad, 0.75);
    const el = this.items.get(row.id);
    if (!fly) el?.scrollIntoView({ block: 'center', behavior: ctx.reducedMotion() ? 'auto' : 'smooth' });
    else {
      const sheet = this.view?.sheets.find((s) => s.cells.some((c) => c.row === row));
      const cell = sheet?.cells.find((c) => c.row === row);
      if (sheet && cell) void ctx.camera.goTo(this.view!.closeUp(sheet, cell, ctx.stage), 0.8);
    }
  }

  // ---------- panel ----------
  private render(): void {
    const { host, store } = this;
    const m = this.module ? kitModule(this.module) : null;
    host.at(this.module ? `kit/${this.module}` : 'kit');
    const body = host.page(m ? m.title : 'Your kit');
    this.items.clear();
    this.tallies.length = 0;

    const chip = (id: string | null, label: string) => {
      const n = h('small', { class: 'chip__n' });
      const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(id === this.module), dataset: { k: `kit-${id ?? 'all'}` } }, label, n);
      b.addEventListener('click', () => this.go(id));
      if (id && id !== 'cables') this.tallies.push(() => { const t = store.tally([kitModule(id)]); n.textContent = `${t.found}/${t.of}`; b.classList.toggle('chip--full', t.found === t.of); });
      return b;
    };
    const bar = h('span');
    const count = h('b');
    const progress = h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Parts and actuators found', 'aria-valuemin': '0' }, bar);
    this.tallies.push(() => {
      const t = store.tally(m && m.required ? [m] : undefined);
      count.textContent = `${t.found} of ${t.of}`;
      bar.style.width = `${(t.found / t.of) * 100}%`;
      progress.setAttribute('aria-valuemax', String(t.of));
      progress.setAttribute('aria-valuenow', String(t.found));
    });
    body.append(
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Module' }, chip(null, 'Overview'), ...KIT.modules.map((x) => chip(x.id, x.title))),
      ...(m ? this.moduleHead(m) : this.overview()),
    );
    if (!m || m.required) body.append(h('p', { class: 'tally' }, count, ' parts and actuators found'), progress, h('p', { class: 'fine' }, 'Bolts and cables have ticks too. Counting them is optional.'));
    if (m) body.append(...this.moduleRows(m));
    body.append(
      h('div', { class: 'row' }, ...(m
        ? [button('Mark all found', { icon: 'check', kind: 'quiet', onClick: () => this.mark(m.rows.map((r) => r.id), true) }), button('Clear', { icon: 'reset', kind: 'quiet', onClick: () => this.mark(m.rows.map((r) => r.id), false) })]
        : [button('Start with the left leg', { icon: 'next', kind: 'primary', onClick: () => this.go('left-leg') }), button('Before you build', { icon: 'next', onClick: () => host.open('before') })])),
      h('p', { class: 'fine' }, `Items and quantities follow Asimov’s part organisation pages (retrieved ${KIT.source.retrievedAt.slice(0, 10)}). They count what the assembly needs; they are not a packing list. Ticks are kept in this browser only.`),
    );
    for (const t of this.tallies) t();
  }

  private overview(): HTMLElement[] {
    return [
      h('p', { class: 'lede' }, 'The whole robot, taken apart: one sheet for each module, every part to scale and in its own field. Tick off what you find in your boxes, and see which step uses it.'),
      h('p', { class: 'note' }, 'Left and right parts are mirror images and do not swap. The first digit tells you the module: 100 torso, 200 pelvis, 300 right arm, 400 left arm, 500 right leg, 600 left leg, 700 head.'),
    ];
  }

  private moduleHead(m: KitModule): HTMLElement[] {
    return [h('div', { class: 'stephead' },
      h('p', { class: 'stephead__meta mono' }, m.number ? `Part numbers ${m.number}_ · ${m.required} to count, bolts extra` : 'One labelled pack · optional to count'),
      h('a', { class: 'ext', href: m.url, target: '_blank', rel: 'noopener' }, `${m.title} on Asimov’s parts pages`, icon('link')),
    ), ...(m.number ? [] : [h('p', { class: 'note' }, 'Each cable at its real length. The numbers under a name are the actuators it links: 3–4 runs from ID 3 to ID 4, 1–LL from ID 1 to port LL. Pick one to see it on the wiring map. The pack holds spares.')])];
  }

  private moduleRows(m: KitModule): HTMLElement[] {
    const out: HTMLElement[] = [];
    for (const kind of ['actuators', 'parts', 'fasteners', 'cables'] as const) {
      const rows = m.rows.filter((r) => r.section === kind);
      if (!rows.length) continue;
      out.push(sectionTitle(HEADINGS[kind], isRequired(rows[0]) ? stamp('SOURCE SPEC') : 'optional to count'), h('ul', { class: 'kitlist' }, ...rows.map((r) => this.row(r))));
    }
    return out;
  }

  private row(r: KitRow): HTMLElement {
    const { ctx } = this.host;
    const box = h('input', { type: 'checkbox', id: `kit-${r.id.replace(/\W/g, '-')}`, checked: this.store.has(r.id) });
    box.addEventListener('change', () => this.mark([r.id], box.checked));
    const p = r.cad.length ? ctx.robot.parts[r.cad[0]] : null;
    const lines = r.actuators ? r.actuators.map((a) => `ID ${a.id} ${a.role}`) : [];
    const text = r.number && r.section === 'parts' ? r.label ?? (p ? roleOf(p) : null) : null;
    const name = h('button', { type: 'button', class: 'linklike kitrow__name', disabled: !p && r.section !== 'cables' },
      h('span', { class: 'mono' }, r.number ?? r.label ?? ''),
      ...lines.map((l) => h('small', null, l)),
      text ? h('small', null, text) : null,
      !p && r.section !== 'cables' ? h('small', null, 'Not in the CAD, so its field on the sheet stays empty.') : null,
    );
    name.addEventListener('click', () => this.select(r));
    const li = h('li', { class: `kitrow${this.store.has(r.id) ? ' kitrow--found' : ''}` },
      h('label', { class: 'kitrow__tick', for: box.id, title: 'Found' }, box, h('span', { class: 'qty' }, r.qty !== null ? `${r.qty}×` : '')),
      h('div', null, name, r.section === 'cables' ? this.goesTo(r) : null), this.uses(r));
    box.setAttribute('aria-label', `Found: ${r.qty ?? ''} ${r.number ?? r.label}`.replace(/\s+/g, ' '));
    const on = () => { if (this.selected !== r.id) ctx.highlights.set('kit', r.cad, 0.75); };
    const off = () => { const s = this.selected && kitModule(this.module!).rows.find((x) => x.id === this.selected); if (s) ctx.highlights.set('kit', s.cad, 0.75); else ctx.highlights.clear('kit'); };
    li.addEventListener('pointerenter', on);
    li.addEventListener('pointerleave', off);
    li.addEventListener('focusin', on);
    li.addEventListener('focusout', off);
    this.items.set(r.id, li);
    return li;
  }

  /** Which cables of the wiring map an item of the pack is, or becomes. */
  private goesTo(r: KitRow): HTMLElement {
    return h('p', { class: 'kitrow__links' }, ...cablesFrom(r.label!).map((c) => {
      const b = h('button', { type: 'button', class: 'linklike', title: 'Show on the wiring map', 'aria-label': `Wiring map: ${c.ends.map(endName).join(' to ')}` }, cableShort(c));
      b.addEventListener('click', () => this.host.open('cables', c.id));
      return b;
    }));
  }

  /** The steps that use an item, by module. */
  private uses(r: KitRow): HTMLElement {
    const groups = new Map<string, string[]>();
    const pages: HTMLElement[] = [];
    for (const u of r.usedIn) {
      if ('step' in u) { const [mod] = u.step.split('/'); groups.set(mod, [...(groups.get(mod) ?? []), u.step]); } else pages.push(h('a', { class: 'ext', href: u.url, target: '_blank', rel: 'noopener' }, u.title, icon('link')));
    }
    return h('div', { class: 'kitrow__uses' }, ...[...groups].map(([mod, steps]) => h('span', null,
      `${mod === this.module ? '' : `${MODULE_NAMES[mod] ?? mod}, `}step `.replace(/^s/, 'S'),
      ...steps.flatMap((s, k) => {
        const b = h('button', { type: 'button', class: 'linklike', 'aria-label': `Open ${MODULE_NAMES[mod] ?? mod}, step ${Number(s.split('/')[1])}` }, String(Number(s.split('/')[1])));
        b.addEventListener('click', () => this.host.open('steps', s));
        return [k ? ', ' : '', b];
      }))), ...pages);
  }

  private mark(ids: string[], on: boolean): void {
    this.store.set(ids, on);
    for (const id of ids) {
      const li = this.items.get(id);
      if (!li) continue;
      li.classList.toggle('kitrow--found', on);
      li.querySelector('input')!.checked = on;
    }
    this.view?.paper.mark(this.store.has, this.host.ctx.reducedMotion());
    for (const t of this.tallies) t();
  }
}
