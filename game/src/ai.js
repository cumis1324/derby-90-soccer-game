// Derby 90 — AI for the away (red) team: chase, dribble, shoot, hold shape.
// Sets each player's target point (tx, ty) and action; main.js does the moving.
import { GOAL, PLAYER } from './config.js';

// B1 fix (Gate 3, 2026-12-07): a goalkeeper holding the ball must release it
// within this long, or the ball can pin against the wall forever (dribbling
// pulls it to holder.x + cos(face)*18, i.e. inside the wall). 1.5s < the 2s
// limit in the brief, with margin for the 10 Hz re-decision cadence.
export const GK_CLEAR_AFTER = 1.5;

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Shared goalkeeper decision, used by the away AI here and by the home-GK
 * branch in main.js (same trap, same fix, one place). Sets tx/ty, tracks how
 * long the GK has held the ball (p.holdTime, seconds), and returns 'clear'
 * once the hold exceeds GK_CLEAR_AFTER — the caller must then kick the ball
 * upfield (toward midfield). Returns 'none' otherwise. dt is real elapsed
 * seconds since the last call for this GK.
 *
 * opts.holder (optional): the ball's real possessor (player object, or null
 * when nobody holds it), as computed by the caller's possessor() — main.js
 * passes possessor(), decideAI passes its nearest-in-radius player. When
 * omitted (unit tests calling decideGK directly) possession falls back to
 * dist < controlRadius.
 *
 * Hold clock is POSSESSION-based (Gate 3 ke-3, fixer ronde 3), not
 * distance-based: the old clock keyed on dist < 22px, but a dribbling GK
 * carries the ball ~20.7px ahead of itself, so the clock decayed (dt*2)
 * faster than it accumulated and the far-carry clear never fired (away-412:
 * 1/3 live runs, one 344px dribble to midfield ending in a goal). A carry
 * LATCH now survives the frames where the ball slips just outside 22px
 * mid-dribble, and only releases when another player takes the ball or it
 * leaves 45px / is kicked away — so a teammate holding the ball next to the
 * GK no longer winds the GK's clock (verifier run 3), and a flickering
 * clock can no longer hide a midfield dribble: once the GK has CARRIED the
 * ball >100px from where the carry started, it clears immediately.
 * A brief handover to a TEAMMATE freezes the clock and keeps the carry's
 * start point, so the distance budget cannot be reset by the ball bouncing
 * GK -> field player -> GK while the team keeps carrying it west (harness:
 * 174px dribble, kick at 1.97s). And once the GK has CARRIED the ball
 * >80px from where the carry started, it clears immediately — distance
 * travelled, not the clock, so a flickering clock can no longer hide a
 * midfield dribble.
 */
