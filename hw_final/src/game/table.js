export const BALL_RADIUS = 0.5;
export const GRAVITY = 10;
export const SUBSTEPS = 8;
export const MAX_SPEED = 42;
export const LAUNCH_SPEED = 26, LAUNCH_CHARGE_SPEED = 14;
export const MULTIBALL_SCORE = 1500;
export const MULTIBALL_RESPAWN_BASE = 3000;
export const MULTIBALL_RESPAWN_ESCALATION = 1000;
export const MULTIBALL_RESPAWN_CAP = 6000;
export const MULTIBALL_THIRD_BALL_BONUS = 2500;
export const MAX_ACTIVE_BALLS = 3;
export const TRANSITION_DURATION = 2.5;
export const BALL_SAVE_DURATION = 3.5;
export const LEVELS = [
  { name: "Practice", goal: 8000,  time: 65, maxBalls: 3, mbBase: 2500, mbStep: 1500, burst: 1, palette: 0 },
  { name: "Rally",    goal: 16000, time: 58, maxBalls: 3, mbBase: 3500, mbStep: 2000, burst: 1, palette: 0 },
  { name: "Tempo",    goal: 28000, time: 52, maxBalls: 3, mbBase: 4500, mbStep: 2500, burst: 1, palette: 1 },
  { name: "Pressure", goal: 45000, time: 48, maxBalls: 3, mbBase: 6000, mbStep: 3000, burst: 1, palette: 2 },
  { name: "Overtime", goal: 65000, time: 45, maxBalls: 2, mbBase: 8000, mbStep: 4000, burst: 1, palette: 1 },
];
function romanNumeral(n) {
  const numerals = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [val, sym] of numerals) {
    while (n >= val) { out += sym; n -= val; }
  }
  return out;
}
export function levelConfig(index) {
  if (index < LEVELS.length) return LEVELS[index];
  const extra = index - LEVELS.length + 1;
  return {
    name: `Overtime ${romanNumeral(extra + 1)}`,
    goal: 65000 + extra * 25000,
    time: Math.max(35, 45 - extra * 2),
    maxBalls: 2,
    mbBase: 8000 + extra * 1500,
    mbStep: 4000,
    burst: 1,
    palette: (index + 1) % 3,
  };
}
export const COMBO_TIMEOUT = 2;
export const COMBO_STEP = 2;
export const MAX_MULTIPLIER = 5;
export const ARCADE_COMBO_STEP = 4;
export const ARCADE_MAX_MULTIPLIER = 3;
export const LANE_X = 18.4;
export const FLIPPER_Y = 4.6;
export const GATE_X = 9.2;
export const GATE_HALF = 2.0;
export const TILT_MAX = 0.08;
export const TILT_SPEED = 0.6;
export const TILT_GRAVITY = 250;
export const ARROW_REACH = 1.0, ARROW_BOOST = 1.5, LANE_BOOST = 3;
export const ARROW_LIT = 0.25;
export const LAUNCH_FLASH = 0.3;
export const AIM_SPACING = 0.4, AIM_MARGIN = 0.05, AIM_SPEED_STEP = 1.2, AIM_TARGET_SPREAD = 1.5, AIM_TARGET_STEP = 0.25;
export const WALL_SOUND_DV = 2;

function arc(cx, cy, r, from, to, n = 10) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = from + (to - from) * i / n;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

function chain(points) {
  const segs = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6) segs.push({ a, b });
  }
  return segs;
}

function makeFlipper(pivot, side, restAngle = -0.5, upAngle = 0.45) {
  return {
    pivot, side,
    length: 3.2,
    radius: 0.3,
    restAngle,
    upAngle,
    speed: 11,
    angle: restAngle,
    omega: 0,
    pressed: false,
  };
}

function arrowRow(start, step, count, dir, boost = ARROW_BOOST) {
  return Array.from({ length: count }, (_, i) => ({
    p: [start[0] + step[0] * i, start[1] + step[1] * i],
    dir,
    boost: boost * (i + 1),
    lit: 0,
    over: false,
  }));
}

export const FIELDS = [
  { x0: 0, y0: 0, x1: 20, y1: 36 },
  { x0: 2.2, y0: 37.2, x1: 16.2, y1: 63 },
  { x0: 2.2, y0: 64.2, x1: 16.2, y1: 80 },
];

export const fieldIndexForY = y =>
  Math.max(0, FIELDS.findLastIndex(field => y > field.y0 + FLIPPER_Y));

