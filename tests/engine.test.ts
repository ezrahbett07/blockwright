import { describe, expect, it } from 'vitest';
import { createEngine, step, type EngineState } from '../src/game/engine';
import { BOARD_HEIGHT, BOARD_WIDTH, createBoard } from '../src/game/board';
import type { Piece } from '../src/game/pieces';
import { Scorer, gravityMs } from '../src/game/scoring';
import { BagRandomizer, createRng } from '../src/game/rng';

function started(seed = 7): EngineState {
  return step(createEngine(seed), { type: 'start', seed }).state;
}

/** Drop the active piece as far as it goes by ticking hardDrop. */
function hardDrop(state: EngineState): EngineState {
  return step(state, { type: 'hardDrop' }).state;
}

describe('lifecycle', () => {
  it('starts in ready phase, then playing', () => {
    const fresh = createEngine(3);
    expect(fresh.phase).toBe('ready');
    const s = step(fresh, { type: 'start', seed: 3 }).state;
    expect(s.phase).toBe('playing');
    expect(s.active).not.toBeNull();
    expect(s.queue.length).toBeGreaterThan(0);
  });

  it('is deterministic for the same seed', () => {
    const a = started(42);
    const b = started(42);
    expect(a.active).toEqual(b.active);
    expect(a.queue).toEqual(b.queue);
  });

  it('pauses and resumes', () => {
    const s = started();
    const paused = step(s, { type: 'pause', paused: true }).state;
    expect(paused.phase).toBe('paused');
    const resumed = step(paused, { type: 'pause', paused: false }).state;
    expect(resumed.phase).toBe('playing');
  });

  it('ignores inputs while paused', () => {
    const s = step(started(), { type: 'pause', paused: true }).state;
    const before = s.active!.x;
    const after = step(s, { type: 'move', dx: -1 }).state;
    expect(after.active!.x).toBe(before);
  });
});

describe('gravity and locking', () => {
  it('drops one row after the gravity interval', () => {
    let s = started();
    const startY = s.active!.y;
    s = step(s, { type: 'tick', dtMs: 800 }).state;
    expect(s.active!.y).toBe(startY + 1);
  });

  it('locks after the lock delay once grounded', () => {
    let s = started();
    s = hardDrop(s); // now resting on the floor, new piece active
    // tick until the new piece grounds and locks
    for (let i = 0; i < 300; i += 1) {
      s = step(s, { type: 'tick', dtMs: 100 }).state;
    }
    // some cells must now be settled
    const filled = s.board.flat().filter((c) => c !== null).length;
    expect(filled).toBeGreaterThan(0);
  });

  it('hard drop settles exactly 4 cells', () => {
    let s = started();
    const kind = s.active!.kind;
    s = hardDrop(s);
    const filled = s.board.flat().filter((c) => c !== null).length;
    expect(filled).toBe(4);
    expect(s.board.flat()).toContainEqual(kind ? expect.anything() : null);
  });
});

describe('line clears and scoring', () => {
  /** Builds a board with one row missing exactly the columns an O piece fills. */
  function nearlyCompleteRow(): EngineState {
    const s = started();
    const board = createBoard();
    board[BOARD_HEIGHT - 1] = Array(BOARD_WIDTH).fill('I');
    board[BOARD_HEIGHT - 1][0] = null;
    board[BOARD_HEIGHT - 1][1] = null;
    return { ...s, board };
  }

  it('clears a completed row and scores', () => {
    const s = nearlyCompleteRow();
    const active: Piece = { kind: 'O', rotation: 0, x: 0, y: BOARD_HEIGHT - 1 };
    const result = step({ ...s, active }, { type: 'hardDrop' });
    // O at x0 fills rows H-1 and H-2 at cols 0-1 → the bottom row completes
    expect(result.events.cleared?.lines ?? result.state.scorer.lines).toBeGreaterThan(0);
  });

  it('a tetris scores 800 base points', () => {
    const scorer = new Scorer();
    const event = scorer.register(4);
    expect(event.points).toBe(800);
    expect(event.tetris).toBe(true);
    expect(scorer.score).toBe(800);
  });

  it('combo adds bonus points on consecutive clears', () => {
    const scorer = new Scorer();
    scorer.register(1); // combo 0
    const second = scorer.register(1); // combo 1 → 50 * 1 * 1
    expect(second.points).toBe(150);
  });

  it('levels up every 10 lines', () => {
    const scorer = new Scorer();
    for (let i = 0; i < 10; i += 1) scorer.register(1);
    expect(scorer.level).toBe(2);
  });

  it('gravity speeds up with level', () => {
    expect(gravityMs(2)).toBeLessThan(gravityMs(1));
    expect(gravityMs(20)).toBeLessThanOrEqual(gravityMs(10));
  });
});

describe('hold', () => {
  it('stashes the active piece and spawns the next', () => {
    const s = started();
    const firstKind = s.active!.kind;
    const nextKind = s.queue[0];
    const after = step(s, { type: 'hold' }).state;
    expect(after.hold).toBe(firstKind);
    expect(after.active!.kind).toBe(nextKind);
    expect(after.canHold).toBe(false);
  });

  it('refuses a second hold until the next lock', () => {
    const s = started();
    const after = step(s, { type: 'hold' }).state;
    const again = step(after, { type: 'hold' }).state;
    expect(again.active).toEqual(after.active);
  });
});

describe('game over', () => {
  it('ends when the stack reaches the top', () => {
    let s = started();
    // fill the board nearly to the top, then drop pieces until top-out
    for (let i = 0; i < 60 && s.phase === 'playing'; i += 1) {
      s = hardDrop(s);
      s = step(s, { type: 'tick', dtMs: 1000 }).state;
    }
    expect(s.phase).toBe('over');
  });
});

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(123);
    const b = createRng(123);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('7-bag contains every piece exactly once per cycle', () => {
    const bag = new BagRandomizer(5);
    const seen = Array.from({ length: 7 }, () => bag.next());
    expect(new Set(seen).size).toBe(7);
  });
});