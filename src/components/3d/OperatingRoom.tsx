import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Grid, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import {
  getBrushedMetalTexture,
  getClinicalTileTexture,
  getMedicalFabricTexture,
  getSurgicalFloorTexture,
} from '../../utils/textures';

function SurgicalLamp({ y = 3.85 }: { y?: number }) {
  return (
    <group position={[0, y, -0.3]}>
      <mesh position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.045, 0.045, 1.35, 12]} />
        <meshStandardMaterial color="#9fb3c8" metalness={0.82} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.032, 0.032, 1.45, 10]} />
        <meshStandardMaterial color="#b9cad8" metalness={0.85} roughness={0.22} />
      </mesh>
      {[-0.58, 0.58].map((x) => (
        <group key={x} position={[x, -0.02, 0]} rotation={[0.12, 0, x < 0 ? 0.16 : -0.16]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.58, 0.45, 0.14, 32]} />
            <meshStandardMaterial color="#dce8f3" metalness={0.5} roughness={0.22} />
          </mesh>
          <mesh position={[0, -0.078, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.41, 32]} />
            <meshStandardMaterial color="#e8fbff" emissive="#c6f3ff" emissiveIntensity={2.1} />
          </mesh>
        </group>
      ))}
      <pointLight position={[0, -0.45, 0]} intensity={32} distance={10} color="#dff5ff" castShadow={false} />
    </group>
  );
}

function VitalMonitor() {
  const canvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    return c;
  }, []);

  const texture = useMemo(() => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [canvas]);

  useEffect(() => () => texture.dispose(), [texture]);

  const lastDraw = useRef(0);
  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    if (now - lastDraw.current < 0.09) return;
    lastDraw.current = now;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#04121c';
    ctx.fillRect(0, 0, 512, 320);

    ctx.strokeStyle = 'rgba(20, 83, 116, 0.35)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 320);
      ctx.stroke();
    }
    for (let y = 0; y < 320; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('TIBBIY MONITOR · SIMULYATSIYA', 18, 28);

    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const sweep = (now * 90) % 340;
    for (let x = 18; x < 350; x += 3) {
      if (Math.abs(x - 18 - sweep) < 10) continue;
      const phase = ((x + now * 60) % 72) / 72;
      let y = 110;
      if (phase > 0.15 && phase < 0.22) y -= 8;
      else if (phase >= 0.28 && phase < 0.33) y -= 52 * Math.sin(((phase - 0.28) / 0.05) * Math.PI);
      else if (phase >= 0.33 && phase < 0.37) y += 16;
      else if (phase > 0.48 && phase < 0.6) y -= 12 * Math.sin(((phase - 0.48) / 0.12) * Math.PI);
      if (x === 18) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 18; x < 350; x += 4) {
      const y = 215 + Math.sin(x * 0.09 + now * 4.2) * 18 + Math.sin(x * 0.18 + now * 8.4) * 6;
      if (x === 18) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('YURAK (HR)', 376, 72);
    ctx.font = 'bold 42px monospace';
    ctx.fillText('72', 376, 114);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('SpO2 %', 376, 165);
    ctx.font = 'bold 40px monospace';
    ctx.fillText('99', 376, 206);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('QON BOSIMI', 376, 250);
    ctx.font = 'bold 24px monospace';
    ctx.fillText('120/78', 376, 282);

    texture.needsUpdate = true;
  });

  return (
    <group position={[-4.2, 1.88, -3.2]} rotation={[0, 0.42, 0]}>
      <mesh castShadow>
        <boxGeometry args={[2.15, 1.36, 0.12]} />
        <meshStandardMaterial color="#0f1b30" metalness={0.55} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0, 0.065]}>
        <planeGeometry args={[1.98, 1.22]} />
        <meshBasicMaterial map={texture} />
      </mesh>
      <mesh position={[0, -1.12, 0]}>
        <cylinderGeometry args={[0.065, 0.075, 0.95, 12]} />
        <meshStandardMaterial color="#1f3452" metalness={0.65} />
      </mesh>
      <mesh position={[0, -2.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.2, 1.25, 0.78]} />
        <meshStandardMaterial color="#13223b" metalness={0.45} roughness={0.45} />
      </mesh>
    </group>
  );
}

