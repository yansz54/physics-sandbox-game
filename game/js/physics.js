// Verlet physics engine for TUMBLEWORKS: points, distance constraints (beams, planks, ropes,
// springs), rolling circles, pins, wind zones, gravity wells and breakable joints. No library,
// no network, deterministic for a fixed step count and seed.
import { makeRng } from './rng.js';

export const STEP = 1 / 60;
export const GRAVITY = 1400; // px / s^2, earth-like at this scale

// A point in the verlet world. ox/oy hold the previous position; velocity is implied.
export function makePoint(x, y, opts = {}) {
  return {
    x, y, ox: x, oy: y,
    pinned: !!opts.pinned,
    r: opts.r || 0, // >0 means this point is a solid circle (ball / wheel / egg)
    kind: opts.kind || 'point', // point | ball | wheel | egg | domino
    id: opts.id || 0,
    group: opts.group || 0,
    motor: !!opts.motor, // a wheel with a motor drives the rover
    dead: false,
  };
}

// A distance constraint between two points. Beams and planks are rigid and breakable; ropes
// only resist stretching; springs pull toward rest length with a soft correction.
export function makeConstraint(a, b, opts = {}) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b,
    rest: opts.rest || Math.hypot(dx, dy),
    type: opts.type || 'beam', // beam | plank | rope | spring
    mat: opts.mat || 'wood', // wood | steel
    breakStrain: opts.breakStrain ?? (opts.mat === 'steel' ? 0.42 : 0.24),
    strain: 0,
    broken: false,
    maxStrainSeen: 0,
    id: opts.id || 0,
  };
}

// A static rectangular platform the world collides with (ground, ledges, ramps).
export function makePlatform(x, y, w, h, opts = {}) {
  return { x, y, w, h, kind: opts.kind || 'ground', id: opts.id || 0 };
}

// A wind fan: pushes points inside its cone sideways. dir is -1 (left) or +1 (right).
export function makeFan(x, y, dir, power) {
  return { x, y, dir, power: power || 900, range: 260, id: 0 };
}

// A gravity well: pulls points toward its centre inside its radius.
export function makeWell(x, y, power) {
  return { x, y, power: power || 2600, radius: 220, id: 0 };
}

export class PhysicsWorld {
  constructor(width, height, seed = 1) {
    this.width = width;
    this.height = height;
    this.rng = makeRng(seed);
    this.points = [];
    this.constraints = [];
    this.platforms = [];
    this.fans = [];
    this.wells = [];
    this.bombs = []; // {x, y, fuse} — fuse counts down, then detonates
    this.particles = []; // {x, y, vx, vy, life, maxLife, size, color, kind}
    this.popups = []; // {x, y, text, life, maxLife, color}
    this.gravity = GRAVITY;
    this.gravityFlip = 1; // 1 down, -1 up
    this.wind = 0; // ambient wind, px / s^2, drifts slowly
    this.time = 0;
    this.stepCount = 0;
    this.events = []; // {type, x, y, ...} drained by the game each frame
    this.nextId = 1;
    this.groundY = height - 150;
  }

  addPoint(x, y, opts) {
    const p = makePoint(x, y, { ...opts, id: this.nextId++ });
    this.points.push(p);
    return p;
  }

  addConstraint(a, b, opts) {
    const c = makeConstraint(a, b, { ...opts, id: this.nextId++ });
    this.constraints.push(c);
    return c;
  }

  addPlatform(x, y, w, h, opts) {
    const p = makePlatform(x, y, w, h, { ...opts, id: this.nextId++ });
    this.platforms.push(p);
    return p;
  }

  addFan(x, y, dir, power) {
    const f = makeFan(x, y, dir, power);
    f.id = this.nextId++;
    this.fans.push(f);
    return f;
  }

  addWell(x, y, power) {
    const w = makeWell(x, y, power);
    w.id = this.nextId++;
    this.wells.push(w);
    return w;
  }

  addBomb(x, y) {
    const b = { x, y, fuse: 1.1, id: this.nextId++ };
    this.bombs.push(b);
    return b;
  }

  // Link two points with a beam and return it (used by presets and the beam tool).
  beam(a, b, mat = 'wood') {
    return this.addConstraint(a, b, { type: 'beam', mat });
  }

  // A plank is a thick beam: same constraint, drawn wider and stiffer.
  plank(a, b, mat = 'wood') {
    return this.addConstraint(a, b, { type: 'plank', mat, breakStrain: mat === 'steel' ? 0.5 : 0.3 });
  }

