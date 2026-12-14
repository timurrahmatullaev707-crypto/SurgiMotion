import * as THREE from 'three';

/**
 * Realistic skin for the CC0 MakeHuman patient mesh.
 *
 * The mesh has a clean MakeHuman UV atlas but no texture.  Rather than
 * shipping a photo texture (whose features would not line up with this mesh),
 * we paint an albedo + roughness atlas directly in 3D: for every texel we
 * reconstruct its position on the body surface and evaluate skin tone,
 * freckles, eyebrows, closed eyelids, lips, areolas, the umbilicus and the
 * orange-brown iodine surgical prep there.  Because the colour comes from the
 * 3D position, the facial features land in the right place no matter how the
 * UV islands are packed, and the result never shows UV-seam stripes.
 *
 * The transform below mirrors tools/build-patient.mjs (the mesh is baked into
 * skeleton space there), so the painted landmarks match the anatomy models.
 */

const TEXTURE_SIZE = 2048;
const BODY_SCALE = 0.46;
const BODY_ORIGIN_X = 0.02;
const BODY_ORIGIN_Y = 0.325;

/* ------------------------------------------------------------------ */
/* Skin palette (sRGB, as seen by the renderer)                        */
/* ------------------------------------------------------------------ */
const BASE = { r: 213, g: 168, b: 145 };
const FLUSH = { r: 205, g: 134, b: 119 };
const LIP = { r: 168, g: 96, b: 92 };
const LIP_DEEP = { r: 133, g: 70, b: 67 };
const LIP_SEAM = { r: 96, g: 47, b: 45 };
const BROW = { r: 63, g: 44, b: 34 };
const HAIR = { r: 52, g: 37, b: 29 };
const LASH = { r: 40, g: 29, b: 24 };
const STUBBLE = { r: 112, g: 94, b: 84 };
const AREOLA = { r: 154, g: 94, b: 79 };
const NIPPLE = { r: 128, g: 70, b: 60 };
const NAVEL = { r: 139, g: 92, b: 76 };
const IODINE = { r: 181, g: 108, b: 59 };
const SHADOW = { r: 158, g: 116, b: 99 };

type Rgb = { r: number; g: number; b: number };

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = clamp01((value - edge0) / (edge1 - edge0 || 1e-5));
  return t * t * (3 - 2 * t);
}

