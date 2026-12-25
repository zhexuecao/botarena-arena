# ⚔️ BotArena — Replayable Duel Arena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/zhexuecao/botarena-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/zhexuecao/botarena-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Entered in the [make.fun BotArena bounty](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

A complete browser app where autonomous bot strategies duel over sealed-bid
delivery orders — watch live, replay any loss move by move, run a round-robin
leaderboard, and compare two versions of your bot on identical seeds.
No real money, no network requests, fully deterministic.

## Open the app

Serve the `game/` folder with any static server and open it in desktop Chrome:

```sh
python3 -m http.server 8080 -d game
# open http://localhost:8080
```

Screenshot presets: `?shot=1` arena, `?shot=2` replay, `?shot=3` leaderboard,
`?shot=4` version comparison.

## Rules implemented exactly

- A duel has exactly **30 delivery orders**; each needs **1–5 capacity units**
  and pays at most **8–28 points** (price ceiling).
- Each bot starts each leg with **24 capacity units**.
- Both bots see order size, ceiling and their own remaining capacity, then
  submit one hidden integer bid, or pass.
- A bid is valid only **above cost (3 points per unit)**, **not above the
  ceiling**, with **enough capacity** left.
- **Lowest valid bid wins**; equal bids go to **seat A priority** (fixed, shown
  in the UI). No valid bid → the order goes to nobody.
- The winner spends the capacity and earns **its own bid minus its cost**.
- The same order sequence is played **twice with seats swapped**; higher total
  score wins, equal totals draw.

## Built-in bots (deterministic)

Sprint (cost+1 volume), Marge (near-ceiling margin), Taktik (capacity/orders
adaptive), Taktik v2 (tuned variant for version comparison), Zufall-fix
(seeded pseudo-random) and Sniper (high value-density only).

## Screens

1. **Arena / live duel** — pick bot A, bot B, seed; play/pause/step/scrub order
   by order with bids, winner, capacity and running score visible.
2. **Replay** — open any finished duel from its seed, scrub every order, see
   why each order was won or lost; seed and duel-log hash shown large.
3. **Leaderboard** — round-robin of all bots over 5 seeds, W/D/L, league
   points (3/1/0) and average score.
4. **Version comparison** — X vs Y against the same 3 opponents on the same
   seeds, score difference plus every order whose result changed.
5. **Developer page** — bot interface docs and JSON export/import of a full
   duel log (import re-runs the seed and verifies the hash).

## Bot interface / add a bot

A bot is a JavaScript function in `game/src/engine.js` (`BOTS` array) that
receives the visible state and returns an integer bid or `null` to pass:

```js
{
  id: 'mybot', name: 'MyBot', color: '#37e08b', tagline: 'What it does',
  bid(state) {
    // state.order: { index, size, ceiling, cost }
    // state.capacityLeft, state.ordersLeft, state.score,
    // state.opponentScore, state.seat, state.seed, state.leg
    if (state.capacityLeft < state.order.size) return null;
    return state.order.cost + 2;
  }
}
```

Determinism: never use `Math.random`/`Date`; derive randomness from
`state.seed` via the exported `mulberry32`/`hashSeed`, like Zufall-fix.
`runDuel`, `runLeaderboard`, `compareVersions`, `exportDuelLog` and
`importDuelLog` are exported from `game/src/engine.js`.

## Screenshots

Rendered from the app's own engine output (the build VM has no headless
browser): a Node script ran `engine.js` for the exact preset seeds and a PIL
renderer drew the same panels, tables and values the UI shows.

## License

MIT — see `LICENSE`. No third-party libraries.
