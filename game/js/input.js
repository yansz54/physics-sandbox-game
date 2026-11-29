// Mouse + keyboard input for TUMBLEWORKS: tool selection, drag-to-build, grabbing, erasing,
// toolbar and preset clicks, and every keyboard shortcut the help screen lists.
import { TOOLS, PRESETS, GAP_X0, GAP_X1 } from './world.js';
import { TOOLBAR_Y, TOOLBAR_H } from './render.js';

const TOOL_KEYS = {};
for (const t of TOOLS) TOOL_KEYS[t.key.toLowerCase()] = t.id;
const PRESET_KEYS = {};
for (const p of PRESETS) PRESET_KEYS[p.key.toLowerCase()] = p.id;

export class InputHandler {
  constructor(canvas, game, sounds) {
    this.canvas = canvas;
    this.game = game;
    this.sounds = sounds;
    this.mouse = { x: 0, y: 0, down: false };
    this.hoverTool = null;
    this.dragStart = null; // {x, y, anchor} for drag-to-build tools
    this.draggedPoint = null; // point held by the grab tool
    this.dominoes = null; // domino list from the last Domino preset, for fall counting
    this.onPreset = null; // set by main.js: (id) => void
    this.bind();
  }

  bind() {
    const c = this.canvas;
    c.addEventListener('mousemove', (e) => this.onMove(e));
    c.addEventListener('mousedown', (e) => this.onDown(e));
    c.addEventListener('mouseup', (e) => this.onUp(e));
    c.addEventListener('mouseleave', () => { this.mouse.down = false; this.dragStart = null; this.draggedPoint = null; });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('keyup', (e) => { if (e.key === ' ') e.preventDefault(); });
  }

