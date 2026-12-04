import * as THREE from 'three';

const boxes = {
  patient: [[-0.928, 0.191, -0.368], [0.968, 0.479, 0.368]],
  table: [[-1.5, -0.93, -0.55], [1.6, 0.42, 0.55]],
  lamp: [[-0.9, 1.6, -0.9], [0.9, 4.7, 0.9]],
  trainTable: [[1.7, -0.93, 1.0], [3.75, 0.4, 2.1]],
  monitor: [[2.0, -0.93, -2.6], [3.1, 1.0, -1.5]],
  anesthesia: [[-3.2, -0.93, -3.1], [-1.5, 1.2, -1.7]],
  prepTable: [[-5.0, -0.93, -1.3], [-3.3, 0.8, 0.4]],
  mayo: [[0.9, -0.93, -1.25], [1.75, 0.7, -0.6]],
  organHeart: [[-0.53, 0.3, -0.08], [-0.41, 0.41, 0.03]],
};

function project(pos, target, aspect = 16 / 9, fov = 43) {
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 60);
  cam.position.set(...pos);
  cam.lookAt(new THREE.Vector3(...target));
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  const out = {};
  for (const [name, [mn, mx]] of Object.entries(boxes)) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const x of [mn[0], mx[0]]) for (const y of [mn[1], mx[1]]) for (const z of [mn[2], mx[2]]) {
      const v = new THREE.Vector3(x, y, z).project(cam);
      minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    }
    out[name] = { x: [minX, maxX].map((n) => +n.toFixed(2)), y: [minY, maxY].map((n) => +n.toFixed(2)) };
  }
  return out;
}

const views = {
  A: [[2.7, 2.5, 4.6], [0.05, 0.33, 0.15]],
  B: [[2.2, 2.4, 4.2], [0.0, 0.33, 0.12]],
  C: [[1.8, 2.2, 4.0], [-0.05, 0.35, 0.1]],
  D: [[2.4, 2.7, 3.8], [0.0, 0.3, 0.15]],
  E: [[1.0, 2.6, 4.4], [0.0, 0.3, 0.1]],
  F: [[0.55, 1.6, 3.1], [0.0, 0.33, 0.0]],
  G: [[0.3, 1.5, 2.7], [0.0, 0.34, 0.0]],
  H: [[0.9, 1.7, 2.6], [-0.1, 0.35, 0.0]],
  I: [[-0.05, 1.15, 1.35], [-0.35, 0.4, 0.0]],
  J: [[0.1, 1.25, 1.5], [-0.35, 0.42, 0.0]],
  K: [[-0.2, 1.05, 1.2], [-0.38, 0.4, 0.0]],
  L: [[2.0, 3.4, 2.2], [0.05, 0.2, 0.1]],
  M: [[1.4, 3.6, 2.0], [0.0, 0.2, 0.1]],
};

for (const [name, [pos, tgt]] of Object.entries(views)) {
  console.log(name, JSON.stringify(project(pos, tgt)));
}
