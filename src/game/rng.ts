// Seeded RNG + 7-bag randomizer, so games (and tests) are reproducible.

import { PIECE_ORDER, type PieceKind } from './pieces';

/** Mulberry32 — small, fast, deterministic. */
export function createRng(seed: number) {
  let state = seed >>> 0;
  return function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class BagRandomizer {
  private bag: PieceKind[] = [];
  private rng: () => number;

  constructor(seed: number) {
    this.rng = createRng(seed);
  }

  /** Fisher-Yates shuffle of the 7 piece kinds (standard 7-bag). */
  private refill() {
    this.bag = [...PIECE_ORDER];
    for (let i = this.bag.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.rng() * (i + 1));
      [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
    }
  }

  next(): PieceKind {
    if (this.bag.length === 0) this.refill();
    return this.bag.shift()!;
  }

  /** Peek the next n pieces without consuming them. */
  peek(n: number): PieceKind[] {
    while (this.bag.length < n) this.refill();
    return this.bag.slice(0, n);
  }
}