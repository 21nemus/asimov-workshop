// BUILD, the cables: a wiring map. The structure turns to glass, the actuators and boards stay,
// and every cable shows in the colour of its bus. The panel lists each bus as a chain, from the
// power board outwards, with lengths, joints and the step that fits every cable.
import { Raycaster, Vector3 } from 'three';
import { h } from '../ui/dom.ts';
import { button, icon, sectionTitle, stamp } from '../ui/components.ts';
import { LabelLayer } from '../ui/labels.ts';
import { partCard } from '../ui/part-card.ts';
import { fitShot } from '../scene/fit.ts';
import { BUSES, WIRING, actuatorById, bus, cableById, chains, endName, isMotorBus, leadName, portLabel, stageText, type BusId, type Cable, type CableEnd } from '../catalog/wiring.ts';
import { KIT } from '../catalog/kit.ts';
import type { PartHit, PartInfo } from '../robot/robot-model.ts';
import { MODULE_NAMES, applyGlass, isSmall } from './build-plan.ts';
import type { CableSet } from './cables.ts';
import type { BuildHost, Section } from './section.ts';

/** From where each bus is seen best (world, towards the camera). */
const VIEWS: Record<BusId, [number, number, number]> = {
  'left-leg': [0.35, 0.14, -0.9], 'right-leg': [0.35, 0.14, 0.9], 'left-arm': [0.6, 0.18, -0.75], 'right-arm': [0.6, 0.18, 0.75],
  'waist-neck': [-0.8, 0.22, -0.6], power: [-0.8, 0.25, -0.6], data: [-0.8, 0.25, -0.6], sound: [-0.75, 0.2, 0.65],
};
const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
const stepName = (id: string) => (/^[a-z-]+\/\d+$/.test(id) ? `${MODULE_NAMES[id.split('/')[0]]}, step ${Number(id.split('/')[1])}` : id);
/** Preparation pages, by the title the kit lists them under. */
const PAGES = new Map(KIT.modules.flatMap((m) => m.rows).flatMap((r) => r.usedIn).flatMap((u) => ('url' in u ? [[u.title, u.url] as [string, string]] : [])));

export class CablesSection implements Section {
  private readonly host: BuildHost;
  private readonly cables: () => CableSet;
  private labels: LabelLayer | null = null;
  private bus: BusId | null = null;
  private cable: Cable | null = null;

  constructor(host: BuildHost, cables: () => CableSet) {
    this.host = host;
    this.cables = cables;
  }

  enter(at: string | undefined, { again, camera }: { again: boolean; camera: number }): void {
    const { ctx } = this.host;
    if (!again) {
      applyGlass(ctx.robot);
      ctx.robot.rig.root.updateWorldMatrix(true, true);
      this.labels ??= new LabelLayer(ctx.ui.root);
      ctx.ui.hint('← → cables · Click a cable to see where it goes');
    }
    this.cable = (at && cableById(at)) || null;
    this.bus = this.cable?.bus ?? BUSES.find((b) => b.id === at)?.id ?? null;
    this.look(camera);
  }

  exit(): void {
    this.cables().hide();
    this.labels?.clear();
  }

  update(dt: number): void {
    this.cables().update(dt);
    this.labels?.update(this.host.ctx.stage.camera, window.innerWidth, window.innerHeight);
  }

  key(e: KeyboardEvent): boolean {
    if (e.key === 'Escape' && (this.cable || this.bus)) { this.go(this.cable ? this.bus : null, null); return true; }
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return false;
    const list = (this.bus ? [this.bus] : BUSES.map((b) => b.id)).flatMap((b) => chains(b).flat().map((l) => l.cable));
    const k = this.cable ? list.indexOf(this.cable) + (e.key === 'ArrowRight' ? 1 : -1) : e.key === 'ArrowRight' ? 0 : list.length - 1;
    const next = list[(k + list.length) % list.length];
    this.go(next.bus, next);
    return true;
  }

  pick(hit: PartHit | null, ray?: Raycaster): void {
    const found = ray && this.cables().pick(ray);
    if (found && (!hit || found.distance < hit.distance)) { this.go(found.cable.bus, found.cable); return; }
    if (!hit) return;
    // An actuator opens the first cable that ends on it.
    const id = WIRING.actuators.find((a) => a.part === hit.part.i)?.id;
    const c = id && WIRING.cables.find((x) => x.ends.some((e) => e.actuator === id));
    if (c) this.go(c.bus, c); else this.host.ctx.ui.drawer.openWith('Part tag', partCard(hit.part));
  }

