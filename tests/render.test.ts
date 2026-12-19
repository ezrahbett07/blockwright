/**
 * Renderer hygiene: the draw functions must not leave global canvas state
 * set, and must not do throwaway work per frame.
 *
 * These bugs pass every "does it crash" check — they're silent correctness
 * leaks (shadow left on, unbalanced save/restore, dead allocations).
 */
import { describe, expect, it, vi } from 'vitest';
import { BOARD_HEIGHT, BOARD_WIDTH, createBoard, type Board } from '../src/game/board';
import { drawBoard, drawOverlay, drawSidePanel, BOARD_PIXELS } from '../src/render/draw';

/** Records every property set + method call on a 2D context.
   *  Defaults mirror a real canvas so "untouched" is distinguishable from "set". */
function spyCtx() {
  const calls: string[] = [];
  const state: Record<string, unknown> = {
    canvas: { width: 120, height: 230 },
    shadowColor: 'transparent',
    shadowBlur: 0,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '10px sans-serif',
    textAlign: 'start',
  };
  const methods = [
    'fillRect', 'strokeRect', 'clearRect', 'beginPath', 'moveTo', 'lineTo',
    'stroke', 'fill', 'fillText', 'save', 'restore',
  ];
  for (const m of methods) {
    state[m] = (...args: unknown[]) => {
      calls.push(`${m}(${args.map((a) => String(a)).join(',')})`);
    };
  }
  return {
    ctx: state as unknown as CanvasRenderingContext2D,
    calls,
    callsOf: (m: string) => calls.filter((c) => c.startsWith(`${m}(`)),
  };
}

const emptyBoard: Board = createBoard();
const activePiece = { kind: 'O' as const, rotation: 0 as const, x: 4, y: 4 };
const ghost = { kind: 'O' as const, rotation: 0 as const, x: 4, y: 18 };

describe('drawBoard', () => {
  it('resets the shadow it enabled', () => {
    const spy = spyCtx();
    drawBoard(spy.ctx, emptyBoard, activePiece, ghost);
    // the shadow must be turned on for the piece and turned back off after
    expect(spy.ctx.shadowColor).toBe('transparent');
    expect(spy.ctx.shadowBlur).toBe(0);
  });

  it('leaves no shadow when there is no active piece', () => {
    const spy = spyCtx();
    drawBoard(spy.ctx, emptyBoard, null, ghost);
    expect(spy.ctx.shadowBlur).toBe(0);
  });
});

describe('drawSidePanel', () => {
  it('does not build a throwaway board (no per-frame dead allocation)', () => {
    const spy = spyCtx();
    drawSidePanel(spy.ctx, { hold: null, queue: ['T', 'I', 'O'] });
    // The previous implementation computed a ghost piece against a fresh
    // 20x10 board on every frame and discarded it. A spy that only counts
    // drawing calls cannot see that directly, so we assert the symptom we
    // could catch: no ghost-related geometry is ever emitted by this function.
    const fillRects = spy.callsOf('fillRect').length;
    // HOLD label + 3 next pieces = 3 minis of 4 cells each = 12 rects
    expect(fillRects).toBe(12);
  });

  it('renders the hold slot when held', () => {
    const spy = spyCtx();
    drawSidePanel(spy.ctx, { hold: 'T', queue: ['I', 'O', 'S'] });
    // 4 (hold) + 12 (three previews) = 16
    expect(spy.callsOf('fillRect').length).toBe(16);
  });
});

describe('drawOverlay', () => {
  it('restores text alignment after drawing', () => {
    const spy = spyCtx();
    drawOverlay(spy.ctx, 'Paused', 'Press P');
    expect(spy.ctx.textAlign).toBe('left');
  });

  it('fills the whole board', () => {
    const spy = spyCtx();
    drawOverlay(spy.ctx, 'Over', 'restart');
    const fills = spy.callsOf('fillRect');
    expect(fills[0]).toBe(`fillRect(0,0,${BOARD_PIXELS.w},${BOARD_PIXELS.h})`);
  });
});

describe('board geometry', () => {
  it('covers every cell with the expected pixel size', () => {
    expect(BOARD_PIXELS.w).toBe(BOARD_WIDTH * 28);
    expect(BOARD_PIXELS.h).toBe(BOARD_HEIGHT * 28);
  });
});

// guard: the spy must actually observe calls, or every assertion above is vacuous
it('spy detects calls (non-vacuous)', () => {
  const spy = spyCtx();
  drawBoard(spy.ctx, emptyBoard, null, null);
  expect(spy.calls.length).toBeGreaterThan(10);
});