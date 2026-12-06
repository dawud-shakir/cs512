import { identity, multiply, orthonormalize, rotateAxis } from "../math/mat4.js";
import {
  ARCADE_MAX_BALLS, ARROW_LIT, ARROW_REACH, AIM_MARGIN, AIM_SPACING, AIM_SPEED_STEP,
  AIM_TARGET_SPREAD, AIM_TARGET_STEP, BALL_RADIUS, BALL_SAVE_DURATION,
  COMBO_STEP, COMBO_TIMEOUT, FASTMO_DURATION, FASTMO_SCALE, FIELDS, FLIPPER_Y,
  GATE_HALF, GRAVITY, LAUNCH_CHARGE_SPEED, LAUNCH_FLASH, LAUNCH_SPEED, LANE_X,
  MAX_ACTIVE_BALLS, MAX_MULTIPLIER, MAX_SPEED, MULTIBALL_RESPAWN_BASE,
  MULTIBALL_RESPAWN_CAP, MULTIBALL_RESPAWN_ESCALATION, MULTIBALL_SCORE,
  MULTIBALL_THIRD_BALL_BONUS, SLOWMO_DURATION, SLOWMO_SCALE, SUBSTEPS,
  SWARM_COST, SWARM_SAVE_DURATION, TIME_CHARGE_MAX, TIME_DILATION_COST,
  TILT_GRAVITY, TILT_MAX, TILT_SPEED, TRANSITION_DURATION, WALL_SOUND_DV,
  fieldIndexForY, flipperTip, levelConfig, table,
} from "./table.js";

function createBall(p = [0, 0], v = [0, 0], tint = null) {
  return {
    p,
    v,
    rotation: identity(),
    tint,
    highestField: fieldIndexForY(p[1]),
    bumperContacts: new Set(),
    arrowContacts: new Set(),
    flipperKicks: new Set(),
  };
}

export const game = {
  mode: "arcade",
  ball: createBall(),
  activeBalls: [],
  score: 0,
  combo: 0,
  comboTimer: 0,
  multiplier: 1,
  balls: 3,
  field: 0,
  tilt: [0, 0],
  tilting: [false, false, false, false],
  tiltStick: [0, 0],
  difficulty: 0.5,
  state: "ready",
  attract: true,
  charge: 0,
  charging: false,
  launch: 0,
  nextMultiballScore: MULTIBALL_SCORE,
  multiballFloorScore: 0,
  multiballsEarned: 0,
  multiballNotice: 0,
  multiballCandidate: null,
  level: 0,
  levelStartScore: 0,
  levelGoal: levelConfig(0).goal,
  timeLeft: levelConfig(0).time,
  timeMax: levelConfig(0).time,
  lastCountdownTick: null,
  transitionTimer: 0,
  transitionData: null,
  timeCharge: TIME_CHARGE_MAX,
  dilationMode: "normal",
  dilationTimer: 0,
  timeScale: 1,
  ballSaveTimer: 0,
  popups: [],
  gameOverReason: null,
  sounds: new Set(),
};

const ballOnPlunger = ball => ball.p[0] > LANE_X && ball.p[1] < 2;

export function currentLevelConfig() {
  return levelConfig(game.level);
}

export function activeMaxBalls() {
  return game.mode === "arcade" ? currentLevelConfig().maxBalls : MAX_ACTIVE_BALLS;
}

function addPopup(x, y, text, tone = "pts") {
  if (game.popups.length >= 14) game.popups.shift();
  game.popups.push({ x, y, text, tone, age: 0, life: 1.05, sx: null, sy: null });
}

function addBonusTime(seconds, x = null, y = null, label = null) {
  if (game.mode !== "arcade" || game.state !== "play") return;
  const cap = game.timeMax + 15;
  game.timeLeft = Math.min(cap, game.timeLeft + seconds);
  if (game.timeLeft > 10) game.lastCountdownTick = null;
  if (x !== null && y !== null) addPopup(x, y, label ?? `+${seconds}s TIME`, "time");
}

function resetCombo() {
  game.combo = 0;
  game.comboTimer = 0;
  game.multiplier = 1;
}

function registerBumperHit(points, bp) {
  game.combo++;
  game.comboTimer = COMBO_TIMEOUT;
  game.multiplier = Math.min(MAX_MULTIPLIER, 1 + Math.floor((game.combo - 1) / COMBO_STEP));
  const hyperMult = game.dilationMode === "fast" ? 2 : 1;
  const gained = points * game.multiplier * hyperMult;
  game.score += gained;
  game.timeCharge = Math.min(TIME_CHARGE_MAX, game.timeCharge + 3);
  if (bp && (game.activeBalls.length <= 6 || game.combo % 4 === 0)) {
    const label = hyperMult > 1 ? `HYPER +${gained}` : `+${gained}`;
    addPopup(bp.c[0], bp.c[1], label, hyperMult > 1 ? "hyper" : "pts");
    if (game.mode === "arcade" && game.combo % 6 === 0 && game.timeLeft < game.timeMax + 15) {
      addBonusTime(bp.points >= 500 ? 2 : 1, bp.c[0], bp.c[1] + 1.4, bp.points >= 500 ? "+2s TIME" : "+1s TIME");
    }
  }
}