function StorageCabinets({ metal }: { metal: THREE.Material }) {
  return (
    <group position={[-4.8, 0.45, -5.85]}>
      {/* Stainless medical supply storage cabinet */}
      <mesh castShadow receiveShadow material={metal}>
        <boxGeometry args={[2.4, 2.75, 0.72]} />
      </mesh>
      {[-0.58, 0.58].map((x) => (
        <group key={x} position={[x, 0.35, 0.37]}>
          <mesh>
            <planeGeometry args={[1.02, 1.55]} />
            <meshPhysicalMaterial color="#1e3a5f" roughness={0.18} metalness={0.2} transparent opacity={0.58} />
          </mesh>
          <mesh position={[x < 0 ? 0.4 : -0.4, 0, 0.03]}>
            <boxGeometry args={[0.03, 0.24, 0.04]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      ))}
      {[-0.68, -0.98].map((y) => (
        <mesh key={y} position={[0, y, 0.37]}>
          <boxGeometry args={[2.22, 0.24, 0.04]} />
          <meshStandardMaterial color="#1f3452" metalness={0.6} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function MedicalWallDisplay() {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#061326';
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, 492, 236);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('SURGIMOTION 3D · TIBBIY TA’LIM LAB', 28, 48);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '15px monospace';
      ctx.fillText('ANATOMIK MODUL: BODYPARTS3D + PBR RENDERING', 28, 86);
      ctx.fillText('KUZATUV: MEDIAPIPE 21 NUQTA (LOKAL)', 28, 114);
      ctx.fillStyle = '#34d399';
      ctx.fillText('HOLAT: TA’LIMIY SIMULYATSIYA TAYYOR', 28, 154);
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(28, 180, 456, 36);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(28, 180, 320, 36);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group position={[1.45, 2.35, -6.38]}>
      <mesh>
        <boxGeometry args={[4.4, 2.0, 0.08]} />
        <meshStandardMaterial color="#0d1b30" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, 0.045]}>
        <planeGeometry args={[4.2, 1.82]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}

function IvDripStand({ metal }: { metal: THREE.Material }) {
  return (
    <group position={[-2.95, -0.92, -2.35]}>
      <mesh position={[0, 0.04, 0]} castShadow material={metal}>
        <cylinderGeometry args={[0.32, 0.36, 0.08, 16]} />
      </mesh>
      <mesh position={[0, 1.5, 0]} castShadow material={metal}>
        <cylinderGeometry args={[0.025, 0.032, 2.95, 10]} />
      </mesh>
      <mesh position={[0.16, 2.75, 0]}>
        <capsuleGeometry args={[0.09, 0.18, 6, 12]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.65} roughness={0.15} transmission={0.35} />
      </mesh>
      <mesh position={[0.08, 2.92, 0]} rotation={[0, 0, Math.PI / 2]} material={metal}>
        <cylinderGeometry args={[0.015, 0.015, 0.24, 8]} />
      </mesh>
    </group>
  );
}

function MedicalEquipmentTrolley({ metal }: { metal: THREE.Material }) {
  return (
    <group position={[3.95, -0.42, -1.5]}>
      {/* Stainless instrument table + trays */}
      <mesh castShadow receiveShadow material={metal}>
        <boxGeometry args={[1.15, 0.08, 2.05]} />
      </mesh>
      {/* Medical Tray 1 */}
      <mesh position={[0, 0.06, -0.45]} castShadow material={metal}>
        <boxGeometry args={[0.72, 0.045, 0.54]} />
      </mesh>
      <mesh position={[0, 0.086, -0.45]}>
        <boxGeometry args={[0.64, 0.01, 0.46]} />
        <meshStandardMaterial color="#0ea5e9" roughness={0.5} />
      </mesh>
      {/* Medical Tray 2 */}
      <mesh position={[0, 0.06, 0.45]} castShadow material={metal}>
        <boxGeometry args={[0.72, 0.045, 0.54]} />
      </mesh>
      <mesh position={[0, 0.086, 0.45]}>
        <boxGeometry args={[0.64, 0.01, 0.46]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
      </mesh>
      {[-0.75, 0.75].map((z) => (
        <mesh key={z} position={[0, -0.3, z]} castShadow>
          <boxGeometry args={[0.95, 0.5, 0.06]} />
          <meshStandardMaterial color="#1f3552" metalness={0.55} roughness={0.38} />
        </mesh>
      ))}
    </group>
  );
}

function LegacyOperatingRoom({
  variant = 'coordination',
}: {
  variant?: 'coordination' | 'anatomy';
}) {
  const tileTex = useMemo(() => getClinicalTileTexture(), []);
  const metalMat = useMemo(() => {
    const bump = getBrushedMetalTexture();
    return new THREE.MeshStandardMaterial({
      color: '#b7c7d6',
      metalness: 0.85,
      roughness: 0.24,
      roughnessMap: bump,
      bumpMap: bump,
      bumpScale: 0.002,
    });
  }, []);

  return (
    <group>
      {/* Clinical tiled OR floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.92, 0]} receiveShadow>
        <planeGeometry args={[24, 24]} />
        <meshStandardMaterial map={tileTex} roughness={0.48} metalness={0.22} />
      </mesh>
      <Grid
        position={[0, -0.91, 0]}
        args={[24, 24]}
        cellSize={0.6}
        cellThickness={0.45}
        cellColor="#1b4260"
        sectionSize={3}
        sectionThickness={0.85}
        sectionColor="#2c6e8f"
        fadeDistance={20}
        fadeStrength={1.4}
        infiniteGrid={false}
      />

      {/* Clean paneled OR walls */}
      <mesh position={[0, 2.6, -6.5]} receiveShadow>
        <planeGeometry args={[24, 9]} />
        <meshStandardMaterial color="#0b1a30" roughness={0.82} metalness={0.08} />
      </mesh>
      <mesh position={[-8, 2.6, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[16, 9]} />
        <meshStandardMaterial color="#091529" roughness={0.85} />
      </mesh>
      <mesh position={[8, 2.6, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[16, 9]} />
        <meshStandardMaterial color="#091529" roughness={0.85} />
      </mesh>

      <MedicalWallDisplay />
      <StorageCabinets metal={metalMat} />
      <SurgicalLamp y={variant === 'anatomy' ? 4.35 : 3.65} />
      <VitalMonitor />
      <IvDripStand metal={metalMat} />
      <MedicalEquipmentTrolley metal={metalMat} />

      {variant === 'coordination' && (
        <>
          {/* Professional adjustable operating table */}
          <group position={[0, -0.08, 0]}>
            {/* Head pad */}
            <mesh position={[-2.55, 0.08, 0]} castShadow receiveShadow rotation={[0, 0, -0.04]}>
              <boxGeometry args={[1.18, 0.16, 1.28]} />
              <meshPhysicalMaterial color="#2b4a58" roughness={0.54} clearcoat={0.08} />
            </mesh>
            <mesh position={[-2.55, 0.18, 0]} castShadow>
              <boxGeometry args={[1.02, 0.035, 1.12]} />
              <meshPhysicalMaterial color="#496875" roughness={0.58} clearcoat={0.1} />
            </mesh>

            {/* Torso and pelvic mattress segments */}
            {[
              { x: -1.22, w: 1.42 },
              { x: 0.05, w: 1.18 },
              { x: 1.22, w: 1.28 },
            ].map((segment, index) => (
              <group key={segment.x}>
                <mesh position={[segment.x, 0.03, 0]} castShadow receiveShadow>
                  <boxGeometry args={[segment.w, 0.22, 1.36]} />
                  <meshPhysicalMaterial
                    color={index === 1 ? '#254553' : '#304f5b'}
                    roughness={0.5}
                    clearcoat={0.12}
                  />
                </mesh>
                <mesh position={[segment.x, -0.09, 0]} castShadow receiveShadow material={metalMat}>
                  <boxGeometry args={[segment.w + 0.08, 0.08, 1.48]} />
                </mesh>
              </group>
            ))}

            {/* Segmented leg sections */}
            {[
              { x: 2.32, w: 0.86, angle: -0.04 },
              { x: 3.08, w: 0.72, angle: -0.12 },
            ].map((segment) => (
              <group key={segment.x} position={[segment.x, 0, 0]} rotation={[0, 0, segment.angle]}>
                <mesh castShadow receiveShadow>
                  <boxGeometry args={[segment.w, 0.18, 1.28]} />
                  <meshPhysicalMaterial color="#315260" roughness={0.52} clearcoat={0.1} />
                </mesh>
                <mesh position={[0, -0.11, 0]} castShadow receiveShadow material={metalMat}>
                  <boxGeometry args={[segment.w + 0.06, 0.07, 1.38]} />
                </mesh>
              </group>
            ))}

            {/* Side rails and restraint fittings */}
            {[-0.75, 0.75].map((z) => (
              <group key={z}>
                <mesh position={[0.15, 0.04, z]} castShadow material={metalMat}>
                  <boxGeometry args={[5.95, 0.055, 0.045]} />
                </mesh>
                {[-2.15, -0.75, 0.65, 2.05].map((x) => (
                  <mesh key={x} position={[x, -0.02, z]} castShadow>
                    <cylinderGeometry args={[0.025, 0.025, 0.22, 10]} />
                    <meshStandardMaterial color="#9fb2bf" metalness={0.82} roughness={0.22} />
                  </mesh>
                ))}
              </group>
            ))}

            {/* Hydraulic pedestal and cross base */}
            <mesh position={[0.35, -0.82, 0]} castShadow receiveShadow material={metalMat}>
              <cylinderGeometry args={[0.48, 0.68, 1.28, 24]} />
            </mesh>
            <mesh position={[0.35, -1.54, 0]} castShadow receiveShadow material={metalMat}>
              <boxGeometry args={[2.7, 0.12, 1.18]} />
            </mesh>
            <mesh position={[0.35, -1.48, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.48, 0.08, 0.12]} />
              <meshStandardMaterial color="#263d50" metalness={0.65} roughness={0.32} />
            </mesh>
            {[-1.05, 1.75].map((x) =>
              [-0.48, 0.48].map((z) => (
                <group key={`${x}-${z}`} position={[x, -1.66, z]}>
                  <mesh castShadow receiveShadow rotation={[Math.PI / 2, 0, 0]} material={metalMat}>
                    <cylinderGeometry args={[0.14, 0.14, 0.08, 16]} />
                  </mesh>
                  <mesh position={[0, -0.12, 0]} castShadow>
                    <sphereGeometry args={[0.13, 16, 12]} />
                    <meshStandardMaterial color="#111827" roughness={0.72} />
                  </mesh>
                </group>
              )),
            )}
          </group>

          <group position={[4.1, -0.1, -1.8]} rotation={[0, -0.35, 0]}>
            <mesh castShadow receiveShadow position={[0, 0.72, 0]} material={metalMat}>
              <boxGeometry args={[1.28, 1.42, 0.76]} />
            </mesh>
            <mesh position={[0, 1.02, 0.395]}>
              <planeGeometry args={[1.05, 0.62]} />
              <meshBasicMaterial color="#071a27" />
            </mesh>
            {[-0.42, 0.42].map((x) => (
              <mesh key={x} position={[x, -0.5, 0]} castShadow>
                <cylinderGeometry args={[0.09, 0.09, 1.3, 12]} />
                <meshStandardMaterial color="#263a54" metalness={0.65} roughness={0.35} />
              </mesh>
            ))}
            <mesh position={[0.55, 1.72, 0]} castShadow>
              <torusGeometry args={[0.28, 0.025, 10, 24]} />
              <meshStandardMaterial color="#1e293b" />
            </mesh>
          </group>

          <group position={[2.6, -0.16, 1.55]}>
            <mesh castShadow receiveShadow position={[0, 0.06, 0]} material={metalMat}>
              <boxGeometry args={[1.42, 0.07, 0.92]} />
            </mesh>
            <mesh position={[0, 0.105, 0]} receiveShadow>
              <boxGeometry args={[1.28, 0.012, 0.78]} />
              <meshStandardMaterial color="#6f8796" metalness={0.72} roughness={0.28} />
            </mesh>
            {[-0.42, -0.14, 0.14, 0.42].map((x, index) => (
              <mesh key={index} position={[x, 0.14, 0]} rotation={[0, 0, index % 2 ? 0.08 : -0.08]} castShadow material={metalMat}>
                <cylinderGeometry args={[0.012, 0.018, 0.58, 10]} />
              </mesh>
            ))}
          </group>

        </>
      )}

      {variant === 'anatomy' && (
        <>
          {/* Professional operating table carrying the existing anatomical atlas/body */}
          <mesh position={[0, -0.48, 0.18]} castShadow receiveShadow material={metalMat}>
            <boxGeometry args={[3.9, 0.18, 1.32]} />
          </mesh>
          <mesh position={[0, -0.36, 0.18]} castShadow receiveShadow>
            <boxGeometry args={[3.72, 0.12, 1.18]} />
            <meshStandardMaterial color="#18384f" roughness={0.62} metalness={0.18} />
          </mesh>
          <mesh position={[0, -1.12, 0.18]} castShadow material={metalMat}>
            <cylinderGeometry args={[0.42, 0.58, 0.42, 24]} />
          </mesh>
          {[-1.55, 1.55].map((x) =>
            [-0.34, 0.66].map((z) => (
              <mesh key={`anatomy-wheel-${x}-${z}`} position={[x, -1.42, z]} castShadow material={metalMat}>
                <cylinderGeometry args={[0.075, 0.075, 0.055, 12]} />
              </mesh>
            )),
          )}
          <mesh position={[2.25, -0.18, 0.12]} castShadow receiveShadow material={metalMat}>
            <boxGeometry args={[1.28, 0.06, 0.82]} />
          </mesh>
          <mesh position={[2.25, -0.13, 0.12]}>
            <boxGeometry args={[1.14, 0.012, 0.68]} />
            <meshStandardMaterial color="#4a6477" roughness={0.38} metalness={0.6} />
          </mesh>
        </>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------------- *
 * Coordination module — dedicated, realistic operating theatre.
 * The anatomy/quiz room above is deliberately isolated from this layout.
 * ------------------------------------------------------------------------- */

interface OrMaterials {
  steel: THREE.MeshPhysicalMaterial;
  enamel: THREE.MeshPhysicalMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  mattress: THREE.MeshPhysicalMaterial;
  pillow: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
}

function useOrMaterials(): OrMaterials {
  return useMemo(() => {
    const brushed = getBrushedMetalTexture();
    const fabric = getMedicalFabricTexture();
    return {
      steel: new THREE.MeshPhysicalMaterial({
        color: '#c7d3d8',
        metalness: 0.92,
        roughness: 0.22,
        clearcoat: 0.3,
        clearcoatRoughness: 0.22,
        roughnessMap: brushed,
        bumpMap: brushed,
        bumpScale: 0.0024,
        envMapIntensity: 1.15,
      }),
      enamel: new THREE.MeshPhysicalMaterial({
        color: '#e9f0f2',
        metalness: 0.25,
        roughness: 0.32,
        clearcoat: 0.38,
        clearcoatRoughness: 0.24,
      }),
      darkSteel: new THREE.MeshStandardMaterial({
        color: '#31424b',
        metalness: 0.72,
        roughness: 0.32,
      }),
      rubber: new THREE.MeshStandardMaterial({
        color: '#141b1e',
        metalness: 0.05,
        roughness: 0.86,
      }),
      wall: new THREE.MeshStandardMaterial({
        color: '#7f9698',
        metalness: 0.03,
        roughness: 0.78,
      }),
      trim: new THREE.MeshStandardMaterial({
        color: '#4f666a',
        metalness: 0.35,
        roughness: 0.52,
      }),
      mattress: new THREE.MeshPhysicalMaterial({
        color: '#21616c',
        metalness: 0.02,
        roughness: 0.62,
        clearcoat: 0.12,
        clearcoatRoughness: 0.62,
        bumpMap: fabric,
        bumpScale: 0.005,
      }),
      pillow: new THREE.MeshPhysicalMaterial({
        color: '#9fc7c9',
        metalness: 0.01,
        roughness: 0.74,
        clearcoat: 0.06,
        bumpMap: fabric,
        bumpScale: 0.004,
      }),
      glass: new THREE.MeshPhysicalMaterial({
        color: '#b9d8df',
        metalness: 0.05,
        roughness: 0.1,
        transparent: true,
        opacity: 0.34,
        transmission: 0.3,
        thickness: 0.02,
      }),
    };
  }, []);
}

function OrRoomShell({ materials }: { materials: OrMaterials }) {
  const floorTex = useMemo(() => getSurgicalFloorTexture(), []);
  const signTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#13252a';
      ctx.fillRect(0, 0, 1024, 384);
      ctx.strokeStyle = 'rgba(108, 176, 189, 0.48)';
      ctx.lineWidth = 6;
      ctx.strokeRect(14, 14, 996, 356);
      ctx.fillStyle = '#d7eff1';
      ctx.font = 'bold 56px sans-serif';
      ctx.fillText('OPERATSION XONA 01', 58, 112);
      ctx.fillStyle = '#78b7c1';
      ctx.font = '24px monospace';
      ctx.fillText('SURGIMOTION · TIBBIY TA’LIM SIMULYATSIYASI', 60, 170);
      ctx.fillStyle = '#9cc7cd';
      ctx.font = '20px monospace';
      ctx.fillText('STERIL QO‘L KIRISH · KAMERA KUZATUVI · LOKAL QAYTA ISHLASH', 60, 214);
      ctx.fillStyle = '#1e3a3f';
      ctx.fillRect(58, 252, 908, 64);
      ctx.fillStyle = '#3f8f99';
      ctx.fillRect(58, 252, 712, 64);
      ctx.fillStyle = '#dff7f8';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('TIZIM TAYYOR · IKKI QO‘L KOORDINATSIYASI', 78, 292);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => () => signTex.dispose(), [signTex]);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.92, 0]} receiveShadow>
        <planeGeometry args={[18, 16]} />
        <meshStandardMaterial map={floorTex} roughness={0.46} metalness={0.16} />
      </mesh>
      <Grid
        position={[0, -0.912, 0]}
        args={[18, 16]}
        cellSize={1.2}
        cellThickness={0.28}
        cellColor="#516a6d"
        sectionSize={4.8}
        sectionThickness={0.5}
        sectionColor="#3f585b"
        fadeDistance={17}
        fadeStrength={1.2}
        infiniteGrid={false}
      />

      {/* Panelised clinical walls */}
      <mesh position={[0, 2.28, -7]} receiveShadow material={materials.wall}>
        <boxGeometry args={[15, 6.4, 0.16]} />
      </mesh>
      <mesh position={[-7, 2.28, 0]} receiveShadow material={materials.wall}>
        <boxGeometry args={[0.16, 6.4, 16]} />
      </mesh>
      <mesh position={[7, 2.28, 0]} receiveShadow material={materials.wall}>
        <boxGeometry args={[0.16, 6.4, 16]} />
      </mesh>

      {/* Back-wall panel seams and stainless trim */}
      {[-4.8, -2.4, 0, 2.4, 4.8].map((x) => (
        <mesh key={`back-seam-${x}`} position={[x, 2.28, -6.905]} material={materials.trim}>
          <boxGeometry args={[0.025, 6.3, 0.02]} />
        </mesh>
      ))}
      {[-0.25, 1.7, 3.65].map((y) => (
        <mesh key={`back-horizontal-${y}`} position={[0, y, -6.9]} material={materials.trim}>
          <boxGeometry args={[14.9, 0.026, 0.025]} />
        </mesh>
      ))}
      <mesh position={[0, -0.77, -6.86]} material={materials.darkSteel}>
        <boxGeometry args={[14.8, 0.28, 0.12]} />
      </mesh>
      <mesh position={[-6.86, -0.77, 0]} rotation={[0, Math.PI / 2, 0]} material={materials.darkSteel}>
        <boxGeometry args={[15.7, 0.28, 0.12]} />
      </mesh>
      <mesh position={[6.86, -0.77, 0]} rotation={[0, Math.PI / 2, 0]} material={materials.darkSteel}>
        <boxGeometry args={[15.7, 0.28, 0.12]} />
      </mesh>

      {/* Wall signage */}
      <group position={[2.7, 2.55, -6.88]}>
        <mesh castShadow>
          <boxGeometry args={[4.3, 1.62, 0.08]} />
          <meshStandardMaterial color="#0d1c21" metalness={0.5} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.046]}>
          <planeGeometry args={[4.08, 1.48]} />
          <meshBasicMaterial map={signTex} />
        </mesh>
      </group>

      {/* Ceiling light rails give the room depth without hiding the patient. */}
      {[-1.9, 2.1].map((z) => (
        <group key={`ceiling-rail-${z}`} position={[0, 4.58, z]}>
          <mesh material={materials.darkSteel}>
            <boxGeometry args={[8.6, 0.06, 0.08]} />
          </mesh>
          {[-3.1, 0, 3.1].map((x) => (
            <mesh key={x} position={[x, 0.025, 0]}>
              <boxGeometry args={[1.45, 0.035, 0.34]} />
              <meshStandardMaterial color="#d9f5f8" emissive="#bfeef5" emissiveIntensity={1.5} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function OrSurgicalLamp() {
  const heads = [-0.55, 0.55];
  return (
    <group position={[0.1, 4.45, -0.6]}>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.16, 0.18, 0.12, 20]} />
        <meshStandardMaterial color="#c8d5db" metalness={0.85} roughness={0.22} />
      </mesh>
      <mesh position={[0, -0.5, 0]}>
        <cylinderGeometry args={[0.038, 0.045, 1.08, 14]} />
        <meshStandardMaterial color="#b9c8ce" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, -1.04, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.032, 0.032, 1.5, 12]} />
        <meshStandardMaterial color="#aebfc6" metalness={0.9} roughness={0.2} />
      </mesh>
      {heads.map((x) => (
        <group key={x} position={[x, -1.08, 0]} rotation={[0.12, 0, x < 0 ? 0.14 : -0.14]}>
          <mesh position={[0, -0.12, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.02, 0.02, 0.3, 10]} />
            <meshStandardMaterial color="#8fa3ab" metalness={0.86} roughness={0.22} />
          </mesh>
          <mesh position={[0, -0.42, 0]} castShadow>
            <cylinderGeometry args={[0.5, 0.4, 0.13, 36]} />
            <meshPhysicalMaterial color="#e5edf0" metalness={0.52} roughness={0.2} clearcoat={0.25} />
          </mesh>
          <mesh position={[0, -0.492, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.37, 36]} />
            <meshStandardMaterial color="#f2feff" emissive="#d7f5ff" emissiveIntensity={2.6} />
          </mesh>
          <mesh position={[0, -0.505, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.39, 0.012, 8, 36]} />
            <meshStandardMaterial color="#90a7ae" metalness={0.9} roughness={0.22} />
          </mesh>
          <pointLight position={[0, -0.58, 0]} intensity={11} distance={7} decay={1.8} color="#eaf7ff" />
        </group>
      ))}
    </group>
  );
}

function OrVitalsMonitor() {
  const canvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 288;
    return c;
  }, []);

  const texture = useMemo(() => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [canvas]);

  useEffect(() => () => texture.dispose(), [texture]);

  const lastDraw = useRef(0);
  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    if (now - lastDraw.current < 0.08) return;
    lastDraw.current = now;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#041318';
    ctx.fillRect(0, 0, 512, 288);
    ctx.strokeStyle = 'rgba(36, 120, 138, 0.25)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 288);
      ctx.stroke();
    }
    for (let y = 0; y < 288; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    ctx.fillStyle = '#89b9c3';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('BEMOR MONITORI · LIVE', 18, 28);

    ctx.strokeStyle = '#43e0ad';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const sweep = (now * 90) % 360;
    for (let x = 18; x < 370; x += 3) {
      if (Math.abs(x - 18 - sweep) < 10) continue;
      const phase = ((x + now * 70) % 78) / 78;
      let y = 102;
      if (phase > 0.12 && phase < 0.18) y -= 7;
      else if (phase >= 0.26 && phase < 0.31) y -= 48 * Math.sin(((phase - 0.26) / 0.05) * Math.PI);
      else if (phase >= 0.31 && phase < 0.36) y += 14;
      if (x === 18) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#5fc8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 18; x < 370; x += 4) {
      const y = 190 + Math.sin(x * 0.08 + now * 4.4) * 15 + Math.sin(x * 0.17 + now * 8.5) * 5;
      if (x === 18) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = '#43e0ad';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('YURAK', 394, 64);
    ctx.font = 'bold 34px monospace';
    ctx.fillText('72', 394, 102);
    ctx.fillStyle = '#5fc8ff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('SpO2', 394, 140);
    ctx.font = 'bold 32px monospace';
    ctx.fillText('99', 394, 176);
    ctx.fillStyle = '#e8f4f6';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('QON BOSIMI', 394, 214);
    ctx.font = 'bold 20px monospace';
    ctx.fillText('120/78', 394, 244);

    texture.needsUpdate = true;
  });

  return (
    <group position={[2.55, 0, -2.1]} rotation={[0, -0.72, 0]}>
      {[-0.34, 0.34].map((x) => (
        <group key={x} position={[x, -0.84, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={materialsDarkRubber}>
            <cylinderGeometry args={[0.085, 0.085, 0.055, 14]} />
          </mesh>
          <mesh position={[0, -0.08, 0]}>
            <sphereGeometry args={[0.07, 12, 10]} />
            <meshStandardMaterial color="#182226" roughness={0.8} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.3, 0]}>
        <boxGeometry args={[0.62, 0.055, 0.44]} />
        <meshStandardMaterial color="#b8c7cc" metalness={0.78} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.055, 0.07, 0.62, 14]} />
        <meshStandardMaterial color="#b8c7cc" metalness={0.82} roughness={0.24} />
      </mesh>
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[1.15, 0.7, 0.1]} />
        <meshStandardMaterial color="#e2eaed" metalness={0.35} roughness={0.34} />
      </mesh>
      <mesh position={[0, 0.72, 0.057]}>
        <planeGeometry args={[1.02, 0.58]} />
        <meshBasicMaterial map={texture} />
      </mesh>
      <mesh position={[0, 0.72, -0.07]}>
        <boxGeometry args={[1.08, 0.62, 0.02]} />
        <meshStandardMaterial color="#33454c" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.25, 0]} castShadow>
        <boxGeometry args={[0.68, 0.06, 0.42]} />
        <meshStandardMaterial color="#c4d3d7" metalness={0.72} roughness={0.28} />
      </mesh>
      {[-0.18, 0.18].map((x) => (
        <mesh key={x} position={[x, 0.45, 0]}>
          <boxGeometry args={[0.22, 0.2, 0.3]} />
          <meshPhysicalMaterial color="#d8e4e7" metalness={0.15} roughness={0.42} clearcoat={0.22} />
        </mesh>
      ))}
      <mesh position={[0, 0.87, 0.02]}>
        <boxGeometry args={[0.36, 0.05, 0.12]} />
        <meshStandardMaterial color="#26444b" metalness={0.55} roughness={0.4} />
      </mesh>
    </group>
  );
}

// Kept module-scoped only for the two small monitor casters.
const materialsDarkRubber = new THREE.MeshStandardMaterial({ color: '#141b1e', metalness: 0.04, roughness: 0.88 });

function OrAnesthesiaMachine() {
  return (
    <group position={[-2.4, 0, -2.45]} rotation={[0, 0.68, 0]}>
      {[-0.32, 0.32].map((x) =>
        [-0.22, 0.22].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, -0.86, z]} rotation={[Math.PI / 2, 0, 0]} material={materialsDarkRubber}>
            <cylinderGeometry args={[0.075, 0.075, 0.05, 12]} />
          </mesh>
        )),
      )}
      <mesh position={[0, -0.18, 0.12]} castShadow>
        <boxGeometry args={[0.82, 1.08, 0.62]} />
        <meshPhysicalMaterial color="#dbe6e8" metalness={0.18} roughness={0.38} clearcoat={0.22} />
      </mesh>
      <mesh position={[0, 0.38, 0.13]} castShadow>
        <boxGeometry args={[0.88, 0.07, 0.68]} />
        <meshStandardMaterial color="#b8c8cd" metalness={0.62} roughness={0.3} />
      </mesh>
      {[-0.28, -0.02, 0.24].map((y) => (
        <group key={y}>
          <mesh position={[0, y - 0.22, 0.44]}>
            <boxGeometry args={[0.7, 0.17, 0.025]} />
            <meshStandardMaterial color="#b7c7cc" metalness={0.38} roughness={0.44} />
          </mesh>
          <mesh position={[0, y - 0.22, 0.457]}>
            <boxGeometry args={[0.22, 0.025, 0.018]} />
            <meshStandardMaterial color="#70858b" metalness={0.75} roughness={0.3} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.62, 0.13]} castShadow>
        <boxGeometry args={[0.74, 0.44, 0.08]} />
        <meshStandardMaterial color="#e2eaed" metalness={0.32} roughness={0.34} />
      </mesh>
      <mesh position={[0, 0.62, 0.176]}>
        <planeGeometry args={[0.64, 0.34]} />
        <meshStandardMaterial color="#08202a" emissive="#0b3442" emissiveIntensity={0.9} />
      </mesh>
      <mesh position={[0, 0.82, 0.12]}>
        <boxGeometry args={[0.58, 0.05, 0.12]} />
        <meshStandardMaterial color="#42565c" metalness={0.5} roughness={0.4} />
      </mesh>
      {/* Vaporiser and gas cylinders */}
      <mesh position={[0.29, 0.45, 0.35]}>
        <boxGeometry args={[0.2, 0.18, 0.18]} />
        <meshPhysicalMaterial color="#3c7580" metalness={0.35} roughness={0.34} clearcoat={0.25} />
      </mesh>
      {[
        { x: -0.32, color: '#79b5a8' },
        { x: 0.32, color: '#9ab8d1' },
      ].map((gas) => (
        <group key={gas.x} position={[gas.x, -0.38, -0.37]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.085, 0.085, 0.72, 16]} />
            <meshPhysicalMaterial color={gas.color} metalness={0.5} roughness={0.28} clearcoat={0.18} />
          </mesh>
          <mesh position={[0, 0.4, 0]}>
            <cylinderGeometry args={[0.035, 0.045, 0.12, 10]} />
            <meshStandardMaterial color="#6f8288" metalness={0.82} roughness={0.24} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function OrIvPole() {
  return (
    <group position={[-1.55, 0, -0.82]}>
      <mesh position={[0, -0.88, 0]} material={materialsDarkRubber}>
        <cylinderGeometry args={[0.25, 0.28, 0.055, 18]} />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.022, 0.03, 1.9, 10]} />
        <meshStandardMaterial color="#c0ced2" metalness={0.88} roughness={0.2} />
      </mesh>
      <mesh position={[0.16, 0.99, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.014, 0.014, 0.35, 8]} />
        <meshStandardMaterial color="#c0ced2" metalness={0.88} roughness={0.2} />
      </mesh>
      <mesh position={[0.32, 0.86, 0]}>
        <capsuleGeometry args={[0.075, 0.2, 6, 12]} />
        <meshPhysicalMaterial color="#c7eef3" transparent opacity={0.6} roughness={0.16} transmission={0.4} />
      </mesh>
      <mesh position={[0.32, 0.62, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.48, 6]} />
        <meshStandardMaterial color="#c7e4e7" transparent opacity={0.62} />
      </mesh>
      <mesh position={[0.32, 0.86, 0]}>
        <boxGeometry args={[0.12, 0.03, 0.01]} />
        <meshStandardMaterial color="#5da4ae" />
      </mesh>
    </group>
  );
}

function OrBreathingCircuit() {
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-2.05, 0.72, -2.18),
        new THREE.Vector3(-1.78, 0.62, -1.65),
        new THREE.Vector3(-1.35, 0.5, -0.85),
        new THREE.Vector3(-1.03, 0.42, -0.22),
      ]),
    [],
  );
  return (
    <mesh castShadow>
      <tubeGeometry args={[curve, 42, 0.018, 8, false]} />
      <meshPhysicalMaterial color="#8fc5cb" roughness={0.36} clearcoat={0.28} transparent opacity={0.86} />
    </mesh>
  );
}

