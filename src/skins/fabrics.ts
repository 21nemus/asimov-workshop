// Fabrics and trimmings, all drawn here (no downloaded textures).
import { AdditiveBlending, CanvasTexture, Color, CustomBlending, DoubleSide, MeshBasicMaterial, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, OneFactor, PointsMaterial, RGBADepthPacking, RepeatWrapping, SRGBColorSpace, Vector3, ZeroFactor, type Material } from 'three';
import { seeded } from './sewing.ts';

/** Uniforms the wardrobe advances every frame. */
export interface SkinClock { time: { value: number }; twinkle: { value: number } }

function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  draw(el.getContext('2d')!);
  return el;
}

/** Soft cloth relief: broad creases with a fine weave on top. */
export function clothBump(): CanvasTexture {
  const S = 256, rand = seeded(11);
  const t = new CanvasTexture(canvas(S, S, (c) => {
    c.fillStyle = '#808080';
    c.fillRect(0, 0, S, S);
    for (let i = 0; i < 220; i++) {
      const x = rand() * S, y = rand() * S, r = 10 + rand() * 34, light = rand() > 0.5;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, light ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)');
        g.addColorStop(1, 'rgba(128,128,128,0)');
        c.fillStyle = g;
        c.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r);
      }
    }
    for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) {
      const v = Math.floor(rand() * 60);
      c.fillStyle = `rgba(${v + 98},${v + 98},${v + 98},0.35)`;
      c.fillRect(x, y, 2, 2);
    }
  }));
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** Lets a mesh's `sway` attribute follow a body-frame offset (the hat's tail). */
export function swaying<T extends Material>(m: T, offset: { value: Vector3 }): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.swayOffset = offset;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway;\nuniform vec3 swayOffset;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += swayOffset * sway * sway;');
  };
  m.customProgramCacheKey = () => 'skin-sway';
  return m;
}

/**
 * Swings a tail from side to side: `sway` runs from 0 at the root to 1 at the tip. x is how far the
 * near half goes, y the tip (it follows later), z the lift; all in the body's frame, metres.
 */
export function wagging<T extends Material>(m: T, wag: { value: Vector3 }): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.wag = wag;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway;\nuniform vec3 wag;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat bend = sway * sway;\nfloat aside = mix(wag.x, wag.y, sway) * bend;\ntransformed += vec3(1.4 * aside * aside, aside, wag.z * bend);');
  };
  m.customProgramCacheKey = () => 'skin-wag';
  return m;
}

/** The same swing for the tail's shadow. */
export const waggingShadow = (wag: { value: Vector3 }) => wagging(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), wag);

/** A repeating colour texture, `size` pixels for 10 cm of cloth. */
function weave(size: number, draw: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const t = new CanvasTexture(canvas(size, size, draw));
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Blue denim: a diagonal twill with pale threads showing through. */
export function denim(bump: CanvasTexture, base = '#2b4a78', pale = 'rgba(176,196,224,'): MeshPhysicalMaterial {
  const S = 256, rand = seeded(77);
  const map = weave(S, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) {
      const twill = (x + y) % 8 < 3 ? 0.2 : 0.05;
      c.fillStyle = `${pale}${(twill * (0.5 + rand())).toFixed(3)})`;
      c.fillRect(x, y, 2, 2);
    }
    for (let i = 0; i < 90; i++) { // slubs: single threads that dyed lighter or darker
      const v = rand();
      c.fillStyle = v > 0.5 ? `${pale}0.07)` : 'rgba(8,16,34,0.12)';
      if (rand() > 0.4) c.fillRect(rand() * S, 0, 1 + rand() * 1.5, S); else c.fillRect(0, rand() * S, S, 1 + rand());
    }
  });
  return new MeshPhysicalMaterial({ map, roughness: 0.88, metalness: 0, bumpMap: bump, bumpScale: 2, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new Color('#8fb0dc') });
}

