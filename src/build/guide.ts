// A guide is a row of stages an owner works through: what to do, what to watch out for, what it
// looks like on the robot. Data only; guide-section.ts draws it, guide-view.ts poses the robot.
import { KIT } from '../catalog/kit.ts';
import type { PartInfo } from '../robot/robot-model.ts';

/** undo: cannot be reversed. warn: can break something or hurt. side: left and right. tip: helps. */
export type AdviceKind = 'undo' | 'warn' | 'side' | 'tip';
export interface Advice { kind: AdviceKind; text: string }

export interface Task {
  id: string;
  text: string;
  /** Why, or what to look at. */
  detail?: string;
  /** Parts to light up besides the part numbers named in the text. */
  light?: string[];
}

export interface GuideScene {
  /** What is solid; the rest of the robot turns to glass. */
  solid: 'robot' | 'actuators' | 'bolts' | string[];
  /** Fasteners to show as well: assembly step, bolt name in that step, and their way out when apart. */
  bolts?: [step: string, name: string, way?: [number, number, number]][];
  /** Lit up as long as the stage is open. */
  light?: string[];
  /** Shown taken apart, with a button to put it together: part name and way in metres (forward, left, up). */
  apart?: Record<string, [number, number, number]>;
  /** The seven modules pulled apart, with their numbers. */
  modules?: boolean;
  /** Cables to show, by id. */
  cables?: string[];
  /** Name tags on parts, from top to bottom. */
  tags?: [part: string, text: string, sub?: string][];
  /** Direction from the subject to the camera (forward, left, up). */
  from: [number, number, number];
  /** Frame these parts instead of everything that is solid. */
  frame?: string[];
  /** Hung in the gantry: height above the floor, and the way the robot faces (degrees, 0 = down the mat). */
  gantry?: { lift: number; turn: number };
}

export interface Stage {
  id: string;
  /** Short name for the row of buttons. */
  tab: string;
  title: string;
  /** Only where the manual gives one. */
  time?: string;
  pages: { title: string; path: string }[];
  lede: string;
  advice?: Advice[];
  tasksTitle?: string;
  tasks: Task[];
  /** Figures worth having at hand. */
  facts?: [string, string][];
  /** Content of its own: the hex keys, the kit's tally, the 25 actuators. */
  extra?: 'keys' | 'kit' | 'ids' | 'stops';
  scene: GuideScene;
}

export interface Guide { id: 'before' | 'after'; title: string; stages: Stage[] }

/** Part numbers a text names ("the case 100_10C"). */
export const PART_NUMBERS = /\b[1-7]00_\d\d[A-Z]\b/g;

/** The CAD parts a text names. The kit knows them by the manual's numbers, which the CAD does not
 *  always share: the outer thigh cover 600_07C is still 600_14C there. */
export function partsIn(text: string, parts: readonly PartInfo[]): PartInfo[] {
  return (text.match(PART_NUMBERS) ?? []).flatMap((n) => {
    const row = KIT.modules.flatMap((m) => m.rows).find((r) => r.number === n && r.cad.length);
    return row ? row.cad.map((i) => parts[i]) : parts.filter((p) => p.name === `ASV1_${n}`);
  });
}

export const MANUAL = 'https://docs.asimov.inc/asimov';
export const pageUrl = (path: string): string => `${MANUAL}/${path}`;
