// Derby 90 — match state machine: menu, kickoff, play, goal, fulltime.
// Pure logic, no DOM: update() returns the events that happened this step.
import { PITCH, GOAL, BALL, MATCH } from './config.js';

export function createMatch() {
  return {
    state: 'menu',
    scoreHome: 0,
    scoreAway: 0,
    clock: 0,
    kickoffTimer: 0,
    goalTimer: 0,
    lastScorer: null,
    overtime: false,
    winner: null,
  };
}

export function startMatch(m) {
  m.scoreHome = 0;
  m.scoreAway = 0;
  m.clock = 0;
  m.state = 'kickoff';
  m.kickoffTimer = MATCH.kickoffSeconds;
  m.goalTimer = 0;
  m.lastScorer = null;
  m.overtime = false;
  m.winner = null;
}

export function restart(m) {
  startMatch(m);
}

function resetBall(ball) {
  ball.x = PITCH.width / 2;
  ball.y = PITCH.height / 2;
  ball.z = 0;
  ball.vx = 0; ball.vy = 0; ball.vz = 0;
}

export function update(m, ball, dt) {
  const events = [];
  let t = dt;
  let guard = 0;
  while (t > 0 && guard++ < 8) {
    if (m.state === 'kickoff') {
      const step = Math.min(t, m.kickoffTimer);
      m.kickoffTimer -= step;
      t -= step;
      if (m.kickoffTimer <= 0) m.state = 'play';
    } else if (m.state === 'play' || m.state === 'overtime') {
      if (m.state === 'play') m.clock += t;
      t = 0;
      const inMouth = ball.y > GOAL.top && ball.y < GOAL.bottom;
      if (inMouth && ball.x - BALL.radius <= 0) {
        m.scoreAway += 1;
        m.lastScorer = 'away';
        m.state = 'goal';
        m.goalTimer = MATCH.goalSeconds;
        events.push('goal-away');
      } else if (inMouth && ball.x + BALL.radius >= PITCH.width) {
        m.scoreHome += 1;
        m.lastScorer = 'home';
        m.state = 'goal';
        m.goalTimer = MATCH.goalSeconds;
        events.push('goal-home');
      } else if (m.state === 'play' && m.clock >= MATCH.lengthSeconds) {
        // Golden goal: a tie at 90:00 plays on; a lead ends the match.
        if (m.scoreHome === m.scoreAway) {
          m.overtime = true;
          m.state = 'overtime';
          events.push('overtime');
        } else {
          m.winner = m.scoreHome > m.scoreAway ? 'home' : 'away';
          m.state = 'fulltime';
          events.push('fulltime');
        }
      }
    } else if (m.state === 'goal') {
      const step = Math.min(t, m.goalTimer);
      m.goalTimer -= step;
      t -= step;
      if (m.goalTimer <= 0) {
        resetBall(ball);
        if (m.overtime) {
          // Golden goal: the celebration ends the match.
          m.winner = m.lastScorer;
          m.state = 'fulltime';
          events.push('fulltime');
        } else if (m.clock >= MATCH.lengthSeconds) {
          m.winner = m.scoreHome > m.scoreAway ? 'home' : 'away';
          m.state = 'fulltime';
          events.push('fulltime');
        } else {
          m.state = 'kickoff';
          m.kickoffTimer = MATCH.afterGoalKickoff;
        }
      }
    } else {
      t = 0; // menu / fulltime: the clock stands still.
    }
  }
  return events;
}

/** Match clock shown on the scoreboard: 90 real seconds play out as 90:00. */
export function clockText(m) {
  const total = Math.min(Math.floor(m.clock), MATCH.lengthSeconds);
  const mm = String(total).padStart(2, '0');
  const ss = String(Math.floor((m.clock % 1) * 60)).padStart(2, '0');
  return m.overtime ? `${mm}:${ss} OT` : `${mm}:${ss}`;
}
