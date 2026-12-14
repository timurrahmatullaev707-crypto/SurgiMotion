/**
 * SurgiMotion realistic patient builder.
 *
 * Reads the CC0 MakeHuman hm08 base mesh (public/models/human/base.obj) and
 * writes a compact, game-ready public/models/human/patient.glb:
 *   - body skin only (eyes, hair, clothes, teeth helper groups removed)
 *   - A-pose arms tucked to an anatomical "arms at the sides" pose
 *   - smooth area-weighted normals (the OBJ has none)
 *   - TEXCOORD_0 preserved for the procedural skin bake
 *   - baked into the same internal space as the anatomy models, so the
 *     component can reuse PATIENT_SCALE / SUPINE_ROTATION unchanged.
 *
 * Run: node tools/build-patient.mjs  (from the repo root)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SRC = path.join(ROOT, 'public/models/human/base.obj');
const OUT = path.join(ROOT, 'public/models/human/patient.glb');

/* ------------------------------------------------------------------ */
/* OBJ parse                                                           */
/* ------------------------------------------------------------------ */
const V = [];
const VT = [];
const bodyFaces = []; // quads -> {v,t}[]
let group = '';
for (const raw of fs.readFileSync(SRC, 'utf8').split(/\r?\n/)) {
  if (raw.startsWith('v ')) {
    const p = raw.trim().split(/\s+/);
    V.push([+p[1], +p[2], +p[3]]);
  } else if (raw.startsWith('vt ')) {
    const p = raw.trim().split(/\s+/);
    VT.push([+p[1], +p[2]]);
  } else if (raw.startsWith('g ')) {
    group = raw.slice(2).trim();
  } else if (raw.startsWith('f ') && group === 'body') {
    bodyFaces.push(
      raw
        .trim()
        .split(/\s+/)
        .slice(1)
        .map((corner) => {
          const [vi, ti] = corner.split('/');
          return { v: +vi - 1, t: ti ? +ti - 1 : -1 };
        }),
    );
  }
}

