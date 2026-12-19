// Game engine: a pure reducer so every rule is testable without a browser.
//
//   step(state, {type, ...}) -> { state, events }
//
// The renderer and the requestAnimationFrame loop live outside this file;
// they only feed inputs and read state.

import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  clearLines,
  collides,
  createBoard,
  isToppedOut,
  lockPiece,
  type Board,
} from './board';
import { pieceCells, spawnPiece, type Piece, type PieceKind } from './pieces';
import { dropDistance, ghostPiece, tryRotate } from './rotation';
import { BagRandomizer } from './rng';
import { gravityMs, Scorer, type ScoreEvent } from './scoring';

export type Phase = 'ready' | 'playing' | 'paused' | 'over';

export interface EngineState {
  board: Board;
  active: Piece | null;
  ghost: Piece | null;
  hold: PieceKind | null;
  canHold: boolean;
  queue: PieceKind[];
  bag: BagRandomizer;
  scorer: Scorer;
  phase: Phase;
  /** ms until the next gravity tick */
  gravityTimer: number;
  /** ms of lock delay remaining while grounded */
  lockTimer: number | null;
  lastEvent: ScoreEvent | null;
}

export type EngineInput =
  | { type: 'start'; seed?: number }
  | { type: 'tick'; dtMs: number }
  | { type: 'move'; dx: number }
  | { type: 'rotate'; direction: 'cw' | 'ccw' }
  | { type: 'softDrop' }
  | { type: 'hardDrop' }
  | { type: 'hold' }
  | { type: 'pause'; paused: boolean };

export interface EngineEvents {
  cleared?: ScoreEvent;
  locked?: boolean;
  toppedOut?: boolean;
  moved?: boolean;
  rotated?: boolean;
  held?: boolean;
}

export interface StepResult {
  state: EngineState;
  events: EngineEvents;
}

const LOCK_DELAY_MS = 400;
const QUEUE_PREVIEW = 3;

export function createEngine(seed = 1): EngineState {
  const bag = new BagRandomizer(seed);
  return {
    board: createBoard(),
    active: null,
    ghost: null,
    hold: null,
    canHold: true,
    queue: bag.peek(QUEUE_PREVIEW),
    bag,
    scorer: new Scorer(),
    phase: 'ready',
    gravityTimer: 0,
    lockTimer: null,
    lastEvent: null,
  };
}

function spawnNext(state: EngineState): EngineState {
  const kind = state.bag.next();
  const piece = spawnPiece(kind, BOARD_WIDTH, 0);
  const nextQueue = state.bag.peek(QUEUE_PREVIEW);
  return {
    ...state,
    active: piece,
    ghost: ghostPiece(state.board, piece),
    queue: nextQueue,
    canHold: true,
    lockTimer: null,
  };
}

