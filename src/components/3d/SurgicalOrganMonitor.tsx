import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { RoundedBox } from '@react-three/drei';
import { SkeletonUtils } from 'three-stdlib';
import * as THREE from 'three';
import { ANATOMY_ORGANS } from '../../data/anatomy';
import type { SurgicalInstrumentId } from '../../data/surgicalInstruments';
import {
  SURGICAL_PHASES,
  getPhaseFraction,
  getProcedureSnapshot,
} from '../../simulation/procedure';
import type { SurgicalFieldState } from '../../simulation/fieldState';
import { deriveVitals, type LiveVitals } from '../../simulation/vitals';
import { getOrganicBumpTexture } from '../../utils/textures';
import { playCue } from '../../utils/audio';

const SMALL_INTESTINE_NAMES = new Set(['duodenum', 'jejunum', 'ileum']);
const LARGE_INTESTINE_NAMES = new Set([
  'appendix',
  'ascending-colon',
  'transverse-colon',
  'descending-colon',
  'rectum',
  'mesocolic-taenia',
  'omental-taenia',
]);

type MonitorOrganId = 'small_intestine' | 'large_intestine' | 'liver' | 'stomach';

const MONITOR_ORGANS: Array<{
  id: MonitorOrganId;
  filter?: 'small' | 'large';
}> = [
  { id: 'liver' },
  { id: 'stomach' },
  { id: 'large_intestine', filter: 'large' },
  { id: 'small_intestine', filter: 'small' },
];

function organMaterial(organId: MonitorOrganId, meshName: string): THREE.MeshPhysicalMaterial {
  const lower = meshName.toLowerCase();
  let color = '#cf8c74';
  let roughness = 0.4;
  let clearcoat = 0.45;

  if (organId === 'liver') {
    if (lower.includes('gallbladder') || lower.includes('cystic') || lower.includes('biliary')) {
      color = '#2f7d46';
    } else if (lower.includes('portal') || lower.includes('vein')) {
      color = '#3b78c9';
    } else if (lower.includes('artery')) {
      color = '#b52b29';
    } else {
      color = '#7e2c22';
    }
    roughness = 0.33;
    clearcoat = 0.5;
  } else if (organId === 'stomach') {
    if (lower.includes('spleen')) color = '#6b2c7e';
    else if (lower.includes('pancreas')) color = '#d5a24a';
    else if (lower.includes('artery') || lower.includes('trunk')) color = '#b52b29';
    else color = '#cc7d68';
    roughness = 0.41;
    clearcoat = 0.38;
  } else if (organId === 'large_intestine') {
    color = '#b46a58';
    roughness = 0.45;
    clearcoat = 0.34;
  } else {
    color = '#db9b83';
    roughness = 0.42;
    clearcoat = 0.4;
  }

  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.015,
    clearcoat,
    clearcoatRoughness: 0.32,
    sheen: 0.32,
    sheenColor: new THREE.Color('#ffd8cc'),
    bumpMap: getOrganicBumpTexture(),
    bumpScale: 0.0014,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#120302'),
    emissiveIntensity: 0.22,
  });
}

