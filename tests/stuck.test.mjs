// Phase 07 RED — stuck-ball watchdog expectations (no implementation yet).
// B1 backup net (Gate 3, 2026-12-07 23:52): if the ball ever sits still for
// >3s while held by a goalkeeper or loose, the watchdog fires and the caller
// resets the ball to centre. A field player legitimately holding the ball
// (e.g. a human standing still) must NEVER trigger it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStuckWatch, updateStuckWatch } from '../game/src/stuck.js';
import { createBall } from '../game/src/physics.js';

const GK = { role: 'gk' };
const FIELD = { role: 'field' };

test('B1 watchdog: GK-held still ball fires after 3 seconds', () => {
  const w = createStuckWatch();
  const ball = createBall(8, 221);
  let firedAt = null;
  for (let i = 0; i < 40; i++) {
    if (updateStuckWatch(w, ball, GK, 0.1)) { firedAt = (i + 1) * 0.1; break; }
  }
  assert.ok(firedAt !== null, 'watchdog must fire for a GK-held still ball');
  assert.ok(firedAt > 3 && firedAt <= 3.5, `watchdog must fire just after 3s, fired at ${firedAt}s`);
});

test('B1 watchdog: loose still ball fires after 3 seconds', () => {
  const w = createStuckWatch();
  const ball = createBall(480, 100);
  let fired = false;
  for (let i = 0; i < 40; i++) {
    if (updateStuckWatch(w, ball, null, 0.1)) { fired = true; break; }
  }
  assert.ok(fired, 'watchdog must fire for a loose still ball');
});

test('B1 watchdog: field player holding the ball never fires', () => {
  const w = createStuckWatch();
  const ball = createBall(480, 300);
  let fired = false;
  for (let i = 0; i < 100; i++) { // 10s of a human standing still with the ball
    if (updateStuckWatch(w, ball, FIELD, 0.1)) { fired = true; break; }
  }
  assert.ok(!fired, 'watchdog must never fire while a field player holds the ball');
});

test('B1 watchdog: moving ball never fires', () => {
  const w = createStuckWatch();
  const ball = createBall(480, 300);
  let fired = false;
  for (let i = 0; i < 100; i++) {
    ball.x += 20; // dribbling upfield
    if (updateStuckWatch(w, ball, GK, 0.1)) { fired = true; break; }
  }
  assert.ok(!fired, 'watchdog must never fire while the ball is moving');
});

test('B1 watchdog: timer resets when the ball moves, then fires after 3s still', () => {
  const w = createStuckWatch();
  const ball = createBall(8, 412);
  for (let i = 0; i < 20; i++) assert.ok(!updateStuckWatch(w, ball, GK, 0.1)); // 2s still
  ball.x = 400; ball.y = 300; // ball freed, moves away
  assert.ok(!updateStuckWatch(w, ball, null, 0.1), 'moving ball must reset the timer');
  ball.x = 400; ball.y = 300; // then stuck again at the new spot
  let firedAt = null;
  for (let i = 0; i < 40; i++) {
    if (updateStuckWatch(w, ball, null, 0.1)) { firedAt = (i + 1) * 0.1; break; }
  }
  assert.ok(firedAt !== null && firedAt >= 3 && firedAt <= 3.5, `watchdog must fire ~3s after the second stop, fired at ${firedAt}s`);
});
