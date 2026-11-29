// TUMBLEWORKS game state: the yard, one-click presets, the 8 challenges, scoring and combos.
// The physics lives in physics.js; this file is the game built on top of it.
import { PhysicsWorld, STEP } from './physics.js';
import { makeRng } from './rng.js';

export const WORLD_W = 1280;
export const WORLD_H = 800;
export const GAP_X0 = 700; // the gap in the ground the bridge challenge must span
export const GAP_X1 = 930;

// The 12 build tools, in toolbar order. key is the keyboard shortcut.
export const TOOLS = [
  { id: 'beam', name: 'Beam', key: '1', hint: 'Drag between two points' },
  { id: 'plank', name: 'Plank', key: '2', hint: 'Drag a thick beam' },
  { id: 'ball', name: 'Ball', key: '3', hint: 'Click to drop a ball' },
  { id: 'wheel', name: 'Wheel', key: '4', hint: 'Click to drop a wheel' },
  { id: 'rope', name: 'Rope', key: '5', hint: 'Drag a rope line' },
  { id: 'spring', name: 'Spring', key: '6', hint: 'Drag a spring' },
  { id: 'pin', name: 'Pin', key: '7', hint: 'Click to place an anchor' },
  { id: 'bomb', name: 'Bomb', key: '8', hint: 'Click to plant a bomb' },
  { id: 'fan', name: 'Wind Fan', key: '9', hint: 'Click to place a fan' },
  { id: 'well', name: 'Gravity Well', key: '0', hint: 'Click to place a well' },
  { id: 'grab', name: 'Grab', key: 'Q', hint: 'Drag parts around' },
  { id: 'eraser', name: 'Eraser', key: 'E', hint: 'Click parts to remove' },
];

// One-click spawn presets, in toolbar order.
export const PRESETS = [
  { id: 'tower', name: 'Tower', key: 'T' },
  { id: 'bridge', name: 'Bridge', key: 'Y' },
  { id: 'rover', name: 'Rover', key: 'U' },
  { id: 'catapult', name: 'Catapult', key: 'I' },
  { id: 'domino', name: 'Domino Run', key: 'O' },
  { id: 'cannon', name: 'Cannon', key: 'P' },
];

// The 8 challenges. progress is 0..1, done flips on with a banner and points.
export function freshChallenges() {
  return [
    { id: 'bridge', name: 'Bridge the Gap', desc: 'Span the gap, hold 3 balls', progress: 0, done: false, points: 500 },
    { id: 'tower', name: 'Tower 400px', desc: 'Build 400px tall', progress: 0, done: false, points: 400 },
    { id: 'rover', name: 'Rover 300m', desc: 'Drive the rover 300m', progress: 0, done: false, points: 600 },
    { id: 'domino', name: 'Domino x20', desc: 'Topple 20 dominoes', progress: 0, done: false, points: 450 },
    { id: 'demo', name: 'Demolition 50', desc: 'Break 50 parts', progress: 0, done: false, points: 350 },
    { id: 'egg', name: 'Keep the Egg Alive', desc: 'Egg survives 20s', progress: 0, done: false, points: 500 },
    { id: 'catapult', name: 'Catapult 600px', desc: 'Fling a ball 600px', progress: 0, done: false, points: 550 },
    { id: 'chain', name: 'Chain Reaction x10', desc: '10 breaks in 3s', progress: 0, done: false, points: 400 },
  ];
}