function gate(x, below, above) {
  const y = above.y0 + FLIPPER_Y;
  const left = [x - GATE_HALF - 3.1, y], right = [x + GATE_HALF + 3.1, y];
  return {
    x, below,
    walls: [
      { a: [above.x0, y + 3.4], b: left },
      { a: [above.x1, y + 3.4], b: right },
      ...chain([left, [x - GATE_HALF, above.y0 + 1], [x - GATE_HALF, below.y1]]),
      ...chain([right, [x + GATE_HALF, above.y0 + 1], [x + GATE_HALF, below.y1]]),
    ],
    flippers: [makeFlipper(left, +1), makeFlipper(right, -1)],
  };
}

export const GATES = [
  gate(GATE_X, FIELDS[0], FIELDS[1]),
  gate(GATE_X, FIELDS[1], FIELDS[2]),
];

export const CLASSIC_BUMPERS = [
  { c: [6, 24], r: 1.2, kick: 13, points: 100, lit: 0 },
  { c: [12.4, 24], r: 1.2, kick: 13, points: 100, lit: 0 },
  { c: [9.2, 19], r: 1.2, kick: 13, points: 100, lit: 0 },
  { c: [5.6, 51], r: 1.0, kick: 13, points: 200, lit: 0 },
  { c: [12.8, 51], r: 1.0, kick: 13, points: 200, lit: 0 },
  { c: [6.2, 75.5], r: 1.0, kick: 13, points: 500, lit: 0 },
  { c: [12.2, 75.5], r: 1.0, kick: 13, points: 500, lit: 0 },
  { c: [9.2, 77.5], r: 1.0, kick: 13, points: 500, lit: 0 },
];

export const table = {
  fields: FIELDS,
  gates: GATES,
  walls: [
    ...chain([
      [0, 8], [0, 32],
      ...arc(4, 32, 4, Math.PI, Math.PI / 2),
      [GATE_X - GATE_HALF, 36],
    ]),
    ...chain([
      [GATE_X + GATE_HALF, 36],
      ...arc(16, 32, 4, Math.PI / 2, 0),
      [20, 0],
    ]),
    { a: [LANE_X, 0], b: [LANE_X, 28] },
    { a: [LANE_X, 0.5], b: [20, 0.5] },
    { a: [0, 8], b: [5.4, 4.9] },
    { a: [LANE_X, 8], b: [13.0, 4.9] },
    { a: [5.4, 4.6], b: [5.4, -1], hidden: true },
    { a: [13.0, 4.6], b: [13.0, -1], hidden: true },
    { a: [0, 25.2], b: [0.6, 24.3], hidden: true },
    ...chain([[2.2, 45.2], [2.2, 59], [6.2, 63], [GATE_X - GATE_HALF, 63]]),
    ...chain([[GATE_X + GATE_HALF, 63], [12.2, 63], [16.2, 59], [16.2, 45.2]]),
    ...chain([[2.2, 72.2], [2.2, 73], ...arc(9.2, 73, 7, Math.PI, 0, 24), [16.2, 72.2]]),
    ...GATES.flatMap(g => g.walls),
  ],
  bumpers: CLASSIC_BUMPERS.map(bp => ({ ...bp, c: [...bp.c] })),
  flippers: [
    makeFlipper([5.4, 4.6], +1),
    makeFlipper([13.0, 4.6], -1),
    makeFlipper([0.6, 24], +1, -0.3, 0.2),
    ...GATES.flatMap(g => g.flippers),
  ],
  arrows: [
    ...arrowRow([19.2, 3.01], [0, 2.6], 10, [0, 1], LANE_BOOST),
    ...arrowRow([13.59, 33.2], [-2, 0], 4, [-1, 0]),
    ...arrowRow([9.2, 47.52], [0, 2], 7, [0, 1]),
  ],
};

export function flipperTip(f, angle = f.angle) {
  return [f.pivot[0] + f.side * f.length * Math.cos(angle),
          f.pivot[1] + f.length * Math.sin(angle)];
}

function distToSegment(p, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1];
  const lenSq = abx * abx + aby * aby;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / lenSq)) : 0;
  return Math.hypot(p[0] - (a[0] + abx * t), p[1] - (a[1] + aby * t));
}

function fieldBox(fieldIndex, r) {
  if (fieldIndex === 0) return { x0: 2.3 + r, x1: 16.8 - r, y0: 11.8 + r, y1: 31.2 - r };
  if (fieldIndex === 1) return { x0: 3.55 + r, x1: 14.85 - r, y0: 46.8 + r, y1: 59.8 - r };
  return { x0: 3.5 + r, x1: 14.9 - r, y0: 72.8 + r, y1: 79.0 - r };
}

