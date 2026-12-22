// The parts checklist of every module, as the manual counts them, matched to the CAD parts.
import kitData from '../data/kit.json' with { type: 'json' };

export type KitSection = 'actuators' | 'parts' | 'fasteners' | 'cables';

/** Where an item is used: a BUILD step of this workshop, or a page of the manual. */
export type KitUse = { step: string } | { title: string; url: string };

export interface KitRow {
  id: string;
  section: KitSection;
  /** Part number without the "ASV1_" prefix. */
  number: string | null;
  label: string | null;
  qty: number | null;
  actuators?: { id: number; role: string; part: string }[];
  details?: string;
  usedIn: KitUse[];
  /** CAD parts of this row (empty when the CAD does not contain the item). */
  cad: number[];
}

export interface KitModule {
  id: string;
  title: string;
  /** The hundreds of its part numbers (600 = left leg); null for the cable pack. */
  number: string | null;
  url: string;
  /** Rows the manual asks you to count; bolts and cables are optional. */
  required: number;
  rows: KitRow[];
}

export const KIT = kitData as unknown as {
  source: { url: string; sha256: string; retrievedAt: string };
  modules: KitModule[];
  /** [rider, host]: inserts and pressed bearings that arrive inside another part. */
  riders: [number, number][];
  leftOut: number[];
};

export const isRequired = (r: KitRow): boolean => r.section === 'actuators' || r.section === 'parts';

export function kitModule(id: string): KitModule {
  const m = KIT.modules.find((x) => x.id === id);
  if (!m) throw new Error(`no kit module ${id}`);
  return m;
}

/** What a row is called on the sheet and in the list. */
export const rowName = (r: KitRow): string => r.number ?? r.label ?? r.id;
