// The wardrobe's contents. Skins are costumes drawn for this project: display only, never part
// of the physics, and hidden wherever the parts underneath are the subject.
export type SkinId = 'santa' | 'tree';

export interface SkinInfo {
  id: SkinId;
  label: string;
  /** One line under the picker while the skin is on. */
  text: string;
  /** Whether the workshop lights go down when it is put on. */
  dim: boolean;
}

export const SKINS: SkinInfo[] = [
  { id: 'santa', label: 'Santa', text: 'Red velvet, a proper beard and a sack on the back. The beard stays clear of the camera.', dim: false },
  { id: 'tree', label: 'Christmas tree', text: 'Fir branches, baubles and lights, on a trunk that can walk. The gift boxes are the shoes.', dim: true },
];

export function skinFrom(value: string | null | undefined): SkinId | null {
  return SKINS.find((s) => s.id === value)?.id ?? null;
}

/** The areas where a skin is worn. BUILD, UNDERSTAND and WATCH are about the parts under it. */
export function wornIn(mode: string): boolean {
  return mode === 'explore' || mode === 'test';
}

/** Address of a view, including the skin where it is worn (the same form deep links use). */
export function viewHash(mode: string, step: string | undefined, skin: SkinId | null): string {
  const arg = wornIn(mode) ? skin ?? undefined : step;
  if (mode === 'explore' && !arg) return '';
  return `#${mode}${arg ? `/${encodeURIComponent(arg)}` : ''}`;
}
