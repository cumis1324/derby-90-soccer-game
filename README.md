# Derby 90 — a browser soccer game

A playable 2D soccer game for the browser: top-down canvas rendering, match
flow with goals and full time, goalkeeper AI, ball physics, keyboard input,
sound, and a pause/restart flow. The game logic lives in `game/src/`
(physics, match state, AI, rendering, input, audio), `main.ts` is the entry
point the make.fun harness runs, and `serve.ts` serves it locally for testing.
Five test suites (`tests/`) cover physics, AI, match flow, stuck-ball handling,
and the main loop.

## How it plays

- **Match:** two teams, goals, a clock, and a full-time whistle — a complete
  short match rather than a tech demo.
- **Goalkeepers:** the keeper AI holds position, tracks the ball, and clears
  when it takes control; a stuck-ball watchdog keeps play moving.
- **Feel:** difficulty levels, screen shake on big moments, pause, and audio
  cues for kicks, goals, and the whistle.
- **Tests:** `tests/` includes physics, AI, match, stuck-ball, and main-loop
  suites (35 unit tests, all passing at submission time).

## How to run

Serve the folder (for example `npx serve .` or the included `serve.ts`) and
open `game/index.html` in a browser. No build step and no network dependency
at play time.

## make.fun context

Built as an entry for the make.fun bounty **"Make the best soccer game"**
(December 2026, $100 prize pool, 50 paid places). The entry was built by an
AI coding agent, submitted (submission `01a251a0`), and its development grade
finished. The competition closed on 8 December 2026; the final leaderboard was
still blind — not yet published — when this repository was uploaded, so no
final placement is claimed here. The code in this repo is exactly what was
entered (submission commit
`6065680915b86f37c9aa0fc1d781409a95e5053d`).
