# BIG BITE! — Splash Fishing 🎣

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/alpha-hit/big-bite-fishing-v2/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/alpha-hit/big-bite-fishing-v2/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Hold to cast. Tap on the !. Reel in the Crown Carp before sunset.**

A bright, one-button arcade fishing game. The first screen *is* the
game: a sunny pier, a cross-section of turquoise water full of huge
readable fish, and one big red button. No menus, no waiting — your
first cast is one hold-and-release away.

![Ready to cast](screenshots/ready.png)
![Reeling in](screenshots/reel.png)
![Catch banner](screenshots/caught.png)

## How to play

1. **Cast** — hold anywhere (or `SPACE`) to charge the power meter,
   release to throw. Farther casts land in deeper water, where rarer
   fish swim: SHALLOW → DEEP → LEGEND DEEP.
2. **Hook** — a fish swims up and nibbles… when the big red **!** pops
   and the button screams **HOOK IT!**, tap instantly. Too early and
   you scare it off; too late and it steals your bait.
3. **Reel** — hold to reel, release to ease off. Keep the tension
   needle in the **green** for the fastest retrieve. When the fish
   flashes and the meter warns **SURGE — LET GO!**, release or the
   line snaps. Too slack for too long and it shakes free.
4. **Score** — every catch splashes in with its species, rarity stars,
   weight and coin value, and fills your 10-species **Fish Log**.
   Consecutive catches build a combo multiplier. Earn **1200 coins**
   before the 2-minute sunset for a top grade.

Spend coins between casts on better bait (Berry Mash, Glow Grub,
Royal Roe — faster bites, rarer fish) and rod upgrades (wider green
zone, faster reel). Somewhere in the legend-deep water cruises the
**Crown Carp** — 5★, up to 11 kg, worth a fortune. Mind the Old Boot.

## Controls

- **SPACE / mouse / touch** — hold = charge & reel, release = cast &
  ease off, tap on the **!** = hook
- **1–4** — choose bait · **M** — mute · **P** — pause · **R** — new day

## Run it

```sh
node serve.ts
# open http://localhost:8124
```

Or open `game/index.html` in a browser. No build step, no
dependencies, no external assets — all art is drawn on canvas and all
sound is synthesized with WebAudio, so it works fully offline.
`?autotest=1` runs a headless self-test of the full loop;
`?seed=N` makes the pond deterministic.

## What's inside

- `game/index.html` / `game/style.css` / `game/game.js` — the complete game
- `main.ts` — entrypoint that assembles the hand-in output (`dossier.json` + game files)
- `serve.ts` — tiny zero-dependency static server
- `screenshots/` — ready / bite / reel / caught moments

Original code, art and names, written for this competition. MIT licensed.
