// Keyboard and pointer input for two players on one shared keyboard. Held keys give a
// steering direction and a held block; one-shot presses (jump, each attack, start, pause)
// are queued as edge flags and taken once by the loop, so a press between two frames is
// never lost and never counted twice. The two players share no key: P1 lives on the left
// hand (A D W S F G H T), P2 on the arrows and the keys beside them.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const P1_KEYS = {
  left: 'KeyA',
  right: 'KeyD',
  jump: 'KeyW',
  block: 'KeyS',
  jab: 'KeyF',
  hook: 'KeyG',
  lunge: 'KeyH',
  over: 'KeyT',
};

const P2_KEYS = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  jump: 'ArrowUp',
  block: 'ArrowDown',
  jab: 'Comma',
  hook: 'Period',
  lunge: 'Slash',
  over: 'ShiftRight',
};

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

/** A fresh per-player input record: held movement and block, edges for the rest. */
function freshPlayerInput() {
  return { move: 0, jump: false, block: false, jab: false, hook: false, lunge: false, over: false };
}

export function createInput(target) {
  const held = new Set();
  const edges = new Set();
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (Object.values(P1_KEYS).includes(code) || Object.values(P2_KEYS).includes(code)
      || CONFIRM.has(code) || PAUSE.has(code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(code);
    if (CONFIRM.has(code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(code)) actions |= ACTION_PAUSE;
    else edges.add(code);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    edges.clear();
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  function playerInput(keys) {
    const input = freshPlayerInput();
    const left = held.has(keys.left);
    const right = held.has(keys.right);
    input.move = (right ? 1 : 0) - (left ? 1 : 0);
    input.block = held.has(keys.block);
    input.jump = edges.has(keys.jump);
    input.jab = edges.has(keys.jab);
    input.hook = edges.has(keys.hook);
    input.lunge = edges.has(keys.lunge);
    input.over = edges.has(keys.over);
    return input;
  }

  return {
    /** This tick's inputs for both players; edges are consumed, so call once per step. */
    takeInputs() {
      const inputs = { p1: playerInput(P1_KEYS), p2: playerInput(P2_KEYS) };
      edges.clear();
      return inputs;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