function nextRespawnGap() {
  if (game.mode === "arcade") {
    const cfg = currentLevelConfig();
    return cfg.mbBase + game.activeBalls.length * cfg.mbStep;
  }
  return Math.min(
    MULTIBALL_RESPAWN_CAP,
    MULTIBALL_RESPAWN_BASE + Math.max(0, game.multiballsEarned - 1) * MULTIBALL_RESPAWN_ESCALATION,
  );
}

export function nextMultiballTarget() {
  if (game.activeBalls.length >= activeMaxBalls()) return null;
  if (game.mode === "classic" && game.activeBalls.length >= 2) {
    return game.nextMultiballScore + MULTIBALL_THIRD_BALL_BONUS;
  }
  return game.nextMultiballScore;
}

export function multiballProgress() {
  const target = nextMultiballTarget();
  if (target === null) return { target: null, progress: 1 };
  const span = Math.max(1, target - game.multiballFloorScore);
  const progress = Math.max(0, Math.min(1, (game.score - game.multiballFloorScore) / span));
  return { target, progress };
}

export function resetBall() {
  game.ball = createBall([(LANE_X + FIELDS[0].x1) / 2, 0.5 + BALL_RADIUS]);
  game.activeBalls = [game.ball];
  game.multiballCandidate = null;
  game.multiballsEarned = 0;
  game.multiballFloorScore = game.score;
  const firstGap = game.mode === "arcade" ? currentLevelConfig().mbBase : MULTIBALL_SCORE;
  game.nextMultiballScore = game.score + firstGap;
  resetCombo();
  game.charging = false;
  game.charge = 0;
  game.launch = 0;
  game.field = 0;
  game.dilationMode = "normal";
  game.dilationTimer = 0;
  game.timeScale = 1;
  game.state = "ready";
}

function clearTableLights() {
  for (const bp of table.bumpers) bp.lit = 0;
  for (const a of table.arrows) a.lit = 0;
}

export function teleportBall(position, field = fieldIndexForY(position[1])) {
  game.ball = createBall([...position]);
  game.activeBalls = [game.ball];
  game.multiballCandidate = null;
  if (game.score >= game.nextMultiballScore) {
    game.multiballFloorScore = game.score;
    game.nextMultiballScore = game.score + nextRespawnGap();
  }
  resetCombo();
  game.charging = false;
  game.charge = 0;
  game.field = field;
  if (game.timeLeft <= 0) game.timeLeft = game.timeMax;
  game.state = "play";
  game.attract = false;
}

export function newGame(mode = game.mode) {
  game.mode = mode === "classic" ? "classic" : "arcade";
  game.score = 0;
  game.balls = 3;
  game.multiballNotice = 0;
  game.attract = true;
  game.level = 0;
  const cfg = currentLevelConfig();
  game.levelStartScore = 0;
  game.levelGoal = cfg.goal;
  game.timeLeft = cfg.time;
  game.timeMax = cfg.time;
  game.lastCountdownTick = null;
  game.transitionTimer = 0;
  game.transitionData = null;
  game.timeCharge = TIME_DILATION_COST;
  game.dilationMode = "normal";
  game.dilationTimer = 0;
  game.timeScale = 1;
  game.ballSaveTimer = 0;
  game.popups = [];
  game.gameOverReason = null;
  clearTableLights();
  resetBall();
}

export function setGameMode(mode) {
  const next = mode === "classic" ? "classic" : "arcade";
  if (next === game.mode) return;
  newGame(next);
}

export function activateSlowMo() {
  if (game.state !== "play" || game.dilationMode === "slow" || game.timeCharge < TIME_DILATION_COST) return false;
  game.timeCharge -= TIME_DILATION_COST;
  game.dilationMode = "slow";
  game.dilationTimer = SLOWMO_DURATION;
  game.sounds.add("slowMo");
  addPopup(game.ball.p[0], game.ball.p[1] + 1.5, "SLOW-MO", "slow");
  return true;
}

export function activateFastMo() {
  if (game.state !== "play" || game.dilationMode === "fast" || game.timeCharge < TIME_DILATION_COST) return false;
  game.timeCharge -= TIME_DILATION_COST;
  game.dilationMode = "fast";
  game.dilationTimer = FASTMO_DURATION;
  game.sounds.add("fastMo");
  addPopup(game.ball.p[0], game.ball.p[1] + 1.5, "HYPER 2x", "hyper");
  return true;
}

