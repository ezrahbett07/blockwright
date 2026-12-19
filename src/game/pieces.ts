// Tetromino definitions in SRS coordinates (rotation states 0..3).

export type PieceKind = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export type Rotation = 0 | 1 | 2 | 3;

export interface Piece {
  kind: PieceKind;
  rotation: Rotation;
  /** Board coordinates of the piece origin (top-left of its 4x4 box). */
  x: number;
  y: number;
}

export const PIECE_ORDER: PieceKind[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

export const PIECE_COLORS: Record<PieceKind, string> = {
  I: '#3aa88f',
  O: '#f2b93d',
  T: '#8b5cf6',
  S: '#3b82f6',
  Z: '#e5567c',
  J: '#f59e0b',
  L: '#ef7c3c',
};

// Each entry is a 4x4 grid per rotation state, row-major, 1 = filled.
const SHAPES: Record<PieceKind, number[][][]> = {
  I: [
    [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    [
      [0, 0, 1, 0],
      [0, 0, 1, 0],
      [0, 0, 1, 0],
      [0, 0, 1, 0],
    ],
    [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
    ],
    [
      [0, 1, 0, 0],
      [0, 1, 0, 0],
      [0, 1, 0, 0],
      [0, 1, 0, 0],
    ],
  ],
  O: [
    [
      [1, 1],
      [1, 1],
    ],
  ],
  T: [
    [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    [
      [1, 0],
      [1, 1],
      [1, 0],
    ],
    [
      [0, 0, 0],
      [1, 1, 1],
      [0, 1, 0],
    ],
    [
      [0, 1],
      [1, 1],
      [0, 1],
    ],
  ],
  S: [
    [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
    [
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    [
      [0, 0, 0],
      [0, 1, 1],
      [1, 1, 0],
    ],
    [
      [0, 1],
      [1, 1],
      [1, 0],
    ],
  ],
  Z: [
    [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
    [
      [0, 1],
      [1, 1],
      [1, 0],
    ],
    [
      [0, 0, 0],
      [1, 1, 0],
      [0, 1, 1],
    ],
    [
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  ],
  J: [
    [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    [
      [1, 1],
      [1, 0],
      [1, 0],
    ],
    [
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, 1],
    ],
    [
      [0, 1],
      [0, 1],
      [1, 1],
    ],
  ],
  L: [
    [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
    [
      [1, 0],
      [1, 0],
      [1, 1],
    ],
    [
      [0, 0, 0],
      [1, 1, 1],
      [1, 0, 0],
    ],
    [
      [1, 1],
      [0, 1],
      [0, 1],
    ],
  ],
};

/** Filled cells of a piece in board coordinates. */
export function pieceCells(piece: Piece): Array<{ x: number; y: number }> {
  const shape = SHAPES[piece.kind][piece.rotation] ?? SHAPES[piece.kind][0];
  const cells: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < shape.length; row += 1) {
    for (let col = 0; col < shape[row].length; col += 1) {
      if (shape[row][col]) {
        cells.push({ x: piece.x + col, y: piece.y + row });
      }
    }
  }
  return cells;
}

/** Spawn position: horizontally centred, top of the visible board. */
export function spawnPiece(kind: PieceKind, boardWidth: number, spawnY = -1): Piece {
  const shape = SHAPES[kind][0];
  const width = shape[0].length;
  return {
    kind,
    rotation: 0,
    x: Math.floor((boardWidth - width) / 2),
    y: spawnY,
  };
}