function buildOrganScene(
  groups: Array<{ root: THREE.Object3D; id: MonitorOrganId }>,
): {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  target: THREE.WebGLRenderTarget;
  center: THREE.Vector3;
  distance: number;
  materials: THREE.Material[];
} {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#190705');

  const root = new THREE.Group();
  const materials = new Set<THREE.Material>();
  const materialCache = new Map<string, THREE.MeshPhysicalMaterial>();

  for (const { root: organRoot, id } of groups) {
    const info = ANATOMY_ORGANS[id];
    organRoot.position.fromArray(info.position);
    organRoot.scale.setScalar(info.scale);
    organRoot.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const name = mesh.name.toLowerCase();
      const filter = MONITOR_ORGANS.find((entry) => entry.id === id)?.filter;
      if (filter === 'small') mesh.visible = SMALL_INTESTINE_NAMES.has(name);
      if (filter === 'large') mesh.visible = LARGE_INTESTINE_NAMES.has(name);
      if (!mesh.visible) return;
      const key = `${id}:${name}`;
      let material = materialCache.get(key);
      if (!material) {
        material = organMaterial(id, name);
        materialCache.set(key, material);
        materials.add(material);
      }
      mesh.material = material;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
    });
    root.add(organRoot);
  }

  scene.add(root);
  root.updateMatrixWorld(true);

  // Frame only the meshes that are actually visible (the small and large
  // intestine share one GLB file, but never appear at the same time).
  const bounds = new THREE.Box3();
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh || !obj.visible) return;
    bounds.expandByObject(obj);
  });
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());

  const fov = 39;
  const aspect = 16 / 9;
  const tan = Math.tan((fov * Math.PI) / 360);
  const distance = Math.max(size.y / (2 * tan), size.x / (2 * tan * aspect)) * 1.18;

  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.01, 8);
  camera.position.set(center.x, center.y, center.z + distance);
  camera.lookAt(center);

  scene.add(new THREE.AmbientLight('#ffd9c9', 1.45));
  scene.add(new THREE.HemisphereLight('#fff0e4', '#2e0b07', 1.55));

  const keyLight = new THREE.DirectionalLight('#fff5e8', 3.2);
  keyLight.position.set(0.5, 1.3, 1.6);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#8ccfff', 1.25);
  fillLight.position.set(-1.3, 0.4, 0.7);
  scene.add(fillLight);

  const rimLight = new THREE.PointLight('#ff8d61', 2.4, 2.4, 1.8);
  rimLight.position.set(0.1, center.y + 0.35, center.z - 0.55);
  scene.add(rimLight);

  const target = new THREE.WebGLRenderTarget(640, 360, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
  });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  target.texture.anisotropy = 4;

  return { scene, camera, target, center, distance, materials: [...materials] };
}

/** One P-QRS-T cycle sampled at 0..1, for the moving monitor trace. */
function ecgSample(u: number): number {
  if (u < 0.1) return Math.sin((u / 0.1) * Math.PI) * 7;
  if (u < 0.2) return 0;
  if (u < 0.24) return -Math.sin(((u - 0.2) / 0.04) * Math.PI) * 10;
  if (u < 0.3) return Math.sin(((u - 0.24) / 0.06) * Math.PI) * 34;
  if (u < 0.36) return -Math.sin(((u - 0.3) / 0.06) * Math.PI) * 9;
  if (u < 0.44) return 0;
  if (u < 0.6) return Math.sin(((u - 0.44) / 0.16) * Math.PI) * 10;
  return 0;
}

