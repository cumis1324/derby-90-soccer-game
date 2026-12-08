// Derby 90 — game loop: control, possession, passing, shooting, stamina, AI, crowd.
import { PITCH, PLAYER, MATCH, TEAMS, BALL } from './config.js';
import { createBall, stepBall, kick, ballSpeed } from './physics.js';
import { createMatch, startMatch, update as updateMatch, restart, clockText } from './match.js';
import { decideAI, decideGK, nearestToBall, dist } from './ai.js';
import { createStuckWatch, updateStuckWatch } from './stuck.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { render, createCrowd, createParticles, burst } from './render.js';

const HOME_FORMATION = [
  { role: 'gk', number: 1, x: 70, y: 300 },
  { role: 'field', number: 4, x: 250, y: 140 },
  { role: 'field', number: 5, x: 250, y: 460 },
  { role: 'field', number: 8, x: 400, y: 300 },
  { role: 'field', number: 9, x: 520, y: 300 },
];
const AWAY_FORMATION = [
  { role: 'gk', number: 1, x: 890, y: 300 },
  { role: 'field', number: 2, x: 710, y: 140 },
  { role: 'field', number: 3, x: 710, y: 460 },
  { role: 'field', number: 6, x: 560, y: 300 },
  { role: 'field', number: 7, x: 440, y: 300 },
];

function makeTeam(team, formation) {
  return formation.map((f) => ({
    ...f, team, vx: 0, vy: 0, tx: f.x, ty: f.y,
    stamina: PLAYER.staminaMax, face: team === 'home' ? 0 : Math.PI,
    homeX: f.x, homeY: f.y, action: 'none',
  }));
}

