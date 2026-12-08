// Phase 01 RED — ball physics expectations (no implementation yet).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, stepBall, kick, ballSpeed } from '../game/src/physics.js';
import { PITCH, BALL } from '../game/src/config.js';

test('friction slows a rolling ball', () => {
  const b = createBall(480, 300);
  b.vx = 100; b.vy = 0;
  stepBall(b, 1.0);
  assert.ok(ballSpeed(b) < 50, `speed should drop below 50, got ${ballSpeed(b)}`);
  assert.ok(ballSpeed(b) > 0, 'ball should still be moving');
});

test('ball stops below epsilon speed', () => {
  const b = createBall(480, 300);
  b.vx = 5; b.vy = 0;
  stepBall(b, 2.0);
  assert.ok(ballSpeed(b) < 1, `speed should be < 1, got ${ballSpeed(b)}`);
});

test('ball bounces off the top/bottom walls', () => {
  const b = createBall(480, 5);
  b.vx = 0; b.vy = -120;
  stepBall(b, 0.1);
  assert.ok(b.vy > 0, `vy should invert, got ${b.vy}`);
  assert.ok(b.y >= BALL.radius, `ball should stay inside, y=${b.y}`);
});

test('ball bounces off the side wall outside the goal mouth', () => {
  const b = createBall(955, 100);
  b.vx = 100; b.vy = 0;
  stepBall(b, 0.1);
  assert.ok(b.vx < 0, `vx should invert, got ${b.vx}`);
  assert.ok(b.x <= PITCH.width - BALL.radius, `ball should stay inside, x=${b.x}`);
});

test('ball enters the goal mouth instead of bouncing', () => {
  const b = createBall(5, 300);
  b.vx = -100; b.vy = 0;
  stepBall(b, 0.1);
  assert.ok(b.x < 0, `ball should cross into the net, x=${b.x}`);
});

test('kick sets velocity toward the target angle', () => {
  const b = createBall(480, 300);
  kick(b, 0, 300, 0);
  assert.ok(Math.abs(b.vx - 300) < 0.001, `vx should be 300, got ${b.vx}`);
  assert.ok(Math.abs(b.vy) < 0.001, `vy should be 0, got ${b.vy}`);
});

test('a lifted shot rises then lands', () => {
  const b = createBall(480, 300);
  kick(b, 0, 200, 220);
  stepBall(b, 0.1);
  assert.ok(b.z > 0, `ball should be airborne, z=${b.z}`);
  stepBall(b, 1.0);
  assert.equal(b.z, 0, `ball should be back on the ground, z=${b.z}`);
});