/** Woven check, for a flannel shirt. */
export function plaid(bump: CanvasTexture, ground: string, dark: string, line: string): MeshPhysicalMaterial {
  const S = 256;
  const map = weave(S, (c) => {
    c.fillStyle = ground;
    c.fillRect(0, 0, S, S);
    for (const turn of [false, true]) {
      const bar = (at: number, w: number, colour: string, alpha: number) => { c.globalAlpha = alpha; c.fillStyle = colour; for (const o of [0, S / 2]) if (turn) c.fillRect(0, at + o, S, w); else c.fillRect(at + o, 0, w, S); };
      bar(0, 46, dark, 0.52);
      bar(20, 5, line, 0.55);
      bar(84, 4, line, 0.4);
    }
    c.globalAlpha = 0.1;
    c.fillStyle = '#000000';
    for (let i = 0; i < S; i += 4) { c.fillRect(i, 0, 1.4, S); c.fillRect(0, i, S, 1.4); }
    c.globalAlpha = 1;
  });
  return new MeshPhysicalMaterial({ map, roughness: 0.95, metalness: 0, bumpMap: bump, bumpScale: 2, sheen: 0.45, sheenRoughness: 0.6, sheenColor: new Color('#d8cfb8') });
}

/** Chunky knitting: rows of V-shaped stitches in bands of colour along the cloth's length. */
export function knit(bands: string[]): MeshPhysicalMaterial {
  const S = 256, stitches = 16, w = S / stitches;
  const draw = (c: CanvasRenderingContext2D, colour: (row: number) => string, shade: string) => {
    for (let row = 0; row < stitches; row++) {
      c.fillStyle = colour(row);
      c.fillRect(0, row * w, S, w + 1);
    }
    c.strokeStyle = shade;
    c.lineWidth = 2.6;
    for (let row = 0; row < stitches; row++) for (let k = 0; k < stitches; k++) {
      c.beginPath();
      c.moveTo(k * w, row * w); c.lineTo((k + 0.5) * w, (row + 0.95) * w); c.lineTo((k + 1) * w, row * w);
      c.stroke();
    }
  };
  const map = weave(S, (c) => draw(c, (row) => bands[Math.floor((row * bands.length) / stitches)], 'rgba(0,0,0,0.22)'));
  const bumpMap = weave(S, (c) => draw(c, () => '#b8b8b8', '#303030'));
  return new MeshPhysicalMaterial({ map, bumpMap, bumpScale: 3, roughness: 0.96, metalness: 0, sheen: 0.4, sheenRoughness: 0.7, sheenColor: new Color('#ffffff') });
}

/** Packed snow: white with a cool shade, grainy where the light grazes it. */
export function snow(): MeshPhysicalMaterial {
  const S = 256, rand = seeded(31);
  const bumpMap = new CanvasTexture(canvas(S, S, (c) => {
    c.fillStyle = '#808080';
    c.fillRect(0, 0, S, S);
    for (let i = 0; i < 1500; i++) {
      const x = rand() * S, y = rand() * S, r = 1.2 + rand() ** 3 * 11, v = rand() > 0.5 ? 255 : 0;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, `rgba(${v},${v},${v},0.24)`);
        g.addColorStop(1, `rgba(${v},${v},${v},0)`);
        c.fillStyle = g;
        c.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r);
      }
    }
  }));
  bumpMap.wrapS = bumpMap.wrapT = RepeatWrapping;
  return new MeshPhysicalMaterial({ color: new Color('#cfdae6'), roughness: 0.9, metalness: 0, bumpMap, bumpScale: 3.2, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new Color('#ffffff'), emissive: new Color('#bcd3ee'), emissiveIntensity: 0.03 });
}

/** Lumps of coal. */
export const coal = () => new MeshPhysicalMaterial({ color: new Color('#111214'), roughness: 0.5, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.5, flatShading: true });
/** Plain dyed cloth, thick and matt. */
export const felt = (color: string, bump: CanvasTexture) => new MeshPhysicalMaterial({ color: new Color(color), roughness: 0.96, metalness: 0, bumpMap: bump, bumpScale: 1.6, sheen: 0.3, sheenRoughness: 0.7, sheenColor: new Color(color).lerp(new Color('#ffffff'), 0.5) });
export const steel = () => new MeshStandardMaterial({ color: new Color('#b9bec6'), roughness: 0.3, metalness: 1 });
export const plastic = (color: string) => new MeshPhysicalMaterial({ color: new Color(color), roughness: 0.38, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.3 });

export function velvet(color: string, sheen: string, bump: CanvasTexture): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({ color: new Color(color), roughness: 0.92, metalness: 0, sheen: 0.55, sheenRoughness: 0.38, sheenColor: new Color(sheen), bumpMap: bump, bumpScale: 2.6 });
}