function resetFormation(players) {
  for (const p of players) {
    p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0;
    p.tx = p.homeX; p.ty = p.homeY; p.stamina = PLAYER.staminaMax; p.action = 'none';
  }
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// B1-HOME ronde 2: a GK clearance goes upfield toward the NEAREST WING,
// not straight up the middle (480,300) — a central clear is kicked directly
// into the pressing opponent, who traps it ~160px out and one-times it
// home (live 2026-12-08: GK cleared at 1.5s, goal conceded at clock 2.53).
// The wing target keeps the cleared ball out of the presser's lane.
function clearAngle(ball) {
  const ty = ball.y < PITCH.height / 2 ? 110 : PITCH.height - 110;
  return Math.atan2(ty - ball.y, 480 - ball.x);
}

export function startGame() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const input = createInput(canvas);
  const audio = createAudio();
  const match = createMatch();
  const ball = createBall();
  const home = makeTeam('home', HOME_FORMATION);
  const away = makeTeam('away', AWAY_FORMATION);
  const players = [...home, ...away];
  const crowd = createCrowd();
  const particles = createParticles();
  const trail = [];
  let controlled = home[4];
  let charge = 0;
  let charging = false;
  let excitement = 0;
  let time = 0;
  let prevState = 'menu';
  let aiTimer = 0;
  let paused = false;
  let stuckWatch = createStuckWatch();
  let pauseKeyWasDown = false;
  let difficulty = 'normal';
  const DIFFICULTY = { easy: 0.8, normal: 0.92, pro: 1.05 };
  const DIFFICULTY_LABEL = { easy: 'Easy', normal: 'Normal', pro: 'Pro' };

  const hudScore = document.getElementById('hud-score');
  const hudClock = document.getElementById('hud-clock');

  function possessor() {
    if (ball.z > 0 || ballSpeed(ball) > 260) return null;
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      const d = dist(p, ball);
      if (d < PLAYER.controlRadius && d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function steer(p, dt, speed) {
    const dx = p.tx - p.x;
    const dy = p.ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      p.vx = (dx / d) * speed;
      p.vy = (dy / d) * speed;
      p.face = Math.atan2(dy, dx);
      p.x = clamp(p.x + p.vx * dt, PLAYER.radius, PITCH.width - PLAYER.radius);
      p.y = clamp(p.y + p.vy * dt, PLAYER.radius, PITCH.height - PLAYER.radius);
    } else { p.vx = 0; p.vy = 0; }
  }

  function shoot(p, angle, power, lift) {
    kick(ball, angle, power, lift);
    audio.kick();
  }

  function doPass(p) {
    // Best teammate: forward, roughly in the facing direction, reachable.
    let best = null;
    let bestScore = -Infinity;
    for (const t of home) {
      if (t === p) continue;
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const d = Math.hypot(dx, dy);
      const align = (dx * Math.cos(p.face) + dy * Math.sin(p.face)) / Math.max(d, 1);
      const score = align * 2 + (t.x - p.x) / PITCH.width - d / 900;
      if (score > bestScore) { bestScore = score; best = t; }
    }
    if (!best) return;
    const angle = Math.atan2(best.y - ball.y, best.x - ball.x);
    kick(ball, angle, PLAYER.passPower, 40);
    audio.pass();
  }

  function doShoot(p, power01, target) {
    const aimY = target ? target.y : 300 + (Math.random() - 0.5) * 70;
    const aimX = target ? target.x : PITCH.width;
    const angle = Math.atan2(aimY - ball.y, aimX - ball.x);
    shoot(p, angle, 380 + power01 * 320, 100 + power01 * 200);
  }

  function onGoalEvents(events) {
    for (const e of events) {
      if (e === 'goal-home' || e === 'goal-away') {
        excitement = 1;
        const gx = e === 'goal-home' ? PITCH.width : 0;
        burst(particles, gx, 300, 110);
        audio.cheer();
        audio.whistle(false);
      } else if (e === 'fulltime') {
        audio.whistle(true);
      }
    }
  }

  function update(dt) {
    time += dt;
    excitement = Math.max(0, excitement - dt * 0.35);
    // Pause toggle (P or Esc), edge-triggered, only while a match runs.
    const pauseDown = input.pressed('KeyP') || input.pressed('Escape');
    if (pauseDown && !pauseKeyWasDown && ['play', 'overtime', 'kickoff', 'goal'].includes(match.state)) {
      paused = !paused;
    }
    pauseKeyWasDown = pauseDown;
    if (paused) return;
    // Difficulty pick on the menu screen: 1 Easy, 2 Normal, 3 Pro.
    if (match.state === 'menu') {
      if (input.pressed('Digit1')) difficulty = 'easy';
      if (input.pressed('Digit2')) difficulty = 'normal';
      if (input.pressed('Digit3')) difficulty = 'pro';
    }
    // Particles.
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      pt.vy += 500 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vr * dt;
      if (pt.life <= 0 || pt.y > PITCH.height + 40) particles.splice(i, 1);
    }
    // Menu / restart keys.
    if (match.state === 'menu' && (input.pressed('Enter') || input.takeAnyKey())) {
      audio.unlock();
      startMatch(match);
      resetFormation(players);
      audio.whistle(false);
    } else if (match.state === 'fulltime' && input.pressed('KeyR')) {
      restart(match);
      resetFormation(players);
      ball.x = PITCH.width / 2; ball.y = PITCH.height / 2; ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
      audio.whistle(false);
    }
    if (match.state === 'menu' || match.state === 'fulltime') return;

    const events = updateMatch(match, ball, dt);
    onGoalEvents(events);
    if (match.state === 'kickoff' && prevState === 'goal') resetFormation(players);
    if (match.state === 'goal' || match.state === 'kickoff') {
      prevState = match.state;
      stepBall(ball, dt);
      return;
    }
    prevState = match.state;

    // Control: the home player nearest the ball.
    controlled = nearestToBall(home, ball);
    const mv = input.moveVector();
    const wantSprint = input.sprint() && controlled.stamina > 0 && (mv.x !== 0 || mv.y !== 0);
    const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.speed;
    if (wantSprint) {
      controlled.stamina = Math.max(0, controlled.stamina - PLAYER.staminaDrain * dt);
    } else {
      controlled.stamina = Math.min(PLAYER.staminaMax, controlled.stamina + PLAYER.staminaRegen * dt);
    }
    controlled.tx = clamp(controlled.x + mv.x * 60, PLAYER.radius, PITCH.width - PLAYER.radius);
    controlled.ty = clamp(controlled.y + mv.y * 60, PLAYER.radius, PITCH.height - PLAYER.radius);
    if (mv.x !== 0 || mv.y !== 0) controlled.face = Math.atan2(mv.y, mv.x);
    steer(controlled, dt, speed);

    // Home teammates hold shape, shifted toward the ball.
    for (const p of home) {
      if (p.role === 'gk') {
        // B1-HOME (Gate 3 recheck): the GK decision runs even when the GK is
        // the human-controlled player. The old `p === controlled` skip below
        // bypassed decideGK exactly when the GK held the ball (nearest to
        // it), so holdTime stayed 0 and the ball never cleared.
        // Possession-based hold clock (Gate 3 ke-3, ronde 3): pass the real
        // possessor so the GK clock keys on possession, not raw distance.
        if (decideGK(p, ball, dt, { holder: possessor() }) === 'clear') {
          kick(ball, clearAngle(ball), 520, 120);
          audio.kick();
        }
        // The controlled GK was already steered by the human-input block
        // above; don't steer it twice (decideGK overwrote tx/ty for the
        // hold timing — the next frame's input block restores them).
        if (p !== controlled) steer(p, dt, PLAYER.speed * 0.9);
        continue;
      }
      if (p === controlled) continue;
      p.tx = p.homeX + (ball.x - p.homeX) * 0.25;
      p.ty = p.homeY + (ball.y - p.homeY) * 0.25;
      steer(p, dt, PLAYER.speed * 0.9);
    }

    // AI, re-decided 10x a second. Speed and shot power scale with difficulty.
    // decideAI gets the 0.1s decision interval as dt, not the frame dt, so the
    // GK hold timer inside it accumulates in real seconds (B1).
    aiTimer -= dt;
    if (aiTimer <= 0) {
      aiTimer = 0.1;
      decideAI(away, ball, 0.1, { attackX: 0 });
    }
    for (const p of away) {
      if (p.action === 'shoot') {
        const angle = Math.atan2(300 + (Math.random() - 0.5) * 80 - ball.y, 0 - ball.x);
        shoot(p, angle, 430 + 90 * DIFFICULTY[difficulty], 130);
        p.action = 'none';
      } else if (p.action === 'clear') {
        // B1: GK releasing the ball — clear upfield toward the nearest wing
        // (see clearAngle), never at a wall or back into the GK's own goal.
        shoot(p, clearAngle(ball), 520, 120);
        p.action = 'none';
      }
      steer(p, dt, PLAYER.speed * DIFFICULTY[difficulty]);
    }

    // Dribbling: the nearest player traps and carries a slow, grounded ball.
    // The carry target is clamped inside the pitch (B1): without the clamp a
    // holder facing a wall pulled the ball to x=-4, inside the wall, forever.
    const holder = possessor();
    if (holder) {
      const tx = clamp(holder.x + Math.cos(holder.face) * 18, BALL.radius, PITCH.width - BALL.radius);
      const ty = clamp(holder.y + Math.sin(holder.face) * 18, BALL.radius, PITCH.height - BALL.radius);
      ball.x += (tx - ball.x) * Math.min(1, dt * 16);
      ball.y += (ty - ball.y) * Math.min(1, dt * 16);
      ball.vx = holder.vx;
      ball.vy = holder.vy;
    }
    stepBall(ball, dt);

    // Player actions.
    const holderNow = possessor();
    // B1 safety net: a ball still for >3s while GK-held or loose is reset to
    // centre. Never fires while a field player holds the ball.
    if ((match.state === 'play' || match.state === 'overtime')
      && updateStuckWatch(stuckWatch, ball, holderNow, dt)) {
      ball.x = PITCH.width / 2; ball.y = PITCH.height / 2; ball.z = 0;
      ball.vx = 0; ball.vy = 0; ball.vz = 0;
    }
    if (input.takePass() && holderNow === controlled) doPass(controlled);
    const mouse = input.takeMouseShot();
    if (mouse && holderNow === controlled) doShoot(controlled, 0.7, mouse);
    if (input.shootHeld() && holderNow === controlled) {
      charging = true;
      charge = Math.min(1, charge + dt / 0.8);
    }
    if (input.takeShootReleased()) {
      if (charging && holderNow === controlled) doShoot(controlled, charge, null);
      charging = false;
      charge = 0;
    }
    if (holderNow !== controlled) { charging = false; charge = 0; }

    // Ball trail for the speed read.
    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 7) trail.shift();
  }

  function frame(tms) {
    const dt = Math.min(0.033, (tms - (frame.last || tms)) / 1000 || 0.016);
    frame.last = tms;
    update(dt);
    hudScore.textContent = `${match.scoreHome} – ${match.scoreAway}`;
    hudClock.textContent = clockText(match);
    render({ ctx, players, ball, match, crowd, particles, trail, controlled, charge, time, excitement, paused, difficulty: DIFFICULTY_LABEL[difficulty] });
    requestAnimationFrame(frame);
  }

  // Dev hooks for the screenshot driver (and curious players): window.__derby.
  window.__derby = {
    match, ball, players, home, away,
    start() { if (match.state === 'menu') { startMatch(match); resetFormation(players); } },
    forceGoal(side) {
      if (match.state !== 'play') { startMatch(match); updateMatch(match, ball, 1.2); }
      ball.z = 0; ball.vz = 0; ball.vy = 0;
      ball.y = 300;
      if (side === 'home') { ball.x = PITCH.width - 2; ball.vx = 60; } else { ball.x = 2; ball.vx = -60; }
    },
    // Stage an open-play scene for a screenshot: blue striker on the ball in space.
    // Everything after this is the real game — real input, real physics, real AI.
    setupPlay() {
      if (match.state !== 'play') { startMatch(match); updateMatch(match, ball, 1.2); }
      resetFormation(players);
      const fw = home[4];
      fw.x = 590; fw.y = 300; fw.tx = 590; fw.ty = 300;
      ball.x = 610; ball.y = 300; ball.z = 0; ball.vx = 0; ball.vy = 0; ball.vz = 0;
    },
    forceFulltime() {
      if (match.state === 'menu') { startMatch(match); updateMatch(match, ball, 1.2); }
      match.clock = MATCH.lengthSeconds - 0.05;
    },
  };

  requestAnimationFrame(frame);
}

document.addEventListener('DOMContentLoaded', startGame);
