import * as THREE from 'three';
const presets = {
  default: { pos: [1.6, 2.25, 3.35], target: [0.0, 0.24, 0.05] },
  closeup: { pos: [0.25, 1.35, 2.25], target: [-0.03, 0.36, 0] },
  top: { pos: [1.7, 3.2, 2.0], target: [0, 0.24, 0] },
};
const cams = {};
for (const [name, p] of Object.entries(presets)) {
  const cam = new THREE.PerspectiveCamera(43, 16 / 9, 0.1, 60);
  cam.position.set(...p.pos);
  cam.lookAt(new THREE.Vector3(...p.target));
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  cams[name] = cam;
}
function pt(cam, v) {
  const q = new THREE.Vector3(...v).project(cam);
  return `${((q.x + 1) / 2 * 100).toFixed(1)}%,${((-q.y + 1) / 2 * 100).toFixed(1)}%`;
}
const candidates = [];
for (const x of [0.6, 0.8, 1.0, 1.2, 1.45]) {
  for (const z of [0.8, 0.95, 1.1, 1.25]) {
    candidates.push([x, 0.65, z]);
  }
}
console.log('candidate          default        closeup        top');
for (const c of candidates) {
  console.log(
    `[${c[0]}, ${c[2]}]`.padEnd(18) +
      pt(cams.default, c).padEnd(15) +
      pt(cams.closeup, c).padEnd(15) +
      pt(cams.top, c),
  );
}
