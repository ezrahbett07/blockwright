// Board state and collision/line-clear rules.

import type { Piece, PieceKind } from './pieces';
import { pieceCells } from './pieces';

export const BOARD_WIDTH = 10;
export const BOARD_HEIGHT = 20;

export type Cell = PieceKind | null;
export type Board = Cell[][];

export function createBoard(): Board {
  return Array.from({ length: BOARD_HEIGHT }, () =>
    Array.from({ length: BOARD_WIDTH }, () => null)
  );
}

/** True when the piece overlaps a wall, the floor, or a settled cell. */
export function collides(board: Board, piece: Piece): boolean {
  const cells = pieceCells(piece);
  for (const { x, y } of cells) {
    if (x < 0 || x >= BOARD_WIDTH) return true;
    if (y >= BOARD_HEIGHT) return true;
    // Above the ceiling is allowed (spawn area), the floor is not.
    if (y >= 0 && board[y][x] !== null) return true;
  }
  return false;
}

/** Writes a piece into the board, returning a new board. */
export function lockPiece(board: Board, piece: Piece): Board {
  const next = board.map((row) => [...row]);
  for (const { x, y } of pieceCells(piece)) {
    if (y >= 0 && y < BOARD_HEIGHT && x >= 0 && x < BOARD_WIDTH) {
      next[y][x] = piece.kind;
    }
  }
  return next;
}

export interface ClearResult {
  board: Board;
  clearedRows: number[];
}

/** Removes full rows, returns the new board and which rows were cleared. */
export function clearLines(board: Board): ClearResult {
  const clearedRows: number[] = [];
  const kept: Board = [];
  for (let y = 0; y < BOARD_HEIGHT; y += 1) {
    if (board[y].every((cell) => cell !== null)) clearedRows.push(y);
    else kept.push(board[y]);
  }
  if (clearedRows.length === 0) return { board, clearedRows };

  const fresh = createBoard().slice(0, clearedRows.length);
  return { board: [...fresh, ...kept], clearedRows };
}

/** Game over when a freshly spawned piece would immediately collide. */
export function isToppedOut(board: Board, piece: Piece): boolean {
  return collides(board, piece);
}