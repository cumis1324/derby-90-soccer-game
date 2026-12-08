// Derby 90 — ball physics: friction, wall bounce, goal-mouth opening, shot lift.
// Pure functions, no DOM: the same code runs in the browser and in node tests.
import { PITCH, GOAL, BALL } from './config.js';

export function createBall(x = PITCH.width / 2, y = PITCH.height / 2) {
  return { x, y, z: 0, vx: 0, vy: 0, vz: 0 };
}

export function ballSpeed(b) {
  return Math.hypot(b.vx, b.vy);
}

export function kick(b, angle, power, lift = 0) {
  b.vx = Math.cos(angle) * power;
  b.vy = Math.sin(angle) * power;
  b.vz = lift;
}

function inMouth(y) {
  return y > GOAL.top && y < GOAL.bottom;
}

export function stepBall(b, dt) {
  // Integrate.
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  // Height: gravity pulls the ball back down; a hard landing bounces a little.
  if (b.z > 0 || b.vz !== 0) {
    b.vz -= BALL.gravity * dt;
    b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = Math.abs(b.vz) > 60 ? -b.vz * 0.45 : 0;
    }
  }
  // Rolling friction.
  const f = Math.exp(-BALL.friction * dt);
  b.vx *= f;
  b.vy *= f;
  if (ballSpeed(b) < 1.5) { b.vx = 0; b.vy = 0; }
  // Top / bottom walls always bounce.
  if (b.y - BALL.radius < 0) { b.y = BALL.radius; b.vy = -b.vy * BALL.restitution; }
  if (b.y + BALL.radius > PITCH.height) { b.y = PITCH.height - BALL.radius; b.vy = -b.vy * BALL.restitution; }
  // Left wall: open inside the goal mouth (the ball enters the net), bounce elsewhere.
  if (b.x - BALL.radius < 0) {
    if (inMouth(b.y)) {
      if (b.x - BALL.radius < -GOAL.depth) { b.x = -GOAL.depth + BALL.radius; b.vx = -b.vx * BALL.restitution; }
    } else { b.x = BALL.radius; b.vx = -b.vx * BALL.restitution; }
  }
  // Right wall: same, mirrored.
  if (b.x + BALL.radius > PITCH.width) {
    if (inMouth(b.y)) {
      if (b.x + BALL.radius > PITCH.width + GOAL.depth) { b.x = PITCH.width + GOAL.depth - BALL.radius; b.vx = -b.vx * BALL.restitution; }
    } else { b.x = PITCH.width - BALL.radius; b.vx = -b.vx * BALL.restitution; }
  }
}