/* ------------------------------------------------------------------ */
/* Small vector / quaternion helpers                                   */
/* ------------------------------------------------------------------ */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Quaternion rotating unit vector `from` onto unit vector `to`. */
function quatFromTo(from, to) {
  const a = norm(from);
  const b = norm(to);
  const d = clamp01(dot(a, b));
  if (d > 1 - 1e-8) return [0, 0, 0, 1];
  if (d < -1 + 1e-8) {
    // 180 degree: any perpendicular axis
    const axis = norm(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    return [axis[0], axis[1], axis[2], 0];
  }
  const c = cross(a, b);
  const s = Math.sqrt((1 + d) * 2);
  return [c[0] / s, c[1] / s, c[2] / s, s / 2];
}

function quatRotate(q, v) {
  const [qx, qy, qz, qw] = q;
  const ix = qw * v[0] + qy * v[2] - qz * v[1];
  const iy = qw * v[1] + qz * v[0] - qx * v[2];
  const iz = qw * v[2] + qx * v[1] - qy * v[0];
  const iw = -qx * v[0] - qy * v[1] - qz * v[2];
  return [
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx,
  ];
}

/* ------------------------------------------------------------------ */
/* Arm tuck: rig the A-pose onto anatomical arms-at-sides              */
/* ------------------------------------------------------------------ */
/**
 * MakeHuman export joints, measured from base.obj helper groups:
 *  shoulder (1.677, 5.246, 0.146), elbow (3.129, 3.493, 0.132),
 *  wrist/hand (4.312, 2.452, 1.757). The forearm is modelled bent forward,
 * so in supine it would float above the surgical field. We straighten it
 * down along the hip and keep the arm near the body mid-depth.
 */
const RIG = {
  shoulder: [1.677, 5.246, 0.146],
  elbow: [3.129, 3.493, 0.132],
  hand: [4.312, 2.452, 1.757],
  targetElbow: [2.287, 3.066, 0.36],
  targetWrist: [2.264, 0.796, 0.4],
  elbowBlend: 0.26, // MH units of soft blend around the elbow
  shoulderBlend: 0.34, // radius falloff for the deltoid
};

const segUpper = sub(RIG.elbow, RIG.shoulder);
const segFore = sub(RIG.hand, RIG.elbow);
const upperLen = len(segUpper);
const foreLen = len(segFore);

const qUpper = quatFromTo(segUpper, sub(RIG.targetElbow, RIG.shoulder));
const upperRotatedFore = quatRotate(qUpper, segFore);
const targetFore = sub(RIG.targetWrist, RIG.targetElbow);
const qFore = quatFromTo(upperRotatedFore, targetFore);

const elbowAfterUpper = add(RIG.shoulder, quatRotate(qUpper, segUpper));
const wristFinal = add(elbowAfterUpper, targetFore);

/** Rest hand direction: wrist -> fingertips centroid (for the wrist roll). */
const handTips = V.filter((p) => p[0] > 3.5 && len(sub(p, RIG.hand)) > 0.75 && len(sub(p, RIG.hand)) < 1.9);
const tipCentroid = mul(
  handTips.reduce((acc, p) => add(acc, p), [0, 0, 0]),
  1 / Math.max(1, handTips.length),
);
const posedFinger = quatRotate(qFore, quatRotate(qUpper, sub(tipCentroid, RIG.hand)));
const qWrist = quatFromTo(posedFinger, [0, -1, 0]);
console.log('hand tips', handTips.length, 'rest dir', sub(tipCentroid, RIG.hand).map((x) => x.toFixed(2)).join(','));

/** Distances to the rest shoulder->elbow->hand polyline, chain param, hand radius. */
function chainInfo(p) {
  const t = clamp01(dot(sub(p, RIG.shoulder), segUpper) / (upperLen * upperLen));
  const dUpper = len(sub(p, add(RIG.shoulder, mul(segUpper, t))));
  const u = clamp01(dot(sub(p, RIG.elbow), segFore) / (foreLen * foreLen));
  const dFore = len(sub(p, add(RIG.elbow, mul(segFore, u))));
  return { dUpper, dFore, dHand: len(sub(p, RIG.hand)), s: t * upperLen + u * foreLen };
}

function tuckArm(p, side) {
  const sp = [p[0] * side, p[1], p[2]];
  const info = chainInfo(sp);
  // 1. Blend across the elbow along the extended chain.
  const wFore = smoothstep(upperLen - RIG.elbowBlend, upperLen + RIG.elbowBlend, info.s);
  // 2. Arm tube + hand volume, with a radial falloff that keeps the chest
  //    wall, neck and legs untouched. Fingertips sit far from the wrist
  //    axis, so the hand gets its own sphere.
  const radial = 1 - smoothstep(0.4, 0.68, Math.min(info.dUpper, info.dFore));
  const past = dot(sub(sp, RIG.hand), norm(segFore));
  const hand =
    smoothstep(-0.14, 0.14, past) * (1 - smoothstep(2.2, 2.8, info.dHand));
  const wArm = Math.max(radial, hand) * smoothstep(0.02, 0.25, info.s);
  if (wArm <= 0.0001) return p;

  // Upper arm: rotate about the shoulder pivot.
  const p1 = add(RIG.shoulder, quatRotate(qUpper, sub(sp, RIG.shoulder)));
  // Forearm/hand: rotate about the (moved) elbow pivot.
  const p2 = add(elbowAfterUpper, quatRotate(qFore, sub(p1, elbowAfterUpper)));
  let posed = [
    p1[0] * (1 - wFore) + p2[0] * wFore,
    p1[1] * (1 - wFore) + p2[1] * wFore,
    p1[2] * (1 - wFore) + p2[2] * wFore,
  ];

  // Wrist: aim the fingers along the body (towards the feet) instead of
  // forward, so the hand lies flat under the drape.
  const wrist = add(elbowAfterUpper, targetFore);
  const wHand = 1 - smoothstep(0.5, 0.95, len(sub(sp, RIG.hand)));
  if (wHand > 0.0001) {
    const p3 = add(wrist, quatRotate(qWrist, sub(posed, wrist)));
    posed = [
      posed[0] + (p3[0] - posed[0]) * wHand,
      posed[1] + (p3[1] - posed[1]) * wHand,
      posed[2] + (p3[2] - posed[2]) * wHand,
    ];
  }

  const x = sp[0] + (posed[0] - sp[0]) * wArm;
  const y = sp[1] + (posed[1] - sp[1]) * wArm;
  const z = sp[2] + (posed[2] - sp[2]) * wArm;
  return [x * side, y, z];
}

/* ------------------------------------------------------------------ */
/* Feet: keep the toes under the drape (flatten the instep a little)   */
/* ------------------------------------------------------------------ */
function settleFoot(p) {
  // In supine the world height is the model's front (+Z). Toes reach z≈2.1
  // around y≈-7.7, which can poke through the drape; ease them back/down.
  const f = smoothstep(-7.0, -8.2, p[1]) * smoothstep(-0.2, 0.5, p[2]);
  return [p[0], p[1], p[2] - f * 0.9];
}

/* ------------------------------------------------------------------ */
/* Transform: MakeHuman space -> anatomy skeleton space                */
/* ------------------------------------------------------------------ */
/**
 * Uniform scale keeps real proportions. The z offset lifts the body so the
 * abdominal wall sits just under the drape/cavity floor (world y≈0.43).
 * Derived so that: crown -> world x -0.943, soles -> +0.950, navel -> y 0.44.
 */
const S = 0.2466;
const Y0 = -0.007;
const Z0 = -0.1243;
const toSkeleton = (p) => [p[0] * S, p[1] * S + Y0, p[2] * S + Z0];
const PATIENT_POSITION = [0.02, 0.325, 0];
const PATIENT_SCALE = 0.46;
const toWorld = (p) => [
  PATIENT_POSITION[0] - PATIENT_SCALE * p[1],
  PATIENT_POSITION[1] + PATIENT_SCALE * p[2],
  -PATIENT_SCALE * p[0],
];

/**
 * Soft abdominal depression under the surgical field. A draped, relaxed
 * abdomen is slightly flattened; the dip also lets the retracted wound rim
 * sit above the skin instead of the skin occluding the cavity.
 */
function softAbdomen(p) {
  const dy = p[1] - 0.3261;
  const d = Math.hypot(p[0], dy) / 0.5;
  if (d >= 1 || p[2] <= -0.02) return p;
  return [p[0], p[1], p[2] - 0.0435 * (1 - d * d) * (1 - d * d)];
}

const settled = V.map((p) => settleFoot(p));
const tucked = settled.map((p) => tuckArm(p, p[0] >= 0 ? 1 : -1));
const skel = tucked.map(toSkeleton).map(softAbdomen);
const world = skel.map(toWorld);

/* ------------------------------------------------------------------ */
/* Smooth normals on the original (unsplit) topology                   */
/* ------------------------------------------------------------------ */
const normals = V.map(() => [0, 0, 0]);
for (const face of bodyFaces) {
  const a = skel[face[0].v];
  const b = skel[face[1].v];
  const c = skel[face[2].v];
  const d = skel[face[3] ? face[3].v : face[2].v];
  for (let i = 0; i < face.length; i++) {
    const p0 = skel[face[i].v];
    const p1 = skel[face[(i + 1) % face.length].v];
    const p2 = skel[face[(i + 2) % face.length].v];
    const n = cross(sub(p1, p0), sub(p2, p0));
    for (let k = 0; k < 3; k++) normals[face[i].v][k] += n[k];
  }
  void a; void b; void c; void d;
}
for (let i = 0; i < normals.length; i++) normals[i] = norm(normals[i]);

/* ------------------------------------------------------------------ */
/* Split vertices at UV seams and triangulate                          */
/* ------------------------------------------------------------------ */
const vertexMap = new Map(); // v/t -> index
const positions = [];
const uvs = [];
const normalsOut = [];
const indices = [];
const cornerIndex = (corner) => {
  const key = corner.v + '/' + corner.t;
  let idx = vertexMap.get(key);
  if (idx === undefined) {
    idx = positions.length / 3;
    vertexMap.set(key, idx);
    positions.push(...skel[corner.v]);
    normalsOut.push(...normals[corner.v]);
    const uv = corner.t >= 0 ? VT[corner.t] : [0, 0];
    // glTF UV origin is top-left; MakeHuman/OBJ uses bottom-left.
    uvs.push(uv[0], 1 - uv[1]);
  }
  return idx;
};
for (const face of bodyFaces) {
  const ring = face.map(cornerIndex);
  for (let i = 1; i < ring.length - 1; i++) indices.push(ring[0], ring[i], ring[i + 1]);
}

/* ------------------------------------------------------------------ */
/* Diagnostics                                                         */
/* ------------------------------------------------------------------ */
const bb = (list) => [0, 1, 2].map((i) => [Math.min(...list.map((p) => p[i])), Math.max(...list.map((p) => p[i]))]);
const f2 = (b) => b.map((p) => p.map((x) => x.toFixed(3)).join('..')).join(' | ');
console.log('triangles', indices.length / 3, 'verts', positions.length / 3, 'uvs', uvs.length / 2);
console.log('skeleton bbox', f2(bb(skel)));
console.log('world bbox   ', f2(bb(world)));
console.log('rig elbow ->', elbowAfterUpper.map((x) => x.toFixed(2)).join(','), 'wrist ->', wristFinal.map((x) => x.toFixed(2)).join(','));

/** Height of the body's front surface in world space near (x,z). */
const inRadius = (p, x, z, r) => Math.hypot(p[0] - x, p[2] - z) < r;
const surface = (x, z, r = 0.03) => {
  const hit = world.filter((p) => inRadius(p, x, z, r));
  return hit.length ? Math.max(...hit.map((p) => p[1])) : NaN;
};
console.log('\nworld front surface height:');
for (const [label, x, z] of [
  ['field', -0.13, 0], ['field edge x-', -0.25, 0], ['field edge x+', 0.07, 0],
  ['field edge z+', -0.13, 0.087], ['field edge z-', -0.13, -0.087],
  ['upper abdomen', -0.28, 0], ['navel', -0.153, 0],
  ['chest', -0.5, 0], ['electrode r', -0.535, 0.115], ['electrode mid', -0.535, 0],
  ['neck', -0.62, 0.08], ['shoulder r', -0.57, 0.19],
  ['face nose', -0.761, 0], ['face mouth', -0.725, 0], ['face cheek r', -0.78, 0.05],
  ['eyes', -0.804, 0.036], ['forehead', -0.84, 0], ['crown', -0.94, 0],
  ['hand r', -0.067, 0.26], ['hand l', -0.067, -0.26], ['hip', 0.05, 0.14],
  ['feet', 0.9, 0.2], ['upper arm r', -0.45, 0.22],
]) {
  console.log(' ', label.padEnd(15), (z >= 0 ? '+' : '') + z, '->', surface(x, z, 0.035).toFixed(3));
}
// Where is the highest geometry? (things above the drape plane get inspected)
const high = skel
  .map((p, i) => ({ i, y: world[i][1], w: world[i] }))
  .filter((p) => p.y > 0.47)
  .sort((a, b) => b.y - a.y);
console.log('\nvertices above drape (world y>0.47):', high.length);
for (const h of high.slice(0, 8)) {
  const mh = V[h.i];
  console.log('  world', h.w.map((x) => x.toFixed(3)).join(','), ' MH', mh.map((x) => x.toFixed(2)).join(','));
}

// Head cross-sections for fitting the cap, mask and straps.
console.log('\nhead cross-sections (world x slices):');
for (const x of [-0.70, -0.75, -0.80, -0.84, -0.87, -0.90, -0.93]) {
  const sel = world.filter((p) => Math.abs(p[0] - x) < 0.008 && p[1] > 0.15);
  if (!sel.length) continue;
  console.log(
    ' x', x.toFixed(2),
    'y', Math.min(...sel.map((p) => p[1])).toFixed(3), Math.max(...sel.map((p) => p[1])).toFixed(3),
    'z', Math.min(...sel.map((p) => p[2])).toFixed(3), Math.max(...sel.map((p) => p[2])).toFixed(3),
  );
}
console.log('\nlandmarks world:');for (const [name, p] of [
  ['crown', [0, 8.49, 0]], ['eyes', [0.317, 7.295, 1.618]], ['nose tip', [0, 6.91, 1.68]],
  ['mouth', [0, 6.6, 1.55]], ['chin', [0, 6.2, 1.45]], ['navel', [0, 1.55, 1.43]],
  ['nipple r', [0.33, 3.65, 1.55]], ['shoulder', [1.677, 5.246, 0.15]],
  ['elbow', [2.287, 3.066, 0.36]], ['wrist', [2.264, 0.796, 0.4]], ['knee', [1.58, -3.695, 0.62]],
]) {
  const w = toWorld(toSkeleton(p));
  console.log(' ', name.padEnd(10), w.map((x) => x.toFixed(3)).join(', '));
}

/* ------------------------------------------------------------------ */
/* Minimal glTF 2.0 binary writer                                      */
/* ------------------------------------------------------------------ */
const binParts = [];
let offset = 0;
const bufferViews = [];
const accessors = [];
function pushBufferView(typedArray, target) {
  const bytes = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
  const pad = (4 - (offset % 4)) % 4;
  if (pad) {
    binParts.push(Buffer.alloc(pad));
    offset += pad;
  }
  bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}) });
  binParts.push(bytes);
  offset += bytes.length;
  return bufferViews.length - 1;
}
function vecAccessor(arr, type, componentType, minMax) {
  const view = pushBufferView(arr, 34962);
  const count = arr.length / (type === 'VEC3' ? 3 : type === 'VEC2' ? 2 : 1);
  const accessor = { bufferView: view, componentType, count, type };
  if (minMax) {
    accessor.min = minMax.min;
    accessor.max = minMax.max;
  }
  accessors.push(accessor);
  return accessors.length - 1;
}

