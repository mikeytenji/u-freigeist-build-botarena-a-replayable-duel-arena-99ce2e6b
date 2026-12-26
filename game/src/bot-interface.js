export function myBotBid(state) { return state.size <= 2 ? state.cost + 2 : null; }
// The BotArena developer contract: a bot is one function that receives the
// visible state of one order and returns one hidden integer bid, or null to
// pass. state = { seed, leg, orderIndex, ordersLeft, size (1-5),
// ceiling (8-28), cost (= 3 x size), capacityLeft (starts 24 each leg),
// score }. A bid counts only when cost < bid <= ceiling and
// size <= capacityLeft; the lowest valid bid wins, ties go to Seat A.
// Copy myBotBid, rename it, tune the numbers, and register it below: that is
// the whole interface. Keep it deterministic (seed any randomness from
// state.seed) or replays of your duels will not reproduce.

export const botInterfaceExample = [
  "function myBotBid(state) {",
  "  // state: seed, leg, orderIndex, ordersLeft,",
  "  //        size 1-5, ceiling 8-28, cost = 3*size,",
  "  //        capacityLeft (24 per leg), score",
  "  if (state.size > state.capacityLeft) return null; // pass",
  "  if (state.cost + 1 > state.ceiling) return null;  // no valid bid",
  "  return state.cost + 2; // hidden integer bid, or null = pass",
  "}",
].join("\n");

export function registerCustomBot(id, name, bidFunction) {
  if (typeof bidFunction !== "function") throw new Error("a bot needs a bid(state) function");
  return { id, name, tag: "custom", blurb: "Your bot, registered from the developer screen.", bid: bidFunction };
}

export function checkBotBid(bid, state) {
  if (bid === null) return "PASS (always legal)";
  if (!Number.isInteger(bid)) return "INVALID: bid must be an integer or null";
  if (bid <= state.cost) return "INVALID: bid must be above cost " + state.cost;
  if (bid > state.ceiling) return "INVALID: bid must not exceed ceiling " + state.ceiling;
  if (state.size > state.capacityLeft) return "INVALID: size " + state.size + " over capacity " + state.capacityLeft;
  return "VALID bid " + bid + ": earns " + (bid - state.cost) + " if it is the lowest valid bid";
}
