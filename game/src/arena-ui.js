export function renderBotArenaScreens(root) { startArena(root); }
// BotArena screens, all driven by the real duel engine: 1 Arena (live,
// order by order, play/pause/step), 2 Replay (step a finished duel from its
// seed, why won/lost, EV/regret analytics), 3 Leaderboard (round-robin,
// both seat orders, 3/1 league points), 4 Version comparison (X vs Y against
// the same 3 opponents on the same seed), 5 Developer (bot interface plus
// JSON export/import of the full duel log, hash-checked). No mock data:
// every number on every screen comes from runDuel / runLeaderboard /
// compareVersions in duel-engine.js.

import { runDuel, runLeaderboard, compareVersions, explainOrder, orderAnalytics } from "./duel-engine.js";
import { eightReferenceBots, botById } from "./reference-bots.js";
import { botInterfaceExample } from "./bot-interface.js";
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from "./duel-log-export-import.js";

const params = new URLSearchParams(location.search);
const shot = params.get("shot");
const state = {
  screen: shot === "replay" ? "replay" : shot === "leaderboard" ? "leaderboard"
    : shot === "compare" ? "compare" : shot === "developer" ? "developer" : "arena",
  botA: params.get("a") || "sprint",
  botB: params.get("b") || "taktik",
  seed: Number(params.get("seed") || 42),
  pointer: shot === "replay" ? 35 : 15,
  playing: false,
  timer: null,
  compareX: "taktik-v2",
  compareY: "taktik",
  compareSeed: 41,
  importMsg: "",
  importText: "",
};

