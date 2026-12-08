// Phase 01 RED — AI behaviour expectations (no implementation yet).
import test from 'node:test';
import assert from 'node:assert/strict';
import { decideAI, decideGK, GK_CLEAR_AFTER, nearestToBall } from '../game/src/ai.js';
import { createBall, stepBall, kick, ballSpeed } from '../game/src/physics.js';
import { PITCH, PLAYER } from '../game/src/config.js';

function redTeam() {
  return [
    { x: 850, y: 300, vx: 0, vy: 0, team: 'away', role: 'gk', stamina: 100, homeX: 930, homeY: 300 },
    { x: 700, y: 150, vx: 0, vy: 0, team: 'away', role: 'field', stamina: 100, homeX: 700, homeY: 150 },
    { x: 700, y: 450, vx: 0, vy: 0, team: 'away', role: 'field', stamina: 100, homeX: 700, homeY: 450 },
    { x: 600, y: 300, vx: 0, vy: 0, team: 'away', role: 'field', stamina: 100, homeX: 600, homeY: 300 },
    { x: 750, y: 300, vx: 0, vy: 0, team: 'away', role: 'field', stamina: 100, homeX: 750, homeY: 300 },
  ];
}

test('nearest AI player chases the ball', () => {
  const players = redTeam();
  const ball = createBall(500, 300);
  const near = nearestToBall(players, ball);
  assert.equal(near.x, 600, 'player at 600,300 should be nearest to the ball');
  decideAI(players, ball, 0.1, { attackX: 0 });
  assert.ok(Math.abs(near.tx - 500) < 1, `nearest should target the ball x, got ${near.tx}`);
  assert.ok(Math.abs(near.ty - 300) < 1, `nearest should target the ball y, got ${near.ty}`);
});

test('AI holder close to goal shoots', () => {
  const players = redTeam();
  const holder = players[3];
  holder.x = 150; holder.y = 300; // near the home (blue) goal, attacking left
  const ball = createBall(150, 300);
  decideAI(players, ball, 0.1, { attackX: 0 });
  assert.equal(holder.action, 'shoot', `holder near goal should shoot, got ${holder.action}`);
});

test('goalkeeper stays near the goal line', () => {
  const players = redTeam();
  const gk = players[0];
  const ball = createBall(480, 200);
  decideAI(players, ball, 0.1, { attackX: 0 });
  assert.ok(gk.tx > 880, `GK should stay near its line, tx=${gk.tx}`);
  assert.ok(Math.abs(gk.ty - 200) < 60, `GK should track ball y, ty=${gk.ty}`);
});

test('off-ball AI holds a shifted formation spot', () => {
  const players = redTeam();
  const ball = createBall(300, 300);
  decideAI(players, ball, 0.1, { attackX: 0 });
  const winger = players[1];
  assert.ok(winger.action === 'none' || winger.action === undefined || winger.action === 'hold',
    `off-ball player should not shoot/pass, got ${winger.action}`);
  assert.ok(Math.abs(winger.tx - winger.homeX) < 200,
    `off-ball player should stay near formation, tx=${winger.tx} homeX=${winger.homeX}`);
});

// --- B1 (Gate 3, 2026-12-07 23:52): goalkeeper wall trap. Verifier reproduced
// twice: ball frozen at [8,412] and [8,221] for ~28s, score 0-0, state=play.
// Root cause: the GK branch only ever set tx/ty, never an action, so a GK
// holding the ball against the wall never released it, and dribbling pulled
// the ball to holder.x + cos(face)*18 = x=-4 (inside the wall) forever.

test('B1: GK holding the ball at the wall clears it within 2 seconds', () => {
  assert.ok(GK_CLEAR_AFTER <= 2, `clear threshold must be <= 2s, got ${GK_CLEAR_AFTER}`);
  const players = redTeam();
  const gk = players[0];
  gk.x = 14; gk.y = 221; // against the left wall, on the ball
  const ball = createBall(8, 221);
  let clearedAt = null;
  for (let i = 0; i < 20; i++) { // 20 x 0.1s decisions = 2s
    decideAI(players, ball, 0.1, { attackX: 0 });
    if (gk.action === 'clear') { clearedAt = (i + 1) * 0.1; break; }
  }
  assert.ok(clearedAt !== null, 'GK holding the ball must clear within 2s, never did');
  assert.ok(clearedAt <= 2, `GK cleared at ${clearedAt}s, must be <= 2s`);
});

test('B1: shared GK decision clears a home GK holding the ball at the wall', () => {
  const gk = { x: 14, y: 412, vx: 0, vy: 0, team: 'home', role: 'gk', homeX: 70, homeY: 300 };
  const ball = createBall(8, 412);
  let clearedAt = null;
  for (let i = 0; i < 125; i++) { // 125 x 0.016s frames = 2s
    if (decideGK(gk, ball, 0.016, {}) === 'clear') { clearedAt = (i + 1) * 0.016; break; }
  }
  assert.ok(clearedAt !== null, 'home GK holding the ball must clear within 2s, never did');
  assert.ok(clearedAt <= 2, `home GK cleared at ${clearedAt}s, must be <= 2s`);
});

