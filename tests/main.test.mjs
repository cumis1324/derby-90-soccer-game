// B1-HOME (Gate 3 recheck, 2026-12-08) — INTEGRATION test: drives the REAL
// main.js game loop (frame/update) with DOM stubs, no browser.
// Round-1 unit tests only called decideGK() directly and MISSED the bug:
// in main.js the home-GK branch sat behind `if (p === controlled) continue`,
// so when the home GK held the ball it became `controlled`, decideGK never
// ran, holdTime stayed 0 and the ball never cleared — live maxStill 2.40s /
// 2.32s, both traps ending in a conceded goal. This test stages the exact
// verifier traps ([8,221] and [8,412]) through the real loop and asserts the
// GK clears the ball upfield within 2.5s with no goal conceded. The away
// trap is the same harness as a no-regression guard (away GK was already
// clearing via decideAI and must keep doing so).
//
// Detection notes (learned from the trace, 2026-12-08): a GK can DRIBBLE
// the ball away from the wall at ~158px/s, so "ball left the wall region"
// is NOT a clear signal — the clear is a KICK (ball speed jumps past
// 300px/s; a dribble never exceeds ~161px/s, and no field player can reach
// shooting range from the trap within 2.5s). holdTime is sampled every
// frame; decideGK resets it to 0 the frame it fires, so the sampled max is
// one step short of the threshold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ballSpeed } from '../game/src/physics.js';

// --- Minimal DOM stubs: just enough for main.js / input.js / render.js. ---
const listeners = { window: new Map(), document: new Map() };
function on(map, type, fn) {
  if (!map.has(type)) map.set(type, []);
  map.get(type).push(fn);
}
function fire(map, type, event) {
  for (const fn of map.get(type) ?? []) fn(event);
}
// Canvas 2D context: every method a no-op, every property settable.
const ctxStub = new Proxy({}, {
  get(_t, k) { return typeof k === 'symbol' ? undefined : () => {}; },
  set() { return true; },
});
const canvasStub = {
  width: 1008,
  height: 648,
  getContext: () => ctxStub,
  addEventListener: (t, fn) => on(listeners.window, `canvas:${t}`, fn),
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1008, height: 648 }),
};
globalThis.window = {
  addEventListener: (t, fn) => on(listeners.window, t, fn),
};
globalThis.document = {
  getElementById: (id) => (id === 'game' ? canvasStub : { textContent: '' }),
  addEventListener: (t, fn) => on(listeners.document, t, fn),
};
let rafCb = null;
globalThis.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };

await import('../game/src/main.js');

// --- Frame driver: steps the real rAF loop with fake 16ms timestamps. ---
let now = 0;
function step() {
  now += 16;
  const cb = rafCb;
  rafCb = null;
  cb(now);
}
function key(code, down) {
  fire(listeners.window, down ? 'keydown' : 'keyup', {
    code, repeat: false, preventDefault() {},
  });
}
function derby() { return globalThis.window.__derby; }

// Boot the game and kick off (real input path: Enter key).
fire(listeners.document, 'DOMContentLoaded', {});
step();
key('Enter', true);
step();
key('Enter', false);
for (let i = 0; i < 150 && derby().match.state !== 'play'; i++) step();
assert.equal(derby().match.state, 'play', 'match must reach play after kickoff');

// --- One trap run through the real loop. ---
// side 'home': ball pinned at the left wall, home GK on it.
// side 'away': ball pinned at the right wall, away GK on it.
function waitForPlay(maxSteps = 400) {
  // A previous trap may have ended in a goal: step through the goal
  // celebration (2.5s) + kickoff (0.5s) until play resumes.
  for (let i = 0; i < maxSteps && derby().match.state !== 'play'; i++) step();
  return derby().match.state === 'play';
}