export function decideGK(p, ball, dt, opts) {
  // Stay on the line, shuffle with the ball; smother it if it comes close.
  p.tx = p.homeX;
  p.ty = clamp(ball.y, GOAL.top + 10, GOAL.bottom - 10);
  if (dist(p, ball) < 45) { p.tx = ball.x; p.ty = ball.y; }
  const d = dist(p, ball);
  const ballSlow = (ball.z ?? 0) === 0 && Math.hypot(ball.vx ?? 0, ball.vy ?? 0) <= 260;
  const holder = opts?.holder;
  const isHolder = holder !== undefined ? holder === p : d < PLAYER.controlRadius;
  let freezeClock = false;
  if (isHolder && ballSlow) {
    if (!p.carrying) {
      p.carrying = true;
      if (p.carryStartX === undefined) p.carryStartX = p.x;
    }
  } else if (!ballSlow || d > 45) {
    // Ball kicked away or out of reach: the carry episode is over.
    p.carrying = false;
    p.carryStartX = undefined;
  } else if (holder !== undefined && holder !== null && holder !== p) {
    // Another player has the ball, close and slow.
    p.carrying = false;
    if (holder.team === p.team) {
      // Teammate has it: freeze the clock and KEEP carryStartX, so a brief
      // handover cannot reset the distance budget mid-carry. No clear can
      // fire while the GK does not carry (the clear gate needs carrying).
      freezeClock = true;
    } else {
      // Opponent took it: new episode the next time the GK recovers it.
      p.carryStartX = undefined;
    }
  }
  // else: holder null + ball close + slow = a 1-frame flicker gap
  // mid-dribble; the latch stays on.
  p.holdTime = p.carrying
    ? (p.holdTime ?? 0) + dt
    : freezeClock
      ? (p.holdTime ?? 0)
      : Math.max(0, (p.holdTime ?? 0) - dt * 2);
  // A GK that has carried the ball far from its own goal releases it
  // sooner: no full-pitch GK dribble (same non-blocker).
  const clearAfter = Math.abs(p.x - p.homeX) > 120 ? 0.5 : GK_CLEAR_AFTER;
  // Forced clear: the GK has CARRIED the ball >80px from where the carry
  // started. Distance travelled, not the clock — so even a flickering clock
  // cannot hide a midfield dribble (away-412 live: 344px). 80px keeps the
  // worst case (decision cadence 0.1s x ~161px/s) well under the 150px bar.
  const carriedFar = p.carrying && p.carryStartX !== undefined
    && Math.abs(p.x - p.carryStartX) > 80;
  if (p.carrying && (p.holdTime >= clearAfter || carriedFar)) {
    p.holdTime = 0;
    p.carrying = false;
    p.carryStartX = undefined;
    p.action = 'clear';
    return 'clear';
  }
  p.action = 'none';
  return 'none';
}

export function nearestToBall(players, ball) {
  let best = players[0];
  let bestD = Infinity;
  for (const p of players) {
    const d = dist(p, ball);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function decideAI(players, ball, _dt, opts) {
  const attackX = opts?.attackX ?? 0;
  const nearest = nearestToBall(players, ball);
  // B1 (c): if a GK is holding the ball, the nearest field player presses it
  // instead of holding formation — a second route out of a GK wall trap.
  const gk = players.find((p) => p.role === 'gk');
  const gkHolding = gk && (gk.holdTime ?? 0) > 0;
  // The ball's real possessor, by the same rule as main.js possessor():
  // nearest player inside control radius, ball slow and grounded. Passed to
  // decideGK so the GK hold clock keys on possession, not raw distance.
  const ballSlow = (ball.z ?? 0) === 0 && Math.hypot(ball.vx ?? 0, ball.vy ?? 0) <= 260;
  const holder = ballSlow && nearest && dist(nearest, ball) < PLAYER.controlRadius
    ? nearest : null;
  const fieldPlayers = players.filter((p) => p.role !== 'gk');
  const nearestField = fieldPlayers.length
    ? fieldPlayers.reduce((best, p) => (dist(p, ball) < dist(best, ball) ? p : best))
    : null;
  for (const p of players) {
    p.action = 'none';
    if (p.role === 'gk') {
      // decideGK keeps tx/ty, hold timing and the 'clear' action in one place.
      decideGK(p, ball, _dt, { holder });
      continue;
    }
    if (gkHolding && p === nearestField) {
      // Press the GK-held ball: chase it, don't hold formation.
      p.tx = ball.x;
      p.ty = ball.y;
      continue;
    }
    if (p === nearest) {
      if (dist(p, ball) < PLAYER.controlRadius) {
        // Has the ball: shoot when in range, else dribble at the goal.
        const goalDist = Math.hypot(ball.x - attackX, ball.y - 300);
        if (goalDist < 280) p.action = 'shoot';
        else { p.tx = attackX; p.ty = 300; }
      } else {
        // Chase the ball.
        p.tx = ball.x;
        p.ty = ball.y;
      }
      continue;
    }
    // Off the ball: hold formation, shifted a quarter of the way toward the ball.
    p.tx = p.homeX + (ball.x - p.homeX) * 0.25;
    p.ty = p.homeY + (ball.y - p.homeY) * 0.25;
  }
}
