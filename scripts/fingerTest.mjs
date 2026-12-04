import { fingerCurls, thumbCurlAmount, pinchDistance, detectHandGesture } from '../src/utils/math.ts';

// Build a 21-landmark hand in normalized image coordinates (y grows downward).
// Wrist at (0.5, 0.78); fingers extend upward (decreasing y).
function makeHand({ extended }) {
  const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.78, z: 0 }));
  lm[0] = { x: 0.5, y: 0.78, z: 0 };
  // thumb chain angled out to the left
  lm[1] = { x: 0.43, y: 0.72, z: 0 };
  lm[2] = { x: 0.38, y: 0.66, z: 0 };
  lm[3] = { x: 0.34, y: 0.6, z: 0 };
  lm[4] = { x: 0.31, y: 0.55, z: 0 };

  const bases = [
    { mcp: 5, x: 0.42 },
    { mcp: 9, x: 0.49 },
    { mcp: 13, x: 0.56 },
    { mcp: 17, x: 0.63 },
  ];
  bases.forEach((b, f) => {
    const x = b.x;
    const isExtended = extended.includes(f);
    if (isExtended) {
      lm[b.mcp] = { x, y: 0.55, z: 0 };
      lm[b.mcp + 1] = { x, y: 0.46, z: 0 };
      lm[b.mcp + 2] = { x, y: 0.38, z: 0 };
      lm[b.mcp + 3] = { x, y: 0.3, z: 0 };
    } else {
      lm[b.mcp] = { x, y: 0.55, z: 0 };
      lm[b.mcp + 1] = { x, y: 0.48, z: 0 };
      lm[b.mcp + 2] = { x, y: 0.56, z: 0 };
      lm[b.mcp + 3] = { x, y: 0.62, z: 0 };
    }
  });
  return lm;
}

function report(name, extended, expect) {
  const lm = makeHand({ extended });
  const curls = fingerCurls(lm);
  const thumb = thumbCurlAmount(lm);
  const pinch = pinchDistance(lm);
  const gesture = detectHandGesture(curls, thumb, pinch);
  const rendered = curls.map((c) => (c > 0.55 ? 'CURLED' : c < 0.3 ? 'straight' : 'mid')).join(', ');
  const ok = expect(curls);
  console.log(`\n${name}`);
  console.log('  curls (index,middle,ring,pinky):', curls.map((c) => c.toFixed(2)).join(', '));
  console.log('  rendered:', rendered, '| gesture:', gesture);
  console.log('  result:', ok ? 'PASS' : 'FAIL');
  return ok;
}

const results = [];
results.push(
  report('Open palm — all four fingers straight', [0, 1, 2, 3], (c) => c.every((v) => v < 0.3)),
);
results.push(
  report('Fist — all four fingers curled', [], (c) => c.every((v) => v > 0.55)),
);
results.push(
  report('One finger (index only) — only index stays straight', [0], (c) => c[0] < 0.3 && c[1] > 0.55 && c[2] > 0.55 && c[3] > 0.55),
);
results.push(
  report('Two fingers (index+middle) — two straight, two curled', [0, 1], (c) => c[0] < 0.3 && c[1] < 0.3 && c[2] > 0.55 && c[3] > 0.55),
);

const allPass = results.every(Boolean);
console.log(`\n${allPass ? 'ALL FINGER-MAPPING TESTS PASSED' : 'FINGER-MAPPING TEST FAILED'}`);
process.exit(allPass ? 0 : 1);
