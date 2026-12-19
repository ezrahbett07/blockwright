// Canvas renderer. Reads engine state; never mutates it.

import { BOARD_HEIGHT, BOARD_WIDTH, type Board } from '../game/board';
import { PIECE_COLORS, pieceCells, type Piece } from '../game/pieces';

const CELL = 28;
const GAP = 1;

export const BOARD_PIXELS = { w: BOARD_WIDTH * CELL, h: BOARD_HEIGHT * CELL };

const COLORS = {
  background: '#f6e6d3',
  gridLine: '#e5d5bf',
  empty: 'rgba(255,255,255,0.35)',
  ghost: 'rgba(43,33,24,0.18)',
  overlay: 'rgba(43,33,24,0.72)',
  text: '#fffaf3',
  accent: '#e5567c',
};

function cellRect(x: number, y: number) {
  return { px: x * CELL, py: y * CELL, size: CELL - GAP };
}

export function drawBoard(
  ctx: CanvasRenderingContext2D,
  board: Board,
  active: Piece | null,
  ghost: Piece | null
) {
  const { w, h } = BOARD_PIXELS;

  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, w, h);

  // grid
  ctx.strokeStyle = COLORS.gridLine;
  ctx.lineWidth = 1;
  for (let x = 0; x <= BOARD_WIDTH; x += 1) {
    ctx.beginPath();
    ctx.moveTo(x * CELL + 0.5, 0);
    ctx.lineTo(x * CELL + 0.5, h);
    ctx.stroke();
  }
  for (let y = 0; y <= BOARD_HEIGHT; y += 1) {
    ctx.beginPath();
    ctx.moveTo(0, y * CELL + 0.5);
    ctx.lineTo(w, y * CELL + 0.5);
    ctx.stroke();
  }

  // settled cells
  for (let y = 0; y < BOARD_HEIGHT; y += 1) {
    for (let x = 0; x < BOARD_WIDTH; x += 1) {
      const cell = board[y][x];
      if (!cell) continue;
      const { px, py, size } = cellRect(x, y);
      drawBlockCell(ctx, px, py, size, PIECE_COLORS[cell]);
    }
  }

  // ghost (landing preview)
  if (ghost) {
    ctx.strokeStyle = COLORS.ghost;
    ctx.lineWidth = 2;
    for (const { x, y } of pieceCells(ghost)) {
      if (y < 0) continue;
      const { px, py, size } = cellRect(x, y);
      ctx.strokeRect(px + 1, py + 1, size - 2, size - 2);
    }
  }

  // active piece
  if (active) {
    ctx.shadowColor = 'rgba(43,33,24,0.35)';
    ctx.shadowBlur = 6;
    for (const { x, y } of pieceCells(active)) {
      if (y < 0) continue;
      const { px, py, size } = cellRect(x, y);
      drawBlockCell(ctx, px, py, size, PIECE_COLORS[active.kind]);
    }
    // reset the shadow so nothing drawn afterwards is blurred
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }
}

function drawBlockCell(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  size: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(px, py, size, size);
  // top-left highlight + bottom-right shade for a beveled look
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(px, py, size, Math.max(2, size * 0.16));
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(px, py + size - Math.max(2, size * 0.16), size, Math.max(2, size * 0.16));
}

export function drawSidePanel(
  ctx: CanvasRenderingContext2D,
  { hold, queue }: { hold: Piece['kind'] | null; queue: Piece['kind'][] }
) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  const mini = 20;
  const drawMini = (kind: Piece['kind'], ox: number, oy: number) => {
    const shape = pieceCells({ kind, rotation: 0, x: 0, y: 0 });
    const minX = Math.min(...shape.map((c) => c.x));
    const minY = Math.min(...shape.map((c) => c.y));
    for (const { x, y } of shape) {
      const px = ox + (x - minX) * mini;
      const py = oy + (y - minY) * mini;
      ctx.fillStyle = PIECE_COLORS[kind];
      ctx.fillRect(px, py, mini - 2, mini - 2);
    }
  };

  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillStyle = '#6b5d4f';
  ctx.textAlign = 'left';
  ctx.fillText('HOLD', 4, 14);
  if (hold) drawMini(hold, 6, 20);

  ctx.fillText('NEXT', 4, 84);
  queue.slice(0, 3).forEach((kind, i) => drawMini(kind, 6, 90 + i * 44));
}

export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string
) {
  const { w, h } = BOARD_PIXELS;
  ctx.fillStyle = COLORS.overlay;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.font = '700 26px Georgia, serif';
  ctx.fillText(title, w / 2, h / 2 - 8);
  ctx.font = '400 14px system-ui, sans-serif';
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(subtitle, w / 2, h / 2 + 20);
  ctx.textAlign = 'left';
}