export function activateSwarm() {
  if (game.state !== "play" || game.timeCharge < SWARM_COST || game.activeBalls.length >= ARCADE_MAX_BALLS) return false;
  game.timeCharge -= SWARM_COST;
  const src = game.activeBalls[0] ?? null;
  const count = ARCADE_MAX_BALLS - game.activeBalls.length;
  for (let i = 0; i < count; i++) {
    spawnExtraBall(src, { advanceProgression: false, fieldIndex: i % 3 === 0 ? 1 : 0 });
  }
  game.ballSaveTimer = Math.max(game.ballSaveTimer, SWARM_SAVE_DURATION);
  game.sounds.add("levelClear");
  addPopup(9.2, 20, "30-BALL SWARM!", "multiball");
  return true;
}

export function setPlunger(down) {
  if (game.state === "over") { if (down) newGame(); return; }
  if (down) { game.charging = true; return; }
  const plungerBalls = game.activeBalls.filter(ballOnPlunger);
  if (game.charging && plungerBalls.length) {
    const speed = LAUNCH_SPEED + LAUNCH_CHARGE_SPEED * game.charge;
    for (const ball of plungerBalls) ball.v = [0, speed];
    game.state = "play";
    game.attract = false;
    game.launch = LAUNCH_FLASH;
    game.sounds.add("launch");
  }
  game.charging = false;
  game.charge = 0;
}

export function setTilt(i, down) { game.tilting[i] = down; }
export function setTiltStick(x, y) { game.tiltStick = [x, y]; }

export function setFlipper(i, down) {
  for (const f of table.flippers) if (f.side === (i === 0 ? 1 : -1)) f.pressed = down;
  if (down) game.sounds.add("flipper");
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];

function closestOnSegment(p, a, b) {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab)));
  return [a[0] + ab[0] * t, a[1] + ab[1] * t];
}

function resolvePoint(ball, qx, qy, reach, restitution, vsx = 0, vsy = 0) {
  const dx = ball.p[0] - qx, dy = ball.p[1] - qy;
  const distSq = dx * dx + dy * dy;
  if (distSq >= reach * reach || distSq === 0) return false;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist, ny = dy / dist;
  ball.p[0] += nx * (reach - dist);
  ball.p[1] += ny * (reach - dist);
  const vn = (ball.v[0] - vsx) * nx + (ball.v[1] - vsy) * ny;
  if (vn < 0) {
    ball.v[0] -= (1 + restitution) * vn * nx;
    ball.v[1] -= (1 + restitution) * vn * ny;
  }
  return true;
}

function resolveSegment(ball, ax, ay, bx, by, reach, restitution) {
  const abx = bx - ax, aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  const t = abLenSq > 0 ? Math.max(0, Math.min(1, ((ball.p[0] - ax) * abx + (ball.p[1] - ay) * aby) / abLenSq)) : 0;
  return resolvePoint(ball, ax + abx * t, ay + aby * t, reach, restitution);
}

function resolveFlipper(ball, f) {
  const ax = f.pivot[0], ay = f.pivot[1];
  const abx = f.side * f.length * Math.cos(f.angle);
  const aby = f.length * Math.sin(f.angle);
  const t = Math.max(0, Math.min(1, ((ball.p[0] - ax) * abx + (ball.p[1] - ay) * aby) / (f.length * f.length)));
  const rx = abx * t, ry = aby * t;
  return resolvePoint(ball, ax + rx, ay + ry, BALL_RADIUS + f.radius, 0.3, -f.omega * ry, f.omega * rx);
}

const WALL_SOUND_DV_SQ = WALL_SOUND_DV * WALL_SOUND_DV;
const ARROW_REACH_SQ = ARROW_REACH * ARROW_REACH;

function collideWalls(ball) {
  for (let i = 0; i < table.walls.length; i++) {
    const w = table.walls[i];
    const vx = ball.v[0], vy = ball.v[1];
    if (resolveSegment(ball, w.a[0], w.a[1], w.b[0], w.b[1], BALL_RADIUS, 0.5)) {
      const dvx = ball.v[0] - vx, dvy = ball.v[1] - vy;
      if (dvx * dvx + dvy * dvy > WALL_SOUND_DV_SQ) game.sounds.add("wall");
    }
  }
}

