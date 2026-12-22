// BUILD: everything an owner needs from the boxes to a standing robot, in five sections on the
// same 3D robot (see build/section.ts). BUILD only poses a display copy of the robot; it never
// touches the TEST simulation.
import { h, clear } from '../../ui/dom.ts';
import { LESSONS } from '../../catalog/catalog.ts';
import { SECTIONS, route, type BuildHost, type Section, type SectionId } from '../../build/section.ts';
import { StepsSection } from '../../build/steps-section.ts';
import { KitSection } from '../../build/kit-section.ts';
import { CablesSection } from '../../build/cables-section.ts';
import { GuideSection } from '../../build/guide-section.ts';
import { BEFORE } from '../../build/prep.ts';
import { AFTER } from '../../build/commission.ts';
import type { Raycaster } from 'three';
import type { AppContext, Mode, ModeId, ModeParams } from '../context.ts';
import type { PartHit, PartInfo } from '../../robot/robot-model.ts';

const LAST = 'asimov-workshop.build.section';
const isModule = (id: string) => LESSONS.some((l) => l.id === id);

export class BuildMode implements Mode, BuildHost {
  readonly id = 'build' as const;
  readonly ctx: AppContext;
  private readonly sections: Record<SectionId, Section>;
  private current: SectionId | null = null;
  /** The section shown last time; a first visit starts with the kit. */
  private last: SectionId = 'kit';

  constructor(ctx: AppContext) {
    this.ctx = ctx;
    const { cables } = ctx;
    this.sections = {
      kit: new KitSection(this),
      before: new GuideSection(this, BEFORE, cables, { label: 'Start building', section: 'steps', at: 'left-leg/01', note: 'All set: parts counted, battery charged, numbers assigned. The left leg is a good first module.' }),
      steps: new StepsSection(this, cables),
      cables: new CablesSection(this, cables),
      after: new GuideSection(this, AFTER, cables, { label: 'See it walk in TEST', run: () => void ctx.go('test'), note: 'Curious how it moves? TEST runs Menlo’s walking policy on a simulated Asimov 1. That is a simulation; it says nothing about your robot.' }),
    };
    try {
      const s = localStorage.getItem(LAST);
      if (SECTIONS.some((x) => x.id === s)) this.last = s as SectionId;
    } catch { /* storage unavailable */ }
  }

  // ---------- mode ----------
  enter(from: ModeId | null, params?: ModeParams): void {
    const to = route(params?.step, isModule) ?? { section: this.current ?? this.last };
    if (!this.current) {
      // The trained standing pose, as in the rest of the workshop: parts ride on the joints, so
      // the pose does not change where anything is installed.
      this.ctx.pose.display();
    }
    this.show(to.section, to.at, from ? 1.3 : 0);
  }

  exit(): void {
    this.leave();
    this.current = null;
  }

  update(dt: number): void {
    if (this.current) this.sections[this.current].update?.(dt);
  }

  key(e: KeyboardEvent): boolean {
    return (this.current && this.sections[this.current].key?.(e)) || false;
  }

  pick(hit: PartHit | null, ray?: Raycaster): void {
    if (this.current) this.sections[this.current].pick?.(hit, ray);
  }

  hoverable(p: PartInfo): boolean {
    const s = this.current && this.sections[this.current];
    return s && s.hoverable ? s.hoverable(p) : this.ctx.robot.state.isVisible(p.i);
  }

  // ---------- host ----------
  open(section: SectionId, at?: string): void {
    this.show(section, at, 1.3);
  }

  page(title: string): HTMLElement {
    const { panel } = this.ctx.ui;
    // A rebuilt panel gives the focus back to the control that was used.
    const focused = panel.body.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : undefined;
    panel.show(title, 'Build');
    clear(panel.body);
    panel.body.append(h('div', { class: 'seg seg--tabs', role: 'group', 'aria-label': 'Build sections' }, ...SECTIONS.map((s) => {
      const b = h('button', { type: 'button', class: 'seg__btn', 'aria-pressed': String(s.id === this.current), 'aria-label': s.label, title: s.label, dataset: { k: `tab-${s.id}` } }, s.tab);
      b.addEventListener('click', () => { if (s.id !== this.current) this.open(s.id); });
      return b;
    })));
    if (focused) queueMicrotask(() => panel.body.querySelector<HTMLElement>(`[data-k="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true }));
    return panel.body;
  }

  at(place: string | null): void {
    const hash = `#build${place ? `/${place.split('/').map(encodeURIComponent).join('/')}` : ''}`;
    if (location.hash !== hash) history.replaceState(null, '', hash);
  }

  private show(section: SectionId, at: string | undefined, camera: number): void {
    const again = section === this.current;
    if (!again) {
      this.leave();
      this.current = section;
      this.last = section;
      try { localStorage.setItem(LAST, section); } catch { /* storage unavailable */ }
      this.ctx.ui.panel.body.scrollTop = 0;
    }
    this.sections[section].enter(at, { again, camera });
  }

  /** Every section leaves the robot whole, solid and where it stands. */
  private leave(): void {
    if (!this.current) return;
    this.sections[this.current].exit();
    this.ctx.robot.state.resetPlacement();
    this.ctx.robot.setGhostPass(false);
  }
}
