// TUMBLEWORKS bootstrap: canvas setup, the fixed-step game loop, live play wiring, and the
// staged screenshot mode (?shot=<name>&seed=1) that freezes one deterministic frame.
import { Game, WORLD_W, WORLD_H } from './world.js';
import { Renderer } from './render.js';
import { InputHandler } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';
import { STEP } from './physics.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = parseInt(params.get('seed') || '1', 10) || 1;
const shotName = params.get('shot');

const game = new Game(seed);
const renderer = new Renderer(canvas);
const sounds = new SoundBank();
const input = new InputHandler(canvas, game, sounds);
// Debug handle for playtesting in the browser console (harmless in the shipped game).
window.__game = game;
window.__input = input;

// Preset spawns: one click (or one key) builds a whole structure at its home spot.
input.onPreset = (id) => {
  if (id === 'tower') game.spawnTower(330);
  else if (id === 'bridge') game.spawnBridge();
  else if (id === 'rover') game.spawnRover(300);
  else if (id === 'catapult') game.spawnCatapult(1080);
  else if (id === 'domino') input.dominoes = game.spawnDominoRun(420, null, 14);
  else if (id === 'cannon') game.fireCannon();
  sounds.click();
};

function resize() {
  // Fixed internal resolution: the layout is drawn for 1280x800 and scales with CSS.
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
}
resize();

function announce() {
  const done = game.challenges.filter((c) => c.done).length;
  statusEl.textContent = `TUMBLEWORKS. Score ${game.score}. ${done} of 8 challenges complete. ${game.world.partCount()} parts in the yard.`;
}

if (shotName) {
  // Staged mode: build the scene, step the real sim, freeze, render once. No rAF loop,
  // so the frame the screenshot takes is exactly the staged frame.
  const shot = stageShot(shotName, game, input);
  if (shot.mouse) {
    input.mouse.x = shot.mouse.x;
    input.mouse.y = shot.mouse.y;
  }
  game.frozen = true;
  const ghost = shot.ghost || input.ghost();
  renderer.draw(game, { ghost, hoverTool: null, resultsMode: shot.resultsMode });
  announce();
  window.__shotReady = true;
} else {
  // Live play: fixed-step simulation with an FPS meter and event sounds.
  let last = performance.now();
  let acc = 0;
  let frames = 0;
  let fpsTime = 0;
  let prevBroken = 0;
  let prevChallenges = 0;

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    frames++;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      game.fps = frames / fpsTime;
      frames = 0;
      fpsTime = 0;
    }
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 4) {
      game.update(STEP);
      acc -= STEP;
      n++;
    }
    if (input.dominoes) game.countDominoes(input.dominoes);
    if (game.brokenTotal > prevBroken) {
      sounds.thud(Math.min(1, (game.brokenTotal - prevBroken) / 4));
      prevBroken = game.brokenTotal;
    }
    const done = game.challenges.filter((c) => c.done).length;
    if (done > prevChallenges) {
      sounds.chime();
      prevChallenges = done;
    }
    renderer.draw(game, { ghost: input.ghost(), hoverTool: input.hoverTool, resultsMode: false });
    announce();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
