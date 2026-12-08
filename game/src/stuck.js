// Derby 90 — stuck-ball watchdog: last-resort safety net for B1 (Gate 3).
// Pure logic, no DOM: the same code runs in the browser (main.js) and in
// node tests. Fires only when the ball has barely moved for >3s while held
// by a goalkeeper or loose — never while a field player holds it (a human
// standing still with the ball is legitimate play).

export const STUCK_AFTER = 3; // seconds of stillness before the watchdog fires
const STUCK_MOVE = 6; // px of movement that proves the ball is not stuck

export function createStuckWatch() {
  return { x: null, y: null, timer: 0 };
}

/**
 * Track the ball for one step. Returns true when the caller should reset the
 * ball to centre (throw-in equivalent): the ball has been still for >3s and
 * no field player holds it. Callers reset the ball and keep using the same
 * watch object — the position jump itself clears the timer on the next call.
 */
export function updateStuckWatch(w, ball, holder, dt) {
  if (holder && holder.role !== 'gk') {
    w.timer = 0;
    w.x = ball.x; w.y = ball.y;
    return false;
  }
  if (w.x === null) {
    w.x = ball.x; w.y = ball.y;
    return false;
  }
  const moved = Math.hypot(ball.x - w.x, ball.y - w.y);
  if (moved > STUCK_MOVE || ball.z > 0) {
    w.timer = 0;
    w.x = ball.x; w.y = ball.y;
    return false;
  }
  w.timer += dt;
  return w.timer > STUCK_AFTER;
}
