// Input handling: keyboard + touch controls, mapped to engine inputs.

import type { EngineInput } from '../game/engine';

export type InputHandler = (input: EngineInput) => void;

const KEY_MAP: Record<string, EngineInput> = {
  ArrowLeft: { type: 'move', dx: -1 },
  ArrowRight: { type: 'move', dx: 1 },
  ArrowDown: { type: 'softDrop' },
  ArrowUp: { type: 'rotate', direction: 'cw' },
  KeyZ: { type: 'rotate', direction: 'ccw' },
  KeyX: { type: 'rotate', direction: 'cw' },
  Space: { type: 'hardDrop' },
  KeyC: { type: 'hold' },
};

export function bindKeyboard(target: Window, send: InputHandler, onPauseToggle: () => void): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat && event.code !== 'ArrowDown') return;
    if (event.code === 'KeyP' || event.code === 'Escape') {
      event.preventDefault();
      onPauseToggle();
      return;
    }
    const input = KEY_MAP[event.code];
    if (!input) return;
    event.preventDefault();
    send(input);
  };

  target.addEventListener('keydown', onKeyDown);
  return () => target.removeEventListener('keydown', onKeyDown);
}