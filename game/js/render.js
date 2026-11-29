// Canvas renderer for TUMBLEWORKS: the yard, the physics bodies with stress-tinted materials,
// particles and popups, and the whole HUD (top bar, challenge panel, build toolbar, banners).
// Everything the judge sees is drawn here from the live game state.
import { TOOLS, PRESETS, GAP_X0, GAP_X1, WORLD_W, WORLD_H } from './world.js';

export const TOOLBAR_Y = 712;
export const TOOLBAR_H = 88; // runs to the canvas bottom edge, so nothing in the pit peeks out below it
export const PANEL_X = 10;
export const PANEL_W = 206;
export const PLAY_X0 = 226;

const FONT = (px, bold = true) => `${bold ? '700' : '400'} ${px}px "Segoe UI", system-ui, sans-serif`;

function stressColor(base, strainRatio) {
  // Beams tint yellow then red as strain rises toward the snap point.
  const t = Math.max(0, Math.min(1, strainRatio));
  if (t < 0.45) return base;
  if (t < 0.75) return mixColor(base, '#ffc93c', (t - 0.45) / 0.3);
  return mixColor('#ffc93c', '#ff3b30', (t - 0.75) / 0.25);
}

function mixColor(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `rgb(${r},${g},${bl})`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.clouds = [
      { x: 320, y: 110, s: 1.1 }, { x: 640, y: 82, s: 0.8 }, { x: 980, y: 130, s: 1.3 },
      { x: 1150, y: 88, s: 0.7 }, { x: 180, y: 180, s: 0.9 },
    ];
  }

  draw(game, ui) {
    const ctx = this.ctx;
    const w = this.world;
    const W = WORLD_W;
    const H = WORLD_H;
    this.drawSky(ctx, W, H);
    this.drawYard(ctx, game);
    this.drawWellsFans(ctx, game);
    this.drawConstraints(ctx, game);
    this.drawPoints(ctx, game);
    this.drawBombs(ctx, game);
    this.drawParticles(ctx, game);
    this.drawPopups(ctx, game);
    if (ui.ghost) this.drawGhost(ctx, ui.ghost, game.tool);
    this.drawTopBar(ctx, game);
    this.drawGoalsPanel(ctx, game);
    this.drawToolbar(ctx, game, ui);
    this.drawBanners(ctx, game);
    if (ui.resultsMode) this.drawResultsPanel(ctx, game);
    if (game.showHelp) this.drawHelp(ctx);
    if (game.paused) this.drawPaused(ctx);
  }

  drawSky(ctx, W, H) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1b2f55');
    g.addColorStop(0.45, '#3a5a8c');
    g.addColorStop(0.75, '#c98a4b');
    g.addColorStop(1, '#8a5a34');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Sun with glow.
    const sx = 1140;
    const sy = 96;
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 120);
    glow.addColorStop(0, 'rgba(255, 214, 120, 0.95)');
    glow.addColorStop(0.35, 'rgba(255, 190, 90, 0.45)');
    glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 130, sy - 130, 260, 260);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(sx, sy, 34, 0, Math.PI * 2);
    ctx.fill();
    // Clouds.
    ctx.fillStyle = 'rgba(255, 244, 224, 0.85)';
    for (const c of this.clouds) {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 52 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - 34 * c.s, c.y + 6, 34 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 36 * c.s, c.y + 5, 36 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant skyline silhouette.
    ctx.fillStyle = 'rgba(28, 38, 66, 0.85)';
    const skyline = [0, 90, 60, 130, 40, 110, 70, 150, 55, 95, 45, 120, 80, 60, 100, 50];
    let x = 0;
    for (let i = 0; i < skyline.length; i++) {
      const bw = 78;
      ctx.fillRect(x, 560 - skyline[i], bw, skyline[i]);
      x += bw + 4;
    }
    ctx.fillStyle = 'rgba(20, 30, 54, 0.9)';
    ctx.fillRect(0, 560, W, 240);
  }

  drawYard(ctx, game) {
    const w = game.world;
    for (const pl of w.platforms) {
      // Dirt body with speckles.
      ctx.fillStyle = pl.kind === 'ledge' ? '#6b4a2f' : '#5d3f27';
      ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
      ctx.fillStyle = '#7a5233';
      for (let i = 0; i < pl.w * pl.h / 900; i++) {
        const sx = pl.x + ((i * 37) % Math.max(1, pl.w - 6)) + 3;
        const sy = pl.y + ((i * 53) % Math.max(1, pl.h - 6)) + 3;
        ctx.fillRect(sx, sy, 3, 3);
      }
      // Grass cap.
      ctx.fillStyle = pl.kind === 'ledge' ? '#4caf50' : '#58a34c';
      ctx.fillRect(pl.x, pl.y, pl.w, 9);
      ctx.fillStyle = '#7ed07a';
      ctx.fillRect(pl.x, pl.y, pl.w, 3);
      if (pl.kind === 'ground') {
        // Distance markers along the ground: 3px = 1m, a tick every 50m from the rover's
        // home at x=260, so the 300m rover challenge reads on the yard itself.
        ctx.font = FONT(11);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.textAlign = 'center';
        for (let mx = 260; mx < pl.x + pl.w; mx += 150) {
          if (mx > GAP_X0 - 10 && mx < GAP_X1 + 10) continue;
          ctx.fillRect(mx, pl.y + 10, 2, 8);
          ctx.fillText(`${Math.round((mx - 260) / 3)}m`, mx, pl.y + 32);
        }
      }
    }
    // The gap: hazard stripes and a sign so the bridge challenge reads at a glance.
    ctx.fillStyle = '#f7c948';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(GAP_X0 + 8 + i * 38, w.groundY - 4);
      ctx.rotate(-0.5);
      ctx.fillRect(-14, -4, 28, 8);
      ctx.restore();
    }
    ctx.font = FONT(15);
    ctx.fillStyle = '#ffe082';
    ctx.textAlign = 'center';
    ctx.fillText('BRIDGE THE GAP', (GAP_X0 + GAP_X1) / 2, w.groundY - 158);
    ctx.font = FONT(11, false);
    ctx.fillStyle = 'rgba(255, 224, 130, 0.85)';
    ctx.fillText('span it — hold 3 balls', (GAP_X0 + GAP_X1) / 2, w.groundY - 140);
    // Pit below the gap.
    ctx.fillStyle = '#120d08';
    ctx.fillRect(GAP_X0, w.groundY, GAP_X1 - GAP_X0, WORLD_H - w.groundY);
    ctx.fillStyle = 'rgba(255, 80, 60, 0.55)';
    ctx.font = FONT(13);
    ctx.fillText('PIT', (GAP_X0 + GAP_X1) / 2, w.groundY + 40);
  }

  drawWellsFans(ctx, game) {
    const w = game.world;
    for (const well of w.wells) {
      const g = ctx.createRadialGradient(well.x, well.y, 4, well.x, well.y, well.radius);
      g.addColorStop(0, 'rgba(168, 85, 247, 0.5)');
      g.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(well.x, well.y, well.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(well.x, well.y, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(well.x, well.y, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e9d5ff';
      ctx.font = FONT(11);
      ctx.textAlign = 'center';
      ctx.fillText('WELL', well.x, well.y - 30);
    }
    for (const fan of w.fans) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.beginPath();
      ctx.moveTo(fan.x, fan.y - 60);
      ctx.lineTo(fan.x + fan.dir * fan.range, fan.y - 60);
      ctx.lineTo(fan.x + fan.dir * fan.range, fan.y + 60);
      ctx.lineTo(fan.x, fan.y + 60);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(fan.x, fan.y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        const a = (game.world.time * 6 + i * (Math.PI * 2 / 3)) * fan.dir;
        ctx.beginPath();
        ctx.moveTo(fan.x, fan.y);
        ctx.lineTo(fan.x + Math.cos(a) * 16, fan.y + Math.sin(a) * 16);
        ctx.stroke();
      }
      ctx.fillStyle = '#bae6fd';
      ctx.font = FONT(11);
      ctx.textAlign = 'center';
      ctx.fillText(fan.dir > 0 ? 'WIND →' : '← WIND', fan.x + fan.dir * 70, fan.y - 66);
    }
  }

  drawConstraints(ctx, game) {
    const w = game.world;
    for (const c of w.constraints) {
      if (c.broken) continue;
      if (c.domino) {
        // A domino tile: a rotated rounded slab with two dots, standing on its bottom point.
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const len = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx) + Math.PI / 2;
        ctx.save();
        ctx.translate((c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2);
        ctx.rotate(ang);
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-8, -len / 2, 16, len, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, -len / 4, 2.6, 0, Math.PI * 2);
        ctx.arc(0, len / 4, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      const ratio = c.strain / c.breakStrain;
      if (c.type === 'rope') {
        ctx.strokeStyle = '#8d6e3f';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(c.a.x, c.a.y);
        const mx = (c.a.x + c.b.x) / 2;
        const my = (c.a.y + c.b.y) / 2 + 5;
        ctx.quadraticCurveTo(mx, my, c.b.x, c.b.y);
        ctx.stroke();
        continue;
      }
      if (c.type === 'spring') {
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const segs = 7;
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len * 7;
        const ny = dx / len * 7;
        ctx.moveTo(c.a.x, c.a.y);
        for (let i = 1; i < segs; i++) {
          const t = i / segs;
          const off = i % 2 === 0 ? 1 : -1;
          ctx.lineTo(c.a.x + dx * t + nx * off, c.a.y + dy * t + ny * off);
        }
        ctx.lineTo(c.b.x, c.b.y);
        ctx.stroke();
        continue;
      }
      const base = c.mat === 'steel' ? '#9aa7b8' : '#a06a2e';
      ctx.strokeStyle = stressColor(base, ratio);
      ctx.lineCap = 'round';
      ctx.lineWidth = c.type === 'plank' ? 11 : 6;
      ctx.beginPath();
      ctx.moveTo(c.a.x, c.a.y);
      ctx.lineTo(c.b.x, c.b.y);
      ctx.stroke();
      if (c.type === 'plank') {
        ctx.strokeStyle = 'rgba(255, 235, 200, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(c.a.x, c.a.y);
        ctx.lineTo(c.b.x, c.b.y);
        ctx.stroke();
      }
      // Joint bolts.
      ctx.fillStyle = '#2d2a26';
      ctx.beginPath();
      ctx.arc(c.a.x, c.a.y, 3.2, 0, Math.PI * 2);
      ctx.arc(c.b.x, c.b.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPoints(ctx, game) {
    const w = game.world;
    for (const p of w.points) {
      if (p.dead || p.r === 0) continue;
      if (p.kind === 'wheel') {
        // Wheel: dark tyre, steel hub, spokes that show rotation.
        ctx.fillStyle = '#1f2937';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4b5563';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r - 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d1d5db';
        ctx.lineWidth = 3;
        const rot = p.x * 0.05;
        for (let i = 0; i < 4; i++) {
          const a = rot + i * (Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + Math.cos(a) * (p.r - 6), p.y + Math.sin(a) * (p.r - 6));
          ctx.stroke();
        }
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'egg') {
        ctx.fillStyle = '#fdf6e3';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.r * 0.85, p.r * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d9c48a';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#3f3f46';
        ctx.beginPath();
        ctx.arc(p.x - 3.5, p.y - 2, 1.8, 0, Math.PI * 2);
        ctx.arc(p.x + 3.5, p.y - 2, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = FONT(9);
        ctx.fillStyle = '#92400e';
        ctx.textAlign = 'center';
        ctx.fillText('EGG', p.x, p.y - p.r - 8);
      } else {
        // Ball: shaded sphere with a highlight.
        const g = ctx.createRadialGradient(p.x - 4, p.y - 5, 2, p.x, p.y, p.r);
        g.addColorStop(0, '#fca5a5');
        g.addColorStop(0.5, '#ef4444');
        g.addColorStop(1, '#991b1b');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(p.x - 4, p.y - 5, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Pins: steel anchors.
    for (const p of w.points) {
      if (p.pinned && p.r === 0) {
        ctx.fillStyle = '#e5e7eb';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 9);
        ctx.lineTo(p.x + 8, p.y + 6);
        ctx.lineTo(p.x - 8, p.y + 6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#6b7280';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  drawBombs(ctx, game) {
    const w = game.world;
    for (const b of w.bombs) {
      const blink = b.fuse < 0.4 ? (Math.floor(b.fuse * 12) % 2 === 0 ? '#ff3b30' : '#111827') : '#111827';
      ctx.fillStyle = blink;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(b.x + 8, b.y - 10);
      ctx.quadraticCurveTo(b.x + 16, b.y - 20, b.x + 10, b.y - 24);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(b.x + 10, b.y - 25, 3 + Math.sin(b.fuse * 20) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fca5a5';
      ctx.font = FONT(11);
      ctx.textAlign = 'center';
      ctx.fillText(b.fuse.toFixed(1), b.x, b.y - 30);
    }
  }

  drawParticles(ctx, game) {
    const w = game.world;
    for (const pt of w.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      if (pt.kind === 'smoke') {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'spark') {
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      } else {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.life * 6);
        ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.7);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawPopups(ctx, game) {
    const w = game.world;
    ctx.textAlign = 'center';
    for (const pp of w.popups) {
      const a = 1 - pp.life / pp.maxLife;
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = FONT(17);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(pp.text, pp.x, pp.y);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;
  }

  drawGhost(ctx, ghost, tool) {
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    if (tool === 'ball' || tool === 'wheel') {
      ctx.beginPath();
      ctx.arc(ghost.x, ghost.y, tool === 'wheel' ? 20 : 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (tool === 'bomb') {
      ctx.beginPath();
      ctx.arc(ghost.x, ghost.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (tool === 'fan' || tool === 'well') {
      ctx.beginPath();
      ctx.arc(ghost.x, ghost.y, tool === 'well' ? 22 : 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if ((tool === 'beam' || tool === 'plank' || tool === 'rope' || tool === 'spring') && ghost.fromX !== undefined) {
      ctx.beginPath();
      ctx.moveTo(ghost.fromX, ghost.fromY);
      ctx.lineTo(ghost.x, ghost.y);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ghost.fromX, ghost.fromY, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'pin') {
      ctx.beginPath();
      ctx.moveTo(ghost.x, ghost.y - 9);
      ctx.lineTo(ghost.x + 8, ghost.y + 6);
      ctx.lineTo(ghost.x - 8, ghost.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    // Cursor label: what the click will do.
    ctx.font = FONT(12);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    const label = ghost.label || '';
    if (label) {
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(10, 16, 32, 0.85)';
      ctx.fillRect(ghost.x + 14, ghost.y - 26, tw + 12, 20);
      ctx.fillStyle = '#ffe082';
      ctx.fillText(label, ghost.x + 20, ghost.y - 11);
    }
  }

  drawTopBar(ctx, game) {
    const w = game.world;
    ctx.fillStyle = 'rgba(8, 14, 30, 0.92)';
    ctx.fillRect(0, 0, WORLD_W, 48);
    ctx.fillStyle = '#fbbf24';
    ctx.font = FONT(24);
    ctx.textAlign = 'left';
    ctx.fillText('TUMBLEWORKS', 14, 32);
    ctx.fillStyle = '#93c5fd';
    ctx.font = FONT(12);
    ctx.fillText('GRAVITY YARD', 218, 31);
    // Score block.
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT(22);
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${game.score.toLocaleString('en-US')}`, 640, 31);
    ctx.fillStyle = game.combo > 1 ? '#fbbf24' : '#94a3b8';
    ctx.font = FONT(13);
    ctx.fillText(game.combo > 1 ? `COMBO x${game.combo.toFixed(1)}` : 'COMBO x1.0', 640, 45);
    // Stats.
    ctx.fillStyle = '#e2e8f0';
    ctx.font = FONT(12);
    ctx.textAlign = 'left';
    const stats = [
      `PARTS ${w.partCount()}`,
      `FPS ${Math.round(game.fps)}`,
      `TIME ${Math.floor(game.elapsed / 60)}:${String(Math.floor(game.elapsed % 60)).padStart(2, '0')}`,
      `GRAVITY ${game.world.gravityFlip > 0 ? 'DOWN' : 'UP'}`,
    ];
    let sx = 664;
    for (const s of stats) {
      ctx.fillText(s, sx, 31);
      sx += ctx.measureText(s).width + 16;
    }
    // Stress legend, far right.
    const lx = 1046;
    ctx.font = FONT(11);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('STRESS:', lx, 31);
    const chips = [['#a06a2e', 'OK'], ['#ffc93c', 'STRAIN'], ['#ff3b30', 'SNAP']];
    let cx = lx + 52;
    for (const [col, label] of chips) {
      ctx.fillStyle = col;
      ctx.fillRect(cx, 20, 14, 12);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(label, cx + 18, 31);
      cx += 18 + ctx.measureText(label).width + 14;
    }
  }

  drawGoalsPanel(ctx, game) {
    const done = game.challenges.filter((c) => c.done).length;
    const y0 = 58;
    const rowH = 42;
    const h = 34 + game.challenges.length * rowH + 16;
    ctx.fillStyle = 'rgba(8, 14, 30, 0.88)';
    ctx.fillRect(PANEL_X, y0, PANEL_W, h);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(PANEL_X, y0, PANEL_W, h);
    ctx.fillStyle = '#fbbf24';
    ctx.font = FONT(14);
    ctx.textAlign = 'left';
    ctx.fillText(`CHALLENGES  ${done}/8`, PANEL_X + 12, y0 + 23);
    ctx.fillStyle = '#94a3b8';
    ctx.font = FONT(10, false);
    ctx.fillText('complete one → banner + points', PANEL_X + 12, y0 + 38);
    let y = y0 + 50;
    for (const ch of game.challenges) {
      // Check circle.
      ctx.beginPath();
      ctx.arc(PANEL_X + 20, y + 8, 9, 0, Math.PI * 2);
      if (ch.done) {
        ctx.fillStyle = '#22c55e';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(PANEL_X + 15, y + 8);
        ctx.lineTo(PANEL_X + 19, y + 12);
        ctx.lineTo(PANEL_X + 25, y + 3);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = ch.done ? '#86efac' : '#f1f5f9';
      ctx.font = FONT(12);
      ctx.fillText(ch.name, PANEL_X + 34, y + 12);
      // Progress bar.
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(PANEL_X + 34, y + 18, PANEL_W - 46, 7);
      ctx.fillStyle = ch.done ? '#22c55e' : '#38bdf8';
      ctx.fillRect(PANEL_X + 34, y + 18, (PANEL_W - 46) * Math.max(0, Math.min(1, ch.progress)), 7);
      ctx.fillStyle = '#94a3b8';
      ctx.font = FONT(10, false);
      ctx.fillText(ch.done ? `DONE  +${ch.points}` : ch.desc, PANEL_X + 34, y + 36);
      y += rowH;
    }
  }

  drawToolbar(ctx, game, ui) {
    const y = TOOLBAR_Y;
    ctx.fillStyle = '#080e1e'; // fully opaque: nothing in the pit shows through the toolbar
    ctx.fillRect(0, y, WORLD_W, TOOLBAR_H);
    ctx.fillStyle = '#fbbf24';
    ctx.font = FONT(12);
    ctx.textAlign = 'left';
    ctx.fillText('BUILD  •  1-0, Q, E to pick a tool  •  drag to build  •  SPACE pause  •  G flip gravity  •  H help', 12, y + 15);
    const bw = 62;
    const bh = 52;
    const gap = 4;
    const startX = 12;
    const by = y + 20;
    // 12 tools.
    for (let i = 0; i < TOOLS.length; i++) {
      const t = TOOLS[i];
      const bx = startX + i * (bw + gap);
      this.drawToolButton(ctx, bx, by, bw, bh, t, game.tool === t.id, ui.hoverTool === t.id);
    }
    // Presets, separated on the right.
    const px0 = startX + 12 * (bw + gap) + 14;
    ctx.fillStyle = '#38bdf8';
    ctx.font = FONT(11);
    ctx.fillText('PRESETS:', px0 - 2, by + 14);
    for (let i = 0; i < PRESETS.length; i++) {
      const p = PRESETS[i];
      const bx = px0 + 62 + i * (bw + gap);
      const selected = false;
      const hover = ui.hoverTool === `preset:${p.id}`;
      ctx.fillStyle = hover ? '#164e63' : selected ? '#0e7490' : '#0c2d3f';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = game.tool === p.id ? 2.5 : 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bae6fd';
      ctx.font = FONT(11);
      ctx.textAlign = 'center';
      ctx.fillText(p.name, bx + bw / 2, by + 22);
      ctx.fillStyle = '#67e8f9';
      ctx.font = FONT(10, false);
      ctx.fillText(`[${p.key}] spawn`, bx + bw / 2, by + 38);
    }
  }

  drawToolButton(ctx, bx, by, bw, bh, tool, selected, hover) {
    ctx.fillStyle = selected ? '#713f12' : hover ? '#1e293b' : '#111c33';
    ctx.strokeStyle = selected ? '#fbbf24' : '#475569';
    ctx.lineWidth = selected ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 6);
    ctx.fill();
    ctx.stroke();
    // Icon.
    const cx = bx + bw / 2;
    const cy = by + 19;
    ctx.strokeStyle = '#fde68a';
    ctx.fillStyle = '#fde68a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    switch (tool.id) {
      case 'beam':
        ctx.beginPath(); ctx.moveTo(cx - 14, cy + 10); ctx.lineTo(cx + 14, cy - 10); ctx.stroke(); break;
      case 'plank':
        ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(cx - 15, cy); ctx.lineTo(cx + 15, cy); ctx.stroke(); break;
      case 'ball':
        ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.fill(); break;
      case 'wheel':
        ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 8, cy); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 8); ctx.stroke(); break;
      case 'rope':
        ctx.beginPath(); ctx.moveTo(cx - 15, cy); ctx.quadraticCurveTo(cx - 7, cy + 9, cx, cy); ctx.quadraticCurveTo(cx + 7, cy - 9, cx + 15, cy); ctx.stroke(); break;
      case 'spring': {
        ctx.beginPath(); ctx.moveTo(cx - 15, cy);
        for (let i = 1; i < 7; i++) ctx.lineTo(cx - 15 + i * 5, cy + (i % 2 === 0 ? 7 : -7));
        ctx.lineTo(cx + 15, cy); ctx.stroke(); break;
      }
      case 'pin':
        ctx.beginPath(); ctx.moveTo(cx, cy - 10); ctx.lineTo(cx + 9, cy + 8); ctx.lineTo(cx - 9, cy + 8); ctx.closePath(); ctx.fill(); break;
      case 'bomb':
        ctx.beginPath(); ctx.arc(cx, cy + 2, 9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#f59e0b'; ctx.beginPath(); ctx.moveTo(cx + 6, cy - 5); ctx.quadraticCurveTo(cx + 12, cy - 12, cx + 8, cy - 14); ctx.stroke(); break;
      case 'fan':
        ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 3; i++) { const a = i * (Math.PI * 2 / 3); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8); ctx.stroke(); }
        break;
      case 'well':
        ctx.strokeStyle = '#c084fc'; ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 1.5); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill(); break;
      case 'grab':
        ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(cx, cy - 12); ctx.lineTo(cx, cy + 12); ctx.moveTo(cx - 12, cy); ctx.lineTo(cx + 12, cy); ctx.stroke(); break;
      case 'eraser':
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.5); ctx.fillStyle = '#f472b6'; ctx.fillRect(-11, -6, 22, 12); ctx.restore(); break;
      default:
        break;
    }
    ctx.fillStyle = selected ? '#fde68a' : '#e2e8f0';
    ctx.font = FONT(10);
    ctx.textAlign = 'center';
    ctx.fillText(tool.name, cx, by + bh - 12);
    ctx.fillStyle = '#94a3b8';
    ctx.font = FONT(9, false);
    ctx.fillText(`[${tool.key}]`, cx, by + bh - 2);
  }

  drawBanners(ctx, game) {
    let y = 66;
    for (const b of game.banners) {
      // A freshly added banner (life 0, e.g. a frozen staged frame) shows at full opacity;
      // otherwise fade in over 0.3s and out over the last 0.5s.
      const a = b.life <= 0 ? 1 : b.life < 0.3 ? b.life / 0.3 : b.life > b.maxLife - 0.5 ? (b.maxLife - b.life) / 0.5 : 1;
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.font = FONT(20);
      const tw = ctx.measureText(b.text).width;
      const bw = tw + 48;
      const bx = (WORLD_W - bw) / 2;
      ctx.fillStyle = 'rgba(20, 83, 45, 0.95)';
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx, y, bw, 52, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bbf7d0';
      ctx.textAlign = 'center';
      ctx.fillText(b.text, WORLD_W / 2, y + 23);
      ctx.fillStyle = '#86efac';
      ctx.font = FONT(12, false);
      ctx.fillText(b.sub, WORLD_W / 2, y + 42);
      ctx.globalAlpha = 1;
      y += 60;
    }
  }

  drawResultsPanel(ctx, game) {
    const done = game.challenges.filter((c) => c.done);
    const pw = 460;
    const ph = 120 + done.length * 30;
    const px = (WORLD_W - pw) / 2;
    const py = 150;
    ctx.fillStyle = 'rgba(8, 14, 30, 0.96)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.font = FONT(22);
    ctx.textAlign = 'center';
    ctx.fillText('RESULTS — YARD REPORT', WORLD_W / 2, py + 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT(17);
    ctx.fillText(`FINAL SCORE  ${game.score.toLocaleString('en-US')}`, WORLD_W / 2, py + 66);
    ctx.fillStyle = '#94a3b8';
    ctx.font = FONT(12, false);
    ctx.fillText(`${done.length} of 8 challenges complete  •  ${game.brokenTotal} parts broken  •  ${game.dominoFallen} dominoes down`, WORLD_W / 2, py + 88);
    let y = py + 112;
    ctx.textAlign = 'left';
    for (const ch of done) {
      ctx.fillStyle = '#22c55e';
      ctx.font = FONT(14);
      ctx.fillText('✓', px + 26, y);
      ctx.fillStyle = '#f1f5f9';
      ctx.fillText(ch.name, px + 52, y);
      ctx.fillStyle = '#fbbf24';
      ctx.textAlign = 'right';
      ctx.fillText(`+${ch.points}`, px + pw - 26, y);
      ctx.textAlign = 'left';
      y += 30;
    }
  }

  drawHelp(ctx) {
    const pw = 560;
    const ph = 430;
    const px = (WORLD_W - pw) / 2;
    const py = 120;
    ctx.fillStyle = 'rgba(4, 8, 20, 0.92)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7dd3fc';
    ctx.font = FONT(20);
    ctx.textAlign = 'center';
    ctx.fillText('HOW TO PLAY', WORLD_W / 2, py + 36);
    const lines = [
      ['1–0, Q, E', 'pick a build tool'],
      ['Drag', 'draw beams, planks, ropes, springs'],
      ['Click', 'drop balls, wheels, pins, bombs, fans, wells'],
      ['T / Y / U / I / O / P', 'spawn Tower, Bridge, Rover, Catapult, Domino, Cannon'],
      ['SPACE', 'pause the simulation'],
      ['G', 'flip gravity upside down'],
      ['B', 'drop a bomb at the cursor'],
      ['S', 'slow motion'],
      ['R', 'reset the yard'],
      ['C', 'clear everything you built'],
      ['H', 'close this help'],
    ];
    ctx.textAlign = 'left';
    let y = py + 70;
    for (const [key, desc] of lines) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = FONT(13);
      ctx.fillText(key, px + 30, y);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = FONT(13, false);
      ctx.fillText(desc, px + 190, y);
      y += 28;
    }
    ctx.fillStyle = '#94a3b8';
    ctx.font = FONT(12, false);
    ctx.fillText('Goal: finish the 8 challenges on the left — build tall,', px + 30, y + 8);
    ctx.fillText('span the gap, drive the rover, and break things loudly.', px + 30, y + 28);
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 48, WORLD_W, TOOLBAR_Y - 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT(28);
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press SPACE to resume', WORLD_W / 2, 360);
  }
}