  hoverable(p: PartInfo): boolean {
    return this.host.ctx.robot.state.isVisible(p.i);
  }

  // ---------- what is on show ----------
  private go(b: BusId | null, c: Cable | null): void {
    this.bus = b;
    this.cable = c;
    this.look(0.9);
  }

  private look(duration: number): void {
    const { ctx } = this.host;
    const set = this.cables();
    this.host.at(`cables${this.cable ? `/${this.cable.id}` : this.bus ? `/${this.bus}` : ''}`);
    set.show((c) => ({ from: 0, to: 1, look: this.cable ? (c === this.cable ? 'focus' : c.bus === this.bus ? 'bus' : 'faint') : !this.bus || c.bus === this.bus ? 'bus' : 'faint' }), true);
    set.update(0);
    const list = this.cable ? [this.cable] : WIRING.cables.filter((c) => !this.bus || c.bus === this.bus);
    const points = list.flatMap((c) => set.points(c));
    let from = new Vector3(...(this.bus ? VIEWS[this.bus] : [0.86, 0.12, -0.42] as const));
    if (this.cable) {
      // Room around a short cable, so it is clear where on the robot it is.
      const middle = points.reduce((s, p) => s.add(p), new Vector3()).divideScalar(points.length), r = 0.16;
      for (const d of [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]]) points.push(middle.clone().add(new Vector3(...(d as [number, number, number]))));
    } else if (!this.bus) {
      // The whole robot, head to toe.
      for (const p of ctx.robot.parts) if (!isSmall(p)) points.push(ctx.robot.partWorldCenter(p));
      for (const side of ['left', 'right']) for (const x of [-0.07, 0.17]) points.push(new Vector3(x, 0, -0.035).applyMatrix4(ctx.robot.rig.body(`${side}_ankle_roll_link`).content.matrixWorld));
    }
    void ctx.camera.goTo(fitShot(points, from, ctx.stage.freeArea, { fov: ctx.camera.lens }), duration);
    this.tag();
    this.render();
  }

  /** Numbers on the actuators and names on the ports that matter now. */
  private tag(): void {
    const labels = this.labels!, set = this.cables(), { robot } = this.host.ctx;
    labels.clear();
    const seen = new Set<string>();
    const shown = this.cable ? [this.cable] : WIRING.cables.filter((c) => !this.bus || c.bus === this.bus);
    for (const c of shown) c.ends.forEach((e, k) => {
      const key = e.actuator !== undefined ? `a${e.actuator}` : `${e.board}:${portLabel(e) ?? ''}`;
      if (seen.has(key)) return;
      seen.add(key);
      if (e.actuator !== undefined) {
        const a = actuatorById(e.actuator), at = robot.partWorldCenter(robot.parts[a.part]);
        const l = labels.add(this.cable ? `ID ${a.id}` : String(a.id), () => at, this.cable ? 34 : 0, this.cable ? -26 : 0, this.cable ? a.name : undefined);
        if (!this.cable) l.el.classList.add('label3d--id');
        l.el.style.setProperty('--bus', css(bus(c.bus).color));
      } else if (this.bus) {
        const at = set.socket(c, k as 0 | 1), port = portLabel(e);
        labels.add(port ?? e.board!, () => at, k ? 30 : -30, port ? -24 : -34);
      }
    });
  }

  // ---------- panel ----------
  private render(): void {
    const { host } = this;
    const body = host.page('Cables');
    const chip = (id: BusId | null, label: string) => {
      const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(id === this.bus), dataset: { k: `bus-${id ?? 'all'}` } }, id ? h('i', { class: 'dot', style: `background:${css(bus(id).color)}` }) : null, label);
      b.addEventListener('click', () => this.go(id, null));
      return b;
    };
    body.append(h('div', { class: 'chips', role: 'group', 'aria-label': 'Cable group' }, chip(null, 'All'), ...BUSES.map((b) => chip(b.id, b.label))));
    if (!this.bus) body.append(...this.overview());
    else {
      const b = bus(this.bus);
      body.append(h('p', { class: 'lede' }, b.note), ...chains(b.id).map((links) => this.chain(links, b.color)));
    }
    const { source } = WIRING, url = `${source.repository}/tree/${source.commit}/electrical/wiring`;
    body.append(
      sectionTitle('Where this comes from'),
      h('ul', { class: 'legend' },
        h('li', null, stamp('SOURCE SPEC'), ' Ends, lengths and connectors: ', h('a', { class: 'ext', href: url, target: '_blank', rel: 'noopener' }, 'Asimov’s open wiring lists', icon('link')), ' and the ', h('a', { class: 'ext', href: source.guide, target: '_blank', rel: 'noopener' }, 'cables page', icon('link')), ' of the manual.'),
        h('li', null, stamp('CAD DERIVED'), ' The sockets, measured on the CAD.'),
        h('li', null, stamp('APPROXIMATION'), ' The way between them. No open drawing shows it, so these paths are ours: through the hollow shafts and openings the manual names, inside the robot, and never longer than the real cable.'),
      ),
    );
  }

  private overview(): HTMLElement[] {
    const motor = WIRING.cables.filter((c) => isMotorBus(c.bus)).reduce((n, c) => n + c.leads.length, 0);
    return [
      h('p', { class: 'lede' }, `${motor} cables link the 25 actuators to the power board. Each one carries power and data, so a limb is one chain: board to first joint, first joint to the next.`),
      h('ul', { class: 'buslist' }, ...BUSES.map((b) => {
        const el = h('button', { type: 'button', class: 'busrow', style: `--bus:${css(b.color)}`, dataset: { k: `row-${b.id}` } },
          h('b', null, b.label),
          ...chains(b.id).map((links) => h('span', { class: 'mono' }, [links[0].from, ...links.map((l) => l.to)].map((e) => (e.actuator !== undefined ? String(e.actuator) : portLabel(e) ?? e.board!)).join(' → '))),
        );
        el.addEventListener('click', () => this.go(b.id, null));
        return h('li', null, el);
      })),
      h('p', { class: 'note' }, 'Every actuator has two equal ports, one for the cable coming in and one for the cable going on. Never plug or unplug one while the robot has power.'),
    ];
  }

  private chain(links: ReturnType<typeof chains>[number], color: number): HTMLElement {
    const node = (e: CableEnd) => {
      const port = portLabel(e), [name, sub] = e.actuator !== undefined ? [`ID ${e.actuator}`, actuatorById(e.actuator).name] : port ? [`Port ${port}`, 'Power board'] : [e.board!, e.port!];
      return h('li', { class: 'chain__node' }, h('b', null, name), h('small', null, sub));
    };
    return h('ol', { class: 'chain', style: `--bus:${css(color)}` }, node(links[0].from), ...links.flatMap((l) => [this.link(l.cable), node(l.to)]));
  }

  private link(c: Cable): HTMLElement {
    const on = c === this.cable;
    const name = isMotorBus(c.bus) ? c.leads.map((l) => `${l.mm} mm`).join(' + ') : c.name!;
    const how = c.joins === 'solder' ? 'two leads, soldered' : c.joins === 'WAGO' ? 'two leads, WAGO connectors' : isMotorBus(c.bus) ? 'one cable, a plug at each end' : c.leads[0].mm ? `${c.leads[0].mm} mm` : 'length not listed';
    const b = h('button', { type: 'button', class: 'chain__cable', 'aria-expanded': String(on), dataset: { k: `cable-${c.id}` } }, h('span', { class: 'mono' }, name), h('small', null, how));
    b.addEventListener('click', () => this.go(c.bus, on ? null : c));
    return h('li', { class: `chain__link${on ? ' chain__link--on' : ''}` }, b, on ? this.details(c) : null);
  }

  private details(c: Cable): HTMLElement {
    const listed = c.leads.every((l) => l.mm) ? c.leads.reduce((s, l) => s + l.mm!, 0) : null;
    return h('div', { class: 'chain__details' },
      ...c.leads.flatMap((l) => [
        c.leads.length > 1 || isMotorBus(c.bus) ? h('p', { class: 'chain__lead' }, leadName(c, l)) : null,
        h('ul', { class: 'uses' }, ...l.stages.filter((s) => s.do !== 'with').map((s) => h('li', null, this.stepLink(s.step), ' ', stageText(c, l, s)))),
      ]),
      h('p', { class: 'fine' }, listed ? `Drawn about ${Math.round(c.drawn / 10) * 10} mm long, of ${listed} mm listed. The rest is slack to tuck away.` : `From ${endName(c.ends[0])} to ${endName(c.ends[1])}. The lists give no length.`),
      button('Close', { kind: 'quiet', onClick: () => this.go(c.bus, null) }),
    );
  }

  private stepLink(step: string): HTMLElement {
    const page = PAGES.get(step);
    if (page) return h('a', { class: 'ext', href: page, target: '_blank', rel: 'noopener' }, step, icon('link'));
    const b = h('button', { type: 'button', class: 'linklike' }, stepName(step));
    b.addEventListener('click', () => this.host.open('steps', step));
    return b;
  }
}
