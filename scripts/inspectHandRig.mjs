import fs from 'node:fs';

function parseGLB(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not glb');
  const version = buf.readUInt32LE(4);
  const length = buf.readUInt32LE(8);
  let offset = 12;
  let json = null;
  while (offset < length) {
    const chunkLength = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    const data = buf.subarray(offset + 8, offset + 8 + chunkLength);
    if (chunkType === 0x4e4f534a) json = JSON.parse(data.toString('utf8').replace(/\0+$/g, ''));
    offset += 8 + chunkLength;
  }
  return { version, json };
}

const targets = [
  'thumb-metacarpal',
  'thumb-phalanx-proximal',
  'thumb-phalanx-distal',
  'thumb-tip',
  'index-finger-metacarpal',
  'index-finger-phalanx-proximal',
  'index-finger-phalanx-intermediate',
  'index-finger-phalanx-distal',
  'index-finger-tip',
  'middle-finger-metacarpal',
  'middle-finger-phalanx-proximal',
  'middle-finger-tip',
  'pinky-finger-metacarpal',
  'pinky-finger-tip',
  'wrist',
  'palm',
];

for (const side of ['left', 'right']) {
  const file = `public/models/hands/${side}.glb`;
  const { version, json } = parseGLB(file);
  console.log(`\n=== ${side}.glb  version ${version}  nodes ${json.nodes.length} ===`);
  const nodes = json.nodes;
  const byName = new Map();
  nodes.forEach((n, i) => n.name && byName.set(n.name, { i, n }));
  for (const name of targets) {
    const found = byName.get(name);
    if (!found) continue;
    const { i, n } = found;
    const t = n.translation ?? [0, 0, 0];
    console.log(
      `${String(i).padStart(3)} ${name.padEnd(38)} t=[${t.map((v) => v.toFixed(4)).join(', ')}] children=${(n.children ?? []).length}`,
    );
  }
  // also print any node names containing 'armature'/'root'
  for (const [name, { i, n }] of byName) {
    if (/armature|root|hand|wrist/i.test(name) && !targets.includes(name)) {
      const t = n.translation ?? [0, 0, 0];
      console.log(`  other ${String(i).padStart(3)} ${name.padEnd(30)} t=[${t.map((v) => v.toFixed(3)).join(', ')}]`);
    }
  }
}