  // A rope is a chain of small segments between two anchor points.
  rope(a, b, segments = 6) {
    let prev = a;
    const links = [];
    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const p = this.addPoint(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      links.push(this.addConstraint(prev, p, { type: 'rope', breakStrain: 0.6 }));
      prev = p;
    }
    links.push(this.addConstraint(prev, b, { type: 'rope', breakStrain: 0.6 }));
    return links;
  }

  // A spring pulls its ends toward rest length but never goes rigid.
  spring(a, b, rest) {
    return this.addConstraint(a, b, { type: 'spring', rest: rest ?? Math.hypot(b.x - a.x, b.y - a.y) * 0.7 });
  }

  spawnParticles(x, y, count, color, speed = 260, kind = 'chip') {
    for (let i = 0; i < count; i++) {
      const ang = this.rng() * Math.PI * 2;
      const sp = speed * (0.3 + this.rng() * 0.9);
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 120,
        life: 0.5 + this.rng() * 0.7, maxLife: 1.2,
        size: 2 + this.rng() * 4,
        color, kind,
      });
    }
  }

  popup(x, y, text, color = '#ffd54a') {
    this.popups.push({ x, y, text, life: 0, maxLife: 1.6, color });
  }

  // Detonate a bomb: radial impulse, snap nearby constraints, debris and a popup.
  detonate(bomb) {
    const R = 190;
    for (const p of this.points) {
      if (p.pinned) continue;
      const dx = p.x - bomb.x;
      const dy = p.y - bomb.y;
      const d = Math.hypot(dx, dy);
      if (d < R && d > 1) {
        const f = (1 - d / R) * 900;
        p.x += (dx / d) * f * STEP;
        p.ox -= (dx / d) * f * STEP * 0.6;
        p.oy -= (dy / d) * f * STEP * 0.6;
      }
    }
    for (const c of this.constraints) {
      if (c.broken) continue;
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      if (Math.hypot(mx - bomb.x, my - bomb.y) < R * 0.8) this.breakConstraint(c, 'blast');
    }
    this.spawnParticles(bomb.x, bomb.y, 26, '#ff9d2e', 520, 'spark');
    this.spawnParticles(bomb.x, bomb.y, 18, '#5b6472', 300, 'smoke');
    this.events.push({ type: 'explosion', x: bomb.x, y: bomb.y });
    this.popup(bomb.x, bomb.y - 30, 'BOOM!', '#ff6b4a');
  }

  breakConstraint(c, cause = 'strain') {
    if (c.broken) return;
    c.broken = true;
    const mx = (c.a.x + c.b.x) / 2;
    const my = (c.a.y + c.b.y) / 2;
    const color = c.mat === 'steel' ? '#9aa7b8' : '#b07a3e';
    this.spawnParticles(mx, my, 7, color, 220, 'chip');
    this.events.push({ type: 'break', x: mx, y: my, mat: c.mat, cause });
  }

  // One fixed step of the simulation.
  step(dt) {
    this.time += dt;
    this.stepCount++;
    const g = this.gravity * this.gravityFlip;
    const wobble = Math.sin(this.time * 0.35) * 60;

    // --- integrate ---
    for (const p of this.points) {
      if (p.pinned || p.dead) continue;
      let ax = this.wind + wobble * 0.15;
      let ay = g;
      // Wind fans push points inside their cone.
      for (const f of this.fans) {
        const dx = p.x - f.x;
        const dy = p.y - f.y;
        if (Math.abs(dy) < 70 && dx * f.dir > 0 && dx * f.dir < f.range) {
          ax += f.dir * f.power * (1 - (dx * f.dir) / f.range);
        }
      }
      // Gravity wells pull points toward their centre.
      for (const w of this.wells) {
        const dx = w.x - p.x;
        const dy = w.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < w.radius && d > 8) {
          ax += (dx / d) * w.power * (1 - d / w.radius);
          ay += (dy / d) * w.power * (1 - d / w.radius);
        }
      }
      const vx = (p.x - p.ox) * 0.995;
      const vy = (p.y - p.oy) * 0.995;
      p.ox = p.x;
      p.oy = p.y;
      p.x += vx + ax * dt * dt;
      p.y += vy + ay * dt * dt;
      // Motor wheels drive at a steady speed: set the implied velocity directly. (Adding
      // to the position every step would accumulate through the verlet velocity and the
      // rover would rocket across the yard.)
      if (p.motor) {
        let onGround = false;
        for (const pl of this.platforms) {
          if (p.x > pl.x - 5 && p.x < pl.x + pl.w + 5 && Math.abs(p.y + p.r - pl.y) < 6) { onGround = true; break; }
        }
        if (onGround) p.ox = p.x - 3.2;
      }
    }

    // --- solve constraints (several relaxed passes keep structures stiff) ---
    for (let iter = 0; iter < 8; iter++) {
      for (const c of this.constraints) {
        if (c.broken) continue;
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const diff = (d - c.rest) / d;
        c.strain = Math.abs(d - c.rest) / c.rest;
        if (c.strain > c.maxStrainSeen) c.maxStrainSeen = c.strain;
        if (c.type === 'rope') {
          if (d <= c.rest) continue; // ropes only resist stretching
        }
        let k = 1;
        if (c.type === 'spring') k = 0.12;
        else if (c.type === 'rope') k = 0.9;
        const wa = c.a.pinned ? 0 : 1;
        const wb = c.b.pinned ? 0 : 1;
        const sum = wa + wb;
        if (sum === 0) continue;
        const ox = dx * diff * 0.5 * k;
        const oy = dy * diff * 0.5 * k;
        if (!c.a.pinned) { c.a.x += (ox * 2 * wa) / sum; c.a.y += (oy * 2 * wa) / sum; }
        if (!c.b.pinned) { c.b.x -= (ox * 2 * wb) / sum; c.b.y -= (oy * 2 * wb) / sum; }
      }
    }

    // --- break over-strained joints ---
    for (const c of this.constraints) {
      if (!c.broken && c.type !== 'spring' && c.strain > c.breakStrain) {
        this.breakConstraint(c, 'strain');
      }
    }

    // --- collide with platforms, ground and walls ---
    // Points with no radius still rest on surfaces: they collide as 3px dots, so beam
    // ends and domino feet sit on the ground instead of sinking through it.
    for (const p of this.points) {
      if (p.pinned || p.dead) continue;
      const r = Math.max(p.r, 3);
      for (const pl of this.platforms) {
        // Circle vs AABB (or point vs AABB when r is 0).
        const cx = Math.max(pl.x, Math.min(p.x, pl.x + pl.w));
        const cy = Math.max(pl.y, Math.min(p.y, pl.y + pl.h));
        const dx = p.x - cx;
        const dy = p.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r) {
          if (d2 > 0.0001) {
            const d = Math.sqrt(d2);
            const push = (r - d) / d;
            p.x += dx * push;
            p.y += dy * push;
          } else {
            // Centre inside the box: push out the shallowest side.
            const top = p.y - pl.y;
            const bottom = pl.y + pl.h - p.y;
            const left = p.x - pl.x;
            const right = pl.x + pl.w - p.x;
            const m = Math.min(top, bottom, left, right);
            if (m === top) p.y = pl.y - r;
            else if (m === bottom) p.y = pl.y + pl.h + r;
            else if (m === left) p.x = pl.x - r;
            else p.x = pl.x + pl.w + r;
          }
        }
      }
      if (p.x < r) p.x = r;
      if (p.x > this.width - r) p.x = this.width - r;
      if (this.gravityFlip > 0) {
        if (p.y > this.height - r) p.y = this.height - r;
      } else if (p.y < r) {
        p.y = r;
      }
    }

    // --- circle vs circle ---
    const circles = this.points.filter((p) => p.r > 0 && !p.dead);
    for (let i = 0; i < circles.length; i++) {
      for (let j = i + 1; j < circles.length; j++) {
        const a = circles[i];
        const b = circles[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = a.r + b.r;
        if (d < min && d > 0.001) {
          const push = (min - d) / d / 2;
          if (!a.pinned) { a.x -= dx * push; a.y -= dy * push; }
          if (!b.pinned) { b.x += dx * push; b.y += dy * push; }
        }
      }
    }

    // --- bombs ---
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.fuse -= dt;
      if (b.fuse <= 0) {
        this.detonate(b);
        this.bombs.splice(i, 1);
      }
    }

    // --- particles and popups age ---
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 900 * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pp = this.popups[i];
      pp.life += dt;
      pp.y -= 34 * dt;
      if (pp.life >= pp.maxLife) this.popups.splice(i, 1);
    }
  }

  // Remove everything the player built, keep the yard (platforms stay).
  clearBuilt() {
    this.points.length = 0;
    this.constraints.length = 0;
    this.fans.length = 0;
    this.wells.length = 0;
    this.bombs.length = 0;
    this.particles.length = 0;
    this.popups.length = 0;
    this.events.length = 0;
  }

  liveConstraintCount() {
    let n = 0;
    for (const c of this.constraints) if (!c.broken) n++;
    return n;
  }

  partCount() {
    return this.points.length + this.liveConstraintCount() + this.fans.length + this.wells.length + this.bombs.length;
  }
}