function collideBumpers(ball) {
  for (let i = 0; i < table.bumpers.length; i++) {
    const bp = table.bumpers[i];
    if (!resolvePoint(ball, bp.c[0], bp.c[1], BALL_RADIUS + bp.r, 0.9)) {
      ball.bumperContacts.delete(bp);
      continue;
    }
    const dx = ball.p[0] - bp.c[0], dy = ball.p[1] - bp.c[1];
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      const nx = dx / len, ny = dy / len;
      const vn = ball.v[0] * nx + ball.v[1] * ny;
      if (vn < bp.kick) {
        ball.v[0] += (bp.kick - vn) * nx;
        ball.v[1] += (bp.kick - vn) * ny;
      }
    }
    if (!ball.bumperContacts.has(bp)) {
      registerBumperHit(bp.points, bp);
      bp.lit = 0.15;
      ball.bumperContacts.add(bp);
      game.sounds.add("bumper");
      const target = nextMultiballTarget();
      if (target !== null && game.score >= target)
        game.multiballCandidate = ball;
    }
  }
}

function collideFlippers(ball) {
  for (let i = 0; i < table.flippers.length; i++) {
    const f = table.flippers[i];
    const touching = resolveFlipper(ball, f);
    if (!f.pressed) ball.flipperKicks.delete(f);
    if (touching && f.side * f.omega > 0) ball.flipperKicks.add(f);
    else if (!touching && ball.flipperKicks.has(f)) {
      ball.flipperKicks.delete(f);
      aimShot(ball, f);
    }
  }
}

function crossArrows(ball) {
  for (let i = 0; i < table.arrows.length; i++) {
    const a = table.arrows[i];
    const dx = ball.p[0] - a.p[0], dy = ball.p[1] - a.p[1];
    const over = dx * dx + dy * dy < ARROW_REACH_SQ;
    if (over && !ball.arrowContacts.has(a)) {
      a.lit = ARROW_LIT;
      ball.v[0] += a.boost * a.dir[0];
      ball.v[1] += a.boost * a.dir[1];
      ball.arrowContacts.add(a);
    }
    if (!over) ball.arrowContacts.delete(a);
  }
}

function collideBalls(balls) {
  const diameter = BALL_RADIUS * 2;
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j];
      const dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1];
      const distance = Math.hypot(dx, dy);
      if (distance >= diameter) continue;

      const relativeX = b.v[0] - a.v[0], relativeY = b.v[1] - a.v[1];
      const relativeLength = Math.hypot(relativeX, relativeY);
      const nx = distance > 1e-8 ? dx / distance : relativeLength > 1e-8 ? -relativeX / relativeLength : 1;
      const ny = distance > 1e-8 ? dy / distance : relativeLength > 1e-8 ? -relativeY / relativeLength : 0;
      const overlap = (diameter - distance) / 2;
      a.p[0] -= nx * overlap;
      a.p[1] -= ny * overlap;
      b.p[0] += nx * overlap;
      b.p[1] += ny * overlap;

      const relativeSpeed = relativeX * nx + relativeY * ny;
      if (relativeSpeed < 0) {
        const impulse = -(1 + 0.9) * relativeSpeed / 2;
        a.v[0] -= impulse * nx;
        a.v[1] -= impulse * ny;
        b.v[0] += impulse * nx;
        b.v[1] += impulse * ny;
        if (Math.abs(relativeSpeed) > WALL_SOUND_DV) game.sounds.add("wall");
      }
    }
  }
}

const MULTIBALL_FALLBACKS = [[9.2, 29], [9.2, 57], [9.2, 72]];
const MULTIBALL_TINTS = [
  [0.95, 0.36, 0.06],
  [0.12, 0.92, 0.65],
  [0.95, 0.25, 0.78],
  [0.96, 0.78, 0.14],
  [0.58, 0.38, 0.98],
  [0.45, 0.96, 0.22],
];

function segmentsIntersect(a, b, c, d) {
  const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = cross(a, b, c), d2 = cross(a, b, d);
  const d3 = cross(c, d, a), d4 = cross(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0))
    && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function isValidSpawn(p, sourcePos, field, checkCrossing = true) {
  const margin = BALL_RADIUS + 0.05;
  if (p[0] < field.x0 + margin || p[0] > field.x1 - margin
      || p[1] < field.y0 + margin || p[1] > field.y1 - margin) return false;
  if (game.activeBalls.some(ball => Math.hypot(p[0] - ball.p[0], p[1] - ball.p[1]) < BALL_RADIUS * 2.1))
    return false;
  if (table.bumpers.some(bp => Math.hypot(p[0] - bp.c[0], p[1] - bp.c[1]) < BALL_RADIUS + bp.r + 0.05))
    return false;
  if (table.walls.some(w => {
    const q = closestOnSegment(p, w.a, w.b);
    return Math.hypot(p[0] - q[0], p[1] - q[1]) < margin
      || (checkCrossing && segmentsIntersect(sourcePos, p, w.a, w.b));
  })) return false;
  if (table.flippers.some(f => {
    const q = closestOnSegment(p, f.pivot, flipperTip(f));
    return Math.hypot(p[0] - q[0], p[1] - q[1]) < BALL_RADIUS + f.radius + 0.05;
  })) return false;
  return true;
}