  pos(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (this.canvas.width / r.width),
      y: (e.clientY - r.top) * (this.canvas.height / r.height),
    };
  }

  inToolbar(x, y) {
    return y >= TOOLBAR_Y && y <= TOOLBAR_Y + TOOLBAR_H;
  }

  // Which toolbar button (tool or preset) sits under the cursor, if any.
  toolbarHit(x, y) {
    if (!this.inToolbar(x, y)) return null;
    const bw = 62;
    const gap = 4;
    const by = TOOLBAR_Y + 20;
    if (y < by || y > by + 52) return null;
    for (let i = 0; i < TOOLS.length; i++) {
      const bx = 12 + i * (bw + gap);
      if (x >= bx && x <= bx + bw) return { kind: 'tool', id: TOOLS[i].id };
    }
    const px0 = 12 + 12 * (bw + gap) + 14;
    for (let i = 0; i < PRESETS.length; i++) {
      const bx = px0 + 62 + i * (bw + gap);
      if (x >= bx && x <= bx + bw) return { kind: 'preset', id: PRESETS[i].id };
    }
    return null;
  }

  nearestPoint(x, y, maxDist = 26) {
    let best = null;
    let bestD = maxDist;
    for (const p of this.game.world.points) {
      if (p.dead) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  nearestConstraint(x, y, maxDist = 14) {
    let best = null;
    let bestD = maxDist;
    for (const c of this.game.world.constraints) {
      if (c.broken) continue;
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  onMove(e) {
    const p = this.pos(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    const hit = this.toolbarHit(p.x, p.y);
    this.hoverTool = hit ? (hit.kind === 'preset' ? `preset:${hit.id}` : hit.id) : null;
    if (this.draggedPoint) {
      this.draggedPoint.x = p.x;
      this.draggedPoint.y = p.y;
      this.draggedPoint.ox = p.x;
      this.draggedPoint.oy = p.y;
    }
  }

  onDown(e) {
    const p = this.pos(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.down = true;
    this.sounds.ensure();
    const hit = this.toolbarHit(p.x, p.y);
    if (hit) {
      if (hit.kind === 'tool') {
        this.game.tool = hit.id;
        this.sounds.click();
      } else if (this.onPreset) {
        this.onPreset(hit.id);
      }
      return;
    }
    if (p.y < 48) return; // top bar is not buildable
    if (p.x < 226 && p.y < 440) return; // goals panel is not buildable
    this.applyToolDown(p.x, p.y);
  }

  onUp(e) {
    const p = this.pos(e);
    this.mouse.down = false;
    if (this.draggedPoint) {
      this.draggedPoint.pinned = false;
      this.draggedPoint = null;
      return;
    }
    if (!this.dragStart) return;
    const tool = this.game.tool;
    const w = this.game.world;
    const a = this.dragStart.anchor;
    if (tool === 'beam' || tool === 'plank' || tool === 'rope' || tool === 'spring') {
      const b = this.nearestPoint(p.x, p.y) || w.addPoint(p.x, p.y);
      if (a !== b) {
        if (tool === 'beam') w.beam(a, b, 'wood');
        else if (tool === 'plank') w.plank(a, b, 'wood');
        else if (tool === 'rope') w.rope(a, b, Math.max(3, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 22)));
        else w.spring(a, b);
        this.game.built++;
        this.sounds.click();
      }
    }
    this.dragStart = null;
  }

  applyToolDown(x, y) {
    const tool = this.game.tool;
    const w = this.game.world;
    if (tool === 'grab') {
      const p = this.nearestPoint(x, y, 40);
      if (p) {
        this.draggedPoint = p;
        p.pinned = true;
      }
      return;
    }
    if (tool === 'eraser') {
      const c = this.nearestConstraint(x, y, 18);
      if (c) {
        w.breakConstraint(c, 'erase');
        this.game.brokenTotal++;
        this.sounds.thud(0.5);
        return;
      }
      const p = this.nearestPoint(x, y, 16);
      if (p) {
        p.dead = true;
        for (const cc of w.constraints) {
          if (cc.a === p || cc.b === p) w.breakConstraint(cc, 'erase');
        }
        this.sounds.thud(0.5);
      }
      return;
    }
    if (tool === 'beam' || tool === 'plank' || tool === 'rope' || tool === 'spring') {
      const anchor = this.nearestPoint(x, y) || w.addPoint(x, y);
      this.dragStart = { x, y, anchor };
      return;
    }
    if (tool === 'ball') {
      w.addPoint(x, y, { r: 12, kind: 'ball' });
      this.game.built++;
      this.sounds.click();
    } else if (tool === 'wheel') {
      w.addPoint(x, y, { r: 20, kind: 'wheel' });
      this.game.built++;
      this.sounds.click();
    } else if (tool === 'pin') {
      w.addPoint(x, y, { pinned: true });
      this.game.built++;
      this.sounds.click();
    } else if (tool === 'bomb') {
      w.addBomb(x, y);
      this.game.built++;
      this.sounds.click();
    } else if (tool === 'fan') {
      w.addFan(x, y, x < 640 ? 1 : -1);
      this.game.built++;
      this.sounds.click();
    } else if (tool === 'well') {
      w.addWell(x, y);
      this.game.built++;
      this.sounds.click();
    }
  }

  onKey(e) {
    const k = e.key.toLowerCase();
    const g = this.game;
    if (TOOL_KEYS[k]) {
      g.tool = TOOL_KEYS[k];
      this.sounds.click();
      return;
    }
    if (PRESET_KEYS[k]) {
      if (this.onPreset) this.onPreset(PRESET_KEYS[k]);
      return;
    }
    if (k === ' ') { g.paused = !g.paused; e.preventDefault(); }
    else if (k === 'g') { g.world.gravityFlip *= -1; this.sounds.click(); }
    else if (k === 'b') { g.world.addBomb(this.mouse.x || 640, this.mouse.y || 300); this.sounds.click(); }
    else if (k === 'r') { g.reset(); this.dominoes = null; this.sounds.click(); }
    else if (k === 's') { g.slowmo = !g.slowmo; }
    else if (k === 'c') { g.clear(); this.sounds.click(); }
    else if (k === 'h') { g.showHelp = !g.showHelp; }
  }

  // Ghost preview for the current tool at the cursor, drawn by the renderer.
  ghost() {
    const { x, y } = this.mouse;
    if (this.inToolbar(x, y) || y < 48 || (x < 226 && y < 440)) return null;
    const tool = this.game.tool;
    if (tool === 'beam' || tool === 'plank' || tool === 'rope' || tool === 'spring') {
      if (this.dragStart) {
        return { x, y, fromX: this.dragStart.anchor.x, fromY: this.dragStart.anchor.y, label: `${tool} — release to place` };
      }
      return { x, y, label: `drag to draw a ${tool}` };
    }
    const labels = {
      ball: 'click to drop a ball', wheel: 'click to drop a wheel', pin: 'click to place an anchor',
      bomb: 'click to plant a bomb', fan: 'click to place a wind fan', well: 'click to place a gravity well',
      grab: 'drag parts around', eraser: 'click parts to remove',
    };
    return { x, y, label: labels[tool] || '' };
  }
}

// Re-exported for the staged scenes: where the gap is, for bridge staging.
export { GAP_X0, GAP_X1 };