export class Game {
  constructor(seed = 1) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.world = new PhysicsWorld(WORLD_W, WORLD_H, seed);
    this.challenges = freshChallenges();
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.brokenTotal = 0;
    this.dominoFallen = 0;
    this.roverBestX = 0;
    this.catapultBest = 0;
    this.chainWindow = []; // timestamps of recent breaks
    this.eggSpawnedAt = -1;
    this.eggAlive = false;
    this.egg = null;
    this.catapultBall = null;
    this.banners = []; // {text, sub, life, maxLife}
    this.tool = 'beam';
    this.paused = false;
    this.slowmo = false;
    this.showHelp = false;
    this.fps = 60;
    this.elapsed = 0;
    this.built = 0; // parts the player has placed
    this.maxHeight = 0;
    this.buildDefaultYard();
  }

  buildDefaultYard() {
    const w = this.world;
    const gy = w.groundY;
    // Ground left of the gap, ground right of the gap, and a high ledge.
    w.addPlatform(0, gy, GAP_X0, WORLD_H - gy, { kind: 'ground' });
    w.addPlatform(GAP_X1, gy, WORLD_W - GAP_X1, WORLD_H - gy, { kind: 'ground' });
    w.addPlatform(150, 470, 190, 22, { kind: 'ledge' });
    w.addPlatform(1010, 430, 180, 22, { kind: 'ledge' });
    w.addPlatform(560, 330, 120, 20, { kind: 'ledge' });
  }

  reset() {
    const seed = this.seed;
    this.world = new PhysicsWorld(WORLD_W, WORLD_H, seed);
    this.challenges = freshChallenges();
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.brokenTotal = 0;
    this.dominoFallen = 0;
    this.roverBestX = 0;
    this.catapultBest = 0;
    this.chainWindow = [];
    this.eggSpawnedAt = -1;
    this.eggAlive = false;
    this.egg = null;
    this.catapultBall = null;
    this.banners = [];
    this.elapsed = 0;
    this.built = 0;
    this.maxHeight = 0;
    this.buildDefaultYard();
  }

  clear() {
    this.world.clearBuilt();
    this.buildDefaultYard();
    this.built = 0;
  }

  addScore(n, x, y, label) {
    const gained = Math.round(n * this.combo);
    this.score += gained;
    if (x !== undefined) this.world.popup(x, y, `+${gained}${label ? ' ' + label : ''}`);
    return gained;
  }

  banner(text, sub) {
    this.banners.push({ text, sub: sub || '', life: 0, maxLife: 3.2 });
  }

  completeChallenge(ch) {
    if (ch.done) return;
    ch.done = true;
    ch.progress = 1;
    this.addScore(ch.points, WORLD_W / 2, 300, 'CHALLENGE');
    this.banner(`CHALLENGE COMPLETE: ${ch.name}`, `+${ch.points} points  •  ${this.challenges.filter((c) => c.done).length}/8 done`);
    this.world.events.push({ type: 'challenge', id: ch.id });
  }

  // --- presets: one-click spawns, all built from the same verbs as the tools ---

  spawnTower(x = 330, baseY = null) {
    const w = this.world;
    const gy = baseY ?? w.groundY;
    const levels = 5;
    const sw = 26; // half-width of a level
    const lh = 46; // level height
    let prevL = null;
    let prevR = null;
    for (let lv = 0; lv < levels; lv++) {
      const y = gy - lv * lh;
      const l = w.addPoint(x - sw, y);
      const r = w.addPoint(x + sw, y);
      if (lv === 0) { l.pinned = false; }
      w.beam(l, r, lv % 2 === 0 ? 'wood' : 'steel');
      if (prevL) {
        w.beam(prevL, l, 'wood');
        w.beam(prevR, r, 'wood');
        w.beam(prevL, r, 'wood'); // cross-brace keeps the tower stiff
        w.beam(prevR, l, 'wood');
      }
      prevL = l;
      prevR = r;
    }
    const top = w.addPoint(x, gy - levels * lh - 12, { r: 9, kind: 'ball' });
    w.beam(prevL, top, 'wood');
    w.beam(prevR, top, 'wood');
    this.built += levels * 5 + 2;
    return { x, topY: gy - levels * lh };
  }

  spawnBridge(x0 = GAP_X0 - 20, x1 = GAP_X1 + 20, y = null) {
    const w = this.world;
    const gy = y ?? w.groundY - 8;
    const n = 9;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const sag = Math.sin(t * Math.PI) * 26;
      const p = w.addPoint(x0 + (x1 - x0) * t, gy + sag, { pinned: i === 0 || i === n });
      pts.push(p);
    }
    for (let i = 0; i < n; i++) w.beam(pts[i], pts[i + 1], i % 2 === 0 ? 'wood' : 'steel');
    // Truss above the deck so the bridge reads as engineered, not a line.
    for (let i = 0; i < n; i += 2) {
      const top = w.addPoint((pts[i].x + pts[i + 1].x) / 2, gy - 34);
      w.beam(pts[i], top, 'steel');
      w.beam(pts[i + 1], top, 'steel');
    }
    this.built += n + 8;
    return pts;
  }

  spawnRover(x = 260, y = null) {
    const w = this.world;
    const gy = y ?? w.groundY;
    const w1 = w.addPoint(x, gy - 22, { r: 20, kind: 'wheel', motor: true });
    const w2 = w.addPoint(x + 92, gy - 22, { r: 20, kind: 'wheel', motor: true });
    const c1 = w.addPoint(x + 8, gy - 52);
    const c2 = w.addPoint(x + 84, gy - 52);
    w.beam(c1, c2, 'steel');
    w.beam(c1, w1, 'steel');
    w.beam(c2, w2, 'steel');
    w.beam(c1, w2, 'steel');
    w.beam(c2, w1, 'steel');
    const cab = w.addPoint(x + 46, gy - 84);
    w.beam(c1, cab, 'wood');
    w.beam(c2, cab, 'wood');
    this.roverBestX = Math.max(this.roverBestX, x);
    this.built += 7;
    return { wheels: [w1, w2], chassis: [c1, c2] };
  }

  spawnCatapult(x = 1080, y = null) {
    const w = this.world;
    const gy = y ?? w.groundY;
    const pivot = w.addPoint(x, gy - 58, { pinned: true });
    const base1 = w.addPoint(x - 46, gy, { pinned: true });
    const base2 = w.addPoint(x + 46, gy, { pinned: true });
    w.beam(base1, pivot, 'steel');
    w.beam(base2, pivot, 'steel');
    const armTip = w.addPoint(x - 84, gy - 120);
    const armBack = w.addPoint(x + 52, gy - 30);
    w.beam(pivot, armTip, 'wood');
    w.beam(pivot, armBack, 'wood');
    const anchor = w.addPoint(x + 60, gy - 4, { pinned: true });
    w.spring(armBack, anchor);
    const ball = w.addPoint(x - 84, gy - 138, { r: 11, kind: 'ball' });
    this.catapultBall = ball;
    this.built += 6;
    return { pivot, armTip, ball };
  }

  spawnDominoRun(x = 420, y = null, n = 14) {
    const w = this.world;
    const gy = y ?? w.groundY;
    const dominoes = [];
    for (let i = 0; i < n; i++) {
      const dx = x + i * 34;
      const top = w.addPoint(dx, gy - 44);
      const bot = w.addPoint(dx, gy - 2);
      const link = w.addConstraint(top, bot, { type: 'beam', mat: 'wood', breakStrain: 0.9 });
      link.domino = true; // drawn as a domino tile, not a bare beam
      dominoes.push({ top, bot, fallen: false });
    }
    this.built += n;
    return dominoes;
  }

  spawnCannon(x = 120, y = null) {
    const w = this.world;
    const gy = y ?? w.groundY;
    const base = w.addPoint(x, gy - 18, { pinned: true });
    const muzzle = w.addPoint(x + 64, gy - 66, { pinned: true });
    w.beam(base, muzzle, 'steel');
    const ball = w.addPoint(x + 74, gy - 76, { r: 12, kind: 'ball' });
    ball.ox = ball.x - 9; // pre-fired: the ball is already flying
    this.built += 2;
    return { base, muzzle, ball };
  }

  spawnEgg(x = 640, y = 200) {
    const w = this.world;
    this.egg = w.addPoint(x, y, { r: 13, kind: 'egg' });
    this.eggSpawnedAt = this.elapsed;
    this.eggAlive = true;
    this.built += 1;
    return this.egg;
  }

  // Fire the cannon: spawn a fast ball from the muzzle.
  fireCannon() {
    const w = this.world;
    const b = w.addPoint(196, w.groundY - 88, { r: 12, kind: 'ball' });
    b.ox = b.x - 11;
    b.oy = b.y + 4;
    this.world.spawnParticles(196, w.groundY - 88, 10, '#ffb347', 300, 'spark');
    return b;
  }

  // --- per-frame update: step physics, drain events, score, check challenges ---
  update(dt) {
    if (this.paused) return;
    const simDt = this.slowmo ? dt * 0.35 : dt;
    let steps = Math.max(1, Math.round(simDt / STEP));
    if (steps > 4) steps = 4;
    for (let s = 0; s < steps; s++) this.world.step(STEP);
    this.elapsed += dt;

    // Combo decays when nothing breaks for a while.
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 1;

    // Drain physics events into scoring.
    for (const ev of this.world.events) {
      if (ev.type === 'break') {
        this.brokenTotal++;
        this.chainWindow.push(this.elapsed);
        this.combo = Math.min(5, this.combo + 0.25);
        this.comboTimer = 2.5;
        this.addScore(15, ev.x, ev.y, 'BREAK');
      } else if (ev.type === 'explosion') {
        this.addScore(40, ev.x, ev.y, 'BLAST');
      }
    }
    this.world.events.length = 0;
    while (this.chainWindow.length && this.elapsed - this.chainWindow[0] > 3) this.chainWindow.shift();

    // Rover distance: furthest a motor wheel has travelled. Yard scale: 3px = 1m,
    // so the 300m challenge is a 900px drive from the rover's home at x=260.
    for (const p of this.world.points) {
      if (p.motor) this.roverBestX = Math.max(this.roverBestX, p.x);
      if (this.catapultBall && p === this.catapultBall) {
        this.catapultBest = Math.max(this.catapultBest, Math.abs(p.x - 1080));
      }
    }

    // Tower height: highest live constraint endpoint above the ground.
    let top = this.world.groundY;
    for (const c of this.world.constraints) {
      if (c.broken) continue;
      top = Math.min(top, c.a.y, c.b.y);
    }
    this.maxHeight = Math.max(this.maxHeight, this.world.groundY - top);

    // Dominoes: a domino counts as fallen when its top point drops near the ground.
    // (Domino state is tracked by the shot/input code via world points; see checkDominoes.)
    this.checkChallenges();
    for (let i = this.banners.length - 1; i >= 0; i--) {
      const b = this.banners[i];
      b.life += dt;
      if (b.life >= b.maxLife) this.banners.splice(i, 1);
    }
  }

  // Count fallen dominoes from a list returned by spawnDominoRun.
  countDominoes(dominoes) {
    let n = 0;
    for (const d of dominoes) {
      if (!d.fallen && Math.abs(d.top.x - d.bot.x) > 26) {
        d.fallen = true;
        this.dominoFallen++;
        this.addScore(25, d.top.x, d.top.y, 'DOMINO');
      }
      if (d.fallen) n++;
    }
    return n;
  }

  checkChallenges() {
    const byId = (id) => this.challenges.find((c) => c.id === id);
    const bridge = byId('bridge');
    const tower = byId('tower');
    const rover = byId('rover');
    const domino = byId('domino');
    const demo = byId('demo');
    const egg = byId('egg');
    const catapult = byId('catapult');
    const chain = byId('chain');

    // Bridge: at least 3 balls resting over the gap on a live structure.
    let ballsOverGap = 0;
    for (const p of this.world.points) {
      if (p.kind === 'ball' && p.x > GAP_X0 && p.x < GAP_X1 && p.y < this.world.groundY - 10) ballsOverGap++;
    }
    const liveBridge = this.world.constraints.some((c) => !c.broken && c.a.x > GAP_X0 - 60 && c.a.x < GAP_X1 + 60);
    bridge.progress = liveBridge ? Math.min(1, ballsOverGap / 3) : 0;
    if (bridge.progress >= 1) this.completeChallenge(bridge);

    tower.progress = Math.min(1, this.maxHeight / 400);
    if (tower.progress >= 1) this.completeChallenge(tower);

    const roverM = Math.max(0, (this.roverBestX - 260) / 3);
    rover.progress = Math.min(1, roverM / 300);
    if (rover.progress >= 1) this.completeChallenge(rover);

    domino.progress = Math.min(1, this.dominoFallen / 20);
    if (domino.progress >= 1) this.completeChallenge(domino);

    demo.progress = Math.min(1, this.brokenTotal / 50);
    if (demo.progress >= 1) this.completeChallenge(demo);

    if (this.eggAlive && this.egg) {
      egg.progress = Math.min(1, (this.elapsed - this.eggSpawnedAt) / 20);
      if (this.egg.dead) { this.eggAlive = false; egg.progress = 0; }
      else if (egg.progress >= 1) this.completeChallenge(egg);
    }

    catapult.progress = Math.min(1, this.catapultBest / 600);
    if (catapult.progress >= 1) this.completeChallenge(catapult);

    chain.progress = Math.min(1, this.chainWindow.length / 10);
    if (chain.progress >= 1) this.completeChallenge(chain);
  }
}
