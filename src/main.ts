// Game bootstrap: state, loop, rendering, input.
//
// Engine/running live at module scope (not inside mount) so the loop is
// inspectable and the smoke test can drive the real loop.

import { BOARD_HEIGHT } from './game/board';
import { createEngine, step, type EngineInput, type EngineState } from './game/engine';
import { gravityMs } from './game/scoring';
import { PIECE_ORDER } from './game/pieces';
import { bindKeyboard } from './render/input';
import { BOARD_PIXELS, drawBoard, drawOverlay, drawSidePanel } from './render/draw';

const SEED = Math.floor(Math.random() * 2 ** 31);

let engine: EngineState = createEngine(SEED);
let running = false;
let lastFrame = 0;
let ui: {
  boardCtx: CanvasRenderingContext2D;
  panelCtx: CanvasRenderingContext2D;
  scoreEl: { textContent: string };
  levelEl: { textContent: string };
  linesEl: { textContent: string };
  startBtn: HTMLButtonElement;
  pauseBtn: HTMLButtonElement;
} | null = null;

const SHELL = `
  <div class="wrap">
    <header class="top">
      <h1>Blockwright</h1>
      <div class="stats">
        <span><b id="score">0</b> score</span>
        <span><b id="level">1</b> level</span>
        <span><b id="lines">0</b> lines</span>
      </div>
    </header>
    <div class="stage">
      <canvas id="board" width="${BOARD_PIXELS.w}" height="${BOARD_PIXELS.h}"></canvas>
      <aside class="side">
        <canvas id="panel" width="120" height="230"></canvas>
        <div class="controls">
          <button id="start" type="button">Start</button>
          <button id="pause" type="button" disabled>Pause</button>
        </div>
        <ul class="help">
          <li><b>← →</b> move</li>
          <li><b>↑ / X</b> rotate</li>
          <li><b>Z</b> rotate back</li>
          <li><b>↓</b> soft drop</li>
          <li><b>Space</b> hard drop</li>
          <li><b>C</b> hold</li>
          <li><b>P</b> pause</li>
        </ul>
      </aside>
    </div>
  </div>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center;
           background: #fffaf3; color: #2b2118; font-family: 'Nunito', system-ui, sans-serif; }
    .wrap { padding: 24px; }
    .top { display: flex; align-items: baseline; gap: 16px; margin-bottom: 12px; }
    h1 { font-family: 'Fraunces', Georgia, serif; font-size: 28px; margin: 0; }
    .stats { display: flex; gap: 14px; font-size: 13px; color: #6b5d4f; }
    .stats b { color: #2b2118; }
    .stage { display: flex; gap: 16px; align-items: flex-start; }
    canvas#board { border-radius: 8px; box-shadow: 0 8px 24px rgba(43,33,24,.14); }
    .side { width: 120px; display: flex; flex-direction: column; gap: 12px; }
    .controls { display: flex; flex-direction: column; gap: 6px; }
    button { font: inherit; padding: 7px 10px; border-radius: 6px; border: 1px solid #d9c7ab;
             background: #fff; cursor: pointer; }
    button:hover:not(:disabled) { border-color: #e5567c; color: #e5567c; }
    button:disabled { opacity: .5; cursor: default; }
    .help { list-style: none; padding: 0; margin: 0; font-size: 11px; color: #8a7a66; line-height: 1.7; }
  </style>
`;

function render() {
  if (!ui) return;
  drawBoard(ui.boardCtx, engine.board, engine.active, engine.ghost);
  drawSidePanel(ui.panelCtx, { hold: engine.hold, queue: engine.queue });
  ui.scoreEl.textContent = String(engine.scorer.score);
  ui.levelEl.textContent = String(engine.scorer.level);
  ui.linesEl.textContent = String(engine.scorer.lines);
  if (engine.phase === 'over') {
    drawOverlay(ui.boardCtx, 'Game Over', 'Press Start to play again');
  } else if (engine.phase === 'paused') {
    drawOverlay(ui.boardCtx, 'Paused', 'Press P to resume');
  }
}

function send(input: EngineInput) {
  if (!running) return;
  engine = step(engine, input).state;
  render();
}

function frame(now: number) {
  if (!running) return;
  const dt = Math.min(now - lastFrame, 100);
  lastFrame = now;
  engine = step(engine, { type: 'tick', dtMs: dt }).state;
  render();
  if (engine.phase === 'playing') requestAnimationFrame(frame);
  else running = false;
}

function start() {
  engine = step(engine, { type: 'start', seed: SEED }).state;
  lastFrame = performance.now();
  running = true;
  if (ui) {
    ui.pauseBtn.disabled = false;
    ui.startBtn.textContent = 'Restart';
  }
  requestAnimationFrame(frame);
  render();
}

function togglePause() {
  if (engine.phase !== 'playing' && engine.phase !== 'paused') return;
  engine = step(engine, { type: 'pause', paused: engine.phase === 'playing' }).state;
  running = engine.phase === 'playing';
  if (running) {
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  }
  render();
}

export function mount() {
  const root = document.getElementById('app');
  if (!root) throw new Error('#app not found');

  root.innerHTML = SHELL;

  const board = root.querySelector('#board') as HTMLCanvasElement;
  const panel = root.querySelector('#panel') as HTMLCanvasElement;
  const scoreEl = root.querySelector('#score')!;
  const levelEl = root.querySelector('#level')!;
  const linesEl = root.querySelector('#lines')!;
  const startBtn = root.querySelector('#start') as HTMLButtonElement;
  const pauseBtn = root.querySelector('#pause') as HTMLButtonElement;

  ui = {
    boardCtx: board.getContext('2d')!,
    panelCtx: panel.getContext('2d')!,
    scoreEl: scoreEl as unknown as { textContent: string },
    levelEl: levelEl as unknown as { textContent: string },
    linesEl: linesEl as unknown as { textContent: string },
    startBtn,
    pauseBtn,
  };

  startBtn.addEventListener('click', start);
  pauseBtn.addEventListener('click', togglePause);
  bindKeyboard(window, send, togglePause);

  render();
}

/** Exposed for the headless smoke test. */
export function __debugEngine() {
  return { engine, running };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
}

export const PIECES = PIECE_ORDER;
export const ROWS = BOARD_HEIGHT;
export { gravityMs };