function inFieldBounds(c, r, fieldIndex) {
  const box = fieldBox(fieldIndex, r);
  if (c[0] < box.x0 || c[0] > box.x1 || c[1] < box.y0 || c[1] > box.y1) return false;
  if (fieldIndex === 0) {
    if (Math.hypot(c[0] - 0.6, c[1] - 24) < r + 3.5) return false;
    if (Math.hypot(c[0] - 9.2, c[1] - 16) < r + 1.15) return false;
  } else if (fieldIndex === 2) {
    if (Math.hypot(c[0] - 9.2, c[1] - 73) > 7 - 1.3 - r) return false;
  }
  return true;
}

function canPlaceBumper(c, r, fieldIndex, placed) {
  if (!inFieldBounds(c, r, fieldIndex)) return false;
  for (let i = 0; i < placed.length; i++) {
    const b = placed[i];
    if (Math.hypot(c[0] - b.c[0], c[1] - b.c[1]) < r + b.r + 1.35) return false;
  }
  for (let i = 0; i < table.walls.length; i++) {
    const w = table.walls[i];
    if (distToSegment(c, w.a, w.b) < r + 1.3) return false;
  }
  for (let i = 0; i < table.flippers.length; i++) {
    const f = table.flippers[i];
    if (distToSegment(c, f.pivot, flipperTip(f, f.restAngle)) < r + f.radius + 1.3) return false;
    if (distToSegment(c, f.pivot, flipperTip(f, f.upAngle)) < r + f.radius + 1.3) return false;
  }
  return true;
}

