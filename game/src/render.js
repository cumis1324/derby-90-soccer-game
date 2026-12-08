// Derby 90 — all drawing: pitch, goals, players, ball, crowd, overlays.
// Canvas is 1008x648: the 960x600 pitch sits at offset (24, 24), the frame holds the crowd.
import { PITCH, GOAL, BALL, PLAYER, TEAMS } from './config.js';

export const OX = 24;
export const OY = 24;
const CROWD_COLORS = ['#f5d0a9', '#e8b88a', '#c68642', '#8d5524', '#f1c27d', '#e0ac69', '#ffdbac', '#d1a184'];
const SHIRT_COLORS = ['#f8fafc', '#fbbf24', '#34d399', '#f472b6', '#a78bfa', '#fb7185'];

export function createCrowd() {
  const dots = [];
  const rnd = (seed) => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };
  let i = 0;
  const add = (x, y) => {
    dots.push({ x, y, phase: rnd(i) * Math.PI * 2, color: SHIRT_COLORS[Math.floor(rnd(i + 500) * SHIRT_COLORS.length)], skin: CROWD_COLORS[Math.floor(rnd(i + 900) * CROWD_COLORS.length)] });
    i++;
  };
  for (let x = 8; x < 1000; x += 11) { add(x, 10 + rnd(i) * 8); add(x, 630 + rnd(i) * 8); }
  for (let y = 30; y < 620; y += 11) { add(10 + rnd(i) * 8, y); add(998 - rnd(i) * 8, y); }
  return dots;
}

export function createParticles() {
  return [];
}

export function burst(particles, x, y, n = 90) {
  const colors = ['#facc15', '#f8fafc', '#38bdf8', '#fb7185', '#34d399'];
  for (let k = 0; k < n; k++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 420,
      vy: -Math.random() * 320 - 60,
      life: 1.6 + Math.random() * 0.8,
      color: colors[Math.floor(Math.random() * colors.length)],
      size: 3 + Math.random() * 4,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 12,
    });
  }
}

function drawPitch(ctx) {
  // Mowing stripes.
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8a3e';
    ctx.fillRect((PITCH.width / 12) * i, 0, PITCH.width / 12 + 1, PITCH.height);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  // Boundary.
  ctx.strokeRect(1, 1, PITCH.width - 2, PITCH.height - 2);
  // Halfway line + centre circle + spot.
  ctx.beginPath(); ctx.moveTo(PITCH.width / 2, 0); ctx.lineTo(PITCH.width / 2, PITCH.height); ctx.stroke();
  ctx.beginPath(); ctx.arc(PITCH.width / 2, PITCH.height / 2, 70, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(PITCH.width / 2, PITCH.height / 2, 3, 0, Math.PI * 2); ctx.fill();
  // Boxes, spots, arcs, corners — both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : PITCH.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 130), 170, 130, 260);
    ctx.strokeRect(Math.min(x0, x0 + dir * 55), 225, 55, 150);
    ctx.beginPath(); ctx.arc(x0 + dir * 95, 300, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x0 + dir * 95, 300, 55, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3); ctx.stroke();
    const cy = side === 0 ? 0 : PITCH.height;
    ctx.beginPath(); ctx.arc(0, cy, 12, 0, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(PITCH.width, cy, 12, Math.PI / 2, Math.PI); ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const x0 = side === 0 ? -GOAL.depth : PITCH.width;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x0, GOAL.top, GOAL.depth, GOAL.bottom - GOAL.top);
    // Net cross-hatch.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let y = GOAL.top; y <= GOAL.bottom; y += 10) {
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + GOAL.depth, y); ctx.stroke();
    }
    for (let x = 0; x <= GOAL.depth; x += 10) {
      ctx.beginPath(); ctx.moveTo(x0 + x, GOAL.top); ctx.lineTo(x0 + x, GOAL.bottom); ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#fff';
    ctx.fillRect(side === 0 ? -3 : PITCH.width - 1, GOAL.top - 3, 4, 6);
    ctx.fillRect(side === 0 ? -3 : PITCH.width - 1, GOAL.bottom - 3, 4, 6);
  }
}

