// The printed sheets the kit lies on: paper, a 50 mm grid, one field per item with its label, and
// a green tick for everything already found. Drawn on canvases; nothing here is a downloaded image.
import { CanvasTexture, CircleGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, type Texture } from 'three';
import { HEAD, PAD, type KitCell, type KitSheet } from './kit-layout.ts';

const PAPER = '#efeadd', FIELD = '#d9d0ba', RULE = '#ddd5c2', INK = '#101114', INK_3 = '#4c4e54', ORANGE = '#b9480f';
/** Free border of a field around its parts. */
const RIM = 0.008;

/** The sheets use the interface's own typefaces, so those have to be there before printing. */
export function printFonts(): Promise<unknown> {
  return Promise.all(['700 40px "Barlow Condensed"', '600 20px "IBM Plex Mono"', '500 16px "Barlow"'].map((f) => document.fonts.load(f)));
}

function print(sheet: KitSheet, density: number): Texture {
  const c = document.createElement('canvas');
  c.width = Math.round(sheet.w * density);
  c.height = Math.round(sheet.d * density);
  const ctx = c.getContext('2d')!;
  const px = (m: number) => m * density;
  const X = (x: number) => px(x + sheet.w / 2), Z = (z: number) => px(z + sheet.d / 2);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, c.width, c.height);
  // 50 mm grid, counted from the lower left corner.
  ctx.strokeStyle = RULE;
  ctx.lineWidth = Math.max(1, px(0.0007));
  ctx.beginPath();
  for (let x = PAD; x < sheet.w - PAD / 2; x += 0.05) { ctx.moveTo(px(x), px(HEAD)); ctx.lineTo(px(x), c.height - px(PAD / 2)); }
  for (let z = sheet.d - PAD / 2; z > HEAD; z -= 0.05) { ctx.moveTo(px(PAD), px(z)); ctx.lineTo(c.width - px(PAD), px(z)); }
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = px(0.0016);
  ctx.strokeRect(px(0.012), px(0.012), c.width - px(0.024), c.height - px(0.024));

  // Title band: number, name, and a rule to judge sizes by.
  ctx.textBaseline = 'alphabetic';
  const base = px(0.064);
  ctx.fillStyle = ORANGE;
  ctx.font = `700 ${px(0.046)}px "Barlow Condensed"`;
  let x = px(PAD);
  if (sheet.module.number) { ctx.fillText(sheet.module.number, x, base); x += ctx.measureText(sheet.module.number).width + px(0.016); }
  ctx.fillStyle = INK;
  ctx.fillText(sheet.module.title.toUpperCase(), x, base);
  const right = c.width - px(PAD), left = right - px(0.1);
  ctx.lineWidth = px(0.0012);
  ctx.beginPath();
  ctx.moveTo(left, base);
  ctx.lineTo(right, base);
  for (let k = 0; k <= 10; k++) { const t = left + px(0.01) * k; ctx.moveTo(t, base); ctx.lineTo(t, base - px(k % 5 ? 0.005 : 0.01)); }
  ctx.stroke();
  ctx.font = `600 ${px(0.011)}px "IBM Plex Mono"`;
  ctx.textAlign = 'right';
  ctx.fillText('100 mm', right, base - px(0.014));

  ctx.textAlign = 'center';
  for (const cell of sheet.cells) field(ctx, cell, X, Z, px);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function field(ctx: CanvasRenderingContext2D, cell: KitCell, X: (x: number) => number, Z: (z: number) => number, px: (m: number) => number): void {
  const x = X(cell.x - cell.w / 2 - RIM), z = Z(cell.z - cell.d / 2 - RIM), w = px(cell.w + 2 * RIM), d = px(cell.d + 2 * RIM);
  ctx.beginPath();
  ctx.roundRect(x, z, w, d, px(0.006));
  if (cell.places.length || cell.cables) {
    ctx.fillStyle = FIELD;
    ctx.fill();
  } else {
    // In the box, but not in the CAD: a free field to put it on.
    ctx.strokeStyle = INK_3;
    ctx.lineWidth = px(0.001);
    ctx.setLineDash([px(0.005), px(0.004)]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const mid = X(cell.x), base = z + d + px(0.0135);
  const many = (cell.row.qty ?? 1) > 1 && !cell.row.actuators ? ` ×${cell.row.qty}` : '';
  ctx.font = `600 ${px(0.0128)}px "IBM Plex Mono"`;
  const a = ctx.measureText(cell.title).width, b = many ? ctx.measureText(many).width : 0;
  ctx.fillStyle = INK;
  ctx.fillText(cell.title, mid - b / 2, base);
  if (many) { ctx.fillStyle = ORANGE; ctx.fillText(many, mid + a / 2, base); }
  if (cell.sub) {
    ctx.fillStyle = INK_3;
    ctx.font = `500 ${px(0.0102)}px "Barlow"`;
    ctx.fillText(cell.sub, mid, base + px(0.0115));
  }
}

function tickTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2f7d4f';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(18, 33); ctx.lineTo(28, 43); ctx.lineTo(47, 22);
  ctx.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** The sheets as they lie on the floor, in the sheet frame (see kit-layout.ts). */
export class KitSheets {
  readonly group = new Group();
  private readonly ticks: { cells: KitCell[]; mesh: InstancedMesh; size: Float32Array; to: Float32Array }[] = [];
  private readonly m = new Matrix4();
  private moving = false;

  constructor(sheets: KitSheet[], density: number) {
    this.group.name = 'kit-sheets';
    const tick = new MeshBasicMaterial({ map: tickTexture(), toneMapped: false });
    const disc = new CircleGeometry(0.0095, 28).rotateX(-Math.PI / 2);
    for (const s of sheets) {
      const paper = new Mesh(new PlaneGeometry(s.w, s.d).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: print(s, density), roughness: 0.86, metalness: 0 }));
      paper.position.set(s.x, 0.002, s.z);
      paper.receiveShadow = true;
      paper.name = `sheet:${s.module.id}`;
      const mesh = new InstancedMesh(disc, tick, s.cells.length);
      mesh.position.set(s.x, 0.0035, s.z);
      mesh.frustumCulled = false;
      this.ticks.push({ cells: s.cells, mesh, size: new Float32Array(s.cells.length), to: new Float32Array(s.cells.length) });
      this.group.add(paper, mesh);
    }
    this.write();
  }

  /** Ticks every field whose row `found` accepts. */
  mark(found: (rowId: string) => boolean, still = false): void {
    for (const t of this.ticks) t.cells.forEach((c, k) => { t.to[k] = found(c.row.id) ? 1 : 0; if (still) t.size[k] = t.to[k]; });
    this.moving = !still;
    if (still) this.write();
  }

  update(dt: number): void {
    if (!this.moving) return;
    this.moving = false;
    const k = 1 - Math.exp(-dt * 14);
    for (const t of this.ticks) t.to.forEach((to, i) => {
      if (t.size[i] === to) return;
      t.size[i] = Math.abs(to - t.size[i]) < 0.01 ? to : t.size[i] + (to - t.size[i]) * k;
      this.moving = true;
    });
    this.write();
  }

  private write(): void {
    for (const t of this.ticks) {
      t.cells.forEach((c, k) => {
        const s = Math.max(1e-4, t.size[k]);
        t.mesh.setMatrixAt(k, this.m.makeScale(s, 1, s).setPosition(c.x + c.w / 2 + RIM - 0.002, 0, c.z - c.d / 2 - RIM + 0.002));
      });
      t.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
