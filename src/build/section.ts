// BUILD is a set of sections on one robot, in the order an owner needs them: the kit, what to do
// before assembly, the steps, the cables, and what comes after. Each owns the 3D view while it is
// open; the host draws the tabs and the address.
import type { Raycaster } from 'three';
import type { AppContext } from '../app/context.ts';
import type { PartHit, PartInfo } from '../robot/robot-model.ts';

export type SectionId = 'kit' | 'before' | 'steps' | 'cables' | 'after';

export const SECTIONS: { id: SectionId; tab: string; label: string }[] = [
  { id: 'kit', tab: 'Kit', label: 'Your kit' },
  { id: 'before', tab: 'Before', label: 'Before you build' },
  { id: 'steps', tab: 'Steps', label: 'Assembly steps' },
  { id: 'cables', tab: 'Cables', label: 'Cables' },
  { id: 'after', tab: 'After', label: 'After you build' },
];

export interface BuildHost {
  readonly ctx: AppContext;
  /** Empties the panel, titles it, puts the section tabs on top and returns where content goes. */
  page(title: string): HTMLElement;
  /** Opens a section, optionally at a place inside it (a module, a step, a cable). */
  open(section: SectionId, at?: string): void;
  /** Notes in the address bar where the section is now. */
  at(place: string | null): void;
}

export interface Section {
  /** Called when the section opens, and again when it is sent to another place while open. */
  enter(at: string | undefined, opts: { again: boolean; camera: number }): void;
  exit(): void;
  update?(dt: number): void;
  key?(e: KeyboardEvent): boolean;
  pick?(hit: PartHit | null, ray?: Raycaster): void;
  hoverable?(p: PartInfo): boolean;
}

/** What an address such as #build/kit/left-leg or #build/left-leg/03 opens. */
export function route(at: string | undefined, isModule: (id: string) => boolean): { section: SectionId; at?: string } | null {
  if (!at) return null;
  const [head, ...rest] = at.split('/');
  const place = rest.join('/') || undefined;
  if (SECTIONS.some((s) => s.id === head)) return { section: head as SectionId, at: place };
  return isModule(head) ? { section: 'steps', at } : null;
}