function drawOverlay(
  canvas: HTMLCanvasElement,
  phaseLabel: string,
  phaseIndex: number,
  phaseCount: number,
  instrument: SurgicalInstrumentId | null,
  progress: number,
  completed: boolean,
  blink: boolean,
  vitals: LiveVitals,
  field: SurgicalFieldState,
  time: number,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Endoscopic vignette.
  const vignette = ctx.createRadialGradient(w * 0.5, h * 0.48, h * 0.18, w * 0.5, h * 0.5, h * 0.74);
  vignette.addColorStop(0, 'rgba(6, 2, 1, 0)');
  vignette.addColorStop(0.62, 'rgba(6, 2, 1, 0.08)');
  vignette.addColorStop(1, 'rgba(4, 1, 0, 0.72)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  // Thin scanlines keep it reading as a live video feed.
  ctx.fillStyle = 'rgba(255, 244, 232, 0.022)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);

  // The operative mark is drawn on the organ feed itself. It is driven by the
  // active instrument, so every clinical case (with its own step order) shows
  // the right action on the monitor.
  const markX = w * 0.5;
  const markY = h * 0.54;
  const p = completed ? 1 : Math.max(0, Math.min(1, progress / 100));
  const maxLen = w * 0.3;

  const drawOpenWound = (spread = field.exposure) => {
    const open = maxLen;
    ctx.strokeStyle = 'rgba(46, 5, 4, 0.92)';
    ctx.lineWidth = 20 + spread * 3;
    ctx.beginPath();
    ctx.moveTo(-open * 0.5, 0);
    ctx.lineTo(open * 0.5, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160, 52, 44, 0.9)';
    ctx.lineWidth = 13 + spread * 2;
    ctx.beginPath();
    ctx.moveTo(-open * 0.5, 0);
    ctx.lineTo(open * 0.5, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 166, 150, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-open * 0.5, -8);
    ctx.lineTo(open * 0.5, -8);
    ctx.stroke();
    return open;
  };

  ctx.save();
  ctx.translate(markX, markY);
  ctx.rotate(-0.09);
  ctx.lineCap = 'round';

  if (completed || instrument === 'gauze') {
    // Sterile dressing closes the field. During the gauze step it slides in.
    const grow = completed ? 1 : 0.2 + p * 0.8;
    if (!completed) {
      ctx.strokeStyle = `rgba(58, 6, 5, ${0.5 * (1 - p)})`;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(-maxLen * 0.5, 0);
      ctx.lineTo(maxLen * 0.5, 0);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(20, 8, 6, 0.32)';
    ctx.beginPath();
    ctx.roundRect(-maxLen * 0.42 * grow + 4, -38 + 5, maxLen * 0.84 * grow, 76, 14);
    ctx.fill();
    ctx.fillStyle = 'rgba(232, 240, 240, 0.96)';
    ctx.beginPath();
    ctx.roundRect(-maxLen * 0.42 * grow, -38, maxLen * 0.84 * grow, 76, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(184, 198, 201, 0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (grow > 0.5) {
      ctx.strokeStyle = 'rgba(206, 216, 218, 0.85)';
      ctx.lineWidth = 1.4;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(-maxLen * 0.4 * grow, i * 14);
        ctx.lineTo(maxLen * 0.4 * grow, i * 14 - 3);
        ctx.stroke();
      }
      ctx.fillStyle = '#5f757a';
      ctx.font = 'bold 15px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('STERIL BOG‘LAM', 0, 6);
      ctx.textAlign = 'left';
    }
  } else if (instrument === 'scalpel') {
    // Scalpel opening the abdominal wall.
    const open = maxLen * (0.26 + 0.74 * p);
    ctx.strokeStyle = 'rgba(58, 6, 5, 0.9)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-open * 0.5, 0);
    ctx.lineTo(open * 0.5, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(206, 92, 76, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-open * 0.5, 0);
    ctx.lineTo(open * 0.5, 0);
    ctx.stroke();
    // Bright scalpel edge at the advancing end of the cut.
    ctx.fillStyle = 'rgba(240, 250, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(open * 0.5, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(90, 14, 10, ${0.16 + field.bleed * 0.34})`;
    ctx.beginPath();
    ctx.ellipse(0, 7, open * 0.48 * (0.7 + field.bleed * 0.5), 6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (instrument === 'retractor') {
    // Open wound held apart by two small retractors.
    const open = drawOpenWound(0.4 + field.exposure * 0.6);
    const spread = 0.5 + field.exposure * 0.28;
    ctx.strokeStyle = 'rgba(232, 166, 150, 0.85)';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo((open * spread - 8) * side, -9);
      ctx.lineTo((open * spread + 6) * side, -18);
      ctx.stroke();
      ctx.fillStyle = '#c8d6da';
      ctx.beginPath();
      ctx.roundRect((open * spread + 2) * side - 5, -27, 10, 16, 3);
      ctx.fill();
    }
  } else if (instrument === 'needle_holder') {
    // Six separate bites tighten the wound line, with a small knot per stitch.
    const closure = getPhaseFraction('closure');
    const open = maxLen;
    const gap = 18 * (1 - closure * 0.82);
    ctx.strokeStyle = 'rgba(46, 5, 4, 0.9)';
    ctx.lineWidth = gap;
    ctx.beginPath();
    ctx.moveTo(-open * 0.5, 0);
    ctx.lineTo(open * 0.5, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(168, 60, 50, 0.8)';
    ctx.lineWidth = Math.max(2, gap * 0.4);
    ctx.beginPath();
    ctx.moveTo(-open * 0.5, 0);
    ctx.lineTo(open * 0.5, 0);
    ctx.stroke();
    const stitches = 6;
    const done = closure * stitches;
    for (let i = 0; i < stitches; i++) {
      if (i > done) break;
      const sx = -open * 0.5 + (open * (i + 0.5)) / stitches;
      const alpha = Math.min(1, (done - i) * 1.6);
      ctx.strokeStyle = `rgba(214, 239, 246, ${0.55 + alpha * 0.4})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sx - 5, -9);
      ctx.quadraticCurveTo(sx, 2, sx + 5, 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx + 5, -9);
      ctx.quadraticCurveTo(sx, 2, sx - 5, 9);
      ctx.stroke();
      if (alpha > 0.7) {
        ctx.fillStyle = `rgba(214, 239, 246, ${alpha})`;
        ctx.beginPath();
        ctx.arc(sx + 5, 9, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (instrument === 'hemostat') {
    // Bleeding point being controlled by the clamp.
    drawOpenWound(field.exposure);
    const bleed = Math.max(0.04, field.bleed);
    ctx.fillStyle = `rgba(104, 20, 16, ${0.62 * bleed})`;
    ctx.beginPath();
    ctx.ellipse(0, -1, 12 + bleed * 10, 6 + bleed * 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.rotate(-0.22);
    ctx.fillStyle = '#cdd9dd';
    ctx.fillRect(-2.2, -26, 4.4, 22);
    ctx.rotate(0.44);
    ctx.fillRect(-2.2, -26, 4.4, 22);
    ctx.restore();
  } else if (instrument === 'forceps' || instrument === 'scissors') {
    // Tissue being lifted / parted by the jaws.
    drawOpenWound(field.exposure);
    const spread = (instrument === 'scissors' ? 24 : 17) * (0.3 + p * 0.7);
    ctx.fillStyle = 'rgba(198, 122, 106, 0.92)';
    ctx.beginPath();
    ctx.ellipse(-spread, -5, 13, 7, -0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(spread, -5, 13, 7, 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(223, 236, 240, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.lineTo(0, -20 - p * 8);
    ctx.stroke();
  } else {
    // Generic open field (for any other instrument order).
    drawOpenWound(field.exposure);
    if (field.bleed > 0.05 && !completed) {
      ctx.fillStyle = `rgba(104, 20, 16, ${0.5 * field.bleed})`;
      ctx.beginPath();
      ctx.ellipse(0, 5, 12 + field.bleed * 12, 6 + field.bleed * 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Top status bar with the live patient status.
  ctx.fillStyle = 'rgba(4, 12, 14, 0.62)';
  ctx.fillRect(28, 24, 548, 50);
  ctx.fillStyle = blink ? '#ff5a4f' : '#a5322c';
  ctx.beginPath();
  ctx.arc(52, 49, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e7f6f7';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('QORIN BO‘SHLIG‘I · LIVE', 72, 58);
  ctx.fillStyle = '#8fd8de';
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText('LAPAROSKOPIK KAMERA', 72, 90);

  // Patient status pill.
  ctx.fillStyle = 'rgba(4, 12, 14, 0.72)';
  ctx.fillRect(430, 30, 140, 38);
  const pulseAlpha = 0.55 + Math.sin(time * 4) * 0.25;
  ctx.fillStyle = vitals.statusColor;
  ctx.globalAlpha = pulseAlpha;
  ctx.beginPath();
  ctx.arc(450, 49, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = vitals.statusColor;
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText(vitals.statusLabel.toUpperCase(), 466, 55);

  ctx.fillStyle = 'rgba(4, 12, 14, 0.62)';
  ctx.fillRect(w - 276, 24, 248, 50);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#cfecef';
  ctx.font = 'bold 19px monospace';
  ctx.fillText('OR-2  ·  4K', w - 48, 56);
  ctx.textAlign = 'left';

  // Moving ECG trace above the vitals strip.
  const ecgX = 28;
  const ecgY = h - 150;
  const ecgW = w - 56;
  const ecgH = 52;
  ctx.fillStyle = 'rgba(4, 12, 14, 0.58)';
  ctx.fillRect(ecgX, ecgY, ecgW, ecgH);
  ctx.strokeStyle = 'rgba(94, 230, 176, 0.14)';
  ctx.lineWidth = 1;
  for (let gx = ecgX; gx < ecgX + ecgW; gx += 34) {
    ctx.beginPath();
    ctx.moveTo(gx, ecgY);
    ctx.lineTo(gx, ecgY + ecgH);
    ctx.stroke();
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(ecgX, ecgY, ecgW, ecgH);
  ctx.clip();
  const beatsVisible = 7;
  const beatSpread = ecgW / beatsVisible;
  const wobble = vitals.rhythm === 'irregular' ? Math.sin(time * 9) * 3 : 0;
  ctx.strokeStyle = vitals.status === 'critical' ? '#ff8080' : '#5ee6b0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let px = 0; px <= ecgW; px += 2) {
    const u = (px / beatSpread + vitals.pulse * 6) % 1;
    const jitter = vitals.status === 'critical' ? (Math.sin(px * 0.9 + time * 12) * 1.6) : 0;
    const y = ecgY + ecgH * 0.62 - ecgSample(u) * 0.9 + wobble + jitter;
    if (px === 0) ctx.moveTo(ecgX + px, y);
    else ctx.lineTo(ecgX + px, y);
  }
  ctx.stroke();
  ctx.restore();

  // Bottom vitals strip.
  ctx.fillStyle = 'rgba(4, 12, 14, 0.66)';
  ctx.fillRect(28, h - 88, w - 56, 58);
  const trendMark = vitals.trend === 'rising' ? '▲' : vitals.trend === 'falling' ? '▼' : '•';
  ctx.fillStyle = '#5ee6b0';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('YURAK', 50, h - 56);
  ctx.font = 'bold 26px monospace';
  ctx.fillText(`${vitals.hr}`, 50, h - 36);
  ctx.fillStyle = '#6ecbff';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('SpO₂', 168, h - 56);
  ctx.font = 'bold 26px monospace';
  ctx.fillText(`${vitals.spo2}%`, 168, h - 36);
  ctx.fillStyle = '#e7f6f7';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('QON BOSIMI', 286, h - 56);
  ctx.font = 'bold 24px monospace';
  ctx.fillText(`${vitals.bpSys}/${vitals.bpDia}`, 286, h - 36);
  ctx.fillStyle = '#ffcf8a';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('HARORAT', 468, h - 56);
  ctx.font = 'bold 24px monospace';
  ctx.fillText(`${vitals.temp.toFixed(1)}°`, 468, h - 36);
  ctx.fillStyle = '#8fd8de';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText(trendMark, 640, h - 36);

  // Operative-field condition on the same live strip, so the monitor explains
  // why the numbers are moving (bleeding, exposure, cleanliness, trauma).
  ctx.textAlign = 'right';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px Arial, sans-serif';
  ctx.fillText(
    `QON ${Math.round(field.bleed * 100)}% · KO‘RINISH ${Math.round(field.exposure * 100)}% · TOZALIK ${Math.round(
      field.cleanliness * 100,
    )}% · SHIKAST ${Math.round(field.trauma * 100)}%`,
    w - 50,
    h - 72,
  );

  // Phase / progress on the right.
  ctx.textAlign = 'right';
  ctx.fillStyle = completed ? '#7ef0b5' : '#ffd27d';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText(
    completed
      ? 'OPERATSIYA YAKUNLANDI'
      : `BOSQICH ${Math.min(phaseIndex + 1, Math.max(1, phaseCount))}/${Math.max(1, phaseCount)}`,
    w - 50,
    h - 56,
  );
  ctx.fillStyle = '#f4fafa';
  ctx.font = 'bold 21px Arial, sans-serif';
  ctx.fillText(completed ? 'Bemor barqaror' : phaseLabel, w - 50, h - 33);
  ctx.textAlign = 'left';

  // Slim progress bar.
  const barX = 28;
  const barY = h - 20;
  const barW = w - 56;
  ctx.fillStyle = 'rgba(160, 210, 215, 0.22)';
  ctx.fillRect(barX, barY, barW, 4);
  const pct = completed ? 1 : Math.max(0, Math.min(1, progress / 100));
  ctx.fillStyle = completed ? '#5ee6b0' : '#63d8e4';
  ctx.fillRect(barX, barY, barW * pct, 4);
}

function OrganFeed() {
  const intestines = useGLTF(ANATOMY_ORGANS.small_intestine.modelUrl);
  const liver = useGLTF(ANATOMY_ORGANS.liver.modelUrl);
  const stomach = useGLTF(ANATOMY_ORGANS.stomach.modelUrl);

  const rig = useMemo(() => {
    const groups: Array<{ root: THREE.Object3D; id: MonitorOrganId }> = [
      { root: SkeletonUtils.clone(liver.scene), id: 'liver' },
      { root: SkeletonUtils.clone(stomach.scene), id: 'stomach' },
      { root: SkeletonUtils.clone(intestines.scene), id: 'large_intestine' },
      { root: SkeletonUtils.clone(intestines.scene), id: 'small_intestine' },
    ];
    const built = buildOrganScene(groups);

    // Endoscopic HUD drawn in screen space, attached to the monitor camera.
    const overlayCanvas = document.createElement('canvas');
    overlayCanvas.width = 1024;
    overlayCanvas.height = 576;
    const overlayTexture = new THREE.CanvasTexture(overlayCanvas);
    overlayTexture.colorSpace = THREE.SRGBColorSpace;
    const overlayMaterial = new THREE.MeshBasicMaterial({
      map: overlayTexture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const overlay = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), overlayMaterial);
    overlay.renderOrder = 100;
    overlay.frustumCulled = false;
    overlay.position.set(0, 0, -0.06);
    const visibleHeight = 2 * 0.06 * Math.tan((built.camera.fov * Math.PI) / 360);
    overlay.scale.set(visibleHeight * built.camera.aspect, visibleHeight, 1);
    built.camera.add(overlay);
    built.scene.add(built.camera);

    return { ...built, overlayCanvas, overlayTexture, overlayMaterial, overlay };
  }, [intestines.scene, liver.scene, stomach.scene]);

  useEffect(
    () => () => {
      // Geometries belong to the cached GLB scenes, so only dispose the
      // materials and textures created for this monitor.
      rig.materials.forEach((material) => material.dispose());
      rig.target.dispose();
      rig.overlayTexture.dispose();
      rig.overlayMaterial.dispose();
      rig.overlay.geometry.dispose();
    },
    [rig],
  );

  const lastRender = useRef(0);
  const lastOverlay = useRef(0);
  const lastPulse = useRef(0);

  useFrame(({ gl, clock }) => {
    const now = clock.elapsedTime;
    const { camera, scene, target, center, distance } = rig;

    // Gentle laparoscopic camera drift; never enough to disorient the pupil.
    camera.position.x = center.x + Math.sin(now * 0.17) * distance * 0.035;
    camera.position.y = center.y + Math.sin(now * 0.23 + 1.4) * distance * 0.02;
    camera.position.z = center.z + distance;
    camera.lookAt(
      center.x + Math.sin(now * 0.11) * 0.012,
      center.y + Math.cos(now * 0.19) * 0.008,
      center.z,
    );

    if (now - lastOverlay.current > 0.2) {
      lastOverlay.current = now;
      const procedure = getProcedureSnapshot();
      const phase = SURGICAL_PHASES[
        Math.min(procedure.phaseIndex, SURGICAL_PHASES.length - 1)
      ];
      const vitals = deriveVitals(procedure, performance.now());
      // Soft monitor beep on each heartbeat; the settings toggle gates it.
      if (vitals.pulse < lastPulse.current - 0.05 && !procedure.completed) {
        playCue('monitor', 0.32);
      }
      lastPulse.current = vitals.pulse;
      drawOverlay(
        rig.overlayCanvas,
        procedure.completed ? 'Operatsiya yakunlandi' : phase.label,
        procedure.phaseIndex,
        SURGICAL_PHASES.length,
        phase.instrument,
        procedure.progress,
        procedure.completed,
        Math.floor(now * 2) % 2 === 0,
        vitals,
        procedure.field,
        now,
      );
      rig.overlayTexture.needsUpdate = true;
    }

    if (now - lastRender.current < 1 / 24) return;
    lastRender.current = now;
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(null);
  });

  return (
    <mesh position={[0, 0, 0.045]}>
      <planeGeometry args={[0.94, 0.529]} />
      <meshBasicMaterial color="#ffffff" toneMapped={false} map={rig.target.texture} />
    </mesh>
  );
}

function MonitorStand() {
  const steel = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#bcc9ce', metalness: 0.9, roughness: 0.25 }),
    [],
  );
  const dark = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1a2226', roughness: 0.72, metalness: 0.35 }),
    [],
  );
  const rubber = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#0d1214', roughness: 0.9 }),
    [],
  );
  useEffect(
    () => () => {
      steel.dispose();
      dark.dispose();
      rubber.dispose();
    },
    [steel, dark, rubber],
  );

  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const struts = useMemo(() => {
    const make = (
      a: [number, number, number],
      b: [number, number, number],
      radius: number,
    ) => {
      const start = new THREE.Vector3(...a);
      const end = new THREE.Vector3(...b);
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const direction = end.clone().sub(start);
      const length = direction.length();
      const quaternion = new THREE.Quaternion().setFromUnitVectors(up, direction.normalize());
      return { mid, length, quaternion, radius };
    };
    return [
      make([0, 1.48, 0], [-0.2, 1.8, -0.13], 0.022),
      make([-0.2, 1.8, -0.13], [-0.4, 1.89, -0.29], 0.019),
      make([-0.2, 1.8, -0.13], [-0.12, 1.62, -0.05], 0.014),
      make([0, 0.42, 0], [0, 1.55, 0], 0.03),
    ];
  }, [up]);

  const legs = [0, 1, 2, 3, 4];
  return (
    <group position={[1.55, -0.9, 0.9]}>
      {legs.map((index) => {
        const angle = (index / legs.length) * Math.PI * 2;
        const x = Math.cos(angle);
        const z = Math.sin(angle);
        return (
          <group key={`leg-${index}`}>
            <mesh
              position={[x * 0.17, 0.075, z * 0.17]}
              rotation={[0, -angle, Math.PI / 2]}
              castShadow
              material={steel}
            >
              <cylinderGeometry args={[0.018, 0.025, 0.34, 10]} />
            </mesh>
            <mesh position={[x * 0.34, 0.03, z * 0.34]} material={rubber} castShadow>
              <sphereGeometry args={[0.04, 12, 10]} />
            </mesh>
            <mesh position={[x * 0.34, 0.1, z * 0.34]} material={steel}>
              <cylinderGeometry args={[0.012, 0.012, 0.1, 8]} />
            </mesh>
          </group>
        );
      })}
      <mesh position={[0, 0.12, 0]} material={dark} castShadow>
        <cylinderGeometry args={[0.075, 0.1, 0.16, 18]} />
      </mesh>
      {struts.map((strut, index) => (
        <mesh
          key={`strut-${index}`}
          position={strut.mid}
          quaternion={[strut.quaternion.x, strut.quaternion.y, strut.quaternion.z, strut.quaternion.w]}
          material={steel}
          castShadow
        >
          <cylinderGeometry args={[strut.radius, strut.radius, strut.length, 12]} />
        </mesh>
      ))}
      <mesh position={[-0.2, 1.8, -0.13]} material={dark} castShadow>
        <sphereGeometry args={[0.05, 14, 12]} />
      </mesh>
      <mesh position={[-0.4, 1.89, -0.29]} material={dark} castShadow>
        <sphereGeometry args={[0.045, 12, 10]} />
      </mesh>
      <mesh position={[-0.42, 1.9, -0.31]} material={steel} castShadow>
        <boxGeometry args={[0.1, 0.12, 0.07]} />
      </mesh>
    </group>
  );
}

export function SurgicalOrganMonitor() {
  return (
    <group>
      <group position={[1.15, 1.24, 0.6]} rotation={[-0.3, 0.17, 0]}>
        <RoundedBox args={[1.03, 0.65, 0.06]} radius={0.022} smoothness={4} castShadow>
          <meshStandardMaterial color="#121a1e" roughness={0.52} metalness={0.45} />
        </RoundedBox>
        <RoundedBox args={[0.985, 0.585, 0.012]} radius={0.01} smoothness={3} position={[0, 0, 0.034]}>
          <meshStandardMaterial color="#040708" roughness={0.42} metalness={0.2} />
        </RoundedBox>
        <Suspense fallback={null}>
          <OrganFeed />
        </Suspense>
        <mesh position={[0, -0.298, 0.04]}>
          <boxGeometry args={[0.23, 0.016, 0.004]} />
          <meshStandardMaterial color="#2b373b" roughness={0.55} />
        </mesh>
        <mesh position={[0.45, -0.297, 0.041]}>
          <sphereGeometry args={[0.008, 10, 8]} />
          <meshStandardMaterial color="#4bff9a" emissive="#3cff8c" emissiveIntensity={2.4} />
        </mesh>
        <mesh position={[0, 0.327, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 0.08, 10]} />
          <meshStandardMaterial color="#1d292e" roughness={0.6} metalness={0.4} />
        </mesh>
      </group>
      <MonitorStand />
    </group>
  );
}

useGLTF.preload(ANATOMY_ORGANS.small_intestine.modelUrl);
useGLTF.preload(ANATOMY_ORGANS.liver.modelUrl);
useGLTF.preload(ANATOMY_ORGANS.stomach.modelUrl);
