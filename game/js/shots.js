// Staged screenshot scenes for TUMBLEWORKS. Each scene builds a fixed world from the same
// presets and tools the player uses, steps the real simulation forward a fixed number of
// steps from a fixed seed, and freezes it — so ?shot=<name>&seed=1 always renders the same
// frame, and every frame is the game's own code mid-play, never a mockup.
import { STEP } from './physics.js';
import { GAP_X0, GAP_X1 } from './world.js';

function stepN(game, n) {
  for (let i = 0; i < n; i++) game.world.step(STEP);
}

// Drop a ball from above a point so it lands with weight and strains what it hits.
function dropBall(game, x, y, r = 12) {
  return game.world.addPoint(x, y, { r, kind: 'ball' });
}

export function stageShot(name, game, input) {
  const w = game.world;
  game.elapsed = 87; // TIME 1:27 on the HUD, a game already in progress
  game.fps = 60;
  const out = { resultsMode: false, ghost: null, mouse: null };

  if (name === 'collapse') {
    // Two towers, bombs at their bases, a few cross-braces cut: structures leaning and
    // shedding beams mid-collapse — still standing enough to read as towers.
    game.spawnTower(330);
    game.spawnTower(470);
    game.spawnBridge();
    dropBall(game, 700, 420);
    dropBall(game, 760, 380);
    w.addBomb(330, w.groundY - 10);
    w.addBomb(470, w.groundY - 10);
    stepN(game, 20);
    // Cut only two cross-braces per tower (the diagonals), so the legs stay connected
    // and the towers lean and snap instead of disintegrating into invisible points.
    let cut = 0;
    for (const c of w.constraints) {
      if (cut >= 4) break;
      if (!c.broken && c.type === 'beam' && c.a.x > 300 && c.a.x < 500
        && Math.abs(c.a.x - c.b.x) > 20 && Math.abs(c.a.y - c.b.y) > 30
        && c.a.y < w.groundY - 90 && c.a.y > w.groundY - 200) {
        w.breakConstraint(c, 'staged');
        cut++;
      }
    }
    stepN(game, 55); // bombs detonate at ~step 66; towers start to lean and shed beams
    // Popups are added AFTER the last step so they render at full opacity.
    game.addScore(250, 400, 420, 'STRUCTURE DOWN');
    game.addScore(120, 470, 480, 'BEAM SNAP');
    game.score = 4860;
    return out;
  }

  if (name === 'build') {
    // Half-built yard: a bridge deck without its truss, a rover missing its cab, a ball
    // mid-drop, and the beam tool's ghost preview over the gap.
    const deck = game.spawnBridge();
    // Remove the truss (the triangles above the deck) so the bridge reads as half-built.
    // A truss beam has one end high above the deck: either endpoint sits above ground-20.
    for (const c of w.constraints) {
      if (!c.broken && (c.a.y < w.groundY - 20 || c.b.y < w.groundY - 20)
        && (c.a.x + c.b.x) / 2 > GAP_X0 && (c.a.x + c.b.x) / 2 < GAP_X1) w.breakConstraint(c, 'staged');
    }
    void deck;
    const rover = game.spawnRover(300);
    void rover;
    dropBall(game, 640, 300);
    w.addFan(1050, 560, -1);
    stepN(game, 45);
    game.tool = 'beam';
    out.ghost = { x: 640, y: 585, fromX: 600, fromY: 610, label: 'beam — release to place' };
    out.mouse = { x: 640, y: 585 };
    game.score = 1240;
    return out;
  }

  if (name === 'results') {
    // A standing yard with the tally open: five challenges done, banner up, score counted.
    game.spawnTower(330);
    game.spawnBridge();
    game.spawnRover(300);
    game.spawnDominoRun(420, null, 14);
    dropBall(game, 700, 420);
    dropBall(game, 760, 380);
    dropBall(game, 820, 420);
    stepN(game, 90); // short enough that the rover stops before the gap, long enough to settle
    const byId = (id) => game.challenges.find((c) => c.id === id);
    for (const id of ['tower', 'bridge', 'domino', 'demo', 'rover']) {
      const ch = byId(id);
      ch.done = true;
      ch.progress = 1;
    }
    game.brokenTotal = 52;
    game.dominoFallen = 20;
    game.score = 12450;
    game.banner('CHALLENGE COMPLETE: Domino x20', '+450 points  •  5/8 done');
    out.resultsMode = true;
    return out;
  }

  // Default: 'cover' — the busiest mid-action moment: bridge sagging and snapping under
  // dropped balls, a rover driving across the yard and a second rover mid-flight off the
  // high ledge, a tower standing, dominoes toppling, a catapult firing, a fan blowing,
  // a bomb ticking, score popups in the air.
  game.spawnTower(330);
  game.spawnBridge();
  game.spawnRover(300);
  game.spawnRover(1120, 430); // on the high ledge: drives off the edge mid-flight
  game.spawnCatapult(1080);
  game.spawnCannon(120);
  const dominoes = game.spawnDominoRun(420, null, 14);
  w.addFan(1050, 560, -1);
  w.addWell(600, 200, 2200);
  w.addBomb(960, 600);
  dropBall(game, 700, 380);
  dropBall(game, 770, 340);
  dropBall(game, 830, 400);
  dropBall(game, 560, 300);
  // Knock the first domino over with a rolling ball.
  const knock = dropBall(game, 380, w.groundY - 60);
  knock.ox = knock.x - 6;
  stepN(game, 55);
  game.countDominoes(dominoes);
  // Overload the bridge: cut two deck beams so it sags and sheds balls into the gap.
  let cut = 0;
  for (const c of w.constraints) {
    if (cut >= 2) break;
    if (!c.broken && c.type === 'beam' && c.a.x > 740 && c.a.x < 880 && Math.abs(c.a.y - c.b.y) < 30) {
      w.breakConstraint(c, 'staged');
      cut++;
    }
  }
  stepN(game, 45);
  game.countDominoes(dominoes);
  // Popups are added AFTER the last step so they render at full opacity.
  game.addScore(250, 700, 420, 'STRUCTURE DOWN');
  game.addScore(150, 420, 520, 'DOMINO x6');
  game.addScore(90, 1120, 380, 'ROVER AIR');
  // Mark the tower challenge done so the goals panel shows progress, not a blank slate.
  const tower = game.challenges.find((c) => c.id === 'tower');
  tower.done = true;
  tower.progress = 1;
  const bridge = game.challenges.find((c) => c.id === 'bridge');
  bridge.progress = 0.66;
  const domino = game.challenges.find((c) => c.id === 'domino');
  domino.progress = Math.min(1, game.dominoFallen / 20);
  const demo = game.challenges.find((c) => c.id === 'demo');
  demo.progress = Math.min(1, game.brokenTotal / 50);
  game.score = 8430;
  game.banner('CHALLENGE COMPLETE: Tower 400px', '+400 points  •  1/8 done');
  game.tool = 'beam';
  out.ghost = { x: 600, y: 585, fromX: 566, fromY: 600, label: 'beam — release to place' };
  out.mouse = { x: 600, y: 585 };
  return out;
}
