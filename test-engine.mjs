// BotArena engine tests: node test-engine.mjs (no dependencies).
import assert from "node:assert/strict";
import { generateOrders, validateBid, runDuel, runLeaderboard, compareVersions, orderAnalytics } from "./game/src/duel-engine.js";
import { eightReferenceBots, botById } from "./game/src/reference-bots.js";
import { exportDuelLogJson, importDuelLogJson } from "./game/src/duel-log-export-import.js";
import { myBotBid, checkBotBid } from "./game/src/bot-interface.js";

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("ok - " + name); }
const fixedBot = (id, bid) => ({ id, name: id, bid: () => bid });

check("exactly 30 orders, size 1-5, ceiling 8-28, cost 3x size", () => {
  for (const seed of [0, 1, 42, 2026]) {
    const orders = generateOrders(seed);
    assert.equal(orders.length, 30);
    for (const o of orders) {
      assert.ok(o.size >= 1 && o.size <= 5);
      assert.ok(o.ceiling >= 8 && o.ceiling <= 28);
      assert.equal(o.cost, o.size * 3);
    }
  }
});

check("determinism: same seed + same bots = identical log and hash", () => {
  const a = runDuel(42, botById("sprint"), botById("taktik"));
  const b = runDuel(42, botById("sprint"), botById("taktik"));
  assert.deepEqual(a, b);
  assert.equal(a.hash, "8d24aedc");
  assert.notEqual(runDuel(43, botById("sprint"), botById("taktik")).hash, a.hash);
});

check("bid validation: <=cost invalid, >ceiling invalid, capacity, pass", () => {
  const order = { size: 2, ceiling: 20, cost: 6 };
  assert.equal(validateBid(6, order, 24).valid, false);
  assert.equal(validateBid(21, order, 24).valid, false);
  assert.equal(validateBid(10, order, 1).valid, false);
  assert.equal(validateBid(null, order, 24).pass, true);
  assert.equal(validateBid(10.5, order, 24).valid, false);
  assert.equal(validateBid(10, order, 24).valid, true);
});

check("lowest valid bid wins, earn = bid - cost, capacity spent", () => {
  const log = runDuel(42, fixedBot("low", 10), fixedBot("high", 20));
  const e = log.legs[0].events.find((x) => x.validA && x.validB);
  assert.equal(e.winnerSeat, "A");
  assert.equal(e.earn, e.bidA - e.cost);
  assert.ok(e.capAAfter < 24);
});

check("equal bids go to fixed Seat A priority", () => {
  const log = runDuel(42, botById("sprint"), botById("taktik"));
  const e = log.legs[0].events[15];
  assert.equal(e.bidA, 16); assert.equal(e.bidB, 16);
  assert.equal(e.tieBreak, true); assert.equal(e.winnerSeat, "A"); assert.equal(e.earn, 13);
});

check("no valid bid = nobody wins the order", () => {
  const log = runDuel(42, fixedBot("passer", null), fixedBot("passer2", null));
  for (const leg of log.legs) for (const e of leg.events) {
    assert.equal(e.winnerSeat, null); assert.equal(e.earn, 0);
  }
  assert.equal(log.result, "draw");
});

check("seats swapped in leg 2, same orders, capacity reset to 24", () => {
  const log = runDuel(42, botById("sprint"), botById("taktik"));
  assert.equal(log.legs[0].botA, "sprint"); assert.equal(log.legs[1].botA, "taktik");
  assert.deepEqual(
    log.legs[0].events.map((e) => [e.size, e.ceiling]),
    log.legs[1].events.map((e) => [e.size, e.ceiling]));
  const first = log.legs[1].events[0];
  assert.ok(first.capAAfter <= 24 && first.capBAfter <= 24);
  assert.equal(log.totalA, log.legs[0].scoreA + log.legs[1].scoreB);
  assert.equal(log.totalB, log.legs[0].scoreB + log.legs[1].scoreA);
});

check("all 8 reference bots are deterministic", () => {
  assert.equal(eightReferenceBots.length, 8);
  for (const bot of eightReferenceBots) {
    const state = { seed: 42, leg: 1, orderIndex: 3, ordersLeft: 27, size: 2, ceiling: 21, cost: 6, capacityLeft: 24, score: 0 };
    assert.equal(bot.bid(state), bot.bid(state), bot.id);
  }
});

check("leaderboard round-robin both seat orders, W/D/L and 3/1 points", () => {
  const board = runLeaderboard(eightReferenceBots, 1000);
  assert.equal(board.duels, 56);
  for (const row of board.rows) {
    assert.equal(row.played, 14);
    assert.equal(row.wins + row.draws + row.losses, 14);
    assert.equal(row.leaguePts, row.wins * 3 + row.draws);
    assert.ok(row.avgScore > 0);
  }
  const totalWins = board.rows.reduce((s, r) => s + r.wins, 0);
  const totalLosses = board.rows.reduce((s, r) => s + r.losses, 0);
  assert.equal(totalWins, totalLosses);
});

check("version comparison: same opponents, same seed, changed orders", () => {
  const cmp = compareVersions(botById("taktik-v2"), botById("taktik"),
    [botById("marge"), botById("erwartung"), botById("regret")], 41);
  assert.equal(cmp.perOpponent.length, 3);
  assert.equal(cmp.diff, cmp.totalX - cmp.totalY);
  assert.ok(cmp.changedOrders.length > 0);
  assert.ok(cmp.diff > 0);
});

check("export/import roundtrip keeps the same hash, tampering rejected", () => {
  const log = runDuel(42, botById("sprint"), botById("taktik"));
  const result = importDuelLogJson(exportDuelLogJson(log));
  assert.equal(result.ok, true);
  assert.equal(result.hash, log.hash);
  assert.equal(result.reproducesFromSeed, true);
  const tampered = exportDuelLogJson(log).replace('"totalA": 156', '"totalA": 999');
  assert.equal(importDuelLogJson(tampered).ok, false);
});

check("analytics: margin per unit, hindsight best bid, regret", () => {
  const log = runDuel(42, botById("sprint"), botById("taktik"));
  const an = orderAnalytics(log.legs[0].events[15]);
  assert.ok(an.marginPerUnit > 20);
  assert.equal(an.a.bestWinningBid, 16);
  assert.equal(an.a.regret, 0);
  assert.ok(an.b.regret > 0);
});

check("developer interface example returns bid or pass", () => {
  const state = { seed: 1, leg: 1, orderIndex: 0, ordersLeft: 30, size: 1, ceiling: 20, cost: 3, capacityLeft: 24, score: 0 };
  assert.equal(myBotBid(state), 5);
  assert.match(checkBotBid(5, state), /VALID/);
  assert.match(checkBotBid(3, state), /INVALID/);
});

console.log(passed + " tests passed");