function drawCrowd(ctx, crowd, excitement, time) {
  ctx.fillStyle = '#151528';
  ctx.fillRect(0, 0, 1008, 24);
  ctx.fillRect(0, 624, 1008, 24);
  ctx.fillRect(0, 24, 24, 600);
  ctx.fillRect(984, 24, 24, 600);
  for (const d of crowd) {
    const jump = excitement > 0.02 ? Math.abs(Math.sin(time * 16 + d.phase)) * 7 * excitement : 0;
    ctx.fillStyle = d.skin;
    ctx.beginPath(); ctx.arc(d.x, d.y - jump, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = d.color;
    ctx.fillRect(d.x - 3.4, d.y - jump + 2.5, 6.8, 5);
  }
}

function drawPlayers(ctx, players, controlled, charge, time) {
  for (const p of players) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + PLAYER.radius * 0.8, PLAYER.radius, PLAYER.radius * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    // Controlled-player ring.
    if (p === controlled) {
      ctx.strokeStyle = `rgba(250,204,21,${0.65 + 0.35 * Math.sin(time * 6)})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2); ctx.stroke();
    }
    // Kit.
    ctx.fillStyle = team.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2); ctx.stroke();
    // Number.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 0.5);
    // Stamina bar over the controlled player.
    if (p === controlled) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(p.x - 16, p.y - PLAYER.radius - 12, 32, 5);
      ctx.fillStyle = p.stamina > 25 ? '#4ade80' : '#f87171';
      ctx.fillRect(p.x - 15, p.y - PLAYER.radius - 11, 30 * (p.stamina / 100), 3);
      if (charge > 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(p.x - 16, p.y - PLAYER.radius - 20, 32, 5);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(p.x - 15, p.y - PLAYER.radius - 19, 30 * charge, 3);
      }
    }
  }
}

function drawBall(ctx, ball, trail) {
  // Motion trail — the ball must read at speed.
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.10 + (i / trail.length) * 0.25})`;
    ctx.beginPath(); ctx.arc(t.x, t.y, BALL.radius * (0.5 + (i / trail.length) * 0.5), 0, Math.PI * 2); ctx.fill();
  }
  // Ground shadow separates from the ball when it lifts.
  const liftK = Math.min(ball.z / 260, 1);
  ctx.fillStyle = `rgba(0,0,0,${0.3 - liftK * 0.15})`;
  ctx.beginPath(); ctx.ellipse(ball.x, ball.y + BALL.radius * 0.7, BALL.radius * (1 - liftK * 0.3), BALL.radius * 0.35, 0, 0, Math.PI * 2); ctx.fill();
  // Ball.
  const by = ball.y - ball.z;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath(); ctx.arc(ball.x, by, 2.6, 0, Math.PI * 2); ctx.fill();
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.6;
    ctx.beginPath(); ctx.arc(ball.x + Math.cos(a) * 5.4, by + Math.sin(a) * 5.4, 1.7, 0, Math.PI * 2); ctx.fill();
  }
}

function drawParticles(ctx, particles) {
  for (const pt of particles) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = Math.max(pt.life, 0);
    ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.6);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function panel(ctx, text, sub, color, h = 220) {
  ctx.fillStyle = 'rgba(2,6,23,0.72)';
  ctx.fillRect(0, 190, PITCH.width, h);
  ctx.fillStyle = color;
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, PITCH.width / 2, 270);
  if (sub) {
    ctx.fillStyle = '#f8fafc';
    ctx.font = '20px sans-serif';
    ctx.fillText(sub, PITCH.width / 2, 330);
  }
}

export function render(s) {
  const { ctx } = s;
  ctx.clearRect(0, 0, 1008, 648);
  drawCrowd(ctx, s.crowd, s.excitement, s.time);
  ctx.save();
  ctx.translate(OX, OY);
  // Screen shake on goals: the frame shudders while the crowd jumps.
  if (s.excitement > 0.02) {
    const sh = s.excitement * 4;
    ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  }
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, s.players, s.controlled, s.charge, s.time);
  drawBall(ctx, s.ball, s.trail);
  drawParticles(ctx, s.particles);
  if (s.match.state === 'menu') {
    panel(ctx, 'DERBY 90', '5-a-side soccer  •  first to the final whistle wins', '#facc15', 250);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD / Arrows — move    SPACE (hold) — shoot    X — pass    SHIFT — sprint', PITCH.width / 2, 372);
    ctx.fillText('CLICK — shoot at cursor    •    Press ENTER or click to kick off', PITCH.width / 2, 396);
    ctx.fillStyle = '#facc15';
    ctx.fillText(`Difficulty:  1 Easy  •  2 Normal  •  3 Pro      (now: ${s.difficulty || 'Normal'})      P — pause`, PITCH.width / 2, 420);
  } else if (s.match.state === 'goal') {
    const scorer = s.match.lastScorer === 'home' ? TEAMS.home : TEAMS.away;
    panel(ctx, 'GOOOL!', `${scorer.name} scores  •  ${s.match.scoreHome} – ${s.match.scoreAway}`, scorer.color);
  } else if (s.match.state === 'fulltime') {
    const winner = s.match.winner === 'home' ? 'BIRU WIN!' : s.match.winner === 'away' ? 'MERAH WIN!' : 'DRAW!';
    panel(ctx, 'FULL TIME', `${winner}   ${s.match.scoreHome} – ${s.match.scoreAway}   •   Press R to play again`, '#f8fafc');
  } else if (s.paused) {
    panel(ctx, 'PAUSED', 'Press P to resume', '#f8fafc');
  } else if (s.match.state === 'kickoff' && s.match.clock === 0 && s.match.scoreHome === 0 && s.match.scoreAway === 0) {
    ctx.fillStyle = 'rgba(2,6,23,0.55)';
    ctx.fillRect(0, 270, PITCH.width, 60);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KICK OFF!', PITCH.width / 2, 300);
  }
  ctx.restore();
}
