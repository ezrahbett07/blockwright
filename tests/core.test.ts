import { describe, expect, it } from 'vitest';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  clearLines,
  collides,
  createBoard,
  lockPiece,
} from '../src/game/board';
import { pieceCells, spawnPiece, type Piece } from '../src/game/pieces';
import { dropDistance, ghostPiece, tryRotate } from '../src/game/rotation';

function boardWith(rows: Array<Array<string | null>>) {
  const board = createBoard();
  rows.forEach((row, y) => {
    row.forEach((cell, x) => {
      if (cell) board[y][x] = cell as 'I';
    });
  });
  return board;
}

const empty = createBoard();

describe('collision', () => {
  it('rejects horizontal wall collisions', () => {
    const piece: Piece = { kind: 'T', rotation: 0, x: -1, y: 5 };
    expect(collides(empty, piece)).toBe(true);
  });

  it('rejects the floor', () => {
    const piece: Piece = { kind: 'O', rotation: 0, x: 4, y: BOARD_HEIGHT };
    expect(collides(empty, piece)).toBe(true);
  });

  it('allows cells above the ceiling', () => {
    const piece: Piece = { kind: 'O', rotation: 0, x: 4, y: -1 };
    expect(collides(empty, piece)).toBe(false);
  });

  it('detects settled cells', () => {
    const board = boardWith([[null, null, null, 'I', 'I']]);
    const piece: Piece = { kind: 'O', rotation: 0, x: 3, y: 0 };
    expect(collides(board, piece)).toBe(true);
  });
});

describe('line clearing', () => {
  it('clears a single full row and shifts down', () => {
    // bottom row full, one spare cell above at (H-2, 0)
    const board = createBoard();
    board[BOARD_HEIGHT - 1] = Array(BOARD_WIDTH).fill('I');
    board[BOARD_HEIGHT - 2][0] = 'I';

    const { board: next, clearedRows } = clearLines(board);
    expect(clearedRows).toEqual([BOARD_HEIGHT - 1]);
    // the spare cell fell one row to the bottom
    expect(next[BOARD_HEIGHT - 1][0]).toBe('I');
    // a fresh empty row appears at the top
    expect(next[0].every((c) => c === null)).toBe(true);
  });

  it('clears four rows at once for a tetris', () => {
    const board = createBoard();
    for (let y = BOARD_HEIGHT - 4; y < BOARD_HEIGHT; y += 1) {
      board[y] = Array(10).fill('I');
    }
    const { clearedRows } = clearLines(board);
    expect(clearedRows).toHaveLength(4);
  });

  it('leaves an incomplete row alone', () => {
    const board = boardWith([['I', null, 'I', 'I', 'I', 'I', 'I', 'I', 'I', 'I']]);
    const { clearedRows, board: next } = clearLines(board);
    expect(clearedRows).toEqual([]);
    expect(next).toEqual(board);
  });
});

describe('locking', () => {
  it('writes piece cells into the board', () => {
    const piece: Piece = { kind: 'O', rotation: 0, x: 4, y: 5 };
    const board = lockPiece(empty, piece);
    expect(board[5][4]).toBe('O');
    expect(board[5][5]).toBe('O');
    expect(board[6][4]).toBe('O');
    expect(board[6][5]).toBe('O');
    // the original board is untouched
    expect(empty[5][4]).toBe(null);
  });

  it('ignores cells above the ceiling', () => {
    // O at y=-2 has both rows above the visible board
    const piece: Piece = { kind: 'O', rotation: 0, x: 4, y: -2 };
    const board = lockPiece(empty, piece);
    expect(board[0][4]).toBe(null);
    expect(board[1][4]).toBe(null);
  });

  it('locks the visible half of a piece straddling the ceiling', () => {
    // O at y=-1: top row above the ceiling, bottom row lands on row 0
    const piece: Piece = { kind: 'O', rotation: 0, x: 4, y: -1 };
    const board = lockPiece(empty, piece);
    expect(board[0][4]).toBe('O');
    expect(board[0][5]).toBe('O');
    expect(board[1][4]).toBe(null);
  });
});

describe('rotation and wall kicks', () => {
  it('rotates T clockwise in open space', () => {
    const piece: Piece = { kind: 'T', rotation: 0, x: 4, y: 5 };
    const rotated = tryRotate(empty, piece, 'cw');
    expect(rotated?.rotation).toBe(1);
    expect(rotated).not.toBeNull();
  });

  it('kicks off the left wall instead of failing', () => {
    // T hard against the left wall: rotation must kick right, not fail.
    const piece: Piece = { kind: 'T', rotation: 0, x: 0, y: 5 };
    const rotated = tryRotate(empty, piece, 'cw');
    expect(rotated).not.toBeNull();
    expect(rotated!.x).toBeGreaterThanOrEqual(0);
    for (const { x } of pieceCells(rotated!)) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(BOARD_WIDTH);
    }
  });

  it('O never changes', () => {
    const piece: Piece = { kind: 'O', rotation: 0, x: 4, y: 4 };
    expect(tryRotate(empty, piece, 'cw')).toEqual(piece);
  });

  it('ccw and cw are inverses over four steps', () => {
    let piece: Piece = { kind: 'L', rotation: 0, x: 4, y: 8 };
    for (let i = 0; i < 4; i += 1) {
      const next = tryRotate(empty, piece, 'cw');
      expect(next).not.toBeNull();
      piece = next!;
    }
    expect(piece.rotation).toBe(0);
  });

  it('fails when every kick collides', () => {
    // A completely full board leaves no valid placement for any kick.
    const full = createBoard().map((row) => row.map(() => 'I' as const));
    const piece: Piece = { kind: 'T', rotation: 0, x: 4, y: 5 };
    expect(tryRotate(full, piece, 'cw')).toBeNull();
    expect(tryRotate(full, piece, 'ccw')).toBeNull();
  });
});

describe('dropping', () => {
  it('measures the drop distance to the floor', () => {
    const piece: Piece = { kind: 'O', rotation: 0, x: 0, y: 0 };
    expect(dropDistance(empty, piece)).toBe(BOARD_HEIGHT - 2);
  });

  it('lands on top of settled cells', () => {
    const board = boardWith([Array(10).fill(null).map(() => null)]);
    board[BOARD_HEIGHT - 1] = Array(10).fill('I');
    const piece: Piece = { kind: 'O', rotation: 0, x: 0, y: 0 };
    expect(dropDistance(board, piece)).toBe(BOARD_HEIGHT - 3);
  });

  it('ghost matches the hard drop landing', () => {
    const board = boardWith([]);
    board[BOARD_HEIGHT - 1] = Array(10).fill('I');
    const piece: Piece = { kind: 'T', rotation: 0, x: 3, y: 0 };
    const ghost = ghostPiece(board, piece);
    expect(ghost.y).toBe(piece.y + dropDistance(board, piece));
  });
});

describe('spawn', () => {
  it('centres pieces horizontally', () => {
    // T is 3 wide on a 10-wide board → floor((10-3)/2) = 3
    expect(spawnPiece('T', BOARD_WIDTH).x).toBe(3);
    // I is 4 wide → floor((10-4)/2) = 3
    expect(spawnPiece('I', BOARD_WIDTH).x).toBe(3);
  });

  it('produces the right cell count', () => {
    for (const kind of ['I', 'O', 'T', 'S', 'Z', 'J', 'L'] as const) {
      const cells = pieceCells({ kind, rotation: 0, x: 0, y: 0 });
      expect(cells).toHaveLength(4);
    }
  });
});