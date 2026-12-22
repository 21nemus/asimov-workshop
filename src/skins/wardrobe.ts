// The wardrobe: which skin the robot wears, building it on first use, and keeping it on only
// where it belongs. Skins hang on the display rig's bodies, so they follow any pose, including
// the live simulation; the simulation itself never hears about them.
import { Color, MeshBasicMaterial, type Group, type Mesh, type Raycaster } from 'three';
import type { RobotModel } from '../robot/robot-model.ts';
import type { Shot } from '../scene/camera-director.ts';
import type { Lighting } from '../scene/lighting.ts';
import { Signal } from '../ui/dom.ts';
import { SKINS, wornIn, type SkinId } from './catalog.ts';
import type { Costume } from './costume.ts';

/** Each costume is its own download. It is sewn garment by garment: the function pauses after each one. */
const TAILOR: Record<SkinId, () => Promise<(c: Costume) => Generator<void>>> = {
  santa: async () => (await import('./santa.ts')).dressSanta,
  tree: async () => (await import('./tree.ts')).dressTree,
  snowman: async () => (await import('./snowman.ts')).dressSnowman,
  dinosaur: async () => (await import('./dinosaur.ts')).dressDinosaur,
  mechanic: async () => (await import('./mechanic.ts')).dressMechanic,
};

export interface WardrobeState { skin: SkinId | null; dim: boolean; busy: boolean }

export class Wardrobe {
  readonly state = new Signal<WardrobeState>({ skin: null, dim: false, busy: false });
  private readonly built = new Map<SkinId, Costume>();
  private readonly orders = new Map<SkinId, Promise<void>>();
  private readonly clock = { time: { value: 0 }, twinkle: { value: 1 } };
  private readonly robot: RobotModel;
  private readonly lighting: Lighting;
  private readonly glow: { material: MeshBasicMaterial; color: Color }[] = [];
  private readonly reducedMotion: () => boolean;
  private mode = 'explore';
  private level = 1;
  private request = 0;

  constructor(robot: RobotModel, lighting: Lighting, workshop: Group, reducedMotion: () => boolean) {
    this.robot = robot;
    this.lighting = lighting;
    this.reducedMotion = reducedMotion;
    // Unlit surfaces (ceiling panels, the bright space beyond the glass) dim with the lights.
    for (const root of [workshop, lighting.group]) root.traverse((o) => {
      const material = (o as Mesh).material;
      if (material instanceof MeshBasicMaterial && !this.glow.some((g) => g.material === material)) this.glow.push({ material, color: material.color.clone() });
    });
  }

  get skin(): SkinId | null { return this.state.value.skin; }

  /** An area's shot with room for a hat or a star, when a skin is on (or on its way). */
  shot(s: Shot): Shot {
    if (!this.skin && !this.state.value.busy) return s;
    const [x, y, z] = s.target, k = 1.1;
    return { ...s, target: [x, y + 0.13, z], position: [x + (s.position[0] - x) * k, y + 0.13 + (s.position[1] - y) * k, z + (s.position[2] - z) * k] };
  }

  /** Makes a costume without putting it on. It is made once, however often it is asked for. */
  prepare(skin: SkinId): Promise<void> {
    let order = this.orders.get(skin);
    if (!order) {
      this.orders.set(skin, (order = this.sew(skin)));
      order.catch(() => this.orders.delete(skin)); // a failed download can be tried again
    }
    return order;
  }

  private async sew(skin: SkinId): Promise<void> {
    const [{ Costume }, dress] = await Promise.all([import('./costume.ts'), TAILOR[skin]()]);
    const costume = new Costume(this.robot, this.clock);
    // One garment at a time, with a frame in between: the picture keeps moving.
    for (const _ of dress(costume)) {
      costume.setVisible(false);
      await new Promise((next) => setTimeout(next));
    }
    costume.finish();
    costume.setVisible(false);
    this.built.set(skin, costume);
  }

  /** Puts a skin on (or takes it off with null). The skin's own code loads on first use. */
  async wear(skin: SkinId | null): Promise<void> {
    if (skin === this.skin && !this.state.value.busy) return;
    const ticket = ++this.request;
    if (skin && !this.built.has(skin)) {
      this.state.set({ ...this.state.value, busy: true });
      try {
        await this.prepare(skin);
      } catch (e) {
        if (ticket === this.request) this.state.set({ ...this.state.value, busy: false });
        throw e;
      }
    }
    if (ticket !== this.request) return; // another choice was made while this one loaded
    this.state.set({ skin, dim: skin ? SKINS.find((s) => s.id === skin)!.dim : false, busy: false });
    this.apply();
  }

  setDim(dim: boolean): void {
    this.state.set({ ...this.state.value, dim });
  }

  setMode(mode: string): void {
    this.mode = mode;
    this.apply();
  }

  private get worn(): Costume | null {
    return this.skin && wornIn(this.mode) ? this.built.get(this.skin) ?? null : null;
  }

  private apply(): void {
    const on = this.worn;
    for (const c of this.built.values()) c.setVisible(c === on);
  }

  /** True when the costume is what the pointer meets first, before a part at `distance`. */
  covers(raycaster: Raycaster, distance: number): boolean {
    const on = this.worn;
    if (!on) return false;
    return raycaster.intersectObjects(on.covers, false).some((h) => h.distance < distance);
  }

  update(dt: number): void {
    const on = this.worn;
    const still = this.reducedMotion();
    if (on) {
      this.clock.twinkle.value = still ? 0 : 1;
      this.clock.time.value += dt;
      if (!still) for (const l of on.loose) l.update(dt);
      for (const f of on.onUpdate) f(still ? 0 : dt);
    }
    const target = on && this.state.value.dim ? 0.26 : 1;
    if (this.level !== target) {
      const k = still ? 1 : 1 - Math.exp(-dt * 4);
      this.level = Math.abs(target - this.level) < 0.004 ? target : this.level + (target - this.level) * k;
      this.lighting.setLevel(this.level);
      for (const g of this.glow) g.material.color.copy(g.color).multiplyScalar(this.level);
    }
  }
}
