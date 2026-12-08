import * as THREE from 'three';

let cachedTileMap: THREE.CanvasTexture | null = null;
let cachedMetalMap: THREE.CanvasTexture | null = null;
let cachedOrganicBump: THREE.CanvasTexture | null = null;
let cachedSurgicalFloorMap: THREE.CanvasTexture | null = null;
let cachedFabricBump: THREE.CanvasTexture | null = null;

/** Procedural clean medical OR tile texture for floor realism. */
export function getClinicalTileTexture(): THREE.CanvasTexture {
  if (cachedTileMap) return cachedTileMap;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c1a2e';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 128) {
      for (let x = 0; x < 512; x += 128) {
        const shade = ((x / 128 + y / 128) % 2 === 0 ? 1 : -1) * 4;
        ctx.fillStyle = `rgb(${13 + shade}, ${27 + shade}, ${47 + shade})`;
        ctx.fillRect(x + 2, y + 2, 124, 124);
      }
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedTileMap = tex;
  return tex;
}

/** Procedural brushed stainless-steel roughness/bump texture for instruments and trays. */
export function getBrushedMetalTexture(): THREE.CanvasTexture {
  if (cachedMetalMap) return cachedMetalMap;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const v = 112 + ((y * 37) % 36);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 8;
  cachedMetalMap = tex;
  return tex;
}

/** Subtle organic micro-surface bump map for realistic skin, muscle, and organ materials. */
export function getOrganicBumpTexture(): THREE.CanvasTexture {
  if (cachedOrganicBump) return cachedOrganicBump;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(256, 256);
    let seed = 42;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = 116 + ((seed >>> 24) & 23);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  cachedOrganicBump = tex;
  return tex;
}

/** Clean, light operating-room vinyl floor with seamless tile seams and subtle wear. */
export function getSurgicalFloorTexture(): THREE.CanvasTexture {
  if (cachedSurgicalFloorMap) return cachedSurgicalFloorMap;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#8fa5a8';
    ctx.fillRect(0, 0, 512, 512);

    // Very fine speckle keeps the surface from reading as flat plastic.
    let seed = 17;
    for (let i = 0; i < 9000; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = (seed >>> 8) % 512;
      const y = (seed >>> 20) % 512;
      const shade = 118 + ((seed >>> 27) & 31);
      ctx.fillStyle = `rgba(${shade}, ${shade + 12}, ${shade + 14}, 0.16)`;
      ctx.fillRect(x, y, 1, 1);
    }

    // Large-format sheet seams.
    ctx.strokeStyle = 'rgba(47, 66, 71, 0.38)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 512; i += 256) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(229, 241, 242, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 2; i <= 512; i += 256) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSurgicalFloorMap = tex;
  return tex;
}

/** Woven medical-grade fabric bump map for mattresses, pillows and restraint pads. */
export function getMedicalFabricTexture(): THREE.CanvasTexture {
  if (cachedFabricBump) return cachedFabricBump;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 4) {
      for (let x = 0; x < 128; x += 4) {
        const on = ((x + y) / 4) % 2 === 0;
        const v = on ? 145 : 118;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 3, 3);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  cachedFabricBump = tex;
  return tex;
}
