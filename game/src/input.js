// Derby 90 — keyboard + mouse input. Poll-based: main.js reads the state each frame.
export function createInput(canvas) {
  const keys = new Set();
  let shootHeld = false;
  let shootReleased = false;
  let passQueued = false;
  let mouseShot = null; // {x, y} in game coords, consumed once
  let anyKey = false;

  function code(e) { return e.code; }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    anyKey = true;
    if (e.code === 'Space') shootHeld = true;
    if (e.code === 'KeyX') passQueued = true;
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space') { shootHeld = false; shootReleased = true; }
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    mouseShot = {
      x: (e.clientX - r.left) * (canvas.width / r.width) - 24,
      y: (e.clientY - r.top) * (canvas.height / r.height) - 24,
    };
    anyKey = true;
  });
  window.addEventListener('blur', () => { keys.clear(); shootHeld = false; });

  return {
    /** Movement vector, normalised, from WASD or arrow keys. */
    moveVector() {
      let x = 0, y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
    sprint() { return keys.has('ShiftLeft') || keys.has('ShiftRight'); },
    shootHeld() { return shootHeld; },
    takeShootReleased() { const v = shootReleased; shootReleased = false; return v; },
    takePass() { const v = passQueued; passQueued = false; return v; },
    takeMouseShot() { const v = mouseShot; mouseShot = null; return v; },
    takeAnyKey() { const v = anyKey; anyKey = false; return v; },
    pressed(codeName) { return keys.has(codeName); },
  };
}