function ringCandidates(anchor, radius) {
  const diag = radius * Math.SQRT1_2;
  return [
    [anchor[0] + radius, anchor[1]],
    [anchor[0] - radius, anchor[1]],
    [anchor[0], anchor[1] - radius],
    [anchor[0], anchor[1] + radius],
    [anchor[0] + diag, anchor[1] - diag],
    [anchor[0] - diag, anchor[1] - diag],
    [anchor[0] + diag, anchor[1] + diag],
    [anchor[0] - diag, anchor[1] + diag],
  ];
}

function nextBallTint() {
  const usedTints = new Set(game.activeBalls.map(b => b.tint).filter(Boolean));
  return MULTIBALL_TINTS.find(color => !usedTints.has(color))
    ?? MULTIBALL_TINTS[(game.activeBalls.length - 1) % MULTIBALL_TINTS.length];
}

const EXTRA_FIELD0_ANCHORS = [
  [6.0, 14.5], [12.4, 14.5], [9.2, 11.2], [4.5, 20.0], [14.0, 20.0],
];

function findSpawnPosition(source, fieldIndex) {
  const field = FIELDS[fieldIndex];
  const offset = BALL_RADIUS * 2.4;
  const fallback = MULTIBALL_FALLBACKS[fieldIndex] ?? MULTIBALL_FALLBACKS[0];
  if (source && !ballOnPlunger(source)) {
    const speed = Math.hypot(source.v[0], source.v[1]);
    const perpendicular = speed > 1e-8 ? [-source.v[1] / speed, source.v[0] / speed] : [1, 0];
    const candidates = [
      [source.p[0] + perpendicular[0] * offset, source.p[1] + perpendicular[1] * offset],
      [source.p[0] - perpendicular[0] * offset, source.p[1] - perpendicular[1] * offset],
      ...ringCandidates(source.p, offset),
    ];
    const hit = candidates.find(p => isValidSpawn(p, source.p, field, true));
    if (hit) return hit;
  }
  const sourcePos = source ? source.p : fallback;
  const anchors = fieldIndex === 0 ? [fallback, ...EXTRA_FIELD0_ANCHORS] : [fallback];
  for (const anchor of anchors) {
    const candidates = [
      anchor,
      ...ringCandidates(anchor, offset),
      ...ringCandidates(anchor, offset * 2),
      ...ringCandidates(anchor, offset * 3),
    ];
    const hit = candidates.find(p => isValidSpawn(p, sourcePos, field, false));
    if (hit) return hit;
  }
  return [...fallback];
}

function spawnExtraBall(source, { advanceProgression = true, fieldIndex = null } = {}) {
  const targetField = fieldIndex ?? (source && !ballOnPlunger(source) ? fieldIndexForY(source.p[1]) : game.field);
  const position = findSpawnPosition(fieldIndex === null ? source : null, targetField);
  const speed = source && !ballOnPlunger(source) ? Math.hypot(source.v[0], source.v[1]) : 0;
  let velocity;
  if (speed > 1e-8) {
    const angle = (source.v[0] < 0 ? -1 : 1) * 0.35;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    velocity = [source.v[0] * cos - source.v[1] * sin, source.v[0] * sin + source.v[1] * cos];
  } else {
    const dir = game.activeBalls.length % 2 === 0 ? 1 : -1;
    velocity = [dir * 10, 12];
  }
  game.activeBalls.push(createBall(position, velocity, nextBallTint()));
  if (advanceProgression) {
    game.multiballCandidate = null;
    game.multiballsEarned++;
    game.multiballFloorScore = game.score;
    game.nextMultiballScore = game.score + nextRespawnGap();
  }
  game.multiballNotice = 3;
  game.sounds.add("bumper");
}

function addMultiball() {
  const source = game.activeBalls.includes(game.multiballCandidate)
    ? game.multiballCandidate
    : game.activeBalls[0];
  if (!source) return;
  const maxBalls = activeMaxBalls();
  const burst = game.mode === "arcade" ? Math.min(currentLevelConfig().burst, maxBalls - game.activeBalls.length) : 1;
  for (let i = 0; i < burst; i++) {
    spawnExtraBall(source, { advanceProgression: i === 0 });
  }
  if (game.mode === "arcade") {
    game.ballSaveTimer = Math.max(game.ballSaveTimer, BALL_SAVE_DURATION);
    addPopup(source.p[0], source.p[1] + 1.2, burst > 1 ? `+${burst} BALLS!` : "+1 BALL!", "multiball");
  }
}

export function spawnBall(fieldIndex = null) {
  if (game.state === "over" || game.balls <= 0) newGame();
  const source = game.activeBalls[0] ?? null;
  spawnExtraBall(source, { advanceProgression: false, fieldIndex });
  game.charging = false;
  game.charge = 0;
  game.attract = false;
  game.state = "play";
  return true;
}