function runTrap(bx, by, side) {
  assert.ok(waitForPlay(), 'match must return to play before staging trap');
  const d = derby();
  // Hermetic staging (mirrors the kickoff reset + the verifier's fresh page
  // per trap): every player back on its formation spot first, score reset so
  // each trap is judged on its own goals only.
  d.match.scoreHome = 0; d.match.scoreAway = 0; d.match.lastScorer = null;
  for (const p of d.players) {
    p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0;
    p.tx = p.homeX; p.ty = p.homeY; p.action = 'none'; p.holdTime = 0;
    p.carrying = false; p.carryStartX = undefined;
  }
  const gk = side === 'home' ? d.home[0] : d.away[0];
  d.ball.x = bx; d.ball.y = by; d.ball.z = 0;
  d.ball.vx = 0; d.ball.vy = 0; d.ball.vz = 0;
  gk.x = bx + (side === 'home' ? 6 : -6); gk.y = by; gk.tx = gk.x; gk.ty = gk.y;
  const gkStartX = gk.x;
  let maxHold = 0, maxStill = 0, still = 0, maxGkDribble = 0;
  let lastX = d.ball.x, lastY = d.ball.y, lastSample = now;
  let kickAt = null, kickBall = null, kickVx = null;
  const t0 = now;
  for (let i = 0; i < 320; i++) { // up to ~5.1 sim-seconds
    step();
    maxHold = Math.max(maxHold, gk.holdTime ?? 0);
    maxGkDribble = Math.max(maxGkDribble, Math.abs(gk.x - gkStartX));
    if (now - lastSample >= 250) {
      const moved = Math.hypot(d.ball.x - lastX, d.ball.y - lastY);
      if (moved < 6) { still += (now - lastSample) / 1000; maxStill = Math.max(maxStill, still); }
      else still = 0;
      lastX = d.ball.x; lastY = d.ball.y; lastSample = now;
    }
    if (kickAt === null && ballSpeed(d.ball) > 300) {
      kickAt = (now - t0) / 1000;
      kickBall = { x: +d.ball.x.toFixed(1), y: +d.ball.y.toFixed(1) };
      kickVx = +d.ball.vx.toFixed(0);
    }
    // Do NOT stop at the kick: the trap is only resolved if the cleared ball
    // does not come straight back into the home goal. A clear kicked down
    // the pressing opponent's throat is trapped at ~160px and one-timed
    // home ~0.9s later (live 2026-12-08). Watch 1.5s past the kick.
    if (d.match.state === 'goal') break;
    if (kickAt !== null && (now - t0) / 1000 > kickAt + 1.5) break;
  }
  return {
    maxHold, maxStill, kickAt, kickBall, kickVx, maxGkDribble,
    score: [d.match.scoreHome, d.match.scoreAway],
    state: d.match.state,
    ball: { x: +d.ball.x.toFixed(1), y: +d.ball.y.toFixed(1) },
  };
}

function assertTrapClears(r, label, minHold, kickFromWall) {
  assert.ok(r.kickAt !== null && r.kickAt <= 2.5,
    `${label}: GK must CLEAR (kick, ball speed >300) within 2.5s, kickAt=${r.kickAt}`);
  // The kick must come FROM the GK-held ball at the wall, toward midfield —
  // not the away presser's shot (home trap: shot goes west, vx<0, from the
  // wall after ~2.6s; away trap: shot comes from x<280, not the away third).
  if (kickFromWall === 'home') {
    assert.ok(r.kickBall.x < 100 && r.kickVx > 0,
      `${label}: clear must kick EAST from the wall toward midfield, kickBall=(${r.kickBall.x},${r.kickBall.y}) vx=${r.kickVx}`);
  } else {
    assert.ok(r.kickBall.x > 600,
      `${label}: clear must kick from the away third toward midfield, kickBall=(${r.kickBall.x},${r.kickBall.y}) vx=${r.kickVx}`);
  }
  assert.ok(r.maxHold >= minHold,
    `${label}: GK holdTime must reach ~${minHold}s, max observed ${r.maxHold.toFixed(2)}s`);
  assert.ok(r.maxStill < 2.5, `${label}: ball must not sit still >2.5s, maxStill=${r.maxStill.toFixed(2)}s`);
  assert.deepEqual(r.score, [0, 0],
    `${label}: trap must not end in a conceded goal, incl. 1.5s after the clear (cleared ball coming back), score=${r.score} state=${r.state} ball=(${r.ball.x},${r.ball.y})`);
}

test('B1-HOME: home GK holding the ball at [8,221] clears it upfield', () => {
  // Home GK clears on the 1.5s threshold (56px from its line: far-from-home
  // early clear does not trigger), so sampled hold must reach ~1.5s.
  assertTrapClears(runTrap(8, 221, 'home'), 'TRAP-HOME-221', 1.35, 'home');
});

test('B1-HOME: home GK holding the ball at [8,412] clears it upfield', () => {
  assertTrapClears(runTrap(8, 412, 'home'), 'TRAP-HOME-412', 1.35, 'home');
});

test('B1-HOME guard: away GK holding the ball at [952,221] still clears', () => {
  // Away GK may clear early (0.5s threshold once >120px from its line while
  // dribbling), so the hold bar is lower — the kick within 2.5s is the proof.
  assertTrapClears(runTrap(952, 221, 'away'), 'TRAP-AWAY-221', 0.4, 'away');
});

// B1-AWAY-412 (Gate 3 ke-3, fixer ronde 3): the away GK at [952,412] cleared
// only 1/3 live runs — the hold clock is distance-based (dist < 22px) and
// while the GK dribbles the ball rides ~20.7px ahead of it, so the clock
// decays faster than it accumulates and the 0.5s far-carry clear never
// fires. This test pins the fix: the GK must clear within 2.5s AND must not
// have dribbled the ball more than 150px from the trap before clearing
// (verifier run 2: 344px dribble to midfield, goal at clock 5.33).
test('B1-AWAY-412: away GK holding the ball at [952,412] clears fast, dribble <150px', () => {
  const r = runTrap(952, 412, 'away');
  assertTrapClears(r, 'TRAP-AWAY-412', 0.4, 'away');
  assert.ok(r.maxGkDribble < 150,
    `TRAP-AWAY-412: away GK must not dribble >150px before clearing, dribbled ${r.maxGkDribble.toFixed(0)}px (kickAt=${r.kickAt})`);
});
