// Ember Coast Circuit — the track itself. A closed Catmull-Rom spline through
// hand-placed control points gives the circuit its personality: a long coast
// straight, a hairpin, a fast S through the hills, a bridge over the bay and a
// tight tree-lined run back to the start. Everything else (physics, AI, the
// minimap) reads the sampled centreline this module builds.
//
// World layout (x right, y down), roughly 5200 x 3600:
//   the sea hugs the east edge, the start straight runs along the beach,
//   the hills rise in the north-west, the bay cuts in from the south-east.
import { TRACK_HALF_WIDTH } from './config.js';

// Control points, in order around the lap. The start/finish sits mid-way
// along the long beach straight (sample 0), heading east, so the grid faces
// straight down the road; the tight turn from the tree-lined run home onto
// the straight is a normal corner mid-lap, not the start.
const CONTROL = [
  [1500, 2300], // start straight, beach on the right
  [2150, 2250],
  [2750, 2350], // Turn 1 — gentle right onto the coast road
  [3300, 2600],
  [3750, 2950], // the bay sweeps in: bridge section
  [3900, 3350],
  [3500, 3600], // hairpin — the slowest corner on the lap
  [2950, 3500],
  [2500, 3200], // S-curves begin
  [2250, 2750],
  [2600, 2350], // fast left through the hills
  [2350, 1800],
  [1800, 1450], // the Corkscrew drop
  [1250, 1300],
  [800, 1650], // tree-lined run home
  [650, 2000],
  [900, 2350],
];

const SAMPLES_PER_SEGMENT = 90;

// The bay the bridge crosses, and the open sea east of it: no scenery here.
const BAY = { x: 3820, y: 3220, rx: 400, ry: 350 };
export function inWater(x, y) {
  if (x > 4040) return true;
  return ((x - BAY.x) / BAY.rx) ** 2 + ((y - BAY.y) / BAY.ry) ** 2 < 1;
}

// Deterministic pseudo-random from a seed, so the scenery never moves.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: points, headings, curvature and distances. */
export function buildTrack() {
  const n = CONTROL.length;
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      pts.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const count = pts.length;
  const heading = new Float64Array(count);
  const dist = new Float64Array(count + 1);
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = pts[(i - 1 + count) % count];
    const b = pts[(i + 1) % count];
    heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    dist[i + 1] = dist[i] + Math.hypot(dx, dy) / 2 + Math.hypot(pts[i][0] - pts[(i - 1 + count) % count][0], pts[i][1] - pts[(i - 1 + count) % count][1]) / 2;
  }
  // Curvature from heading change over a window, smoothed.
  for (let i = 0; i < count; i += 1) {
    let turn = heading[(i + 8) % count] - heading[(i - 8 + count) % count];
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    curvature[i] = turn / Math.max(1, dist[Math.min(count, i + 8)] - dist[Math.max(0, i - 8)]);
  }
  const length = dist[count];
  // Resample to exactly equal spacing so "distance along track" is uniform.
  const step = length / count;
  const samples = [];
  let j = 0;
  for (let i = 0; i < count; i += 1) {
    const target = i * step;
    while (j < count - 1 && dist[j + 1] < target) j += 1;
    const f = (target - dist[j]) / Math.max(1e-9, dist[j + 1] - dist[j]);
    const a = pts[j % count];
    const b = pts[(j + 1) % count];
    samples.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  const hd = new Float64Array(count);
  const cv = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    hd[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    let turn = hd[(i + 10) % count] - hd[(i - 10 + count) % count];
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    cv[i] = turn / (20 * step); // signed: + is a left-hander, - a right-hander
  }
  return {
    samples,
    heading: hd,
    curvature: cv,
    count,
    length,
    step,
    halfWidth: TRACK_HALF_WIDTH,
    // Start line: sample 0, on the beach straight, heading east.
    start: { x: samples[0][0], y: samples[0][1], angle: hd[0] },
    scenery: buildScenery(samples, hd, cv, count),
  };
}

