// Derby 90 — tuning constants, one place for every number the game uses.
export const PITCH = { width: 960, height: 600 };
export const GOAL = { top: 240, bottom: 360, depth: 26 };
export const BALL = { radius: 8, friction: 1.2, restitution: 0.6, gravity: 900 };
export const PLAYER = {
  radius: 14,
  speed: 175,
  sprintSpeed: 255,
  staminaMax: 100,
  staminaDrain: 35,
  staminaRegen: 18,
  kickPower: 540,
  passPower: 360,
  controlRadius: 22,
};
export const MATCH = { lengthSeconds: 90, kickoffSeconds: 1.0, goalSeconds: 2.5, afterGoalKickoff: 0.5 };
export const TEAMS = {
  home: { name: 'Biru', color: '#2563eb', dark: '#1e40af', attackX: PITCH.width },
  away: { name: 'Merah', color: '#dc2626', dark: '#991b1b', attackX: 0 },
};
