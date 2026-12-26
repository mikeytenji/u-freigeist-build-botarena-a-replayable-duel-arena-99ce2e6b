[![competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/mikeytenji/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/mikeytenji/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

# BotArena — a replayable duel arena for autonomous bots

A static browser app (desktop Chrome, no network requests, no external
fonts or scripts, no build step) where deterministic bidding bots duel over
30 delivery orders — and every duel replays bit-for-bit from its seed.

## Open it

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` through any static file server. Deep links:
`?shot=arena&seed=42`, `?shot=replay&seed=42`, `?shot=leaderboard`,
`?shot=compare`, `?shot=developer` (also `&a=<botId>&b=<botId>`).

## The rules, exactly

- A duel is exactly **30 delivery orders**. Each order has a **size of 1-5**
  capacity units and a **price ceiling of 8-28** points.
- Each bot starts each leg with **24 capacity**. For every order, each bot
  sees the size, the ceiling and its own capacity left, then submits one
  **hidden integer bid or passes**.
- A bid is valid only when **bid > cost** (cost = 3 points per unit),
  **bid <= ceiling**, and the bot has enough capacity for the size.
- The **lowest valid bid wins**. Equal bids go to fixed **Seat A priority**
  (shown on screen). The winner spends capacity and earns **bid - cost**.
- An order with no valid bid goes to **nobody**.
- The same order sequence is played **twice, seats swapped**, capacity reset
  to 24 each leg. The higher total wins the duel; equal totals draw.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play order by order with both
   bids, the winner, capacity left and the running score.
   Play / pause / step forward / step back / restart, or click the timeline.
2. **Replay** — reopen a finished duel from its seed, step every order, and
   read why each order was won or lost (valid / invalid / pass / tie-break),
   plus margin-per-unit, hindsight best bid and regret analytics.
3. **Leaderboard** — round-robin of all 8 bots, every pair in both seat
   orders (56 duels), W/D/L, league points 3/1, average score, pair matrix.
4. **Version comparison** — version X vs version Y against the same 3
   opponents on the same seed: totals, diff, per-opponent bars and the
   orders where the result changed.
5. **Developer** — the bot interface and JSON export/import of the full
   duel log, hash-checked.

## The 8 reference bots

All deterministic from the seed — no clock, no `Math.random`:

- **Sprint** (low volume) — only size 1-2 orders, bids 60% toward ceiling.
- **Marge** (margin) — bids near the ceiling; fewer, fatter wins.
- **Taktik** (adaptive) — margin fraction adapts to order quality, capacity
  and orders left.
- **Taktik v2** — Taktik retuned to bid closer to cost and win more orders.
- **Zufall-fix** (seeded PRNG) — pseudo-random valid bid from the seed,
  passes about 1 in 5. Same seed, same bids.
- **Reserve** (capacity keeper) — passes thin orders, hoards capacity for
  juicy small orders, then bids low.
- **Erwartung** (expected value) — picks the bid maximising
  EV = P(win) x margin minus a shadow price for capacity.
- **Regret** (hindsight-aware) — passes low margin-per-unit orders it would
  regret winning; bids lean on the rest.

## Bot interface: add your own bot

A bot is one function. It receives the visible state of one order and
returns one hidden integer bid, or `null` to pass:

```js
function myBotBid(state) {
  // state: seed, leg, orderIndex, ordersLeft,
  //        size 1-5, ceiling 8-28, cost = 3*size,
  //        capacityLeft (24 per leg), score
  if (state.size > state.capacityLeft) return null; // pass
  if (state.cost + 1 > state.ceiling) return null;  // no valid bid
  return state.cost + 2; // hidden integer bid, or null = pass
}
```

Copy `myBotBid` in `game/src/bot-interface.js`, tune it, and register it
with `registerCustomBot(id, name, fn)`. Keep it deterministic (seed any
randomness from `state.seed`) or replays will not reproduce.

## Determinism, hash, export / import

Same seed + same bots = the identical duel log, every time. The arena and
replay screens show the seed and a short hash of the full log in large type
(example: seed 42, Sprint vs Taktik, `#8d24aedc`, final 156 : 134).
The Developer screen exports the full log as JSON (seed, bots, 30 orders,
every event of both legs, totals, hash) and imports it back with the hash
re-checked — a tampered log is rejected, and reference-bot logs are
verified to reproduce from the seed alone.

## Source layout

- `game/index.html` — page shell and styles (system font stack only).
- `game/src/duel-engine.js` — `runDuel`, `validateBid`, `explainOrder`,
  leaderboard, version comparison, EV/regret analytics.
- `game/src/reference-bots.js` — the eight deterministic reference bots.
- `game/src/bot-interface.js` — the `myBotBid(state)` developer contract.
- `game/src/duel-log-export-import.js` — `exportDuelLogJson`,
  `importDuelLogJson` (hash-checked).
- `game/src/arena-ui.js` — the five screens, all driven by the real engine.
- `main.ts` — Node 22 entry that writes `game/`, `screenshots/` and
  `dossier.json` to `/output` with the vendored make.fun kit.
- `serve.ts` — tiny local static server for `game/`.

## Tests

```sh
node test-engine.mjs   # 13 tests, no dependencies
```

Covers order ranges, determinism and hash, bid validation, lowest-wins,
Seat A tie-break, nobody orders, earn and capacity, seats swapped with
capacity reset, leaderboard W/D/L and points, version-comparison changed
orders, export/import roundtrip, and the analytics.

No real money, no wallet, no sign-in, no network, no tracking.

## License

MIT — see `LICENSE`.
