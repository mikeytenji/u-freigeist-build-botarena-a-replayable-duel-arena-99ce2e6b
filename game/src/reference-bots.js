export const eightReferenceBots = [sprintBot(), margeBot(), taktikBot(), taktikV2Bot(), zufallFixBot(), reserveBot(), erwartungBot(), regretBot()];
// Eight deterministic reference bots. Every bot sees only the visible state
// { seed, leg, orderIndex, ordersLeft, size, ceiling, cost, capacityLeft, score }
// and returns one hidden integer bid, or null to pass. No bot reads the
// opponent bid, the opponent capacity, the clock, or Math.random: the same
// seed and the same bot always produce the same bids and the same duel log.

function clampBid(state, bid) {
  if (state.size > state.capacityLeft) return null;
  if (state.cost + 1 > state.ceiling) return null;
  return Math.max(state.cost + 1, Math.min(state.ceiling, Math.round(bid)));
}

function marginPerUnit(state) {
  return (state.ceiling - state.cost) / state.size;
}

export function sprintBot() {
  return {
    id: "sprint", name: "Sprint", tag: "low volume",
    blurb: "Only small orders (size 1-2), bids 60% of the way to the ceiling, keeps capacity fresh.",
    bid(state) {
      if (state.size > 2) return null;
      return clampBid(state, state.cost + 0.6 * (state.ceiling - state.cost));
    },
  };
}

export function margeBot() {
  return {
    id: "marge", name: "Marge", tag: "margin",
    blurb: "Bids near the ceiling: fewer wins, but every win earns a fat margin.",
    bid(state) {
      if (marginPerUnit(state) < 1.5) return null;
      return clampBid(state, state.ceiling - 1);
    },
  };
}

function taktikBid(state, aggression) {
  if (state.size > state.capacityLeft) return null;
  const scarcity = state.ordersLeft <= 6 ? 0.75 : state.capacityLeft <= 8 ? 1.25 : 1;
  const fraction = (marginPerUnit(state) > 4 ? 0.58 : marginPerUnit(state) > 2.5 ? 0.66 : 0.78) * aggression * scarcity;
  if (marginPerUnit(state) < 0.8 && state.ordersLeft > 4) return null;
  return clampBid(state, state.cost + fraction * (state.ceiling - state.cost));
}

export function taktikBot() {
  return {
    id: "taktik", name: "Taktik", tag: "adaptive",
    blurb: "Adapts margin per unit to order quality, capacity left and orders left.",
    bid(state) { return taktikBid(state, 1); },
  };
}

export function taktikV2Bot() {
  return {
    id: "taktik-v2", name: "Taktik v2", tag: "adaptive, sharper",
    blurb: "Taktik retuned: bids about 18% closer to cost to win more orders.",
    bid(state) { return taktikBid(state, 0.82); },
  };
}

export function zufallFixBot() {
  return {
    id: "zufall-fix", name: "Zufall-fix", tag: "seeded PRNG",
    blurb: "Seeded pseudo-random bid in the valid range, passes about 1 in 5. Same seed, same bids.",
    bid(state) {
      let h = (state.seed * 2654435761 + state.leg * 40503 + state.orderIndex * 65599) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      const r = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
      if (r < 0.2 || state.cost + 1 > state.ceiling) return null;
      return clampBid(state, state.cost + 1 + Math.floor(r * (state.ceiling - state.cost)));
    },
  };
}

export function reserveBot() {
  return {
    id: "reserve", name: "Reserve", tag: "capacity keeper",
    blurb: "Passes thin orders and hoards capacity for juicy small orders, then bids low.",
    bid(state) {
      const juicy = marginPerUnit(state) >= 3.5 && state.size <= 3;
      const late = state.ordersLeft <= 5;
      if (!juicy && !late) return null;
      if (state.capacityLeft < 10 && !juicy) return null;
      return clampBid(state, state.cost + 0.38 * (state.ceiling - state.cost));
    },
  };
}

export function erwartungBot() {
  return {
    id: "erwartung", name: "Erwartung", tag: "expected value",
    blurb: "Picks the bid maximising EV = P(win) x margin minus a shadow price for capacity.",
    bid(state) {
      if (state.size > state.capacityLeft || state.cost + 1 > state.ceiling) return null;
      const shadowPricePerUnit = state.capacityLeft <= 8 ? 1.8 : state.ordersLeft <= 6 ? 0.5 : 1.1;
      let bestBid = null;
      let bestEv = 0;
      for (let bid = state.cost + 1; bid <= state.ceiling; bid++) {
        const span = Math.max(1, state.ceiling - state.cost);
        const pWin = Math.min(0.97, Math.max(0.03, 1 - (bid - state.cost) / (span + 2)));
        const ev = pWin * (bid - state.cost) - shadowPricePerUnit * state.size * pWin;
        if (ev > bestEv) { bestEv = ev; bestBid = bid; }
      }
      return bestBid;
    },
  };
}

export function regretBot() {
  return {
    id: "regret", name: "Regret", tag: "hindsight-aware",
    blurb: "Passes low margin-per-unit orders it would regret winning; bids lean on the rest.",
    bid(state) {
      if (marginPerUnit(state) < 2.2 && state.ordersLeft > 3) return null;
      const lean = marginPerUnit(state) >= 4 ? 0.5 : 0.62;
      return clampBid(state, state.cost + lean * (state.ceiling - state.cost));
    },
  };
}

export function botById(id) {
  return eightReferenceBots.find((bot) => bot.id === id) || eightReferenceBots[0];
}
