// Scoring, levels, gravity.

const LINE_SCORES = [0, 100, 300, 500, 800];
const SOFT_DROP_POINTS = 1;
const HARD_DROP_POINTS = 2;
const LINES_PER_LEVEL = 10;

export interface ScoreEvent {
  lines: number;
  points: number;
  combo: number;
  level: number;
  tetris: boolean;
}

export class Scorer {
  lines = 0;
  score = 0;
  level = 1;
  combo = -1;

  /** Adds a placement's result. Returns the event for UI/sound feedback. */
  register(linesCleared: number): ScoreEvent {
    this.combo = linesCleared > 0 ? this.combo + 1 : -1;
    const base = LINE_SCORES[Math.min(linesCleared, LINE_SCORES.length - 1)];
    // Modern combo bonus: 50 * combo * level, only for line-clearing drops.
    const comboBonus = linesCleared > 0 ? 50 * Math.max(0, this.combo) * this.level : 0;
    const points = base + comboBonus;

    this.score += points;
    this.lines += linesCleared;
    const nextLevel = Math.floor(this.lines / LINES_PER_LEVEL) + 1;
    this.level = Math.max(this.level, nextLevel);
    const level = this.level;

    return {
      lines: linesCleared,
      points,
      combo: Math.max(0, this.combo),
      level,
      tetris: linesCleared === 4,
    };
  }

  addSoftDrop(cells: number) {
    this.score += cells * SOFT_DROP_POINTS;
  }

  addHardDrop(cells: number) {
    this.score += cells * HARD_DROP_POINTS;
  }
}

/** Gravity interval in ms for a level — the classic guideline table. */
export function gravityMs(level: number): number {
  const table = [800, 720, 630, 550, 470, 380, 300, 220, 130, 100, 80, 80, 60, 60, 50, 50, 40, 40, 30, 30];
  return table[Math.min(level, table.length) - 1];
}