function ringPoints(cx, cy, rx, ry, count, phase = 0) {
  return Array.from({ length: count }, (_, i) => {
    const a = phase + (2 * Math.PI * i) / count;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
}

function fieldPatternCandidates(fieldIndex, levelIndex, count) {
  const tier = Math.min(4, levelIndex);
  const flip = Math.random() < 0.5 ? 1 : -1;
  const phase = Math.random() * Math.PI * 2;
  if (fieldIndex === 0) {
    const cx = 9.4 + (Math.random() - 0.5) * 1.4;
    const cy = 22.0 + (Math.random() - 0.5) * 1.4;
    if (tier === 0) {
      return [
        [cx - 3.6, cy + 2.6], [cx + 3.6, cy + 2.6],
        [cx, cy - 2.4], [cx + flip * 2.2, cy + 5.8],
      ];
    }
    if (tier === 1) {
      return [
        [cx - 4.4, cy + 3.4], [cx + 4.4, cy + 3.4],
        [cx - 2.3, cy - 0.8], [cx + 2.3, cy - 0.8],
        [cx, cy - 4.8],
      ];
    }
    if (tier === 2) {
      return [
        ...ringPoints(cx, cy, 4.4, 4.8, 5, phase),
        [cx, cy],
      ];
    }
    if (tier === 3) {
      return [
        [cx - 4.4, cy + 4.8], [cx - 4.0, cy + 0.8], [cx - 3.6, cy - 3.2],
        [cx + 4.4, cy + 4.8], [cx + 4.0, cy + 0.8], [cx + 3.6, cy - 3.2],
        [cx, cy + 3.0], [cx, cy - 1.6],
      ];
    }
    const pts = [];
    for (let i = 0; i < count; i++) {
      const t = (i + 0.4) / count;
      const a = phase + t * Math.PI * 3.1 * flip;
      const rad = 1.6 + t * 4.4;
      pts.push([cx + rad * Math.cos(a), cy + rad * 1.25 * Math.sin(a)]);
    }
    return pts;
  }
  if (fieldIndex === 1) {
    const cx = 9.2 + (Math.random() - 0.5) * 0.8;
    const cy = 53.0 + (Math.random() - 0.5) * 0.8;
    if (tier === 0) {
      return [[cx - 3.2, cy + 1.8], [cx + 3.2, cy + 1.8], [cx, cy - 2.8]];
    }
    if (tier === 1) {
      return [[cx - 3.4, cy], [cx + 3.4, cy], [cx, cy + 3.4], [cx, cy - 3.4]];
    }
    if (tier === 2) {
      return [...ringPoints(cx, cy, 3.6, 3.6, 4, phase), [cx, cy]];
    }
    if (tier === 3) {
      return [
        [cx - 3.6, cy + 3.6], [cx + 3.6, cy + 3.6],
        [cx - 3.6, cy - 2.6], [cx + 3.6, cy - 2.6],
        [cx, cy + 0.6], [cx + flip * 1.8, cy - 4.4],
      ];
    }
    return [...ringPoints(cx, cy, 3.8, 3.8, 6, phase), [cx, cy]];
  }
  const cx = 9.2, cy = 73.0;
  if (tier === 0) {
    return [[cx - 2.9, 75.3], [cx + 2.9, 75.3], [cx + flip * 0.4, 77.5]];
  }
  if (tier === 1) {
    return [[cx - 3.5, 74.6], [cx + 3.5, 74.6], [cx - 1.6, 77.2], [cx + 1.6, 77.2]];
  }
  const outerCount = Math.min(4, count - 1);
  const arcPts = Array.from({ length: outerCount }, (_, i) => {
    const a = 0.25 + ((Math.PI - 0.5) * i) / Math.max(1, outerCount - 1);
    return [cx + 3.9 * Math.cos(a), cy + 3.9 * Math.sin(a)];
  });
  return [...arcPts, [cx - 1.4 * flip, 74.2], [cx + 1.4 * flip, 74.2]];
}

function placeFieldBumpers(fieldIndex, count, baseRadius, points, levelIndex, placed) {
  const candidates = fieldPatternCandidates(fieldIndex, levelIndex, count);
  const jitter = fieldIndex === 2 ? 0.55 : 1.05;
  let fieldCount = 0;

  for (let i = 0; i < candidates.length && fieldCount < count; i++) {
    const anchor = candidates[i];
    for (let attempt = 0; attempt < 18; attempt++) {
      const scale = attempt < 8 ? jitter : jitter * 0.45;
      const c = attempt === 17
        ? [...anchor]
        : [anchor[0] + (Math.random() - 0.5) * 2 * scale, anchor[1] + (Math.random() - 0.5) * 2 * scale];
      const r = Math.max(0.66, baseRadius + (Math.random() - 0.5) * 0.14);
      if (canPlaceBumper(c, r, fieldIndex, placed)) {
        placed.push({ c, r, kick: 13, points, lit: 0 });
        fieldCount++;
        break;
      }
    }
  }

  const box = fieldBox(fieldIndex, baseRadius);
  for (let attempt = 0; attempt < 240 && fieldCount < count; attempt++) {
    const r = Math.max(0.66, baseRadius - (attempt > 120 ? 0.08 : 0) + (Math.random() - 0.5) * 0.12);
    const c = [
      box.x0 + Math.random() * Math.max(0.2, box.x1 - box.x0),
      box.y0 + Math.random() * Math.max(0.2, box.y1 - box.y0),
    ];
    if (canPlaceBumper(c, r, fieldIndex, placed)) {
      placed.push({ c, r, kick: 13, points, lit: 0 });
      fieldCount++;
    }
  }
}

const ARCADE_BUMPER_LAYOUTS = [
  { counts: [4, 3, 3], radii: [1.05, 0.95, 0.90] },
  { counts: [5, 4, 4], radii: [0.98, 0.88, 0.82] },
  { counts: [6, 5, 5], radii: [0.92, 0.82, 0.75] },
  { counts: [8, 6, 5], radii: [0.85, 0.78, 0.72] },
  { counts: [9, 7, 6], radii: [0.80, 0.74, 0.68] },
];

export function resetClassicBumpers() {
  table.bumpers = CLASSIC_BUMPERS.map(bp => ({ ...bp, c: [...bp.c] }));
}

export function generateArcadeBumpers(levelIndex = 0) {
  const extra = Math.max(0, levelIndex - ARCADE_BUMPER_LAYOUTS.length + 1);
  const layout = levelIndex < ARCADE_BUMPER_LAYOUTS.length
    ? ARCADE_BUMPER_LAYOUTS[levelIndex]
    : {
        counts: [9 + Math.min(3, extra), 7 + Math.min(2, Math.floor(extra / 2)), 6],
        radii: [0.76, 0.72, 0.68],
      };
  const points = [100, 200, 500];
  const placed = [];
  for (let fieldIndex = 0; fieldIndex < 3; fieldIndex++) {
    placeFieldBumpers(
      fieldIndex,
      layout.counts[fieldIndex],
      layout.radii[fieldIndex],
      points[fieldIndex],
      levelIndex,
      placed,
    );
  }
  table.bumpers = placed;
}