function OrSupplyCabinet() {
  return (
    <group position={[-4.25, -0.18, -6.62]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[2.3, 1.62, 0.52]} />
        <meshPhysicalMaterial color="#dbe7e9" metalness={0.22} roughness={0.38} clearcoat={0.24} />
      </mesh>
      {[-0.56, 0.56].map((x) => (
        <group key={x} position={[x, 0.02, 0.275]}>
          <mesh>
            <planeGeometry args={[0.94, 1.3]} />
            <meshPhysicalMaterial color="#6f9da3" metalness={0.15} roughness={0.18} transparent opacity={0.5} />
          </mesh>
          <mesh position={[0, 0.04, 0.02]}>
            <boxGeometry args={[0.035, 0.28, 0.035]} />
            <meshStandardMaterial color="#a9babf" metalness={0.8} roughness={0.24} />
          </mesh>
          {[-0.48, -0.26, -0.04, 0.18, 0.4].map((y) => (
            <mesh key={y} position={[0, y, -0.01]}>
              <boxGeometry args={[0.94, 0.018, 0.01]} />
              <meshStandardMaterial color="#94aeb3" metalness={0.55} roughness={0.34} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function OrToolStand({ x }: { x: number }) {
  return (
    <group position={[x, 0, 0.25]}>
      <mesh position={[0, -0.87, 0]} material={materialsDarkRubber}>
        <boxGeometry args={[0.62, 0.055, 0.11]} />
      </mesh>
      <mesh position={[0, -0.87, 0]} material={materialsDarkRubber}>
        <boxGeometry args={[0.11, 0.055, 0.62]} />
      </mesh>
      {[-0.28, 0.28].map((dx) =>
        [-0.28, 0.28].map((dz) => (
          <mesh key={`${dx}-${dz}`} position={[dx, -0.89, dz]}>
            <sphereGeometry args={[0.04, 10, 8]} />
            <meshStandardMaterial color="#10171a" roughness={0.85} />
          </mesh>
        )),
      )}
      <mesh position={[0, -0.15, 0]}>
        <cylinderGeometry args={[0.028, 0.035, 1.4, 12]} />
        <meshStandardMaterial color="#bfcfd4" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.59, 0]}>
        <cylinderGeometry args={[0.12, 0.08, 0.12, 14]} />
        <meshStandardMaterial color="#aebfc5" metalness={0.85} roughness={0.23} />
      </mesh>
      <mesh position={[0, 0.665, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.52, 0.035, 0.32]} />
        <meshStandardMaterial color="#c4d2d6" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.686, 0]}>
        <boxGeometry args={[0.45, 0.012, 0.26]} />
        <meshStandardMaterial color="#6ca7ad" roughness={0.55} metalness={0.18} />
      </mesh>
      {[-0.22, 0.22].map((dx) => (
        <mesh key={dx} position={[dx, 0.708, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.26, 8]} />
          <meshStandardMaterial color="#c9d6da" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

function OrInstrumentStation() {
  return (
    <group position={[2.72, 0, 1.55]}>
      {/* Mobile stainless instrument/back table */}
      {[-0.78, 0.78].map((x) =>
        [-0.38, 0.38].map((z) => (
          <group key={`${x}-${z}`} position={[x, 0, z]}>
            <mesh position={[0, -0.38, 0]} castShadow>
              <cylinderGeometry args={[0.026, 0.031, 1.0, 10]} />
              <meshStandardMaterial color="#b9c9ce" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[0, -0.855, 0]} rotation={[Math.PI / 2, 0, 0]} material={materialsDarkRubber}>
              <cylinderGeometry args={[0.068, 0.068, 0.045, 12]} />
            </mesh>
            <mesh position={[0, -0.868, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.028, 0.028, 0.05, 10]} />
              <meshStandardMaterial color="#93a3a8" metalness={0.85} roughness={0.26} />
            </mesh>
          </group>
        )),
      )}
      {/* Lower sterile shelf */}
      <mesh position={[0, -0.52, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.54, 0.03, 0.74]} />
        <meshStandardMaterial color="#c7d4d8" metalness={0.86} roughness={0.22} />
      </mesh>
      {/* Drawer unit */}
      <mesh position={[0, -0.18, 0]} castShadow>
        <boxGeometry args={[1.12, 0.38, 0.6]} />
        <meshPhysicalMaterial color="#dbe7e9" metalness={0.2} roughness={0.36} clearcoat={0.2} />
      </mesh>
      {[-0.22, 0.1].map((y) => (
        <group key={y} position={[0, y, 0.305]}>
          <mesh>
            <boxGeometry args={[1.02, 0.23, 0.02]} />
            <meshStandardMaterial color="#c6d3d7" metalness={0.42} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.016]}>
            <boxGeometry args={[0.34, 0.022, 0.02]} />
            <meshStandardMaterial color="#7c9096" metalness={0.8} roughness={0.24} />
          </mesh>
        </group>
      ))}
      {/* Stainless top with a sterile drape for the training rings */}
      <mesh position={[0, 0.135, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.92, 0.055, 1.0]} />
        <meshStandardMaterial color="#c7d4d8" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.166, 0]} receiveShadow>
        <boxGeometry args={[1.7, 0.008, 0.86]} />
        <meshPhysicalMaterial
          color="#7fb3bd"
          roughness={0.66}
          clearcoat={0.05}
          bumpMap={getMedicalFabricTexture()}
          bumpScale={0.002}
        />
      </mesh>
      {[-0.5, 0.5].map((z) => (
        <mesh key={z} position={[0, 0.19, z]}>
          <boxGeometry args={[1.92, 0.05, 0.028]} />
          <meshStandardMaterial color="#d2dde0" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
      {[-0.96, 0.96].map((x) => (
        <mesh key={x} position={[x, 0.19, 0]}>
          <boxGeometry args={[0.028, 0.05, 1.0]} />
          <meshStandardMaterial color="#d2dde0" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
      {/* Sterile packs on the lower shelf */}
      {[-0.48, -0.12, 0.26].map((x, i) => (
        <mesh key={x} position={[x, -0.49, 0.02]} rotation={[0, i % 2 ? 0.08 : -0.05, 0]} castShadow>
          <boxGeometry args={[0.3, 0.055, 0.24]} />
          <meshPhysicalMaterial color={i % 2 ? '#7ca5aa' : '#d8e6e8'} roughness={0.58} clearcoat={0.08} />
        </mesh>
      ))}
      {/* Small instrument tray at the corner, away from the training targets */}
      <group position={[0.66, 0.193, 0.34]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.38, 0.022, 0.22]} />
          <meshStandardMaterial color="#aebec3" metalness={0.88} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0.013, 0]}>
          <boxGeometry args={[0.32, 0.006, 0.17]} />
          <meshPhysicalMaterial color="#2f6f7a" roughness={0.62} clearcoat={0.06} />
        </mesh>
        {[-0.045, 0.0, 0.045].map((z, i) => (
          <mesh key={z} position={[0, 0.024, z]} rotation={[0, 0.05 + i * 0.04, Math.PI / 2]}>
            <cylinderGeometry args={[0.006, 0.006, 0.24, 6]} />
            <meshStandardMaterial color="#d5e1e4" metalness={0.92} roughness={0.18} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function OrMayoStand() {
  return (
    <group position={[1.35, 0, -0.95]} rotation={[0, -0.18, 0]}>
      {/* Five-star mobile base */}
      <mesh position={[0, -0.855, 0]} castShadow material={materialsDarkRubber}>
        <boxGeometry args={[0.52, 0.04, 0.08]} />
      </mesh>
      <mesh position={[0, -0.855, 0]} castShadow material={materialsDarkRubber}>
        <boxGeometry args={[0.08, 0.04, 0.52]} />
      </mesh>
      {[
        [0.24, 0],
        [-0.24, 0],
        [0, 0.24],
        [0, -0.24],
      ].map(([x, z]) => (
        <group key={`${x}-${z}`} position={[x, -0.868, z]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={materialsDarkRubber}>
            <cylinderGeometry args={[0.05, 0.05, 0.04, 12]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.15, 0]} castShadow>
        <cylinderGeometry args={[0.024, 0.03, 1.42, 12]} />
        <meshStandardMaterial color="#c0ced2" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.555, 0]}>
        <cylinderGeometry args={[0.09, 0.06, 0.07, 14]} />
        <meshStandardMaterial color="#aebfc5" metalness={0.85} roughness={0.23} />
      </mesh>
      {/* Instrument tray */}
      <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.66, 0.026, 0.46]} />
        <meshStandardMaterial color="#c7d4d8" metalness={0.9} roughness={0.2} />
      </mesh>
      {[-0.23, 0.23].map((z) => (
        <mesh key={`tray-z-${z}`} position={[0, 0.638, z]}>
          <boxGeometry args={[0.66, 0.04, 0.022]} />
          <meshStandardMaterial color="#d2dde0" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
      {[-0.33, 0.33].map((x) => (
        <mesh key={`tray-x-${x}`} position={[x, 0.638, 0]}>
          <boxGeometry args={[0.022, 0.04, 0.46]} />
          <meshStandardMaterial color="#d2dde0" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
      <mesh position={[0, 0.636, 0]}>
        <boxGeometry args={[0.58, 0.005, 0.38]} />
        <meshPhysicalMaterial color="#2f6f7a" roughness={0.62} clearcoat={0.06} />
      </mesh>
      {/* Sterile instrument layout: forceps, scissors, kidney dish */}
      {[-0.018, 0.018].map((z) => (
        <group key={`forceps-${z}`} position={[-0.03, 0.652, z]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.005, 0.005, 0.3, 6]} />
            <meshStandardMaterial color="#d7e2e5" metalness={0.92} roughness={0.17} />
          </mesh>
          <mesh position={[-0.17, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.022, 0.005, 6, 14]} />
            <meshStandardMaterial color="#d7e2e5" metalness={0.92} roughness={0.17} />
          </mesh>
        </group>
      ))}
      {[0.22, -0.22].map((angle) => (
        <mesh key={`scissor-${angle}`} position={[0.17, 0.655, 0.11]} rotation={[Math.PI / 2, 0, angle]}>
          <cylinderGeometry args={[0.005, 0.005, 0.24, 6]} />
          <meshStandardMaterial color="#d7e2e5" metalness={0.92} roughness={0.17} />
        </mesh>
      ))}
      <mesh position={[0.17, 0.657, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.022, 0.005, 6, 14]} />
        <meshStandardMaterial color="#d7e2e5" metalness={0.92} roughness={0.17} />
      </mesh>
      <mesh position={[-0.16, 0.655, 0.13]}>
        <cylinderGeometry args={[0.11, 0.085, 0.04, 18]} />
        <meshStandardMaterial color="#b9c9ce" metalness={0.9} roughness={0.2} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function OrPrepTable() {
  return (
    <group position={[-4.3, 0, -0.45]} rotation={[0, 0.35, 0]}>
      {[-0.64, 0.64].map((x) =>
        [-0.28, 0.28].map((z) => (
          <group key={`${x}-${z}`} position={[x, -0.18, z]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.024, 0.03, 1.5, 10]} />
              <meshStandardMaterial color="#b9c9ce" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[0, -0.69, 0]} rotation={[Math.PI / 2, 0, 0]} material={materialsDarkRubber}>
              <cylinderGeometry args={[0.055, 0.055, 0.04, 12]} />
            </mesh>
          </group>
        )),
      )}
      <mesh position={[0, -0.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.36, 0.026, 0.62]} />
        <meshStandardMaterial color="#c7d4d8" metalness={0.86} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.055, 0.72]} />
        <meshStandardMaterial color="#c7d4d8" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.632, 0]} receiveShadow>
        <boxGeometry args={[1.34, 0.01, 0.6]} />
        <meshPhysicalMaterial color="#7fb3bd" roughness={0.66} clearcoat={0.05} bumpMap={getMedicalFabricTexture()} bumpScale={0.002} />
      </mesh>
      {/* Sterile packs, basin and supply boxes */}
      {[-0.44, -0.06, 0.32].map((x, i) => (
        <mesh key={x} position={[x, 0.66, 0.02]} rotation={[0, i % 2 ? 0.1 : -0.06, 0]} castShadow>
          <boxGeometry args={[0.28, 0.055, 0.22]} />
          <meshPhysicalMaterial color={i % 2 ? '#dbe7e9' : '#7ca5aa'} roughness={0.58} clearcoat={0.08} />
        </mesh>
      ))}
      <mesh position={[0.44, 0.665, 0.1]}>
        <cylinderGeometry args={[0.13, 0.1, 0.05, 18]} />
        <meshStandardMaterial color="#b9c9ce" metalness={0.9} roughness={0.2} side={THREE.DoubleSide} />
      </mesh>
      {[-0.4, -0.12, 0.16, 0.44].map((x) => (
        <mesh key={`bottle-${x}`} position={[x, 0.7, -0.2]}>
          <cylinderGeometry args={[0.035, 0.04, 0.14, 10]} />
          <meshPhysicalMaterial color="#cfe8ea" transparent opacity={0.6} roughness={0.2} transmission={0.2} />
        </mesh>
      ))}
    </group>
  );
}

function OrSurgeonStool() {
  return (
    <group position={[-3.35, 0, 1.45]}>
      {[0, Math.PI / 2].map((r) => (
        <mesh key={r} position={[0, -0.85, 0]} rotation={[0, r, 0]} castShadow material={materialsDarkRubber}>
          <boxGeometry args={[0.62, 0.04, 0.08]} />
        </mesh>
      ))}
      {[
        [0.28, 0],
        [-0.28, 0],
        [0, 0.28],
        [0, -0.28],
      ].map(([x, z]) => (
        <mesh key={`${x}-${z}`} position={[x, -0.864, z]} rotation={[Math.PI / 2, 0, 0]} material={materialsDarkRubber}>
          <cylinderGeometry args={[0.05, 0.05, 0.04, 12]} />
        </mesh>
      ))}
      <mesh position={[0, -0.56, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.06, 0.56, 14]} />
        <meshStandardMaterial color="#b9c9ce" metalness={0.88} roughness={0.22} />
      </mesh>
      <mesh position={[0, -0.66, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.2, 0.012, 8, 22]} />
        <meshStandardMaterial color="#9fb0b5" metalness={0.82} roughness={0.26} />
      </mesh>
      <RoundedBox args={[0.46, 0.09, 0.44]} radius={0.04} smoothness={3} position={[0, -0.3, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial color="#2f6f7a" roughness={0.58} clearcoat={0.08} />
      </RoundedBox>
      <mesh position={[0, -0.16, -0.22]} rotation={[-0.18, 0, 0]}>
        <boxGeometry args={[0.06, 0.3, 0.05]} />
        <meshStandardMaterial color="#b9c9ce" metalness={0.88} roughness={0.22} />
      </mesh>
      <RoundedBox args={[0.42, 0.26, 0.07]} radius={0.03} smoothness={3} position={[0, 0.0, -0.25]} rotation={[-0.12, 0, 0]} castShadow>
        <meshPhysicalMaterial color="#2f6f7a" roughness={0.58} clearcoat={0.08} />
      </RoundedBox>
    </group>
  );
}

function OrCaster({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.07, 0]}>
        <boxGeometry args={[0.1, 0.04, 0.14]} />
        <meshStandardMaterial color="#31424b" metalness={0.72} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.035, 0]}>
        <cylinderGeometry args={[0.026, 0.034, 0.1, 10]} />
        <meshStandardMaterial color="#b9c8cd" metalness={0.9} roughness={0.22} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.078, 0.078, 0.055, 18]} />
        <meshStandardMaterial color="#161d20" metalness={0.05} roughness={0.88} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.034, 0.034, 0.062, 14]} />
        <meshStandardMaterial color="#93a3a8" metalness={0.85} roughness={0.26} />
      </mesh>
    </group>
  );
}

function OrOperatingTable({ materials }: { materials: OrMaterials }) {
  return (
    <group>
      {/* Mobile hydraulic undercarriage: cross base, casters, brake pedals */}
      <group position={[0.08, 0, 0]}>
        <mesh position={[0, -0.8, 0]} castShadow receiveShadow material={materials.steel}>
          <boxGeometry args={[1.38, 0.075, 0.24]} />
        </mesh>
        <mesh position={[0, -0.8, 0]} castShadow receiveShadow material={materials.steel}>
          <boxGeometry args={[0.24, 0.075, 0.98]} />
        </mesh>
        {[-0.69, 0.69].map((x) => (
          <mesh key={`base-x-${x}`} position={[x, -0.8, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow material={materials.steel}>
            <cylinderGeometry args={[0.12, 0.12, 0.24, 16]} />
          </mesh>
        ))}
        {[-0.49, 0.49].map((z) => (
          <mesh key={`base-z-${z}`} position={[0, -0.8, z]} rotation={[0, 0, Math.PI / 2]} castShadow material={materials.steel}>
            <cylinderGeometry args={[0.12, 0.12, 0.24, 16]} />
          </mesh>
        ))}
        {[-0.6, 0.6].map((x) =>
          [-0.37, 0.37].map((z) => (
            <OrCaster key={`caster-${x}-${z}`} position={[x, -0.842, z]} />
          )),
        )}
        {/* Foot brake pedal */}
        <mesh position={[0.54, -0.745, 0.53]} rotation={[-0.18, 0, 0]}>
          <boxGeometry args={[0.26, 0.035, 0.15]} />
          <meshStandardMaterial color="#33444a" metalness={0.5} roughness={0.42} />
        </mesh>
        <mesh position={[0.54, -0.77, 0.47]} rotation={[0.2, 0, 0]}>
          <boxGeometry args={[0.06, 0.06, 0.14]} />
          <meshStandardMaterial color="#9fb0b5" metalness={0.82} roughness={0.26} />
        </mesh>

        {/* Telescopic hydraulic column */}
        <mesh position={[0, -0.46, 0]} castShadow receiveShadow material={materials.steel}>
          <cylinderGeometry args={[0.17, 0.22, 0.62, 28]} />
        </mesh>
        <mesh position={[0, -0.15, 0]} castShadow material={materials.steel}>
          <cylinderGeometry args={[0.25, 0.25, 0.09, 28]} />
        </mesh>
        <mesh position={[0, -0.03, 0]} castShadow material={materials.steel}>
          <cylinderGeometry args={[0.11, 0.14, 0.34, 24]} />
        </mesh>
        <mesh position={[0, 0.015, 0]} castShadow receiveShadow material={materials.steel}>
          <boxGeometry args={[0.54, 0.05, 0.42]} />
        </mesh>
        {/* Height-adjustment crank */}
        <mesh position={[0.27, -0.42, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.105, 0.018, 8, 24]} />
          <meshStandardMaterial color="#485b62" metalness={0.72} roughness={0.3} />
        </mesh>
      </group>

      {/* Long radiolucent table frame */}
      <mesh position={[0.08, 0.03, 0]} castShadow receiveShadow material={materials.steel}>
        <boxGeometry args={[2.98, 0.07, 0.62]} />
      </mesh>
      <mesh position={[0.08, 0.074, 0]} receiveShadow>
        <boxGeometry args={[2.86, 0.018, 0.54]} />
        <meshStandardMaterial color="#8aa0a5" metalness={0.5} roughness={0.4} />
      </mesh>
      {[-1.24, -0.72, -0.18, 0.4, 0.96, 1.42].map((x) => (
        <mesh key={`cross-${x}`} position={[x, -0.005, 0]} castShadow material={materials.darkSteel}>
          <boxGeometry args={[0.055, 0.05, 0.58]} />
        </mesh>
      ))}
      {[-0.3, 0.3].map((z) => (
        <mesh key={`long-rail-${z}`} position={[0.08, 0.045, z]} material={materials.steel}>
          <boxGeometry args={[2.96, 0.055, 0.045]} />
        </mesh>
      ))}

      {/* Accessory side rails with mounting posts */}
      {[-0.43, 0.43].map((z) => (
        <group key={`side-rail-${z}`}>
          <mesh position={[-0.05, 0.152, z]} castShadow material={materials.steel}>
            <boxGeometry args={[1.78, 0.026, 0.026]} />
          </mesh>
          {[-0.82, -0.34, 0.14, 0.66].map((x) => (
            <group key={x}>
              <mesh position={[x, 0.105, z * 0.86]}>
                <cylinderGeometry args={[0.016, 0.02, 0.1, 10]} />
                <meshStandardMaterial color="#c5d3d7" metalness={0.92} roughness={0.18} />
              </mesh>
              <mesh position={[x, 0.152, z * 0.94]}>
                <boxGeometry args={[0.04, 0.024, 0.1]} />
                <meshStandardMaterial color="#c5d3d7" metalness={0.92} roughness={0.18} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* Pressure-relief mattress: separate head, torso, pelvic and split leg pads */}
      <RoundedBox args={[0.8, 0.11, 0.54]} radius={0.032} smoothness={3} position={[-1.0, 0.135, 0]} castShadow receiveShadow material={materials.mattress} />
      <RoundedBox args={[0.78, 0.11, 0.68]} radius={0.032} smoothness={3} position={[-0.2, 0.135, 0]} castShadow receiveShadow material={materials.mattress} />
      <RoundedBox args={[0.38, 0.11, 0.68]} radius={0.03} smoothness={3} position={[0.38, 0.135, 0]} castShadow receiveShadow material={materials.mattress} />
      {[-0.16, 0.16].map((z) => (
        <RoundedBox
          key={`leg-pad-${z}`}
          args={[0.92, 0.11, 0.29]}
          radius={0.03}
          smoothness={3}
          position={[1.03, 0.135, z]}
          castShadow
          receiveShadow
          material={materials.mattress}
        />
      ))}
      {[-0.58, -0.18, 0.2].map((x) => (
        <mesh key={`seam-${x}`} position={[x, 0.1915, 0]}>
          <boxGeometry args={[0.012, 0.005, 0.62]} />
          <meshStandardMaterial color="#164a52" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[1.03, 0.1915, 0]}>
        <boxGeometry args={[0.7, 0.005, 0.012]} />
        <meshStandardMaterial color="#164a52" roughness={0.8} />
      </mesh>

      {/* Soft head pillow under the patient's head */}
      <RoundedBox args={[0.48, 0.06, 0.34]} radius={0.026} smoothness={3} position={[-0.84, 0.222, 0]} castShadow receiveShadow material={materials.pillow} />
      <mesh position={[-0.84, 0.252, 0.13]} rotation={[0, 0, 0.02]}>
        <boxGeometry args={[0.3, 0.004, 0.022]} />
        <meshStandardMaterial color="#7ba9ac" roughness={0.82} />
      </mesh>

      {/* Padded arm boards on outboard supports */}
      {[-0.52, 0.52].map((z) => (
        <group key={`arm-board-${z}`}>
          <mesh position={[-0.2, 0.075, z * 0.86]} castShadow material={materials.steel}>
            <boxGeometry args={[0.09, 0.17, 0.24]} />
          </mesh>
          <mesh position={[-0.2, 0.155, z * 0.9]}>
            <boxGeometry args={[0.52, 0.028, 0.12]} />
            <meshStandardMaterial color="#aebdc2" metalness={0.86} roughness={0.24} />
          </mesh>
          <RoundedBox
            args={[0.64, 0.045, 0.2]}
            radius={0.02}
            smoothness={3}
            position={[-0.2, 0.185, z]}
            castShadow
            receiveShadow
            material={materials.mattress}
          />
          {[-0.35, -0.05].map((x) => (
            <mesh key={x} position={[x, 0.208, z]}>
              <boxGeometry args={[0.025, 0.012, 0.18]} />
              <meshStandardMaterial color="#1d4a52" roughness={0.7} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Gel heel/leg positioning pads */}
      {[-0.16, 0.16].map((z) => (
        <RoundedBox
          key={`heel-pad-${z}`}
          args={[0.16, 0.026, 0.18]}
          radius={0.012}
          smoothness={3}
          position={[0.92, 0.204, z]}
          castShadow
          receiveShadow
          material={materials.pillow}
        />
      ))}

      {/* Foot-end control handset */}
      <group position={[0.72, 0.235, 0.44]} rotation={[0, -0.24, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.13, 0.045, 0.17]} />
          <meshStandardMaterial color="#dfe9ec" metalness={0.25} roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.025, 0]}>
          <boxGeometry args={[0.09, 0.006, 0.12]} />
          <meshStandardMaterial color="#2b6772" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

function CoordinationOperatingRoom() {
  const materials = useOrMaterials();

  return (
    <group>
      <OrRoomShell materials={materials} />
      <OrOperatingTable materials={materials} />
      <OrSurgicalLamp />
      <OrVitalsMonitor />
      <OrAnesthesiaMachine />
      <OrBreathingCircuit />
      <OrIvPole />
      <OrInstrumentStation />
      <OrMayoStand />
      <OrPrepTable />
      <OrSurgeonStool />
      <OrToolStand x={-2.35} />
      <OrToolStand x={2.35} />
      <OrSupplyCabinet />

      {/* Suction canister and waste bin at the periphery */}
      <group position={[-2.95, -0.45, 0.95]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.17, 0.2, 0.38, 16]} />
          <meshPhysicalMaterial color="#cfe8ea" transparent opacity={0.54} roughness={0.18} transmission={0.25} />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <cylinderGeometry args={[0.14, 0.16, 0.06, 16]} />
          <meshStandardMaterial color="#78949a" metalness={0.62} roughness={0.32} />
        </mesh>
        <mesh position={[0.3, -0.01, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.42, 8]} />
          <meshStandardMaterial color="#8eb7bd" transparent opacity={0.7} />
        </mesh>
      </group>
      <group position={[3.5, -0.78, -0.55]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.2, 0.23, 0.32, 14]} />
          <meshStandardMaterial color="#4c5a5f" metalness={0.25} roughness={0.58} />
        </mesh>
        <mesh position={[0, 0.17, 0]}>
          <cylinderGeometry args={[0.21, 0.21, 0.025, 14]} />
          <meshStandardMaterial color="#768a8f" metalness={0.4} roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

export function OperatingRoom({
  variant = 'coordination',
}: {
  variant?: 'coordination' | 'anatomy';
}) {
  if (variant === 'coordination') return <CoordinationOperatingRoom />;
  return <LegacyOperatingRoom variant={variant} />;
}
