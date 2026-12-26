export function runDuel(seed, botSeatA, botSeatB) { return playSeededDuel(seed, botSeatA, botSeatB); }
// BotArena duel engine: exactly 30 orders, size 1-5, ceiling 8-28, cost 3/unit,
// 24 capacity per bot per leg, hidden integer bid or pass, valid only when
// bid > cost and bid <= ceiling and size <= capacity, lowest valid bid wins,
// equal bids go to fixed Seat A priority, winner spends capacity and earns
// bid - cost, the same order sequence is played twice with seats swapped and
// capacity reset to 24 each leg, higher total wins, equal totals draw, and an
// order with no valid bid goes to nobody. Same seed + same bots = same log.

export const ORDERS_PER_DUEL = 30;
export const COST_PER_UNIT = 3;
export const CAPACITY_PER_LEG = 24;
export const TIE_PRIORITY_SEAT = "A";

export function seededRandom(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(text) {
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0").slice(0, 4) +
    (h1 >>> 0).toString(16).padStart(8, "0").slice(0, 4);
}

export function generateOrders(seed) {
  const rand = seededRandom(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rand() * 5);
    const ceiling = 8 + Math.floor(rand() * 21);
    orders.push({ index: i, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function validateBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, pass: true, reason: "pass" };
  if (!Number.isInteger(bid)) return { valid: false, pass: false, reason: "not an integer bid" };
  if (bid <= order.cost) return { valid: false, pass: false, reason: "bid not above cost " + order.cost };
  if (bid > order.ceiling) return { valid: false, pass: false, reason: "bid above ceiling " + order.ceiling };
  if (order.size > capacityLeft) return { valid: false, pass: false, reason: "size " + order.size + " over capacity " + capacityLeft };
  return { valid: true, pass: false, reason: "valid: cost " + order.cost + " < bid " + bid + " <= ceiling " + order.ceiling };
}

export function visibleStateForBot(seed, leg, order, capacityLeft, score, ordersLeft) {
  return {
    seed, leg, orderIndex: order.index, ordersLeft,
    size: order.size, ceiling: order.ceiling, cost: order.cost,
    capacityLeft, score,
  };
}

function playLeg(seed, leg, orders, botA, botB) {
  let capA = CAPACITY_PER_LEG;
  let capB = CAPACITY_PER_LEG;
  let scoreA = 0;
  let scoreB = 0;
  const events = [];
  for (const order of orders) {
    const bidA = botA.bid(visibleStateForBot(seed, leg, order, capA, scoreA, ORDERS_PER_DUEL - order.index));
    const bidB = botB.bid(visibleStateForBot(seed, leg, order, capB, scoreB, ORDERS_PER_DUEL - order.index));
    const checkA = validateBid(bidA, order, capA);
    const checkB = validateBid(bidB, order, capB);
    let winnerSeat = null;
    let tieBreak = false;
    if (checkA.valid && checkB.valid) {
      if (bidA < bidB) winnerSeat = "A";
      else if (bidB < bidA) winnerSeat = "B";
      else { winnerSeat = TIE_PRIORITY_SEAT; tieBreak = true; }
    } else if (checkA.valid) winnerSeat = "A";
    else if (checkB.valid) winnerSeat = "B";
    let earn = 0;
    if (winnerSeat === "A") { earn = bidA - order.cost; capA -= order.size; scoreA += earn; }
    if (winnerSeat === "B") { earn = bidB - order.cost; capB -= order.size; scoreB += earn; }
    events.push({
      leg, orderIndex: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      botA: botA.id, botB: botB.id, bidA: bidA ?? null, bidB: bidB ?? null,
      validA: checkA.valid, validB: checkB.valid, reasonA: checkA.reason, reasonB: checkB.reason,
      winnerSeat, winnerBot: winnerSeat === "A" ? botA.id : winnerSeat === "B" ? botB.id : null,
      tieBreak, earn, capAAfter: capA, capBAfter: capB, scoreAAfter: scoreA, scoreBAfter: scoreB,
    });
  }
  return { leg, botA: botA.id, botB: botB.id, events, scoreA, scoreB, capA, capB };
}

function playSeededDuel(seed, botSeatA, botSeatB) {
  const cleanSeed = Math.trunc(Number(seed)) || 0;
  const orders = generateOrders(cleanSeed);
  const leg1 = playLeg(cleanSeed, 1, orders, botSeatA, botSeatB);
  const leg2 = playLeg(cleanSeed, 2, orders, botSeatB, botSeatA);
  const totalA = leg1.scoreA + leg2.scoreB;
  const totalB = leg1.scoreB + leg2.scoreA;
  const log = {
    version: 1, seed: cleanSeed, botA: botSeatA.id, botB: botSeatB.id,
    tiePrioritySeat: TIE_PRIORITY_SEAT, orders, legs: [leg1, leg2],
    totalA, totalB,
    winnerBot: totalA > totalB ? botSeatA.id : totalB > totalA ? botSeatB.id : null,
    result: totalA > totalB ? "A wins" : totalB > totalA ? "B wins" : "draw",
  };
  log.hash = duelLogHash(log);
  return log;
}

export function duelLogHash(log) {
  const core = {
    seed: log.seed, botA: log.botA, botB: log.botB, orders: log.orders,
    legs: log.legs.map((leg) => leg.events.map((e) => [e.bidA, e.bidB, e.winnerSeat, e.earn, e.capAAfter, e.capBAfter])),
    totalA: log.totalA, totalB: log.totalB,
  };
  return hashString(JSON.stringify(core));
}

export function explainOrder(event, nameA, nameB) {
  const a = nameA || event.botA;
  const b = nameB || event.botB;
  if (event.tieBreak) {
    return "TIE " + event.bidA + " = " + event.bidB + " -> Seat A priority: " + a +
      " wins, earns " + event.earn + " (bid - cost " + event.cost + "), spends " + event.size + " capacity.";
  }
  if (!event.winnerSeat) {
    return "NOBODY wins: no valid bid (A " + (event.bidA ?? "PASS") + ", B " + (event.bidB ?? "PASS") +
      "; valid needs " + event.cost + " < bid <= " + event.ceiling + " and capacity >= " + event.size + ").";
  }
  const winner = event.winnerSeat === "A" ? a : b;
  const loser = event.winnerSeat === "A" ? b : a;
  const winBid = event.winnerSeat === "A" ? event.bidA : event.bidB;
  const loseBid = event.winnerSeat === "A" ? event.bidB : event.bidA;
  const loseValid = event.winnerSeat === "A" ? event.validB : event.validA;
  if (!loseValid) {
    return winner + " wins with the only valid bid " + winBid + " (" + loser + " " +
      (loseBid === null ? "passed" : "bid " + loseBid + ", invalid") + "), earns " + event.earn + ".";
  }
  return "Lowest valid bid wins: " + winner + " " + winBid + " beats " + loser + " " + loseBid +
    ", earns " + event.earn + " (bid - cost " + event.cost + "), spends " + event.size + " capacity.";
}

export function orderAnalytics(event) {
  const marginPerUnit = (event.ceiling - event.cost) / event.size;
  function side(seat) {
    const bid = seat === "A" ? event.bidA : event.bidB;
    const valid = seat === "A" ? event.validA : event.validB;
    const oppBid = seat === "A" ? event.bidB : event.bidA;
    const oppValid = seat === "A" ? event.validB : event.validA;
    const won = event.winnerSeat === seat;
    let bestWinningBid = null;
    if (event.size <= CAPACITY_PER_LEG && event.cost + 1 <= event.ceiling) {
      if (!oppValid) bestWinningBid = event.cost + 1;
      else if (seat === "A") bestWinningBid = Math.max(event.cost + 1, Math.min(oppBid, event.ceiling));
      else bestWinningBid = oppBid - 1 > event.cost ? Math.min(oppBid - 1, event.ceiling) : null;
    }
    const hindsightEarn = bestWinningBid === null ? 0 : bestWinningBid - event.cost;
    const actualEarn = won ? event.earn : 0;
    return {
      seat, bid, valid, won, bestWinningBid, hindsightEarn,
      regret: Math.max(0, hindsightEarn - actualEarn),
      overbid: won && bestWinningBid !== null ? Math.max(0, bid - bestWinningBid) : 0,
    };
  }
  return { marginPerUnit, a: side("A"), b: side("B") };
}

export function runLeaderboard(bots, baseSeed) {
  const table = new Map(bots.map((bot) => [bot.id, {
    id: bot.id, name: bot.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePts: 0, totalScore: 0, avgScore: 0,
  }]));
  const matrix = {};
  let pairIndex = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      const seed = (baseSeed || 1000) + pairIndex * 17;
      pairIndex++;
      for (const [first, second] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
        const log = runDuel(seed, first, second);
        const rowFirst = table.get(first.id);
        const rowSecond = table.get(second.id);
        rowFirst.played++; rowSecond.played++;
        rowFirst.totalScore += log.totalA;
        rowSecond.totalScore += log.totalB;
        if (log.totalA > log.totalB) {
          rowFirst.wins++; rowSecond.losses++; rowFirst.leaguePts += 3;
        } else if (log.totalB > log.totalA) {
          rowSecond.wins++; rowFirst.losses++; rowSecond.leaguePts += 3;
        } else {
          rowFirst.draws++; rowSecond.draws++; rowFirst.leaguePts += 1; rowSecond.leaguePts += 1;
        }
        matrix[first.id + ">" + second.id] = log.totalA + ":" + log.totalB;
      }
    }
  }
  const rows = [...table.values()];
  for (const row of rows) row.avgScore = row.played ? row.totalScore / row.played : 0;
  rows.sort((x, y) => y.leaguePts - x.leaguePts || y.avgScore - x.avgScore || x.name.localeCompare(y.name));
  return { rows, matrix, duels: pairIndex * 2 };
}