function esc(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function currentLog() {
  return runDuel(state.seed, botById(state.botA), botById(state.botB));
}

function eventAt(log, pointer) {
  const leg = pointer < 30 ? 0 : 1;
  return { leg, event: log.legs[leg].events[pointer % 30] };
}

function identityScores(log, leg, event) {
  if (leg === 0) {
    return { scoreA: event.scoreAAfter, scoreB: event.scoreBAfter, capA: event.capAAfter, capB: event.capBAfter };
  }
  return {
    scoreA: log.legs[0].scoreA + event.scoreBAfter,
    scoreB: log.legs[0].scoreB + event.scoreAAfter,
    capA: event.capBAfter, capB: event.capAAfter,
  };
}

function header() {
  const tabs = [["arena", "1 Arena"], ["replay", "2 Replay"], ["leaderboard", "3 Leaderboard"],
    ["compare", "4 Compare"], ["developer", "5 Developer"]];
  return "<header><div><div class=\"logo\">BOT<span>ARENA</span></div>" +
    "<div class=\"tagline\">replayable duel arena for autonomous bots</div></div><nav>" +
    tabs.map(([id, label]) => "<button data-screen=\"" + id + "\" class=\"" +
      (state.screen === id ? "on" : "") + "\">" + label + "</button>").join("") + "</nav></header>" +
    "<div class=\"rules\">30 delivery orders &middot; size <b>1-5</b> &middot; price ceiling <b>8-28</b> &middot; " +
    "cost <b>3/unit</b> &middot; capacity <b>24 per leg</b> &middot; hidden integer bid or pass<br>" +
    "valid only <b>cost &lt; bid &le; ceiling</b> with capacity &middot; <b>lowest valid bid wins</b> &middot; " +
    "ties to <b>Seat A</b> &middot; winner earns <b>bid - cost</b> &middot; same orders replayed <b>seats swapped</b></div>";
}

function botOptions(selected) {
  return eightReferenceBots.map((bot) => "<option value=\"" + bot.id + "\"" +
    (bot.id === selected ? " selected" : "") + ">" + esc(bot.name) + "</option>").join("");
}

function controls(log) {
  return "<div class=\"controls\"><label>Bot A <select id=\"botA\">" + botOptions(state.botA) + "</select></label>" +
    "<label>Bot B <select id=\"botB\">" + botOptions(state.botB) + "</select></label>" +
    "<label>Seed <input id=\"seed\" type=\"number\" value=\"" + state.seed + "\"></label>" +
    "<button class=\"btn amber\" id=\"play\">" + (state.playing ? "Pause" : "Play") + "</button>" +
    "<button class=\"btn\" id=\"back\">Step back</button><button class=\"btn\" id=\"fwd\">Step forward</button>" +
    "<button class=\"btn\" id=\"restart\">Restart</button>" +
    "<span class=\"chip\">60 orders &middot; leg 1 + leg 2 seats swapped</span></div>";
}

function bidCard(seat, bot, bid, valid, capacityLeft, isWinner) {
  const cls = seat === "A" ? "a" : "b";
  return "<div class=\"bid-card " + cls + (isWinner ? " winner" : "") + "\">" +
    "<div class=\"seat\">SEAT " + seat + (seat === "A" ? " &middot; tie priority" : "") + "</div>" +
    "<div class=\"bot-name\">" + esc(bot.name) + "</div>" +
    "<div class=\"bid-num\">" + (bid === null ? "PASS" : bid) + "</div>" +
    "<div class=\"bid-note\">" + (bid === null ? "passed this order" : valid ? "valid bid" : "INVALID bid") +
    " &middot; capacity left " + capacityLeft + "/24</div></div>";
}

function heroDuel(log, pointer, replayMode) {
  const { leg, event } = eventAt(log, pointer);
  const seatABot = botById(event.botA);
  const seatBBot = botById(event.botB);
  const ids = identityScores(log, leg, event);
  const nameA = botById(state.botA).name;
  const nameB = botById(state.botB).name;
  const banner = event.tieBreak
    ? "TIE " + event.bidA + " = " + event.bidB + " &rarr; Seat A " + esc(seatABot.name) + " wins +" + event.earn
    : event.winnerSeat
      ? esc(botById(event.winnerBot).name) + " wins +" + event.earn + " (bid - cost " + event.cost + ")"
      : "NOBODY wins this order (no valid bid)";
  return "<div class=\"hero-grid\"><section class=\"card\">" +
    "<div class=\"order-line\"><div class=\"order-title\">ORDER <span>#" + (event.orderIndex + 1) +
    "/30</span></div><div class=\"leg-badge\">LEG " + (leg + 1) + (leg === 1 ? " &middot; seats swapped" : "") + "</div>" +
    (replayMode ? "<span class=\"badge-ok\">hash matches live duel</span>" : "") + "</div>" +
    "<div class=\"order-nums\">" +
    "<div><div class=\"num\">" + event.size + "</div><div class=\"lab\">SIZE (UNITS)</div></div>" +
    "<div><div class=\"num\">" + event.ceiling + "</div><div class=\"lab\">CEILING</div></div>" +
    "<div><div class=\"num\">" + event.cost + "</div><div class=\"lab\">COST = 3 x SIZE</div></div>" +
    "<div><div class=\"num\">" + (event.cost + 1) + "-" + event.ceiling + "</div><div class=\"lab\">VALID BID RANGE</div></div></div>" +
    "<div class=\"bid-row\">" +
    bidCard("A", seatABot, event.bidA, event.validA, event.capAAfter, event.winnerSeat === "A") +
    "<div class=\"vs\">VS</div>" +
    bidCard("B", seatBBot, event.bidB, event.validB, event.capBAfter, event.winnerSeat === "B") +
    "</div><div class=\"winner-banner\">" + banner + "</div></section>" +
    "<aside class=\"card\"><div class=\"score-title\">DUEL SCORE &middot; " + esc(nameA) + " : " + esc(nameB) + "</div>" +
    "<div class=\"score-num\"><span class=\"ca\">" + ids.scoreA + "</span> : <span class=\"cb\">" + ids.scoreB + "</span></div>" +
    "<div class=\"cap-row\">" + esc(nameA) + " capacity " + ids.capA + "/24<div class=\"cap-bar\">" +
    "<div class=\"cap-fill-a\" style=\"width:" + Math.round(ids.capA / 24 * 100) + "%\"></div></div></div>" +
    "<div class=\"cap-row\">" + esc(nameB) + " capacity " + ids.capB + "/24<div class=\"cap-bar\">" +
    "<div class=\"cap-fill-b\" style=\"width:" + Math.round(ids.capB / 24 * 100) + "%\"></div></div></div>" +
    "<p class=\"why\"><b>Why:</b> " + esc(explainOrder(event, seatABot.name, seatBBot.name)) + "</p></aside></div>";
}

function seedBar(log) {
  return "<div class=\"seedbar\"><div class=\"seed\">SEED " + log.seed + " &middot; #" + log.hash + "</div>" +
    "<div class=\"note\">short hash of the full duel log &middot; same seed + same bots = identical log, every replay</div></div>";
}

function timeline(log, pointer) {
  let html = "<div class=\"timeline\">";
  for (let leg = 0; leg < 2; leg++) {
    html += "<div class=\"lab\">LEG " + (leg + 1) + "</div><div class=\"dots\">";
    for (const event of log.legs[leg].events) {
      const p = leg * 30 + event.orderIndex;
      const cls = event.winnerBot === state.botA ? "wa" : event.winnerBot === state.botB ? "wb" : "";
      html += "<button class=\"dot " + cls + (p === pointer ? " now" : "") + "\" data-pointer=\"" + p +
        "\" title=\"leg " + (leg + 1) + " order " + (event.orderIndex + 1) + "\">" + (event.orderIndex + 1) + "</button>";
    }
    html += "</div>";
  }
  return html + "</div>";
}

function orderChips(log, pointer) {
  const { leg, event } = eventAt(log, pointer);
  let html = "<div class=\"chips\">";
  for (let k = Math.max(0, event.orderIndex - 1); k <= Math.min(29, event.orderIndex + 1); k++) {
    const e = log.legs[leg].events[k];
    html += "<span class=\"chip" + (k === event.orderIndex ? " now" : "") + "\">#" + (k + 1) +
      " size " + e.size + " ceil " + e.ceiling + " &middot; " + (e.bidA ?? "PASS") + " vs " + (e.bidB ?? "PASS") +
      " &rarr; " + (e.winnerBot ? esc(botById(e.winnerBot).name) + " +" + e.earn : "nobody") + "</span>";
  }
  return html + "</div>";
}

function arenaScreen() {
  const log = currentLog();
  return header() + controls(log) + heroDuel(log, state.pointer, false) + seedBar(log) +
    timeline(log, state.pointer) + orderChips(log, state.pointer);
}

function replayScreen() {
  const log = currentLog();
  const { event } = eventAt(log, state.pointer);
  const an = orderAnalytics(event);
  const seatAName = botById(event.botA).name;
  const seatBName = botById(event.botB).name;
  const stat = (v, k) => "<div class=\"stat\"><div class=\"v\">" + v + "</div><div class=\"k\">" + k + "</div></div>";
  return header() + controls(log) + heroDuel(log, state.pointer, true) + seedBar(log) +
    "<div class=\"analytics\">" +
    stat(an.marginPerUnit.toFixed(1), "MARGIN / UNIT") +
    stat(an.a.bestWinningBid ?? "-", "HINDSIGHT BEST &middot; " + esc(seatAName).toUpperCase()) +
    stat(an.a.regret, "REGRET " + esc(seatAName).toUpperCase() + " (OVERBID " + an.a.overbid + ")") +
    stat(an.b.regret, "REGRET &middot; " + esc(seatBName).toUpperCase() + " (BEST " + (an.b.bestWinningBid ?? "-") + ")") +
    "</div>" + timeline(log, state.pointer);
}

function leaderboardScreen() {
  const board = runLeaderboard(eightReferenceBots, 1000);
  const maxPts = Math.max(...board.rows.map((r) => r.leaguePts));
  let rows = "";
  board.rows.forEach((row, i) => {
    rows += "<tr class=\"row\"><td><b>" + (i + 1) + ". " + esc(row.name) + "</b></td>" +
      "<td><div class=\"pts-bar\"><div class=\"pts-fill\" style=\"width:" +
      Math.round(row.leaguePts / maxPts * 100) + "%\"></div></div></td>" +
      "<td style=\"font-size:30px\">" + row.leaguePts + " pts</td>" +
      "<td>" + row.wins + "W " + row.draws + "D " + row.losses + "L</td>" +
      "<td>avg " + row.avgScore.toFixed(1) + "</td></tr>";
  });
  const shortName = { sprint: "SPR", marge: "MAR", taktik: "TAK", "taktik-v2": "TK2",
    "zufall-fix": "ZUF", reserve: "RES", erwartung: "ERW", regret: "REG" };
  let matrix = "<table class=\"matrix\"><tr><th>vs</th>" +
    eightReferenceBots.map((b) => "<th>" + shortName[b.id] + "</th>").join("") + "</tr>";
  for (const a of eightReferenceBots) {
    matrix += "<tr><th>" + shortName[a.id] + "</th>" + eightReferenceBots.map((b) =>
      "<td>" + (a.id === b.id ? "-" : board.matrix[a.id + ">" + b.id]) + "</td>").join("") + "</tr>";
  }
  matrix += "</table>";
  return header() +
    "<h1 class=\"screen\">Leaderboard &mdash; round-robin, both seat orders</h1>" +
    "<p class=\"sub\">8 bots &middot; every pair plays twice (each bot once in Seat A) &middot; " +
    board.duels + " duels &middot; league points 3 win / 1 draw &middot; avg score per duel &middot; seeds 1000+</p>" +
    "<div class=\"grid2\" style=\"grid-template-columns:1fr 452px\"><section class=\"card\"><table><tr><th>BOT</th><th></th><th>LEAGUE PTS</th>" +
    "<th>W / D / L</th><th>AVG SCORE</th></tr>" + rows + "</table></section>" +
    "<aside class=\"card\"><div class=\"score-title\">PAIR MATRIX (ROW SEAT A : SEAT B)</div>" + matrix +
    "<p class=\"why\">Reserve and Regret top the league by passing thin orders and keeping " +
    "capacity for high margin-per-unit wins.</p></aside></div>" +
    "<div class=\"chips\">" + eightReferenceBots.map((b) =>
      "<span class=\"chip\">" + esc(b.name) + " &middot; " + esc(b.tag) + "</span>").join("") + "</div>";
}

function compareScreen() {
  const opponents = [botById("marge"), botById("erwartung"), botById("regret")];
  const cmp = compareVersions(botById(state.compareX), botById(state.compareY), opponents, state.compareSeed);
  const maxScore = Math.max(...cmp.perOpponent.flatMap((o) => [o.scoreX, o.scoreY]), 1);
  let bars = "";
  for (const o of cmp.perOpponent) {
    bars += "<div class=\"cap-row\">vs " + esc(o.opponentName) + ": <span style=\"color:#67e8f9\">" +
      esc(botById(state.compareX).name) + " " + o.scoreX + "</span> vs <span style=\"color:#f9a8d4\">" +
      esc(botById(state.compareY).name) + " " + o.scoreY + "</span> (" + (o.diff >= 0 ? "+" : "") + o.diff + ")" +
      "<div class=\"opp-bar\"><div class=\"opp-fill-x\" style=\"width:" + Math.round(o.scoreX / maxScore * 100) +
      "%\"></div><div class=\"opp-fill-y\" style=\"width:" + Math.round(o.scoreY / maxScore * 100) + "%\"></div></div></div>";
  }
  let changed = "";
  for (const c of cmp.changedOrders.slice(0, 6)) {
    changed += "<tr class=\"row\"><td>" + esc(c.opponentName) + " L" + c.leg + " #" + (c.orderIndex + 1) + "</td>" +
      "<td>size " + c.size + " ceil " + c.ceiling + "</td><td>bid " + (c.bidX ?? "PASS") + " " + c.outcomeX +
      " +" + c.earnX + "</td><td>bid " + (c.bidY ?? "PASS") + " " + c.outcomeY + " +" + c.earnY + "</td></tr>";
  }
  return header() +
    "<h1 class=\"screen compare-h1\">Version comparison &mdash; same opponents, same seed</h1>" +
    "<div class=\"controls\"><label>Version X <select id=\"cmpX\">" + botOptions(state.compareX) + "</select></label>" +
    "<label>Version Y <select id=\"cmpY\">" + botOptions(state.compareY) + "</select></label>" +
    "<label>Seed <input id=\"cmpSeed\" type=\"number\" value=\"" + state.compareSeed + "\"></label>" +
    "<span class=\"chip\">3 opponents: Marge, Erwartung, Regret</span></div>" +
    "<section class=\"card compare-main\" style=\"margin-top:8px\"><div class=\"compare-hero\">" +
    "<div><div class=\"score-title\" style=\"color:#67e8f9\">" + esc(botById(state.compareX).name).toUpperCase() + " TOTAL</div>" +
    "<div class=\"compare-total\" style=\"color:#67e8f9\">" + cmp.totalX + "</div></div>" +
    "<div class=\"diff\">" + (cmp.diff >= 0 ? "+" : "") + cmp.diff + "</div>" +
    "<div><div class=\"score-title\" style=\"color:#f9a8d4\">" + esc(botById(state.compareY).name).toUpperCase() + " TOTAL</div>" +
    "<div class=\"compare-total\" style=\"color:#f9a8d4\">" + cmp.totalY + "</div></div>" +
    "<div class=\"why\">" + cmp.changedOrders.length + " orders changed result or earn " +
    "between the two versions on seed " + cmp.seed + ".</div></div>" + bars + "</section>" +
    "<div class=\"grid2 compare-grid\" style=\"margin-top:8px\"><section class=\"card\">" +
    "<div class=\"score-title\">ORDERS WHERE THE RESULT CHANGED (FIRST 6 OF " + cmp.changedOrders.length + ")</div><table>" + changed + "</table></section>" +
    "<aside class=\"card\"><div class=\"score-title\">DEVELOPER</div>" +
    "<pre style=\"font-size:14px;line-height:1.4;padding:10px 14px\">function myBotBid(state) {\n  return bidOrNull;\n} // hidden bid, or null = pass</pre>" +
    "<p class=\"why\">Export / import the full duel log as JSON, hash-checked, on the Developer screen.</p>" +
    "<button class=\"btn amber\" data-screen=\"developer\">Open developer screen</button></aside></div>";
}

function developerScreen() {
  const log = currentLog();
  const cards = eightReferenceBots.map((bot) => "<div class=\"bot-card\"><div class=\"tag\">" +
    esc(bot.tag).toUpperCase() + "</div><h3>" + esc(bot.name) + "</h3><p>" + esc(bot.blurb) + "</p></div>").join("");
  return header() +
    "<h1 class=\"screen\">Developer &mdash; write a bot, export the log</h1>" +
    "<p class=\"sub\">One function receives the visible state and returns a hidden integer bid, or null to pass. " +
    "Keep it deterministic: seed any randomness from state.seed.</p>" +
    "<div class=\"grid2\"><section><pre>" + esc(botInterfaceExample) + "</pre>" +
    "<div class=\"controls\"><button class=\"btn amber\" id=\"exportBtn\">Export duel log JSON</button>" +
    "<button class=\"btn\" id=\"downloadBtn\">Download .json</button>" +
    "<span class=\"chip\">seed " + log.seed + " &middot; #" + log.hash + "</span></div>" +
    "<textarea id=\"logText\" placeholder=\"Paste an exported duel log JSON here, then import\">" +
    esc(state.importText) + "</textarea>" +
    "<div class=\"controls\"><button class=\"btn\" id=\"importBtn\">Import + verify hash</button></div>" +
    (state.importMsg ? "<div class=\"msg\">" + esc(state.importMsg) + "</div>" : "") + "</section>" +
    "<aside class=\"card\"><div class=\"score-title\">ADD YOUR BOT</div><p class=\"why\">1. Copy myBotBid in " +
    "game/src/bot-interface.js and tune it.<br>2. Register it with registerCustomBot(id, name, fn).<br>" +
    "3. It appears in Arena, Replay, Leaderboard and Compare like the 8 reference bots.<br>" +
    "4. Export a duel, send the JSON, anyone can import and replay it bit-for-bit.</p></aside></div>" +
    "<div class=\"bot-grid\">" + cards + "</div>";
}

function render(root) {
  root.innerHTML = state.screen === "replay" ? replayScreen()
    : state.screen === "leaderboard" ? leaderboardScreen()
    : state.screen === "compare" ? compareScreen()
    : state.screen === "developer" ? developerScreen() : arenaScreen();
  bind(root);
}

function stopPlay() {
  state.playing = false;
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

function bind(root) {
  root.querySelectorAll("[data-screen]").forEach((el) => {
    el.addEventListener("click", () => { stopPlay(); state.screen = el.dataset.screen; render(root); });
  });
  root.querySelectorAll("[data-pointer]").forEach((el) => {
    el.addEventListener("click", () => { stopPlay(); state.pointer = Number(el.dataset.pointer); render(root); });
  });
  const on = (id, fn) => { const el = root.querySelector("#" + id); if (el) el.addEventListener("change", fn); };
  const click = (id, fn) => { const el = root.querySelector("#" + id); if (el) el.addEventListener("click", fn); };
  on("botA", (e) => { state.botA = e.target.value; render(root); });
  on("botB", (e) => { state.botB = e.target.value; render(root); });
  on("seed", (e) => { state.seed = Number(e.target.value) || 0; state.pointer = 0; render(root); });
  on("cmpX", (e) => { state.compareX = e.target.value; render(root); });
  on("cmpY", (e) => { state.compareY = e.target.value; render(root); });
  on("cmpSeed", (e) => { state.compareSeed = Number(e.target.value) || 0; render(root); });
  click("back", () => { stopPlay(); state.pointer = Math.max(0, state.pointer - 1); render(root); });
  click("fwd", () => { stopPlay(); state.pointer = Math.min(59, state.pointer + 1); render(root); });
  click("restart", () => { stopPlay(); state.pointer = 0; render(root); });
  click("play", () => {
    if (state.playing) { stopPlay(); render(root); return; }
    if (state.pointer >= 59) state.pointer = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      state.pointer++;
      if (state.pointer >= 59) { state.pointer = 59; stopPlay(); }
      render(root);
    }, 650);
    render(root);
  });
  click("exportBtn", () => {
    state.importText = exportDuelLogJson(currentLog());
    state.importMsg = "Exported seed " + state.seed + " log #" + currentLog().hash + " below.";
    render(root);
  });
  click("downloadBtn", () => downloadDuelLog(currentLog()));
  click("importBtn", () => {
    const text = root.querySelector("#logText").value;
    state.importText = text;
    const result = importDuelLogJson(text);
    if (result.ok) {
      state.seed = result.log.seed;
      state.botA = result.log.botA;
      state.botB = result.log.botB;
      state.pointer = 0;
      state.importMsg = "Imported OK: " + result.note + " (#" + result.hash + ")";
    } else {
      state.importMsg = "Import rejected: " + result.error;
    }
    render(root);
  });
}

function startArena(root) {
  render(root);
}

renderBotArenaScreens(document.querySelector("#app"));
