// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders, size 1-5, ceiling 8-28, cost 3/unit, capacity 24 per leg,
// lowest valid bid wins, tie -> seat A priority, sequence played twice seats swapped.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < String(text).length; i++) {
    h ^= String(text).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeOrders(seed) {
  const rng = mulberry32(hashSeed('orders:' + seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21);
    orders.push({ index: i + 1, size, ceiling, cost: COST_PER_UNIT * size });
  }
  return orders;
}

function clampBid(state, bid) {
  const { order, capacityLeft } = state;
  if (bid === null || bid === undefined) return null;
  bid = Math.round(bid);
  if (capacityLeft < order.size) return null;
  if (bid <= order.cost || bid > order.ceiling) return null;
  return bid;
}

// Bot interface: bid(visibleState) -> integer bid or null (pass).
// visibleState: { order:{index,size,ceiling,cost}, capacityLeft, ordersLeft,
//                 score, opponentScore, seat, seed, leg }
export const BOTS = [
  {
    id: 'sprint', name: 'Sprint', color: '#ff5d5d', tagline: 'Bids cost+1, wins volume',
    bid(s) { return clampBid(s, s.order.cost + 1); },
  },
  {
    id: 'marge', name: 'Marge', color: '#ffb84d', tagline: 'Bids near ceiling, protects margin',
    bid(s) { return clampBid(s, s.order.ceiling - 1); },
  },
  {
    id: 'taktik', name: 'Taktik', color: '#4dc3ff', tagline: 'Adapts to capacity and orders left',
    bid(s) { return taktikBid(s, 0.45); },
  },
  {
    id: 'taktik2', name: 'Taktik v2', color: '#7dff8a', tagline: 'Taktik tuned: greedier late, pickier early',
    bid(s) { return taktikBid(s, s.ordersLeft <= 8 ? 0.2 : 0.6); },
  },
  {
    id: 'zufall', name: 'Zufall-fix', color: '#c792ff', tagline: 'Seeded pseudo-random, same seed same bids',
    bid(s) {
      const rng = mulberry32(hashSeed(s.seed + ':zufall:' + s.leg + ':' + s.order.index));
      const span = s.order.ceiling - s.order.cost;
      if (span < 1) return null;
      return clampBid(s, s.order.cost + 1 + Math.floor(rng() * span));
    },
  },
  {
    id: 'sniper', name: 'Sniper', color: '#ffe14d', tagline: 'Only shoots high value-density orders',
    bid(s) {
      const density = (s.order.ceiling - s.order.cost) / s.order.size;
      if (density < 2.2 && s.ordersLeft > 5) return null;
      return clampBid(s, s.order.cost + Math.max(1, Math.ceil((s.order.ceiling - s.order.cost) * 0.3)));
    },
  },
];

function taktikBid(s, factor) {
  const { order, capacityLeft, ordersLeft } = s;
  if (capacityLeft < order.size) return null;
  const scarce = capacityLeft / Math.max(1, ordersLeft);
  const margin = order.ceiling - order.cost;
  if (margin < 2) return null;
  if (scarce < 0.9 && margin / order.size < 1.6 && ordersLeft > 4) return null;
  return clampBid(s, order.cost + Math.max(1, Math.round(margin * factor)));
}

export function botById(id) { return BOTS.find((b) => b.id === id) || BOTS[0]; }

function playLeg(seed, orders, seatA, seatB, leg) {
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const rows = [];
  for (const order of orders) {
    const stateFor = (seat) => ({
      order, capacityLeft: cap[seat], ordersLeft: ORDERS_PER_DUEL - order.index + 1,
      score: score[seat], opponentScore: score[seat === 'A' ? 'B' : 'A'], seat, seed, leg,
    });
    const bidA = clampBid(stateFor('A'), seatA.bid(stateFor('A')));
    const bidB = clampBid(stateFor('B'), seatB.bid(stateFor('B')));
    let winner = null, why = '';
    if (bidA === null && bidB === null) why = 'No valid bid — order goes to nobody';
    else if (bidB === null) { winner = 'A'; why = seatB.name + ' passed / invalid, ' + seatA.name + ' takes it'; }
    else if (bidA === null) { winner = 'B'; why = seatA.name + ' passed / invalid, ' + seatB.name + ' takes it'; }
    else if (bidA < bidB) { winner = 'A'; why = 'Lower bid wins: ' + bidA + ' < ' + bidB; }
    else if (bidB < bidA) { winner = 'B'; why = 'Lower bid wins: ' + bidB + ' < ' + bidA; }
    else { winner = 'A'; why = 'Equal bids ' + bidA + ' — seat A priority decides'; }
    let profit = 0;
    if (winner) {
      const bid = winner === 'A' ? bidA : bidB;
      profit = bid - order.cost;
      cap[winner] -= order.size;
      score[winner] += profit;
    }
    rows.push({
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bidA, bidB, winner, profit, why,
      capA: cap.A, capB: cap.B, scoreA: score.A, scoreB: score.B,
    });
  }
  return { rows, scoreA: score.A, scoreB: score.B };
}

