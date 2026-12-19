// SRS rotation with wall kicks.

import type { Board } from './board';
import { collides } from './board';
import type { Piece, Rotation } from './pieces';
import { pieceCells } from './pieces';

const CW: Rotation[] = [1, 2, 3, 0];
const CCW: Rotation[] = [3, 0, 1, 2];

/**
 * Wall-kick offsets (x, y) to try, in SRS order. y is negative = up.
 * JLSTZ and I use the standard SRS tables.
 */
const KICKS_JLSTZ: Record<string, Array<[number, number]>> = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};

const KICKS_I: Record<string, Array<[number, number]>> = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

function kickTable(kind: string) {
  return kind === 'I' ? KICKS_I : KICKS_JLSTZ;
}

/**
 * Try to rotate `piece` (O never rotates). Returns the first non-colliding
 * placement from the wall-kick table, or null if every option collides.
 */
export function tryRotate(
  board: Board,
  piece: Piece,
  direction: 'cw' | 'ccw'
): Piece | null {
  if (piece.kind === 'O') return piece;

  const from = piece.rotation;
  const to = direction === 'cw' ? CW[from] : CCW[from];
  const kicks = kickTable(piece.kind)[`${from}>${to}`] ?? [[0, 0]];

  for (const [dx, dy] of kicks) {
    const candidate: Piece = {
      ...piece,
      rotation: to,
      x: piece.x + dx,
      y: piece.y - dy, // SRS offsets are upward-positive in the tables
    };
    if (!collides(board, candidate)) return candidate;
  }
  return null;
}

/** Hard-drop distance: how many rows the piece can fall. */
export function dropDistance(board: Board, piece: Piece): number {
  let distance = 0;
  let candidate: Piece = { ...piece };
  while (!collides(board, { ...candidate, y: candidate.y + 1 })) {
    candidate = { ...candidate, y: candidate.y + 1 };
    distance += 1;
  }
  return distance;
}

/** The ghost/landing preview placement. */
export function ghostPiece(board: Board, piece: Piece): Piece {
  return { ...piece, y: piece.y + dropDistance(board, piece) };
}

/** True when any filled cell of the piece sits in the visible board. */
export function isVisible(piece: Piece): boolean {
  return pieceCells(piece).some(({ y }) => y >= 0);
}