function isClear(p, v, goalY) {
  const fall = 0.5 * GRAVITY, t = (v[1] - Math.sqrt(v[1] * v[1] - 4 * fall * (goalY - p[1]))) / (2 * fall);
  if (!(t > 0)) return false;
  const steps = Math.ceil(Math.hypot(v[0], v[1]) * t / AIM_SPACING), path = [];
  for (let i = Math.ceil(BALL_RADIUS / AIM_SPACING); i <= steps; i++) {
    const s = t * i / steps;
    path.push([p[0] + v[0] * s, p[1] + v[1] * s - fall * s * s, s]);
  }
  const xs = path.map(q => q[0]), x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1;
  const hits = (closest, reach) => path.some(q => {
    const c = closest(q);
    return Math.hypot(q[0] - c[0], q[1] - c[1]) < reach + AIM_MARGIN;
  });
  const inRange = (a, b) => Math.max(a[0], b[0]) > x0 && Math.min(a[0], b[0]) < x1
    && Math.max(a[1], b[1]) > p[1] - 1 && Math.min(a[1], b[1]) < goalY + 1;
  const reach = f => [[f.pivot[0] - f.length, f.pivot[1] - f.length], [f.pivot[0] + f.length, f.pivot[1] + f.length]];
  return !table.bumpers.some(bp => hits(() => bp.c, BALL_RADIUS + bp.r))
    && !table.walls.some(w => inRange(w.a, w.b) && hits(q => closestOnSegment(q, w.a, w.b), BALL_RADIUS))
    && !table.flippers.some(f => inRange(...reach(f)) && hits(q => closestOnSegment(q, f.pivot,
      flipperTip(f, approach(f.angle, f.pressed ? f.upAngle : f.restAngle, f.speed * q[2]))), BALL_RADIUS + f.radius));
}

function aimShot(ball, hitter) {
  const field = FIELDS.findLastIndex(f => hitter.pivot[1] >= f.y0);
  if (field + 1 >= FIELDS.length || Math.random() < game.difficulty) return;
  const gate = table.gates[field], goalY = FIELDS[field + 1].y0 + FLIPPER_Y + 4;
  const g = GRAVITY, dy = goalY - ball.p[1];
  for (let speed = Math.sqrt(g * (dy + Math.hypot(GATE_HALF, dy))); speed <= MAX_SPEED; speed += AIM_SPEED_STEP)
    for (let tx = gate.x - AIM_TARGET_SPREAD; tx <= gate.x + AIM_TARGET_SPREAD; tx += AIM_TARGET_STEP) {
      const dx = tx - ball.p[0], v2 = speed * speed;
      const disc = v2 * v2 - g * (g * dx * dx + 2 * dy * v2);
      if (disc < 0) continue;
      const angle = Math.atan2(v2 - Math.sqrt(disc), g * dx);
      const v = [speed * Math.cos(angle), speed * Math.sin(angle)];
      if (isClear(ball.p, v, goalY)) { ball.v = v; return; }
    }
}

const approach = (value, target, step) =>
  Math.abs(target - value) <= step ? target : value + Math.sign(target - value) * step;

function moveFlippers(dt) {
  for (const f of table.flippers) {
    const prev = f.angle;
    f.angle = approach(f.angle, f.pressed ? f.upAngle : f.restAngle, f.speed * dt);
    f.omega = f.side * (f.angle - prev) / dt;
  }
}

const prevPos = [];

function endGame(reason) {
  game.state = "over";
  game.gameOverReason = reason;
  game.attract = true;
  game.charging = false;
  game.charge = 0;
  game.launch = 0;
  game.field = 0;
  game.dilationMode = "normal";
  game.dilationTimer = 0;
  game.timeScale = 1;
  clearTableLights();
}

function advanceLevel() {
  game.level++;
  const cfg = currentLevelConfig();
  game.levelStartScore = game.score;
  game.levelGoal = game.score + cfg.goal;
  game.timeLeft = cfg.time;
  game.timeMax = cfg.time;
  game.lastCountdownTick = null;
  game.transitionData = null;
  game.ballSaveTimer = BALL_SAVE_DURATION;
  game.multiballFloorScore = game.score;
  game.nextMultiballScore = game.score + cfg.mbBase;
  game.state = "play";
  if (game.activeBalls.length > cfg.maxBalls) {
    game.activeBalls.length = cfg.maxBalls;
    game.ball = game.activeBalls[0];
  }
  if (game.activeBalls.length === 0) {
    game.ball = createBall([9.2, 16], [6, 14]);
    game.activeBalls = [game.ball];
  }
}