export const furMaterial = () => new MeshPhysicalMaterial({ color: new Color('#f3f0e8'), roughness: 1, metalness: 0, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new Color('#ffffff'), emissive: new Color('#f3f0e8'), emissiveIntensity: 0.06 });
export const leather = (color: string) => new MeshPhysicalMaterial({ color: new Color(color), roughness: 0.42, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.4 });
export const gold = () => new MeshStandardMaterial({ color: new Color('#e0a63c'), roughness: 0.24, metalness: 1 });
export const bauble = () => new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.08 });

/** One fir twig: a stem with needles on both sides, as colour and cut-out. */
export function firMaterial(): MeshStandardMaterial {
  const W = 128, H = 320;
  const needles = (c: CanvasRenderingContext2D, colour: (r: number) => string, stem: string, wide: number) => {
    const rand = seeded(5);
    c.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const v = i / 46, y = H - 4 - v * (H - 44), reach = (1 - 0.62 * v ** 5) * (W / 2 - 4) * (0.82 + 0.18 * rand());
      for (const s of [-1, 1]) {
        c.strokeStyle = colour(rand());
        c.lineWidth = wide + rand() * 1.4;
        c.beginPath();
        c.moveTo(W / 2, y);
        c.quadraticCurveTo(W / 2 + s * reach * 0.6, y - 12 - rand() * 8, W / 2 + s * reach, y - 32 - rand() * 14);
        c.stroke();
      }
    }
    c.strokeStyle = stem;
    c.lineWidth = 5;
    c.beginPath(); c.moveTo(W / 2, H); c.lineTo(W / 2, 22); c.stroke();
  };
  const map = new CanvasTexture(canvas(W, H, (c) => {
    c.fillStyle = '#1f5a34';
    c.fillRect(0, 0, W, H);
    needles(c, (r) => `hsl(${134 + r * 18} ${40 + r * 14}% ${15 + r * 17}%)`, '#4a3a22', 4.2);
  }));
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const alphaMap = new CanvasTexture(canvas(W, H, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    needles(c, () => '#fff', '#fff', 3.4);
  }));
  alphaMap.anisotropy = 4;
  const m = new MeshStandardMaterial({ map, alphaMap, alphaTest: 0.35, alphaToCoverage: true, side: DoubleSide, roughness: 0.78, metalness: 0 });
  // Coverage needs the soft alpha, the canvas must not get it: it would let the page show through.
  m.blending = CustomBlending;
  m.blendSrc = OneFactor;
  m.blendDst = ZeroFactor;
  m.blendSrcAlpha = ZeroFactor;
  m.blendDstAlpha = OneFactor;
  // Each twig carries the light of the bulbs around it.
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 glow;\nvarying vec3 vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * (diffuseColor.rgb * 1.6 + 0.02);');
  };
  m.customProgramCacheKey = () => 'skin-fir';
  return m;
}

const TWINKLE = `float skinTwinkle(float ph) { return 1.0 - twinkle * 0.72 * pow(0.5 + 0.5 * sin(time * (1.1 + fract(ph * 7.3) * 1.5) + ph * 6.2832), 3.0); }`;

/** Glass bulbs: unlit colour above display white, dimming one by one. */
export function bulbMaterial(clock: SkinClock): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    s.uniforms.time = clock.time; s.uniforms.twinkle = clock.twinkle;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float phase;\nuniform float time;\nuniform float twinkle;\n${TWINKLE}`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= 0.25 + 1.15 * skinTwinkle(phase);');
  };
  m.customProgramCacheKey = () => 'skin-bulb';
  return m;
}

/** The glow around each bulb. */
export function haloMaterial(clock: SkinClock, size: number): PointsMaterial {
  const map = new CanvasTexture(canvas(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.34)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }));
  const m = new PointsMaterial({ size, map, vertexColors: true, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.uniforms.time = clock.time; s.uniforms.twinkle = clock.twinkle;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float phase;\nuniform float time;\nuniform float twinkle;\n${TWINKLE}`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= skinTwinkle(phase);')
      .replace('#include <logdepthbuf_vertex>', 'gl_PointSize *= projectionMatrix[1][1];\n#include <logdepthbuf_vertex>'); // so `size` is metres at any lens
  };
  m.customProgramCacheKey = () => 'skin-halo';
  return m;
}