/** Deterministic 2D hash in the 0..1 range (cheap texel grain). */
function hash2(x: number, y: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Deterministic integer-ish waves, used for hair and lip micro detail. */
const wave = (value: number) => 0.5 + 0.5 * Math.sin(value);

const skin: Rgb & { roughness: number } = { r: 0, g: 0, b: 0, roughness: 0.62 };

function tint(color: Rgb, amount: number) {
  if (amount <= 0) return;
  skin.r = mix(skin.r, color.r, amount);
  skin.g = mix(skin.g, color.g, amount);
  skin.b = mix(skin.b, color.b, amount);
}

function darken(amount: number) {
  if (amount <= 0) return;
  tint(SHADOW, amount);
}

/* ------------------------------------------------------------------ */
/* Feature detection in world space (metres, supine patient)           */
/* ------------------------------------------------------------------ */
/** World position of a skeleton-space vertex (as stored in patient.glb). */
function worldX(sx: number, sy: number, sz: number) {
  void sx;
  void sz;
  return BODY_ORIGIN_X - BODY_SCALE * sy;
}
function worldY(sx: number, sy: number, sz: number) {
  void sx;
  void sy;
  return BODY_ORIGIN_Y + BODY_SCALE * sz;
}
function worldZ(sx: number, sy: number, sz: number) {
  void sy;
  void sz;
  return -BODY_SCALE * sx;
}

/**
 * Paint one surface sample.  `px`/`py` are texel coordinates, used only for
 * deterministic grain so that triangle overlaps do not produce visible seams.
 */
function paintSkin(x: number, y: number, z: number, px: number, py: number) {
  const grain = hash2(px, py) - 0.5;

  // Base tone with a slow, low-frequency mottling (canvas blobs add the rest).
  const warmth =
    0.06 * Math.sin(x * 9.1 + z * 4.3) + 0.05 * Math.sin(z * 13.7 - x * 6.2);
  skin.r = BASE.r + warmth * 12 + grain * 4.5;
  skin.g = BASE.g + warmth * 6 + grain * 4;
  skin.b = BASE.b + warmth * 2 + grain * 3.5;
  skin.roughness = 0.62 + grain * 0.05;

  const head = x < -0.64 && y > 0.19;
  const torso = x > -0.72 && x < 0.34;

  /* ---------------- surgical iodine prep on the abdomen ------------- */
  if (torso && y > 0.402 && x > -0.38 && x < 0.26 && Math.abs(z) < 0.25) {
    const nx = (x + 0.055) / 0.31;
    const nz = z / 0.235;
    const d = Math.sqrt(nx * nx + nz * nz);
    const edge = 1 - smoothstep(0.82, 1.02, d);
    if (edge > 0) {
      const blotch =
        0.78 +
        0.22 * wave(x * 96 + z * 31) * wave(z * 67 - x * 19 + 1.3) * wave(x * 41 - z * 53);
      tint(IODINE, edge * 0.66 * blotch);
      skin.roughness = mix(skin.roughness, 0.79, edge * 0.75);
    }
  }

  /* ---------------- scalp / hairline under the cap ------------------ */
  if (head) {
    const hairEdge = -0.872 - 0.005 * Math.sin(z * 48) - 0.003 * Math.sin(z * 21 + 2.1);
    const hairAmount = smoothstep(hairEdge + 0.012, hairEdge - 0.004, x);
    if (hairAmount > 0) {
      const strands = 0.72 + 0.28 * wave(z * 460 + x * 70) * wave(z * 173 - x * 37);
      tint(HAIR, hairAmount * (0.8 + 0.2 * strands));
      skin.roughness = mix(skin.roughness, 0.8, hairAmount);
    }
  }

  /* ---------------- face -------------------------------------------- */
  if (head && y > 0.34) {
    // Cheeks: a faint anaesthetised flush.
    for (const side of [-1, 1]) {
      const dz = (z - side * 0.058) / 0.034;
      const dx = (x + 0.781) / 0.034;
      const d = Math.sqrt(dz * dz + dx * dx);
      const t = (1 - smoothstep(0.35, 1, d)) * 0.16 * smoothstep(0.40, 0.435, y);
      tint(FLUSH, t);
    }

    // Ears: warmer and slightly darker, with a shadowed canal.
    if (Math.abs(z) > 0.078 && x > -0.835 && x < -0.73 && y > 0.24) {
      const t = smoothstep(0.078, 0.09, Math.abs(z)) * 0.22;
      tint(FLUSH, t);
      const canal = Math.hypot((x + 0.793) / 0.012, (y - 0.345) / 0.017);
      if (Math.abs(z) > 0.09 && canal < 1) darken((1 - canal) * 0.22);
    }

    // Jawline / under-chin shadow so the head reads as a rounded volume.
    if (x > -0.705 && x < -0.645 && y < 0.425) {
      const band =
        smoothstep(-0.708, -0.69, x) *
        (1 - smoothstep(-0.668, -0.65, x)) *
        smoothstep(0.31, 0.355, y) *
        (1 - smoothstep(0.405, 0.43, y));
      darken(band * 0.14);
    }

    // Faint stubble on the jaw and chin.
    if (x > -0.745 && x < -0.676 && Math.abs(z) < 0.075 && y > 0.33) {
      const t =
        0.08 *
        smoothstep(-0.745, -0.72, x) *
        smoothstep(0.33, 0.36, y) *
        smoothstep(0.085, 0.05, Math.abs(z));
      const stubble = 0.55 + 0.45 * hash2(px * 3, py * 3);
      tint(STUBBLE, t * stubble);
    }

    // Eyebrows.
    for (const side of [-1, 1]) {
      const zSide = z * side;
      if (zSide > 0.006 && zSide < 0.066 && x < -0.812 && x > -0.85) {
        const t = (zSide - 0.011) / 0.048;
        if (t > 0 && t < 1) {
          const curve = -0.8245 - 0.0055 * Math.sin(Math.PI * t);
          const across = Math.abs(x - curve);
          const taper = smoothstep(0, 0.18, t) * smoothstep(1, 0.8, t);
          const hairs = 0.62 + 0.38 * wave(zSide * 980 + x * 210);
          const amount = (1 - smoothstep(0.0015, 0.0048, across)) * taper * hairs;
          tint(BROW, amount * 0.92);
        }
      }
    }

    // Closed eyes: lash line, lid crease and a soft under-eye shadow.
    for (const side of [-1, 1]) {
      const zc = side * 0.0362;
      const dz = (z - zc) / 0.0175;
      const dx = (x + 0.8043) / 0.012;
      if (Math.abs(dz) < 1.15 && dx > -1.4 && dx < 1.4) {
        const lashArc = -0.08 + 0.26 * dz * dz;
        const lash = 1 - smoothstep(0.05, 0.4, Math.abs(dx - lashArc));
        const taper = smoothstep(1.05, 0.72, Math.abs(dz));
        tint(LASH, lash * taper * 0.68);
        // Lashes are little radial ticks, not a clean eyeliner line.
        if (lash > 0.1) {
          const ticks = wave(dz * 46 + (side > 0 ? 0.4 : 1.7));
          tint(LASH, lash * taper * (ticks > 0.72 ? 0.25 : 0.06));
        }
        // Upper lid fold towards the crown (world -x).
        const fold = 1 - smoothstep(0.12, 0.72, Math.abs(dx + 0.78));
        tint(SHADOW, fold * taper * 0.1);
        // Slight edema highlight on the lid itself.
        const lid = 1 - smoothstep(0.0, 0.75, Math.abs(dx + 0.12));
        skin.r += lid * taper * 3.2;
        skin.g += lid * taper * 2.2;
        skin.b += lid * taper * 1.8;
      }
    }

    // Nose: tip flush, nostril shadows and a little wing shading.
    if (x < -0.735 && x > -0.79 && Math.abs(z) < 0.032) {
      const tip = Math.hypot((x + 0.7605) / 0.018, z / 0.016);
      tint(FLUSH, (1 - smoothstep(0.4, 1, tip)) * 0.16);
      for (const side of [-1, 1]) {
        const dz = (z - side * 0.0105) / 0.0034;
        const dx = (x + 0.7425) / 0.0038;
        const d = Math.sqrt(dz * dz + dx * dx);
        tint(LIP_SEAM, (1 - smoothstep(0.45, 1, d)) * 0.68);
        const wing = Math.hypot((z - side * 0.0175) / 0.006, (x + 0.7435) / 0.01);
        darken((1 - smoothstep(0.5, 1, wing)) * 0.09);
      }
    }

    // Lips: vermilion bands, a dark seam and a soft lower-lip highlight.
    {
      const u = Math.abs(z) / 0.031;
      const seam = -0.7268 + 0.0022 * u * u;
      if (u < 1.02 && y > 0.42) {
        const body =
          smoothstep(1.02, 0.86, u) *
          smoothstep(-0.744, -0.738, x) *
          smoothstep(-0.708, -0.714, x);
        if (body > 0) {
          const lower = smoothstep(seam - 0.0008, seam + 0.0016, x);
          tint(LIP, body * 0.72);
          tint(LIP_DEEP, body * lower * 0.18);
          // A tiny highlight makes the lower lip look wet, not painted.
          const highlight =
            body *
            (1 - smoothstep(0.0, 0.42, Math.abs(x + 0.7195))) *
            (1 - smoothstep(0.0, 0.5, Math.abs(z)));
          skin.r += highlight * 12;
          skin.g += highlight * 7;
          skin.b += highlight * 6;
          skin.roughness = mix(skin.roughness, 0.42, body * 0.8);
        }
        const seamT =
          (1 - smoothstep(0.0, 0.0011, Math.abs(x - seam))) *
          smoothstep(1.0, 0.55, u);
        tint(LIP_SEAM, seamT * 0.82);
        // Fine vertical creases.
        const crease = wave(z * 720 + x * 130) * wave(z * 310 - x * 70);
        tint(LIP_DEEP, seamT * crease * 0.12);
      }
      // Philtrum and nasolabial shadows.
      const philtrum = (1 - smoothstep(0.0, 0.0045, Math.abs(z))) *
        smoothstep(-0.746, -0.740, x) * smoothstep(-0.728, -0.732, x);
      darken(philtrum * 0.05);
      for (const side of [-1, 1]) {
        const t = (x + 0.752) / 0.026;
        if (t > 0 && t < 1) {
          const zc = side * (0.0255 + t * 0.0085);
          const d = Math.abs(z - zc);
          darken((1 - smoothstep(0.0015, 0.005, d)) * (1 - t) * 0.07);
        }
      }
    }

    // A small mole on the cheek adds a human asymmetry.
    const mole = Math.hypot((x + 0.7815) / 0.0022, (z - 0.052) / 0.0022);
    if (mole < 1) tint(BROW, (1 - smoothstep(0.4, 1, mole)) * 0.55);
  }

  /* ---------------- chest / shoulders ------------------------------- */
  if (torso && y > 0.335 && x < -0.40) {
    // Clavicle hollows and the sternal notch.
    for (const dir of [-1, 1]) {
      const t = (z * dir - 0.018) / 0.09;
      if (t > 0 && t < 1) {
        const xc = -0.527 + 0.012 * t * t;
        const d = Math.abs(x - xc);
        darken((1 - smoothstep(0.002, 0.008, d)) * (1 - t) * 0.09);
      }
    }
    const notch = Math.hypot((x + 0.528) / 0.008, z / 0.007);
    if (notch < 1) darken((1 - notch) * 0.16);
    // One small mole on the upper chest.
    const mole = Math.hypot((x + 0.552) / 0.0026, (z - 0.118) / 0.0026);
    if (mole < 1) tint(BROW, (1 - smoothstep(0.35, 1, mole)) * 0.5);
  }

  /* ---------------- breasts (hidden by the drape, but anatomical) --- */
  if (torso && y > 0.39 && x > -0.48 && x < -0.30) {
    for (const side of [-1, 1]) {
      const cx = side * 0.037;
      const dx = (x + 0.392) / 0.022;
      const dz = (z - cx) / 0.03;
      const d = Math.sqrt(dx * dx + dz * dz);
      const areola = 1 - smoothstep(0.55, 1, d);
      tint(AREOLA, areola * 0.5);
      const nipple = 1 - smoothstep(0.0, 0.42, d);
      if (nipple > 0) {
        tint(NIPPLE, nipple * 0.55);
        skin.roughness = mix(skin.roughness, 0.5, nipple * 0.6);
      }
    }
  }

  /* ---------------- umbilicus and linea alba ------------------------ */
  if (torso && y > 0.40 && x > -0.20 && x < -0.11) {
    const d = Math.hypot((x + 0.1532) / 0.0085, z / 0.0055);
    if (d < 1.4) tint(NAVEL, (1 - smoothstep(0.35, 1.25, d)) * 0.42);
    const rimDark = Math.abs(d - 1.05);
    if (rimDark < 0.4) tint(SHADOW, (1 - rimDark / 0.4) * 0.12);
  }

  // Micro grain: fine pores/follicles, strongest where the skin is exposed.
  const pores = hash2(px * 7 + 13, py * 11 + 7) - 0.5;
  skin.r += pores * 2.2;
  skin.g += pores * 2;
  skin.b += pores * 1.8;

  skin.r = skin.r < 0 ? 0 : skin.r > 255 ? 255 : skin.r;
  skin.g = skin.g < 0 ? 0 : skin.g > 255 ? 255 : skin.g;
  skin.b = skin.b < 0 ? 0 : skin.b > 255 ? 255 : skin.b;
}

/* ------------------------------------------------------------------ */
/* Atlas baking                                                        */
/* ------------------------------------------------------------------ */
export interface PatientSkinMaps {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Rasterise every triangle of the mesh in UV space and evaluate the skin
 * painter at the interpolated 3D position.  Raw texel buffers are converted to
 * two canvases afterwards; a few soft blobs add large-scale mottling that is
 * too low-frequency to derive from the mesh directly.
 */
export function bakePatientSkin(geometry: THREE.BufferGeometry): PatientSkinMaps | null {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const index = geometry.getIndex();
  if (!position || !uv || !index) return null;

  const size = TEXTURE_SIZE;
  const albedoData = new Uint8ClampedArray(size * size * 4);
  const roughData = new Uint8ClampedArray(size * size * 4);
  const painted = new Uint8Array(size * size);

  const baseR = Math.round(BASE.r);
  const baseG = Math.round(BASE.g);
  const baseB = Math.round(BASE.b);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    albedoData[o] = baseR;
    albedoData[o + 1] = baseG;
    albedoData[o + 2] = baseB;
    albedoData[o + 3] = 255;
    const rough = Math.round(0.62 * 255);
    roughData[o] = rough;
    roughData[o + 1] = rough;
    roughData[o + 2] = rough;
    roughData[o + 3] = 255;
  }

  const sx = [0, 0, 0];
  const sy = [0, 0, 0];
  const sz = [0, 0, 0];
  const tu = [0, 0, 0];
  const tv = [0, 0, 0];

  const count = index.count;
  for (let t = 0; t < count; t += 3) {
    const i0 = index.getX(t);
    const i1 = index.getX(t + 1);
    const i2 = index.getX(t + 2);

    sx[0] = position.getX(i0);
    sy[0] = position.getY(i0);
    sz[0] = position.getZ(i0);
    sx[1] = position.getX(i1);
    sy[1] = position.getY(i1);
    sz[1] = position.getZ(i1);
    sx[2] = position.getX(i2);
    sy[2] = position.getY(i2);
    sz[2] = position.getZ(i2);

    tu[0] = uv.getX(i0) * size;
    tv[0] = uv.getY(i0) * size;
    tu[1] = uv.getX(i1) * size;
    tv[1] = uv.getY(i1) * size;
    tu[2] = uv.getX(i2) * size;
    tv[2] = uv.getY(i2) * size;

    const area =
      (tu[1] - tu[0]) * (tv[2] - tv[0]) - (tu[2] - tu[0]) * (tv[1] - tv[0]);
    if (Math.abs(area) < 1e-6) continue;

    const minX = Math.max(0, Math.floor(Math.min(tu[0], tu[1], tu[2])));
    const maxX = Math.min(size - 1, Math.ceil(Math.max(tu[0], tu[1], tu[2])));
    const minY = Math.max(0, Math.floor(Math.min(tv[0], tv[1], tv[2])));
    const maxY = Math.min(size - 1, Math.ceil(Math.max(tv[0], tv[1], tv[2])));
    if (minX > maxX || minY > maxY) continue;

    const invArea = 1 / area;
    for (let py = minY; py <= maxY; py++) {
      const v = py + 0.5;
      for (let px = minX; px <= maxX; px++) {
        const u = px + 0.5;
        const w0 = ((tu[1] - u) * (tv[2] - v) - (tu[2] - u) * (tv[1] - v)) * invArea;
        const w1 = ((tu[2] - u) * (tv[0] - v) - (tu[0] - u) * (tv[2] - v)) * invArea;
        const w2 = 1 - w0 - w1;
        // Allow a hair of overdraw so adjacent triangles leave no seam.
        if (w0 < -0.002 || w1 < -0.002 || w2 < -0.002) continue;

        const bx = w0 * sx[0] + w1 * sx[1] + w2 * sx[2];
        const by = w0 * sy[0] + w1 * sy[1] + w2 * sy[2];
        const bz = w0 * sz[0] + w1 * sz[1] + w2 * sz[2];
        const wx = worldX(bx, by, bz);
        const wy = worldY(bx, by, bz);
        const wz = worldZ(bx, by, bz);

        paintSkin(wx, wy, wz, px, py);
        const o = (py * size + px) * 4;
        albedoData[o] = skin.r;
        albedoData[o + 1] = skin.g;
        albedoData[o + 2] = skin.b;
        const rough = Math.round(clamp01(skin.roughness) * 255);
        roughData[o] = rough;
        roughData[o + 1] = rough;
        roughData[o + 2] = rough;
        painted[py * size + px] = 1;
      }
    }
  }

  // Fill the one-texel cracks between adjacent triangles (rare, but visible
  // near dark features such as brows and lashes) by growing into unpainted
  // texels from their painted neighbours.
  for (let pass = 0; pass < 2; pass++) {
    const next = painted.slice();
    for (let py = 1; py < size - 1; py++) {
      for (let px = 1; px < size - 1; px++) {
        const at = py * size + px;
        if (painted[at]) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let rr = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const near = (py + dy) * size + px + dx;
            if (!painted[near]) continue;
            const o = near * 4;
            r += albedoData[o];
            g += albedoData[o + 1];
            b += albedoData[o + 2];
            rr += roughData[o];
            n++;
          }
        }
        if (!n) continue;
        const o = at * 4;
        albedoData[o] = r / n;
        albedoData[o + 1] = g / n;
        albedoData[o + 2] = b / n;
        roughData[o] = rr / n;
        roughData[o + 1] = rr / n;
        roughData[o + 2] = rr / n;
        next[at] = 1;
      }
    }
    painted.set(next);
  }

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d');
  if (!albedoCtx) return null;
  const albedoImage = albedoCtx.createImageData(size, size);
  albedoImage.data.set(albedoData);
  albedoCtx.putImageData(albedoImage, 0, 0);

  // Large, soft colour clouds break up the uniform base tone. They are drawn
  // in atlas space on purpose: skin mottling is irregular and does not need to
  // line up with body features.
  albedoCtx.globalCompositeOperation = 'soft-light';
  let seed = 7;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967295;
  };
  for (let i = 0; i < 42; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const radius = size * (0.02 + rand() * 0.07);
    const hue = rand();
    const color =
      hue > 0.66
        ? 'rgba(150, 88, 70, 0.16)'
        : hue > 0.33
          ? 'rgba(233, 196, 170, 0.14)'
          : 'rgba(190, 126, 108, 0.12)';
    const gradient = albedoCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    albedoCtx.fillStyle = gradient;
    albedoCtx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  }
  albedoCtx.globalCompositeOperation = 'source-over';

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d');
  if (!roughCtx) return null;
  const roughImage = roughCtx.createImageData(size, size);
  roughImage.data.set(roughData);
  roughCtx.putImageData(roughImage, 0, 0);

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.flipY = false;
  albedo.wrapS = THREE.ClampToEdgeWrapping;
  albedo.wrapT = THREE.ClampToEdgeWrapping;
  albedo.anisotropy = 8;

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.flipY = false;
  roughness.wrapS = THREE.ClampToEdgeWrapping;
  roughness.wrapT = THREE.ClampToEdgeWrapping;
  roughness.anisotropy = 8;

  return {
    albedo,
    roughness,
    dispose: () => {
      albedo.dispose();
      roughness.dispose();
    },
  };
}