export function runDuel(seed, botAId, botBId) {
  const botA = botById(botAId), botB = botById(botBId);
  const orders = makeOrders(seed);
  const leg1 = playLeg(seed, orders, botA, botB, 1);
  const leg2 = playLeg(seed, orders, botB, botA, 2); // seats swapped
  const totalA = leg1.scoreA + leg2.scoreB;
  const totalB = leg1.scoreB + leg2.scoreA;
  const log = {
    format: 'botarena-duel/1', seed: String(seed), botA: botA.id, botB: botB.id,
    tieBreak: 'seat A priority', capacityPerLeg: START_CAPACITY,
    orders, leg1: leg1.rows, leg2: leg2.rows, totalA, totalB,
    winner: totalA > totalB ? botA.id : totalB > totalA ? botB.id : 'draw',
  };
  log.hash = logHash(log);
  return log;
}

export function logHash(log) {
  const text = JSON.stringify([log.seed, log.botA, log.botB, log.leg1, log.leg2, log.totalA, log.totalB]);
  let h1 = 2166136261 >>> 0, h2 = 42424242 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 2654435761);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export function exportDuelLog(log) { return JSON.stringify(log, null, 2); }

export function importDuelLog(text) {
  const log = JSON.parse(text);
  if (log.format !== 'botarena-duel/1') throw new Error('Not a botarena-duel/1 log');
  const rerun = runDuel(log.seed, log.botA, log.botB);
  if (rerun.hash !== log.hash) throw new Error('Hash mismatch: log does not reproduce from its seed');
  return rerun;
}

export function runLeaderboard(seeds) {
  const table = new Map(BOTS.map((b) => [b.id, {
    id: b.id, name: b.name, color: b.color, w: 0, d: 0, l: 0, points: 0, scoreSum: 0, duels: 0,
  }]));
  for (let i = 0; i < BOTS.length; i++) {
    for (let j = i + 1; j < BOTS.length; j++) {
      for (const seed of seeds) {
        const log = runDuel(seed, BOTS[i].id, BOTS[j].id);
        const a = table.get(BOTS[i].id), b = table.get(BOTS[j].id);
        a.duels++; b.duels++;
        a.scoreSum += log.totalA; b.scoreSum += log.totalB;
        if (log.winner === 'draw') { a.d++; b.d++; a.points += 1; b.points += 1; }
        else if (log.winner === a.id) { a.w++; b.l++; a.points += 3; }
        else { b.w++; a.l++; b.points += 3; }
      }
    }
  }
  return [...table.values()]
    .map((r) => ({ ...r, avg: r.duels ? r.scoreSum / r.duels : 0 }))
    .sort((x, y) => y.points - x.points || y.avg - x.avg);
}

export function compareVersions(idX, idY, opponentIds, seeds) {
  const rows = [], changed = [];
  let sumX = 0, sumY = 0;
  for (const opp of opponentIds) {
    for (const seed of seeds) {
      const lx = runDuel(seed, idX, opp);
      const ly = runDuel(seed, idY, opp);
      sumX += lx.totalA; sumY += ly.totalA;
      rows.push({ opponent: opp, seed, scoreX: lx.totalA, scoreY: ly.totalA, diff: ly.totalA - lx.totalA });
      for (const leg of ['leg1', 'leg2']) {
        lx[leg].forEach((rx, k) => {
          const ry = ly[leg][k];
          const wx = rx.winner === 'A' ? idX : rx.winner === 'B' ? opp : 'none';
          const wy = ry.winner === 'A' ? idY : ry.winner === 'B' ? opp : 'none';
          if (wx !== wy || rx.profit !== ry.profit) {
            changed.push({ opponent: opp, seed, leg: rx.leg, index: rx.index, size: rx.size, ceiling: rx.ceiling, before: wx + ' +' + rx.profit, after: wy + ' +' + ry.profit });
          }
        });
      }
    }
  }
  return { rows, changed, sumX, sumY, diff: sumY - sumX };
}