const posArr = new Float32Array(positions);
const posMin = [0, 1, 2].map((i) => Math.min(...positions.filter((_, k) => k % 3 === i)));
const posMax = [0, 1, 2].map((i) => Math.max(...positions.filter((_, k) => k % 3 === i)));
const posAcc = vecAccessor(posArr, 'VEC3', 5126, { min: posMin, max: posMax });
const nrmAcc = vecAccessor(new Float32Array(normalsOut), 'VEC3', 5126);
const uvAcc = vecAccessor(new Float32Array(uvs), 'VEC2', 5126);
const idxArr = indices.length + 1 > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
const idxView = pushBufferView(idxArr, 34963);
accessors.push({
  bufferView: idxView,
  componentType: idxArr instanceof Uint32Array ? 5125 : 5123,
  count: idxArr.length,
  type: 'SCALAR',
});
const idxAcc = accessors.length - 1;

const json = {
  asset: { version: '2.0', generator: 'SurgiMotion patient builder' },
  scene: 0,
  scenes: [{ name: 'Patient', nodes: [0] }],
  nodes: [{ name: 'PatientSkin', mesh: 0 }],
  meshes: [
    {
      name: 'PatientSkin',
      primitives: [
        {
          attributes: { POSITION: posAcc, NORMAL: nrmAcc, TEXCOORD_0: uvAcc },
          indices: idxAcc,
          material: 0,
        },
      ],
    },
  ],
  materials: [
    {
      name: 'Skin',
      doubleSided: false,
      pbrMetallicRoughness: {
        baseColorFactor: [0.86, 0.66, 0.58, 1],
        metallicFactor: 0,
        roughnessFactor: 0.52,
      },
    },
  ],
  accessors,
  bufferViews,
  buffers: [{ byteLength: 0 }],
};

let bin = Buffer.concat(binParts);
const binPad = (4 - (bin.length % 4)) % 4;
if (binPad) bin = Buffer.concat([bin, Buffer.alloc(binPad)]);
json.buffers[0].byteLength = bin.length;
let jsonText = JSON.stringify(json);
const jsonPad = (4 - (Buffer.byteLength(jsonText) % 4)) % 4;
jsonText += ' '.repeat(jsonPad);
const jsonBuf = Buffer.from(jsonText, 'utf8');

const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0); // glTF
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + bin.length, 8);
const jsonHeader = Buffer.alloc(8);
jsonHeader.writeUInt32LE(jsonBuf.length, 0);
jsonHeader.writeUInt32LE(0x4e4f534a, 4); // JSON
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(bin.length, 0);
binHeader.writeUInt32LE(0x004e4942, 4); // BIN

fs.writeFileSync(OUT, Buffer.concat([header, jsonHeader, jsonBuf, binHeader, bin]));
const size = fs.statSync(OUT).size;
console.log('\nwrote', path.relative(ROOT, OUT), (size / 1024 / 1024).toFixed(2), 'MB');
