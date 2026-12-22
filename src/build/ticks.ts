// A set of ticked ids kept in this browser only: the kit's parts, the tasks before and after the
// build, the actuators that already have their number.
export class Ticks {
  private readonly on = new Set<string>();
  private readonly key: string;

  /** Ids that are not `known` any more (a list that changed) are dropped on load. */
  constructor(key: string, known: Iterable<string>) {
    this.key = key;
    const valid = new Set(known);
    try {
      const list = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
      if (Array.isArray(list)) for (const id of list) if (valid.has(id as string)) this.on.add(id as string);
    } catch { /* storage unavailable or unreadable: start empty */ }
  }

  has = (id: string): boolean => this.on.has(id);

  set(ids: string[], on: boolean): void {
    for (const id of ids) if (on) this.on.add(id); else this.on.delete(id);
    try { localStorage.setItem(this.key, JSON.stringify([...this.on])); } catch { /* ignore */ }
  }

  count(ids: string[]): number {
    return ids.filter(this.has).length;
  }
}
