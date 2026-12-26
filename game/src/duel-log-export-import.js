export function exportDuelLogJson(log) { return JSON.stringify({ ...log, exportedBy: "BotArena" }, null, 2); }
// Full duel log export and import. The export carries the seed, both bots,
// all 30 orders, every event of both legs (bids, validity, winner, earn,
// capacity, running score), the totals and the short log hash. Import
// re-checks the hash against the log contents, so a tampered or truncated
// log is rejected instead of replayed as if it were real.

import { duelLogHash, runDuel } from "./duel-engine.js";
import { botById } from "./reference-bots.js";

export function importDuelLogJson(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { ok: false, error: "not valid JSON" }; }
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.orders) || parsed.orders.length !== 30) {
    return { ok: false, error: "not a BotArena v1 duel log with 30 orders" };
  }
  if (!Array.isArray(parsed.legs) || parsed.legs.length !== 2) {
    return { ok: false, error: "duel log must contain both legs (seats swapped)" };
  }
  const recomputed = duelLogHash(parsed);
  if (recomputed !== parsed.hash) {
    return { ok: false, error: "hash mismatch: log says " + parsed.hash + ", contents hash to " + recomputed };
  }
  const replayed = runDuel(parsed.seed, botById(parsed.botA), botById(parsed.botB));
  return {
    ok: true, log: parsed, hash: parsed.hash,
    reproducesFromSeed: replayed.hash === parsed.hash,
    note: replayed.hash === parsed.hash
      ? "hash verified and the seed + bots reproduce this exact log"
      : "hash verified; log came from custom bots, so the reference bots do not reproduce it",
  };
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "botarena-seed" + log.seed + "-" + log.botA + "-vs-" + log.botB + "-" + log.hash + ".json";
  link.click();
  URL.revokeObjectURL(url);
}
