# Blockwright

A lean, correct falling-block puzzle (Tetris-grade) in the browser. Plain
TypeScript + Canvas — no game framework, no framework runtime.

```bash
pnpm install
pnpm dev      # play at the printed URL
```

## What's in it

- **7 tetrominoes**, SRS rotation states, and the standard **wall-kick tables**
  (separate table for I) — rotations near walls and stacks kick instead of
  failing.
- **7-bag randomizer** with a peek-ahead queue and seeded RNG, so a run is
  reproducible from a seed.
- **Hold** slot (one swap per piece), **ghost piece** landing preview,
  soft/hard drop with scoring.
- **Lock delay**, gravity that accelerates by level (classic guideline table),
  line clears with **combo** bonuses, 4-line "tetris" scoring.
- Pause, restart, game-over overlay.

Controls: `←/→` move · `↑`/`X` rotate · `Z` rotate back · `↓` soft drop ·
`Space` hard drop · `C` hold · `P`/`Esc` pause.

## Architecture

The point of the split: **the rules are pure functions**, so every mechanic is
unit-tested without a browser.

```
src/game/      pure logic — no DOM, no I/O
  pieces.ts    shapes + spawn positions
  board.ts     collision, locking, line clears
  rotation.ts  SRS wall kicks, drop distance, ghost
  scoring.ts   score/level/gravity tables
  rng.ts       seeded RNG + 7-bag
  engine.ts    (state, input) -> (state, events) reducer
src/render/    canvas drawing + keyboard input (browser only)
src/main.ts    bootstrap + requestAnimationFrame loop
```

The engine exposes `step(state, input)` and never mutates. The renderer reads
state and draws it. That's why the tests can assert on kicks, clears, and
game-over without a canvas.

## Tests

```bash
pnpm test        # 37 tests
pnpm typecheck
```

Covers: wall/floor/settled-cell collision, multi-row clears, ceiling-aware
locking, every rotation direction and kick failure, drop distance and ghost
placement, gravity timing, lock delay, hold rules, combo and level
progression, seeded determinism, and top-out.