export function compareVersions(botX, botY, opponents, seed) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  for (const opponent of opponents) {
    const logX = runDuel(seed, botX, opponent);
    const logY = runDuel(seed, botY, opponent);
    totalX += logX.totalA;
    totalY += logY.totalA;
    perOpponent.push({
      opponent: opponent.id, opponentName: opponent.name,
      scoreX: logX.totalA, scoreY: logY.totalA, oppVsX: logX.totalB, oppVsY: logY.totalB,
      diff: logX.totalA - logY.totalA, hashX: logX.hash, hashY: logY.hash,
    });
    for (let leg = 0; leg < 2; leg++) {
      for (let k = 0; k < ORDERS_PER_DUEL; k++) {
        const ex = logX.legs[leg].events[k];
        const ey = logY.legs[leg].events[k];
        const focalX = leg === 0 ? "A" : "B";
        const earnX = ex.winnerSeat === focalX ? ex.earn : 0;
        const earnY = ey.winnerSeat === focalX ? ey.earn : 0;
        const outcomeX = ex.winnerSeat === focalX ? "won" : ex.winnerSeat ? "lost" : "nobody";
        const outcomeY = ey.winnerSeat === focalX ? "won" : ey.winnerSeat ? "lost" : "nobody";
        if (outcomeX !== outcomeY || earnX !== earnY) {
          changedOrders.push({
            opponentName: opponent.name, leg: leg + 1, orderIndex: k,
            size: ex.size, ceiling: ex.ceiling,
            bidX: leg === 0 ? ex.bidA : ex.bidB, bidY: leg === 0 ? ey.bidA : ey.bidB,
            outcomeX, outcomeY, earnX, earnY,
          });
        }
      }
    }
  }
  return { totalX, totalY, diff: totalX - totalY, perOpponent, changedOrders, seed };
}
