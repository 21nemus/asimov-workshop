// What the owner has found in the boxes.
import { KIT, isRequired, type KitModule } from '../catalog/kit.ts';
import { Ticks } from './ticks.ts';

export class KitStore extends Ticks {
  constructor() {
    super('asimov-workshop.kit.v1', KIT.modules.flatMap((m) => m.rows.map((r) => r.id)));
  }

  /** Items the manual asks you to count: found, and how many there are. */
  tally(modules: KitModule[] = KIT.modules): { found: number; of: number } {
    const rows = modules.flatMap((m) => m.rows.filter(isRequired));
    return { found: this.count(rows.map((r) => r.id)), of: rows.length };
  }
}
