// Phase 01 RED — match state machine expectations (no implementation yet).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, startMatch, update, restart } from '../game/src/match.js';
import { createBall } from '../game/src/physics.js';

function playMatch() {
  const m = createMatch();
  startMatch(m);
  const ball = createBall(480, 300);
  update(m, ball, 1.2); // kickoff countdown elapses
  assert.equal(m.state, 'play');
  return { m, ball };
}

test('new match starts 0-0 in menu state', () => {
  const m = createMatch();
  assert.equal(m.state, 'menu');
  assert.equal(m.scoreHome, 0);
  assert.equal(m.scoreAway, 0);
  assert.equal(m.clock, 0);
});

test('goal inside the posts counts and celebrates', () => {
  const { m, ball } = playMatch();
  ball.x = 2; ball.y = 300; ball.vx = -50; ball.vy = 0;
  const events = update(m, ball, 0.05);
  assert.ok(events.includes('goal-away'), `expected goal-away, got ${events}`);
  assert.equal(m.scoreAway, 1);
  assert.equal(m.scoreHome, 0);
  assert.equal(m.state, 'goal');
});

test('ball crossing the line outside the posts is no goal', () => {
  const { m, ball } = playMatch();
  ball.x = 2; ball.y = 100; ball.vx = -50; ball.vy = 0;
  const events = update(m, ball, 0.05);
  assert.ok(!events.some((e) => e.startsWith('goal')), `no goal expected, got ${events}`);
  assert.equal(m.scoreAway, 0);
  assert.equal(m.scoreHome, 0);
});

test('goal on the right side counts for home', () => {
  const { m, ball } = playMatch();
  ball.x = 958; ball.y = 300; ball.vx = 50; ball.vy = 0;
  const events = update(m, ball, 0.05);
  assert.ok(events.includes('goal-home'), `expected goal-home, got ${events}`);
  assert.equal(m.scoreHome, 1);
});

test('after a goal the match resets to kickoff', () => {
  const { m, ball } = playMatch();
  ball.x = 2; ball.y = 300; ball.vx = -50;
  update(m, ball, 0.05);
  assert.equal(m.state, 'goal');
  update(m, ball, 3.0); // goal celebration elapses
  assert.equal(m.state, 'play');
  assert.equal(ball.x, 480, `ball should be back at centre, x=${ball.x}`);
  assert.equal(ball.y, 300, `ball should be back at centre, y=${ball.y}`);
});

test('clock reaching 90 ends the match when not tied', () => {
  const { m, ball } = playMatch();
  ball.x = 958; ball.y = 300; ball.vx = 50; ball.vy = 0;
  update(m, ball, 0.05); // home leads 1-0, so 90:00 means fulltime, not overtime
  update(m, ball, 3.0);
  let events = [];
  for (let i = 0; i < 200; i++) {
    events = update(m, ball, 0.5);
    if (m.state === 'fulltime') break;
  }
  assert.equal(m.state, 'fulltime');
  assert.ok(events.includes('fulltime'), `expected fulltime, got ${events}`);
  assert.ok(m.clock >= 90, `clock should reach 90, got ${m.clock}`);
});

test('restart resets score and clock', () => {
  const { m, ball } = playMatch();
  ball.x = 2; ball.y = 300; ball.vx = -50;
  update(m, ball, 0.05);
  assert.equal(m.scoreAway, 1);
  restart(m);
  assert.equal(m.scoreHome, 0);
  assert.equal(m.scoreAway, 0);
  assert.equal(m.clock, 0);
  assert.equal(m.state, 'kickoff');
});

test('a tie at 90 goes to golden-goal overtime, not fulltime', () => {
  const { m, ball } = playMatch();
  let events = [];
  for (let i = 0; i < 200; i++) {
    events = update(m, ball, 0.5);
    if (m.state === 'overtime') break;
  }
  assert.equal(m.state, 'overtime');
  assert.ok(events.includes('overtime'), `expected overtime, got ${events}`);
  assert.equal(m.scoreHome, 0);
  assert.equal(m.scoreAway, 0);
});

test('a goal in overtime ends the match at once', () => {
  const { m, ball } = playMatch();
  for (let i = 0; i < 200; i++) {
    update(m, ball, 0.5);
    if (m.state === 'overtime') break;
  }
  assert.equal(m.state, 'overtime');
  ball.x = 958; ball.y = 300; ball.vx = 50; ball.vy = 0;
  let events = update(m, ball, 0.05);
  assert.ok(events.includes('goal-home'), `expected goal-home, got ${events}`);
  assert.equal(m.state, 'goal');
  events = update(m, ball, 3.0);
  assert.equal(m.state, 'fulltime');
  assert.equal(m.winner, 'home');
  assert.ok(events.includes('fulltime'), `expected fulltime, got ${events}`);
});

test('a lead at 90 still ends the match without overtime', () => {
  const { m, ball } = playMatch();
  ball.x = 958; ball.y = 300; ball.vx = 50;
  update(m, ball, 0.05);
  assert.equal(m.scoreHome, 1);
  update(m, ball, 3.0); // goal celebration + kickoff
  let events = [];
  for (let i = 0; i < 200; i++) {
    events = update(m, ball, 0.5);
    if (m.state === 'fulltime') break;
  }
  assert.equal(m.state, 'fulltime');
  assert.equal(m.winner, 'home');
  assert.ok(!events.includes('overtime'));
});