/** Trees, rocks, grandstands and beach umbrellas, placed off the racing line. */
function buildScenery(samples, heading, curvature, count) {
  const rand = mulberry32(20261202);
  const trees = [];
  const rocks = [];
  const umbrellas = [];
  const stands = [];
  const palms = [];
  // Scatter trees in the hills (north-west) and along the tree-lined run home,
  // keeping a clear margin from the asphalt.
  for (let tries = 0; tries < 2600 && trees.length < 240; tries += 1) {
    const x = 250 + rand() * 4700;
    const y = 800 + rand() * 2900;
    if (distanceToTrack(x, y, samples, count) < TRACK_HALF_WIDTH + 46) continue;
    // No trees in the sea or the bay.
    if (inWater(x, y)) continue;
    trees.push({ x, y, r: 13 + rand() * 14, hue: rand() });
  }
  for (let tries = 0; tries < 900 && rocks.length < 70; tries += 1) {
    const x = 300 + rand() * 4600;
    const y = 900 + rand() * 2800;
    if (distanceToTrack(x, y, samples, count) < TRACK_HALF_WIDTH + 30) continue;
    if (inWater(x, y)) continue;
    rocks.push({ x, y, r: 8 + rand() * 16, hue: rand() });
  }
  // Beach umbrellas along the start straight's south side (the beach).
  for (let i = 0; i < 10; i += 1) {
    const s = samples[Math.floor((i / 10) * 130 + 20)];
    const h = heading[Math.floor((i / 10) * 130 + 20)];
    const nx = Math.cos(h + Math.PI / 2);
    const ny = Math.sin(h + Math.PI / 2);
    umbrellas.push({ x: s[0] + nx * (TRACK_HALF_WIDTH + 90 + (i % 3) * 40), y: s[1] + ny * (TRACK_HALF_WIDTH + 90 + (i % 3) * 40), hue: i % 4 });
  }
  // Palm trees lining the beach straight.
  for (let i = 0; i < 26; i += 1) {
    const idx = Math.floor((i / 26) * 260 + 10);
    const s = samples[idx];
    const h = heading[idx];
    const side = i % 2 === 0 ? 1 : -1;
    palms.push({ x: s[0] + Math.cos(h + Math.PI / 2) * side * (TRACK_HALF_WIDTH + 34), y: s[1] + Math.sin(h + Math.PI / 2) * side * (TRACK_HALF_WIDTH + 34), lean: (rand() - 0.5) * 0.3 });
  }
  // Grandstand opposite the pits, just past the start line.
  const gs = samples[60];
  const gh = heading[60];
  stands.push({ x: gs[0] + Math.cos(gh - Math.PI / 2) * (TRACK_HALF_WIDTH + 70), y: gs[1] + Math.sin(gh - Math.PI / 2) * (TRACK_HALF_WIDTH + 70), angle: gh, w: 420, d: 90 });
  return { trees, rocks, umbrellas, stands, palms };
}

function distanceToTrack(x, y, samples, count) {
  // Coarse scan is fine for one-off scenery placement.
  let best = Infinity;
  for (let i = 0; i < count; i += 7) {
    const dx = x - samples[i][0];
    const dy = y - samples[i][1];
    const d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/**
 * Nearest sample index to (x, y), searching outward from a hint index so it
 * stays O(1) per frame instead of scanning the whole lap.
 */
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  let best = hint;
  let bestD = Infinity;
  for (let k = -40; k <= 40; k += 1) {
    const i = (hint + k + count) % count;
    const dx = x - samples[i][0];
    const dy = y - samples[i][1];
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  // If the hint was stale (teleport, lap wrap), fall back to a coarse scan.
  if (bestD > 400 * 400) {
    for (let i = 0; i < count; i += 4) {
      const dx = x - samples[i][0];
      const dy = y - samples[i][1];
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return best;
}

/** Lateral offset from the centreline at sample `i`, and distance to it. */
export function lateralOffset(track, i, x, y) {
  const s = track.samples[i];
  const h = track.heading[i];
  const dx = x - s[0];
  const dy = y - s[1];
  return {
    along: dx * Math.cos(h) + dy * Math.sin(h),
    lateral: -dx * Math.sin(h) + dy * Math.cos(h),
    dist: Math.hypot(dx, dy),
  };
}

/** A point on the track `ahead` units ahead of sample `i`, shifted sideways. */
export function pointAhead(track, i, ahead, lateral) {
  const idx = (i + Math.round(ahead / track.step) + track.count) % track.count;
  const s = track.samples[idx];
  const h = track.heading[idx];
  return {
    x: s[0] + Math.cos(h + Math.PI / 2) * lateral,
    y: s[1] + Math.sin(h + Math.PI / 2) * lateral,
    heading: h,
    curvature: track.curvature[idx],
    index: idx,
  };
}

/** World bounds for the camera and the minimap. */
export const WORLD = { minX: 380, minY: 950, maxX: 4300, maxY: 3900 };
