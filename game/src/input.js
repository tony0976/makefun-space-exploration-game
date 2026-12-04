// Keyboard and pointer input: held keys as a live state, plus one-shot flags
// (start, pause, mute, restart) that main.js consumes once per press.

export function createInput(canvas, toWorld) {
  const keys = new Set();
  const once = { start: false, pause: false, mute: false, restart: false };
  let click = null; // { x, y } in world units, consumed once
  let pointerDown = false;

  function keyName(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  function onKeyDown(e) {
    const k = keyName(e);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    keys.add(k);
    if (k === ' ' || k === 'enter') once.start = true;
    if (k === 'p' || k === 'escape') once.pause = true;
    if (k === 'm') once.mute = true;
  }

  function onKeyUp(e) {
    keys.delete(keyName(e));
  }

  function onPointerDown(e) {
    pointerDown = true;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    click = toWorld(sx, sy);
    // A click on the title / over screen is a start / restart press.
    once.start = true;
  }

  function onPointerUp() {
    pointerDown = false;
  }

  function onBlur() {
    keys.clear();
    pointerDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('blur', onBlur);

  return {
    // Held-key state, read every frame.
    held() {
      const thrust = keys.has('w') || keys.has('arrowup');
      const left = keys.has('a') || keys.has('arrowleft');
      const right = keys.has('d') || keys.has('arrowright');
      const brake = keys.has('s') || keys.has('arrowdown');
      const scan = keys.has('e');
      return {
        thrust, brake, scan,
        turn: (left ? -1 : 0) + (right ? 1 : 0),
        manual: thrust || left || right || brake,
      };
    },
    // One-shot flags: read and clear in the same call.
    consumeOnce() {
      const out = { ...once };
      once.start = false;
      once.pause = false;
      once.mute = false;
      once.restart = false;
      return out;
    },
    // The latest click's world position, if any, then forgotten.
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
    pointerDown() {
      return pointerDown;
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
