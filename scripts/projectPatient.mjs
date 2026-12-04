import * as THREE from 'three';

const presets = {
  default: { pos: [1.6, 2.25, 3.35], target: [0.0, 0.24, 0.05] },
  closeup: { pos: [0.25, 1.35, 2.25], target: [-0.03, 0.36, 0] },
  detail: { pos: [-0.2, 1.15, 0.9], target: [-0.25, 0.34, 0] },
  top: { pos: [1.7, 3.2, 2.0], target: [0.05, 0.2, 0.1] },
};

// Patient bbox (world) with generous organ/torso extents.
const min = new THREE.Vector3(-0.953, 0.162, -0.378);
const max = new THREE.Vector3(0.993, 0.464, 0.378);

for (const [name, p] of Object.entries(presets)) {
  const cam = new THREE.PerspectiveCamera(43, 16 / 9, 0.1, 60);
  cam.position.set(...p.pos);
  cam.lookAt(new THREE.Vector3(...p.target));
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (const x of [min.x, max.x])
    for (const y of [min.y, max.y])
      for (const z of [min.z, max.z]) {
        const v = new THREE.Vector3(x, y, z).project(cam);
        xmin = Math.min(xmin, v.x); xmax = Math.max(xmax, v.x);
        ymin = Math.min(ymin, v.y); ymax = Math.max(ymax, v.y);
      }
  const toPct = (v) => ((v + 1) / 2 * 100).toFixed(1);
  console.log(
    `${name.padEnd(8)} screen x ${toPct(xmin)}%..${toPct(xmax)}%  y ${toPct(ymin)}%..${toPct(ymax)}%  ` +
      `fits=${xmin > -1 && xmax < 1 && ymin > -1 && ymax < 1}`,
  );
}