test('B1: GK not holding the ball never clears', () => {
  const players = redTeam();
  const gk = players[0];
  const ball = createBall(480, 200); // mid-pitch, far from the GK
  for (let i = 0; i < 30; i++) decideAI(players, ball, 0.1, { attackX: 0 });
  assert.notEqual(gk.action, 'clear', `GK far from the ball must not clear, got ${gk.action}`);
});

test('B1: nearest field player presses the ball while the GK holds it', () => {
  const players = redTeam();
  const gk = players[0];
  gk.x = 14; gk.y = 221;
  const ball = createBall(8, 221);
  for (let i = 0; i < 12; i++) decideAI(players, ball, 0.1, { attackX: 0 }); // 1.2s hold
  const presser = players.slice(1).reduce((a, b) =>
    (Math.hypot(a.x - ball.x, a.y - ball.y) < Math.hypot(b.x - ball.x, b.y - ball.y) ? a : b));
  assert.ok(Math.abs(presser.tx - ball.x) < 1 && Math.abs(presser.ty - ball.y) < 1,
    `nearest field player should press the GK-held ball, target=(${presser.tx},${presser.ty})`);
});

test('B1: full trap simulation — ball never frozen at the wall for >3s', () => {
  // Replays the verifier trap headlessly with the real modules: away GK at
  // (14,221), ball pinned at (8,221); steer + dribble + physics + clear
  // handling mirror main.js. Fails pre-fix (ball stuck at x=8 forever).
  const players = redTeam();
  const gk = players[0];
  gk.x = 14; gk.y = 221; gk.face = Math.PI;
  const ball = createBall(8, 221);
  const dt = 1 / 60;
  let stuckSince = 0;
  let maxStuck = 0;
  let freedAt = null;
  let decideTimer = 0;
  for (let step = 0; step < 600; step++) { // 10 sim seconds
    const t = step * dt;
    decideTimer -= dt;
    if (decideTimer <= 0) {
      decideTimer = 0.1;
      decideAI(players, ball, 0.1, { attackX: 0 });
    }
    for (const p of players) {
      if (p.action === 'clear') {
        // Mirror of main.js clearAngle(): upfield toward the nearest wing.
        const ty = ball.y < 300 ? 110 : 490;
        kick(ball, Math.atan2(ty - ball.y, 480 - ball.x), 520, 120);
        p.action = 'none';
      } else if (p.action === 'shoot') {
        kick(ball, Math.atan2(300 - ball.y, 0 - ball.x), 430, 130);
        p.action = 'none';
      }
      // Steer (mirror of main.js steer()).
      const dx = (p.tx ?? p.x) - p.x;
      const dy = (p.ty ?? p.y) - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        const sp = PLAYER.speed * 0.92;
        p.vx = (dx / d) * sp; p.vy = (dy / d) * sp;
        p.face = Math.atan2(dy, dx);
        p.x = Math.max(PLAYER.radius, Math.min(PITCH.width - PLAYER.radius, p.x + p.vx * dt));
        p.y = Math.max(PLAYER.radius, Math.min(PITCH.height - PLAYER.radius, p.y + p.vy * dt));
      } else { p.vx = 0; p.vy = 0; }
    }
    // Possession + dribble (mirror of main.js, with the wall clamp).
    let holder = null;
    let bestD = Infinity;
    for (const p of players) {
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (ball.z === 0 && ballSpeed(ball) <= 260 && d < PLAYER.controlRadius && d < bestD) { bestD = d; holder = p; }
    }
    if (holder) {
      const tx = Math.max(8, Math.min(PITCH.width - 8, holder.x + Math.cos(holder.face ?? 0) * 18));
      const ty = Math.max(8, Math.min(PITCH.height - 8, holder.y + Math.sin(holder.face ?? 0) * 18));
      ball.x += (tx - ball.x) * Math.min(1, dt * 16);
      ball.y += (ty - ball.y) * Math.min(1, dt * 16);
      ball.vx = holder.vx; ball.vy = holder.vy;
    }
    stepBall(ball, dt);
    if (ball.x < 30 && Math.abs(ball.y - 221) < 30) {
      stuckSince += dt;
      maxStuck = Math.max(maxStuck, stuckSince);
    } else {
      if (freedAt === null && t > 0) freedAt = t;
      stuckSince = 0;
    }
  }
  assert.ok(maxStuck < 3, `ball frozen at the wall for ${maxStuck.toFixed(2)}s, must be < 3s`);
  assert.ok(freedAt !== null && freedAt <= 3, `ball must leave the wall within 3s, freed at ${freedAt}`);
});
