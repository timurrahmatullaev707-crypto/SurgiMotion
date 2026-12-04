import type { HandGesture, HandSide, Landmark, Vec3 } from '../types';

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t, 0, 1);
export const vec = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const dist2 = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y);
export const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  z: lerp(a.z, b.z, t),
});

export function palmSize(lm: Landmark[]): number {
  return Math.max(0.04, dist2(lm[0], lm[9]));
}

export function palmCenter(lm: Landmark[]): Vec3 {
  const ids = [0, 5, 9, 13, 17];
  let x = 0;
  let y = 0;
  let z = 0;
  for (const id of ids) {
    x += lm[id].x;
    y += lm[id].y;
    z += lm[id].z;
  }
  return { x: x / ids.length, y: y / ids.length, z: z / ids.length };
}

/** Angle at joint b between segments ab and bc; PI = straight, 0 = fully folded. */
export function jointAngle(a: Landmark, b: Landmark, c: Landmark): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v1z = (a.z - b.z) * 0.5;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const v2z = (c.z - b.z) * 0.5;
  const d = Math.hypot(v1x, v1y, v1z) * Math.hypot(v2x, v2y, v2z);
  if (d < 1e-6) return 0;
  return Math.acos(clamp((v1x * v2x + v1y * v2y + v1z * v2z) / d, -1, 1));
}

const FINGERS: Array<[number, number, number, number]> = [
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
];

/** Curl amount in [0,1] for index, middle, ring and pinky. */
export function fingerCurls(lm: Landmark[]): [number, number, number, number] {
  return FINGERS.map(([mcp, pip, dip, tip]) => {
    const straight = dist2(lm[mcp], lm[0]) + dist2(lm[pip], lm[mcp]) + dist2(lm[dip], lm[pip]);
    const folded = dist2(lm[tip], lm[0]);
    const pipAngle = jointAngle(lm[mcp], lm[pip], lm[dip]);
    const dipAngle = jointAngle(lm[pip], lm[dip], lm[tip]);
    // jointAngle() returns 0 for a fully folded joint and PI when the finger is
    // straight, so invert it before mapping to a [0,1] curl. This keeps an open
    // palm straight and only the bent fingers curled, instead of curling all.
    const angular = clamp(
      ((Math.PI - pipAngle) * 0.65 + (Math.PI - dipAngle) * 0.45) / 1.9,
      0,
      1,
    );
    const shortening = clamp(1 - folded / Math.max(straight * 0.92, 1e-4), -0.1, 1);
    return clamp(Math.max(shortening, angular), 0, 1);
  }) as [number, number, number, number];
}

/** Thumb curl/opposition in [0,1] based on IP bend and proximity across palm. */
export function thumbCurlAmount(lm: Landmark[]): number {
  const ipBend = clamp((Math.PI - jointAngle(lm[2], lm[3], lm[4])) / 1.35, 0, 1);
  const acrossPalm = clamp(1 - dist2(lm[4], lm[17]) / Math.max(palmSize(lm) * 1.45, 0.05), 0, 1);
  return clamp(Math.max(ipBend * 0.75, acrossPalm), 0, 1);
}

/** Normalized thumb-index tip distance; <0.46 means pinch. */
export function pinchDistance(lm: Landmark[]): number {
  return Math.max(0, dist2(lm[4], lm[8]) / palmSize(lm));
}

/** Classify semantic hand gesture from curls and pinch distance. */
export function detectHandGesture(
  curls: [number, number, number, number],
  thumbCurl: number,
  pinch: number,
): HandGesture {
  if (pinch < 0.48) return 'pinch';
  const [idx, mid, ring, pinky] = curls;
  if (idx < 0.28 && mid > 0.52 && ring > 0.52 && pinky > 0.52) return 'point';
  if (idx > 0.62 && mid > 0.62 && ring > 0.62 && pinky > 0.62 && thumbCurl > 0.45) return 'fist';
  if (idx < 0.28 && mid < 0.28 && ring < 0.3 && pinky < 0.32) return 'open';
  return 'neutral';
}

export const GESTURE_LABELS: Record<HandGesture, string> = {
  pinch: 'Chimchilash',
  open: 'Ochiq kaft',
  point: 'Ko‘rsatish',
  fist: 'Musht',
  neutral: 'Tabiiy holat',
};

/**
 * Roll of the palm in screen-aligned coordinates.
 * Handles Left and Right knuckle ordering symmetrically without +-PI wrap jumps.
 */
export function palmRoll(lm: Landmark[], side: HandSide): number {
  const dx = side === 'Right' ? lm[17].x - lm[5].x : lm[5].x - lm[17].x;
  const dy = side === 'Right' ? lm[17].y - lm[5].y : lm[5].y - lm[17].y;
  return -Math.atan2(dy, Math.max(0.025, Math.abs(dx)));
}

/** Wrist-to-knuckle tilt in the image plane. */
export function palmPitch(lm: Landmark[]): number {
  const dz = (lm[9].z - lm[0].z) * 1.6;
  const dy = lm[0].y - lm[9].y;
  return Math.atan2(dz, Math.max(0.04, Math.hypot(lm[9].x - lm[0].x, dy)));
}

/** Palm yaw derived from depth difference across knuckles. */
export function palmYaw(lm: Landmark[], side: HandSide): number {
  const dz = side === 'Right' ? lm[17].z - lm[5].z : lm[5].z - lm[17].z;
  return clamp(dz * 3.2, -0.75, 0.75);
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
