/**
 * Headless smoke test: executes the REAL renderer + game loop (src/main.ts)
 * against a stubbed DOM. The unit tests cover the pure engine; this proves the
 * browser-facing code — canvas drawing, keyboard input binding, and the
 * requestAnimationFrame loop — actually runs without throwing.
 *
 * Run: npx tsx scripts/smoke.ts
 */

const failures = [];
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
}

// ── stubs ────────────────────────────────────────────────────────────────────

let now = 0;
const frameQueue = [];
let frameId = 0;

globalThis.requestAnimationFrame = (cb) => {
  frameId += 1;
  frameQueue.push({ id: frameId, cb });
  return frameId;
};
globalThis.cancelAnimationFrame = () => {};
globalThis.performance = { now: () => now };

/** Canvas 2D context that records nothing but tolerates everything. */
function makeCtx() {
  const target = {
    canvas: { width: 280, height: 560 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    shadowColor: '',
    shadowBlur: 0,
  };
  const methods = [
    'fillRect', 'strokeRect', 'clearRect', 'beginPath', 'moveTo', 'lineTo',
    'stroke', 'fill', 'fillText', 'save', 'restore', 'closePath', 'setTransform',
  ];
  for (const method of methods) target[method] = () => {};
  // any other property access stays harmless
  return new Proxy(target, {
    get: (obj, prop) => (prop in obj ? obj[prop] : undefined),
    set: (obj, prop, value) => {
      obj[prop] = value;
      return true;
    },
  });
}

function makeElement(tag = 'div') {
  const listeners = {};
  const el = {
    tag,
    innerHTML: '',
    textContent: '',
    disabled: false,
    style: {},
    children: [],
    width: 0,
    height: 0,
    classList: { add() {}, remove() {} },
    addEventListener: (type, fn) => {
      (listeners[type] ||= []).push(fn);
    },
    removeEventListener: () => {},
    dispatch: (type, event) => (listeners[type] || []).forEach((fn) => fn(event)),
    getContext: () => makeCtx(),
    setAttribute() {},
  };
  return el;
}

const elements = new Map();
function elementFor(key) {
  if (!elements.has(key)) elements.set(key, makeElement(key === 'canvas' ? 'canvas' : 'div'));
  return elements.get(key);
}

const root = makeElement('div');
// querySelector returns a per-selector fake so every lookup succeeds
const queried = new Map();
root.querySelector = (selector) => {
  if (!queried.has(selector)) {
    const isCanvas = selector === 'canvas' || selector.includes('canvas');
    queried.set(selector, isCanvas ? makeElement('canvas') : makeElement());
  }
  return queried.get(selector);
};

globalThis.document = {
  readyState: 'complete',
  getElementById: (id) => (id === 'app' ? root : elementFor(id)),
  querySelector: () => null,
  addEventListener() {},
};

const windowListeners = {};
globalThis.window = {
  addEventListener: (type, fn) => {
    (windowListeners[type] ||= []).push(fn);
  },
  removeEventListener: () => {},
  requestAnimationFrame: globalThis.requestAnimationFrame,
};

// ── run the real module ──────────────────────────────────────────────────────

let mountFn;
try {
  ({ mount: mountFn } = await import('../src/main.ts'));
  check('main.ts imports cleanly', true);
} catch (err) {
  check('main.ts imports cleanly', false, String(err).slice(0, 200));
  console.error(err);
  process.exit(1);
}

let threw = null;
try {
  mountFn();
} catch (err) {
  threw = err;
}
check('mount() runs against the stub DOM', threw === null, threw ? String(threw).slice(0, 200) : '');

// the shell should have rendered markup
check('DOM shell rendered', root.innerHTML.includes('Blockwright'), 'innerHTML has title');

// ── drive the loop ───────────────────────────────────────────────────────────

/** Pump n animation frames at 16ms each. Returns how many actually ran. */
function pumpFrames(n) {
  let ran = 0;
  for (let i = 0; i < n; i += 1) {
    const next = frameQueue.shift();
    if (!next) break;
    now += 16;
    try {
      next.cb(now);
      ran += 1;
    } catch (err) {
      threw = err;
      break;
    }
  }
  return ran;
}

// start the game
const startBtn = queried.get('#start');
check('start button exists', Boolean(startBtn));
try {
  startBtn.dispatch('click', {});
} catch (err) {
  check('start click does not throw', false, String(err).slice(0, 200));
}

const ran = pumpFrames(30);
check('game loop runs frames', ran > 0, `${ran} frames`);

// the HUD should reflect the running game
const scoreEl = queried.get('#score');
check('score element updated', Boolean(scoreEl.textContent), String(scoreEl.textContent));

// input: keyboard events should reach the engine without throwing
const keydown = (windowListeners.keydown || [])[0];
check('keyboard listener bound', Boolean(keydown));

let inputThrew = null;
try {
  keydown({ code: 'ArrowLeft', preventDefault() {} });
  keydown({ code: 'ArrowRight', preventDefault() {} });
  keydown({ code: 'ArrowDown', preventDefault() {} });
  keydown({ code: 'ArrowUp', preventDefault() {} });
  keydown({ code: 'Space', preventDefault() {} });
  keydown({ code: 'KeyC', preventDefault() {} });
  keydown({ code: 'KeyZ', preventDefault() {} });
  pumpFrames(10);
} catch (err) {
  inputThrew = err;
}
check('keyboard input drives the loop', inputThrew === null, inputThrew ? String(inputThrew).slice(0, 160) : '');

// ── the game must actually progress, not merely avoid crashing ───────────────
// A canvas that draws but never advances would pass every check above, so
// assert the hard drop actually scored.
const scoreAfterInput = Number(scoreEl.textContent);
check('hard drop scores', scoreAfterInput > 0, `score=${scoreAfterInput}`);

// ── play sensibly: move sideways between drops so pieces don't stack ────────
// (Dropping everything in one column tops out within ~5 pieces — correct
// behaviour, but not what this phase wants to prove.)
const { __debugEngine } = await import('../src/main.ts');
try {
  // sweep across the board so pieces spread out and don't stack in one column
  for (let i = 0; i < 20; i += 1) {
    const dir = i % 2 === 0 ? 'ArrowLeft' : 'ArrowRight';
    for (let m = 0; m < 4; m += 1) keydown({ code: dir, preventDefault() {} });
    keydown({ code: 'Space', preventDefault() {} });
    pumpFrames(25);
  }
} catch {
  /* the loop itself is checked below */
}

const dbg = __debugEngine();
check('game survives 20 spread-out drops', dbg.engine.phase === 'playing', `phase=${dbg.engine.phase}`);
check('score grew while playing', Number(scoreEl.textContent) > scoreAfterInput,
  `${scoreAfterInput} -> ${scoreEl.textContent}`);

// ── and the opposite: stacking in one place must end the game ────────────────
try {
  for (let i = 0; i < 12; i += 1) {
    if (__debugEngine().engine.phase !== 'playing') break;
    keydown({ code: 'Space', preventDefault() {} });
    pumpFrames(30);
  }
} catch {
  /* ignore */
}
check('stacking tops out (game over)', __debugEngine().engine.phase === 'over',
  `phase=${__debugEngine().engine.phase}`);
check('score preserved at game over', Number(scoreEl.textContent) > 0);

// a paused overlay and restart path must survive being driven
const pauseThrew = (() => {
  try {
    keydown({ code: 'KeyP', preventDefault() {} });
    pumpFrames(5);
    keydown({ code: 'KeyP', preventDefault() {} });
    pumpFrames(5);
    startBtn.dispatch('click', {});
    pumpFrames(20);
    return null;
  } catch (err) {
    return err;
  }
})();
check('pause and restart work', pauseThrew === null, pauseThrew ? String(pauseThrew).slice(0, 160) : '');
check('restart clears the board for a new game', __debugEngine().engine.phase === 'playing',
  `phase=${__debugEngine().engine.phase}`);

console.log('');
console.log(`blockwright smoke: ${failures.length === 0 ? 'PASS' : 'FAIL'} (${failures.length ? failures.join(', ') : 'all checks'})`);
process.exit(failures.length === 0 ? 0 : 1);