export function stepPhysics(dt, realDt = dt) {
  const stepReal = realDt > 0 ? realDt : 0;
  if (!(dt > 0) && !(stepReal > 0)) return;

  for (let i = game.popups.length - 1; i >= 0; i--) {
    game.popups[i].age += stepReal;
    if (game.popups[i].age >= game.popups[i].life) game.popups.splice(i, 1);
  }

  if (game.state === "play") {
    if (game.dilationTimer > 0) {
      game.dilationTimer = Math.max(0, game.dilationTimer - stepReal);
      if (game.dilationTimer === 0) game.dilationMode = "normal";
    }
    const targetScale = game.dilationMode === "slow" ? SLOWMO_SCALE
      : game.dilationMode === "fast" ? FASTMO_SCALE : 1;
    const ease = 1 - Math.pow(0.001, stepReal);
    game.timeScale += (targetScale - game.timeScale) * ease;
  } else {
    game.timeScale = 1;
  }

  if (game.state === "transition") {
    game.transitionTimer = Math.max(0, game.transitionTimer - stepReal);
    for (const bp of table.bumpers) bp.lit = Math.max(0, bp.lit - stepReal * 0.4);
    for (const a of table.arrows) a.lit = Math.max(0, a.lit - stepReal * 0.4);
    const driftDt = stepReal * 0.12;
    const driftH = driftDt / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) {
      for (let b = 0; b < game.activeBalls.length; b++) {
        const ball = game.activeBalls[b];
        ball.p[0] += ball.v[0] * driftH;
        ball.p[1] += ball.v[1] * driftH;
        if (ball.p[1] < 1.5 && ball.v[1] < 0) ball.v[1] = -ball.v[1];
        collideWalls(ball);
      }
      collideBalls(game.activeBalls);
    }
    if (game.transitionTimer <= 0) advanceLevel();
    return;
  }

  if (!(dt > 0)) return;
  const h = dt / SUBSTEPS;
  const flipperDt = stepReal > 0 ? Math.max(dt, stepReal * 0.75) : dt;
  const flipperH = flipperDt / SUBSTEPS;

  if (game.charging) game.charge = Math.min(1, game.charge + stepReal);
  game.launch = Math.max(0, game.launch - stepReal);
  game.multiballNotice = Math.max(0, game.multiballNotice - stepReal);
  game.ballSaveTimer = Math.max(0, game.ballSaveTimer - stepReal);
  if (game.comboTimer > 0) {
    game.comboTimer -= dt;
    if (game.comboTimer <= 0) resetCombo();
  }
  const [left, right, down, up] = game.tilting;
  const tiltX = TILT_MAX * Math.max(-1, Math.min(1, right - left + game.tiltStick[0]));
  const tiltY = TILT_MAX * Math.max(-1, Math.min(1, up - down + game.tiltStick[1]));
  game.tilt[0] = approach(game.tilt[0], tiltX, TILT_SPEED * stepReal);
  game.tilt[1] = approach(game.tilt[1], tiltY, TILT_SPEED * stepReal);
  for (const bp of table.bumpers) bp.lit = Math.max(0, bp.lit - stepReal);
  for (const a of table.arrows) a.lit = Math.max(0, a.lit - stepReal);

  const sinTiltX = Math.sin(game.tilt[0]);
  const sinTiltY = Math.sin(game.tilt[1]);
  const balls = game.activeBalls;
  const ballCount = balls.length;

  for (let i = 0; i < SUBSTEPS; i++) {
    moveFlippers(flipperH);
    if (game.state !== "play") continue;
    for (let b = 0; b < ballCount; b++) {
      const ball = balls[b];
      prevPos[b * 2] = ball.p[0];
      prevPos[b * 2 + 1] = ball.p[1];
      ball.v[0] += TILT_GRAVITY * sinTiltX * h;
      ball.v[1] += (TILT_GRAVITY * sinTiltY - GRAVITY) * h;
      const speed = Math.hypot(ball.v[0], ball.v[1]);
      if (speed > MAX_SPEED) { ball.v[0] *= MAX_SPEED / speed; ball.v[1] *= MAX_SPEED / speed; }
      ball.p[0] += ball.v[0] * h;
      ball.p[1] += ball.v[1] * h;

      collideWalls(ball);
      collideBumpers(ball);
      collideFlippers(ball);
      crossArrows(ball);
    }
    collideBalls(balls);
    for (let b = 0; b < ballCount; b++) {
      const ball = balls[b];
      const dx = ball.p[0] - prevPos[b * 2], dy = ball.p[1] - prevPos[b * 2 + 1];
      const d = Math.hypot(dx, dy);
      if (d > 1e-6) ball.rotation = multiply(rotateAxis([-dy / d, dx / d, 0], d / BALL_RADIUS), ball.rotation);
    }
  }
  if (game.state === "play") {
    for (let b = 0; b < ballCount; b++) {
      balls[b].rotation = orthonormalize(balls[b].rotation);
      if (game.mode === "arcade") {
        const f = fieldIndexForY(balls[b].p[1]);
        if (f > balls[b].highestField) {
          balls[b].highestField = f;
          addBonusTime(3, balls[b].p[0], balls[b].p[1], `FIELD ${f + 1} +3s`);
          if (game.activeBalls.length < activeMaxBalls()) {
            spawnExtraBall(balls[b], { advanceProgression: false, fieldIndex: f });
          }
        }
      }
    }
  }

  if (game.state !== "over") {
    const previousCount = game.activeBalls.length;
    game.activeBalls = game.activeBalls.filter(ball => ball.p[1] >= -BALL_RADIUS * 2);
    const remaining = game.activeBalls.length;
    if (remaining === 0 && previousCount > 0 && game.ballSaveTimer > 0 && game.mode === "arcade") {
      const saved = createBall([9.2, 24], [6, 12], nextBallTint());
      game.activeBalls.push(saved);
      game.ball = saved;
      addPopup(9.2, 16, "BALL SAVED!", "time");
    } else if (remaining > 0 && remaining < previousCount) {
      game.multiballCandidate = null;
      const cap = activeMaxBalls();
      if (previousCount >= cap) {
        game.multiballFloorScore = game.score;
        game.nextMultiballScore = game.score + nextRespawnGap();
      } else if (remaining === 1 && game.score >= game.nextMultiballScore) {
        const oldTarget = game.nextMultiballScore + (game.mode === "classic" ? MULTIBALL_THIRD_BALL_BONUS : 0);
        const frac = Math.min(0.85, Math.max(0,
          (game.score - game.multiballFloorScore) / Math.max(1, oldTarget - game.multiballFloorScore)));
        const gap = nextRespawnGap();
        game.nextMultiballScore = Math.round(game.score + Math.max(1, gap * (1 - frac)));
        game.multiballFloorScore = Math.round(game.nextMultiballScore - gap);
      }
    }
  }
  if (game.state !== "over" && game.activeBalls.length === 0) {
    game.balls--;
    resetCombo();
    if (game.balls > 0) resetBall();
    else endGame("lives");
  }

  if (game.activeBalls.length) {
    if (!game.activeBalls.includes(game.ball)) game.ball = game.activeBalls[0];
    game.field = Math.min(...game.activeBalls.map(ball => fieldIndexForY(ball.p[1])));
  }
  if (game.state === "play" && game.activeBalls.length
      && game.activeBalls.every(ball => ball.p[0] > LANE_X && ball.p[1] <= 0.5 + BALL_RADIUS + 0.05 && Math.abs(ball.v[1]) < 0.5)) {
    for (const ball of game.activeBalls) {
      ball.p[1] = 0.5 + BALL_RADIUS;
      ball.v[0] = 0;
      ball.v[1] = 0;
    }
    game.state = "ready";
  }

  if (game.mode === "arcade" && game.state === "play") {
    const timerRate = game.dilationMode === "slow" ? 0.5 : 1;
    game.timeLeft = Math.max(0, game.timeLeft - stepReal * timerRate);
    if (game.timeLeft <= 10 && game.timeLeft > 0) {
      const sec = Math.ceil(game.timeLeft);
      if (sec !== game.lastCountdownTick) {
        game.lastCountdownTick = sec;
        game.sounds.add(sec <= 3 ? "tickUrgent" : "tick");
      }
    }
    if (game.timeLeft <= 0) {
      game.sounds.add("timeUp");
      endGame("time");
      return;
    }
    if (game.score >= game.levelGoal) {
      const timeBonus = Math.ceil(game.timeLeft) * 250;
      const ballBonus = game.activeBalls.length * 500;
      const stageScore = game.score - game.levelStartScore;
      game.score += timeBonus + ballBonus;
      const nextCfg = levelConfig(game.level + 1);
      game.transitionData = {
        clearedLevel: game.level + 1,
        clearedName: currentLevelConfig().name,
        stageScore,
        timeLeft: Math.ceil(game.timeLeft),
        timeBonus,
        activeBalls: game.activeBalls.length,
        ballBonus,
        nextLevel: game.level + 2,
        nextCfg,
      };
      game.dilationMode = "normal";
      game.dilationTimer = 0;
      game.timeScale = 1;
      game.state = "transition";
      game.transitionTimer = TRANSITION_DURATION;
      for (const bp of table.bumpers) bp.lit = 0.35;
      game.sounds.add("levelClear");
      return;
    }
  }

  const multiballTarget = nextMultiballTarget();
  if (game.state === "play" && game.activeBalls.length > 0
      && multiballTarget !== null && game.score >= multiballTarget) {
    addMultiball();
  }
}