export function step(state: EngineState, input: EngineInput): StepResult {
  switch (input.type) {
    case 'start': {
      const fresh = createEngine(input.seed ?? 1);
      const started = spawnNext(fresh);
      return {
        state: { ...started, phase: started.active && isToppedOut(started.board, started.active) ? 'over' : 'playing' },
        events: {},
      };
    }

    case 'pause':
      if (state.phase === 'playing' && input.paused) return { state: { ...state, phase: 'paused' }, events: {} };
      if (state.phase === 'paused' && !input.paused) return { state: { ...state, phase: 'playing' }, events: {} };
      return { state, events: {} };

    case 'hold': {
      if (state.phase !== 'playing' || !state.active || !state.canHold) return { state, events: {} };
      const current = state.active.kind;
      const swapped = state.hold ?? state.bag.next();
      const piece = spawnPiece(swapped, BOARD_WIDTH, 0);
      const next: EngineState = {
        ...state,
        hold: current,
        active: piece,
        ghost: ghostPiece(state.board, piece),
        canHold: false,
        queue: state.bag.peek(QUEUE_PREVIEW),
        lockTimer: null,
      };
      return { state: next, events: { held: true } };
    }

    case 'move': {
      if (state.phase !== 'playing' || !state.active) return { state, events: {} };
      const moved: Piece = { ...state.active, x: state.active.x + input.dx };
      if (collides(state.board, moved)) return { state, events: {} };
      const next: EngineState = {
        ...state,
        active: moved,
        ghost: ghostPiece(state.board, moved),
        lockTimer: null,
      };
      return { state: next, events: { moved: true } };
    }

    case 'rotate': {
      if (state.phase !== 'playing' || !state.active) return { state, events: {} };
      const rotated = tryRotate(state.board, state.active, input.direction);
      if (!rotated) return { state, events: {} };
      const next: EngineState = {
        ...state,
        active: rotated,
        ghost: ghostPiece(state.board, rotated),
        lockTimer: null,
      };
      return { state: next, events: { rotated: true } };
    }

    case 'softDrop': {
      if (state.phase !== 'playing' || !state.active) return { state, events: {} };
      const moved: Piece = { ...state.active, y: state.active.y + 1 };
      if (collides(state.board, moved)) {
        // grounded: start (or keep) the lock delay running
        return {
          state: { ...state, lockTimer: state.lockTimer ?? LOCK_DELAY_MS },
          events: {},
        };
      }
      const next: EngineState = {
        ...state,
        active: moved,
        ghost: ghostPiece(state.board, moved),
        lockTimer: null,
        scorer: (() => {
          state.scorer.addSoftDrop(1);
          return state.scorer;
        })(),
      };
      return { state: next, events: { moved: true } };
    }

    case 'hardDrop': {
      if (state.phase !== 'playing' || !state.active) return { state, events: {} };
      const distance = dropDistance(state.board, state.active);
      const landed: Piece = { ...state.active, y: state.active.y + distance };
      const scorer = state.scorer;
      scorer.addHardDrop(distance);
      return lockAndClear({ ...state, scorer, active: landed, ghost: null, lockTimer: null });
    }

    case 'tick': {
      if (state.phase !== 'playing') return { state, events: {} };

      // lock delay countdown while grounded
      if (state.lockTimer !== null) {
        const lockTimer = state.lockTimer - input.dtMs;
        if (lockTimer <= 0) {
          return lockAndClear({ ...state, active: state.active!, lockTimer: 0 });
        }
        return { state: { ...state, lockTimer }, events: {} };
      }

      const gravityTimer = state.gravityTimer + input.dtMs;
      const interval = gravityMs(state.scorer.level);
      if (gravityTimer < interval) return { state: { ...state, gravityTimer }, events: {} };

      if (state.active) {
        const moved: Piece = { ...state.active, y: state.active.y + 1 };
        if (!collides(state.board, moved)) {
          const next: EngineState = {
            ...state,
            active: moved,
            ghost: ghostPiece(state.board, moved),
            gravityTimer: 0,
          };
          return { state: next, events: {} };
        }
        // grounded: begin lock delay
        return { state: { ...state, gravityTimer: 0, lockTimer: LOCK_DELAY_MS }, events: {} };
      }
      return { state: { ...state, gravityTimer }, events: {} };
    }

default:
      return { state, events: {} };
  }
}

function lockAndClear(state: EngineState): StepResult {
  if (!state.active) return { state, events: {} };

  // topped out when the locked piece sits entirely above the ceiling
  if (!pieceCells(state.active).some(({ y }) => y >= 0)) {
    return { state: { ...state, phase: 'over', active: null }, events: { toppedOut: true } };
  }

  const lockedBoard = lockPiece(state.board, state.active);
  const { board, clearedRows } = clearLines(lockedBoard);
  const event = state.scorer.register(clearedRows.length);
  const cleared = clearedRows.length > 0 ? event : undefined;

  const after: EngineState = {
    ...state,
    board,
    active: null,
    ghost: null,
    lockTimer: null,
    lastEvent: cleared ? event : state.lastEvent,
  };

  const next = spawnNext(after);

  if (next.active && collides(next.board, next.active)) {
    return { state: { ...next, phase: 'over' }, events: { cleared, locked: true, toppedOut: true } };
  }
  return { state: next, events: { cleared, locked: true } };
}