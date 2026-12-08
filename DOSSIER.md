# Derby 90 — 5-a-side Soccer

An original 2D canvas soccer game that plays offline in a desktop browser.
Blue (you) vs Red (AI), 5 players a side including goalkeepers, on a marked pitch
with two goals, a 90-second match clock, and a crowd that jumps when the ball
crosses the line.

## How to play

- **WASD / Arrow keys** — move (control switches to your player nearest the ball)
- **SPACE (hold)** — charge a shot, release to shoot (harder shots rise higher)
- **X** — pass to a teammate
- **SHIFT** — sprint (drains stamina; rest to recover)
- **CLICK** — shoot toward the cursor
- **1 / 2 / 3** — difficulty: Easy / Normal / Pro (on the menu screen)
- **P** — pause · **R** — restart after full time
- **ENTER** — kick off

A tied match at 90:00 goes to golden-goal overtime: the next goal wins.

## Features

- Ball physics: friction, wall bounces, an open goal mouth with a net, and shots
  that lift off the ground with a separating shadow and a motion trail.
- AI opponents: the nearest red presses the ball, the ball holder dribbles and
  shoots in range, off-ball players hold a shifting formation, and both
  goalkeepers track the ball along their line.
- Passing, pressing, shooting and stamina reward shaping a move instead of
  chasing the ball.
- Goalkeepers release the ball quickly instead of holding it against the wall,
  and a ball stuck still for more than a few seconds is reset to midfield.
- Scoreboard HUD with team names, score and match clock; goal celebration with
  confetti, a jumping crowd and a cheer; full-time screen with the result.
- Synthesised WebAudio sounds (kick, pass, whistle, crowd) — no audio files.

## How to run

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network requests: `game/index.html` and its ES modules are
the whole game. `main.ts` (Node 22, standard library only) hands the game in:
it copies `game/` and `screenshots/` to the output directory and writes
`dossier.json`.

## Screenshots

1. `1-menu.jpg` — title screen with controls
2. `2-play.jpg` — open play: pitch, both goals, both teams, ball, scoreboard, clock
3. `3-goal.jpg` — goal celebration: GOAL banner, confetti, jumping crowd
4. `4-fulltime.jpg` — full-time result screen

All four are real renders of this game's own code in a browser.
