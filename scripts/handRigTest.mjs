import fs from 'node:fs';
import * as THREE from 'three';

function parseGLB(file) {
  const buf = fs.readFileSync(file);
  let offset = 12;
  const length = buf.readUInt32LE(8);
  let json = null;
  while (offset < length) {
    const chunkLength = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    const data = buf.subarray(offset + 8, offset + 8 + chunkLength);
    if (chunkType === 0x4e4f534a) json = JSON.parse(data.toString('utf8').replace(/\0+$/g, ''));
    offset += 8 + chunkLength;
  }
  return json;
}

const CHAINS = [
  ['index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip'],
  ['middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip'],
  ['ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip'],
  ['pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'],
];

for (const side of ['left', 'right']) {
  const json = parseGLB(`public/models/hands/${side}.glb`);
  const byName = new Map();
  json.nodes.forEach((n) => n.name && byName.set(n.name, n));
  const palmSign = side === 'left' ? 1 : -1;
  const axis = new THREE.Vector3(0, 0, palmSign);
  const curl = 1;

  console.log(`\n=== ${side} hand: full curl (axis z*${palmSign}) ===`);
  const tips = [];
  for (const chain of CHAINS) {
    const pos = chain.map((n) => new THREE.Vector3(...(byName.get(n)?.translation ?? [0, 0, 0])));
    const bindTip = pos[pos.length - 1].clone();
    const jointAngles = [0, curl * 0.92, curl * 1.05, curl * 0.72, 0];
    for (let j = 1; j < pos.length - 1; j++) {
      const q = new THREE.Quaternion().setFromAxisAngle(axis, jointAngles[j]);
      const pivot = pos[j].clone();
      for (let m = j; m < pos.length; m++) {
        pos[m].sub(pivot).applyQuaternion(q).add(pivot);
      }
    }
    const tip = pos[pos.length - 1];
    const delta = tip.clone().sub(bindTip);
    tips.push(tip);
    console.log(
      `${chain[0].split('-')[0].padEnd(7)} bindTip=[${bindTip.toArray().map((v) => v.toFixed(3)).join(',')}] ` +
        `curledTip=[${tip.toArray().map((v) => v.toFixed(3)).join(',')}] ` +
        `delta=[${delta.toArray().map((v) => v.toFixed(3)).join(',')}]`,
    );
  }
  // minimum fingertip separation after curl
  let minSep = Infinity;
  for (let i = 0; i < tips.length; i++)
    for (let j = i + 1; j < tips.length; j++) minSep = Math.min(minSep, tips[i].distanceTo(tips[j]));
  console.log(`min fingertip separation after full curl: ${minSep.toFixed(3)} (bind-space units)`);
  const meanDeltaX = tips.reduce((s, t, i) => s + (t.x - new THREE.Vector3(...(byName.get(CHAINS[i][4])?.translation ?? [0, 0, 0])).x), 0) / tips.length;
  console.log(`mean tip delta X: ${meanDeltaX.toFixed(3)} -> palm side expected ${palmSign > 0 ? '+X' : '-X'}`);
  console.log(`direction check: ${meanDeltaX * palmSign > 0 ? 'PASS (curls toward palm side)' : 'FAIL (curls away from palm)'}`);
}
