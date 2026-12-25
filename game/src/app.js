// BotArena UI: arena, replay, leaderboard, version compare, developer page.
// Every screen is driven by the real duel engine in engine.js — no hard-coded results.
import { BOTS, botById, runDuel, runLeaderboard, compareVersions, exportDuelLog, importDuelLog } from './engine.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const botOptions = (sel) => BOTS.map((b) => `<option value="${b.id}"${b.id === sel ? ' selected' : ''}>${b.name} — ${esc(b.tagline)}</option>`).join('');

const state = {
  screen: 'arena',
  arena: { a: 'taktik', b: 'sprint', seed: 'arena-42', step: 14, playing: false, timer: null },
  replay: { a: 'marge', b: 'zufall', seed: 'replay-7', step: 37 },
  compare: { x: 'taktik', y: 'taktik2' },
};

function showScreen(name) {
  state.screen = name;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === 'screen-' + name));
  ({ arena: renderArena, replay: renderReplay, board: renderBoard, compare: renderCompare, dev: renderDev })[name]();
}
document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => showScreen(b.dataset.screen)));

function flatRows(log) { return [...log.leg1, ...log.leg2]; }

function duelView(log, step, bigSeed) {
  const rows = flatRows(log);
  const cur = rows[Math.min(step, rows.length) - 1] || rows[0];
  const legRows = cur.leg === 1 ? log.leg1 : log.leg2;
  const seatA = cur.leg === 1 ? botById(log.botA) : botById(log.botB);
  const seatB = cur.leg === 1 ? botById(log.botB) : botById(log.botA);
  const totalSoFar = (id) => rows.slice(0, step).reduce((sum, r) => {
    const winnerId = r.winner === 'A' ? (r.leg === 1 ? log.botA : log.botB) : r.winner === 'B' ? (r.leg === 1 ? log.botB : log.botA) : null;
    return sum + (winnerId === id ? r.profit : 0);
  }, 0);
  const card = (bot, seat, cap, score) => `
    <div class="botcard" style="border-color:${bot.color}">
      <div class="name" style="color:${bot.color}">${bot.name} <small style="color:#aeb9e8;font-size:15px">seat ${seat}${seat === 'A' ? ' · tie priority' : ''}</small></div>
      <div class="tag">${esc(bot.tagline)}</div>
      <div class="bigscore">${score}<small style="font-size:18px;color:#aeb9e8"> pts total</small></div>
      <div>Capacity left this leg: <b>${cap} / 24</b></div>
      <div class="capbar"><div class="capfill" style="width:${(cap / 24) * 100}%"></div></div>
    </div>`;
  const tableRows = legRows.map((r) => `
    <tr class="${r.index === cur.index ? 'cur' : r.index > cur.index ? 'future' : ''}">
      <td>#${r.index}</td><td>${r.size} units</td><td>${r.ceiling}</td><td>${r.cost}</td>
      <td>${r.bidA === null ? '<span class="pass">pass</span>' : r.bidA}</td>
      <td>${r.bidB === null ? '<span class="pass">pass</span>' : r.bidB}</td>
      <td class="win">${r.winner ? (r.winner === 'A' ? seatA.name : seatB.name) + ' +' + r.profit : '— nobody'}</td>
      <td>${r.capA} / ${r.capB}</td><td>${r.scoreA} : ${r.scoreB}</td>
    </tr>`).join('');
  return `
    <div class="versus">
      ${card(seatA, 'A', cur.capA, totalSoFar(seatA.id))}
      <div class="mid">
        <div style="font-size:20px;font-weight:800">Leg ${cur.leg} of 2 · Order ${cur.index} / 30</div>
        <div class="seedhash${bigSeed ? ' shot-seed' : ''}">seed <b>${esc(log.seed)}</b><br>log hash <b>${log.hash}</b></div>
        <div style="color:#aeb9e8">Final: ${botById(log.botA).name} ${log.totalA} — ${log.totalB} ${botById(log.botB).name}${log.winner === 'draw' ? ' · draw' : ' · 🏆 ' + botById(log.winner).name}</div>
      </div>
      ${card(seatB, 'B', cur.capB, totalSoFar(seatB.id))}
    </div>
    <div class="why" style="margin:14px 0">Order #${cur.index}: size ${cur.size}, ceiling ${cur.ceiling}, cost ${cur.cost} — ${esc(cur.why)}${cur.winner ? `, profit +${cur.profit}` : ''}.</div>
    <div class="panel"><table>
      <tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Cost</th><th>${seatA.name} bid</th><th>${seatB.name} bid</th><th>Winner</th><th>Capacity A/B</th><th>Leg score</th></tr>
      ${tableRows}
    </table></div>`;
}

function renderArena() {
  const s = state.arena;
  const log = runDuel(s.seed, s.a, s.b);
  s.step = Math.max(1, Math.min(60, s.step));
  $('screen-arena').innerHTML = `
    <div class="panel controls">
      <label>Bot A<select id="arena-a">${botOptions(s.a)}</select></label>
      <label>Bot B<select id="arena-b">${botOptions(s.b)}</select></label>
      <label>Seed<input type="text" id="arena-seed" value="${esc(s.seed)}"></label>
      <button class="act" id="arena-run">▶ Run duel</button>
      <button class="ghost" id="arena-play">${s.playing ? '⏸ Pause' : '▶ Play'}</button>
      <button class="ghost" id="arena-back">⏮ Step back</button>
      <button class="ghost" id="arena-fwd">Step forward ⏭</button>
      <span style="color:#aeb9e8">Step ${s.step} / 60 (30 orders × 2 legs, seats swapped)</span>
    </div>
    <div class="panel"><input type="range" id="arena-scrub" min="1" max="60" value="${s.step}" aria-label="Duel progress"></div>
    ${duelView(log, s.step, false)}`;
  $('arena-run').onclick = () => { s.a = $('arena-a').value; s.b = $('arena-b').value; s.seed = $('arena-seed').value || 'arena-42'; s.step = 1; renderArena(); };
  $('arena-scrub').oninput = (e) => { s.step = Number(e.target.value); renderArena(); };
  $('arena-back').onclick = () => { s.step--; renderArena(); };
  $('arena-fwd').onclick = () => { s.step++; renderArena(); };
  $('arena-play').onclick = () => {
    s.playing = !s.playing;
    clearInterval(s.timer);
    if (s.playing) s.timer = setInterval(() => { if (s.step >= 60) { s.playing = false; clearInterval(s.timer); } else s.step++; renderArena(); }, 650);
    renderArena();
  };
}

function renderReplay() {
  const s = state.replay;
  const log = runDuel(s.seed, s.a, s.b);
  s.step = Math.max(1, Math.min(60, s.step));
  $('screen-replay').innerHTML = `
    <div class="panel controls">
      <label>Bot A<select id="rep-a">${botOptions(s.a)}</select></label>
      <label>Bot B<select id="rep-b">${botOptions(s.b)}</select></label>
      <label>Seed<input type="text" id="rep-seed" value="${esc(s.seed)}"></label>
      <button class="act" id="rep-open">Open replay from seed</button>
      <span style="color:#aeb9e8">Same seed + same bots ⇒ identical log, hash proves it.</span>
    </div>
    <div class="panel">
      <div style="display:flex;justify-content:space-between;font-size:17px"><span>⏪ Scrub every order</span><b>Step ${s.step} / 60</b></div>
      <input type="range" id="rep-scrub" min="1" max="60" value="${s.step}">
      <div style="display:flex;gap:10px"><button class="ghost" id="rep-back">⏮ Back</button><button class="ghost" id="rep-fwd">Forward ⏭</button></div>
    </div>
    ${duelView(log, s.step, true)}`;
  $('rep-open').onclick = () => { s.a = $('rep-a').value; s.b = $('rep-b').value; s.seed = $('rep-seed').value || 'replay-7'; s.step = 1; renderReplay(); };
  $('rep-scrub').oninput = (e) => { s.step = Number(e.target.value); renderReplay(); };
  $('rep-back').onclick = () => { s.step--; renderReplay(); };
  $('rep-fwd').onclick = () => { s.step++; renderReplay(); };
}

function renderBoard() {
  const seeds = ['league-1', 'league-2', 'league-3', 'league-4', 'league-5'];
  const rows = runLeaderboard(seeds);
  $('screen-board').innerHTML = `
    <div class="panel">
      <h2 style="margin-top:0">🏆 Leaderboard — round-robin, all ${BOTS.length} bots</h2>
      <p style="color:#aeb9e8">Every pair duels on seeds ${seeds.join(', ')}; each duel plays the sequence twice with seats swapped. League points: 3 per win, 1 per draw.</p>
      <table>
        <tr><th>#</th><th>Bot</th><th>Strategy</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score / duel</th></tr>
        ${rows.map((r, i) => `<tr class="${i === 0 ? 'rank1' : ''}"><td>${i + 1}</td><td style="color:${r.color};font-weight:800;font-size:19px">${r.name}</td><td style="text-align:left;color:#aeb9e8">${esc(botById(r.id).tagline)}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td><b>${r.points}</b></td><td>${r.avg.toFixed(1)}</td></tr>`).join('')}
      </table>
    </div>`;
}

function renderCompare() {
  const s = state.compare;
  const opponents = ['sprint', 'marge', 'sniper'];
  const seeds = ['cmp-1', 'cmp-2', 'cmp-3'];
  const result = compareVersions(s.x, s.y, opponents, seeds);
  const x = botById(s.x), y = botById(s.y);
  $('screen-compare').innerHTML = `
    <div class="panel controls">
      <label>Version X<select id="cmp-x">${botOptions(s.x)}</select></label>
      <label>Version Y<select id="cmp-y">${botOptions(s.y)}</select></label>
      <button class="act" id="cmp-run">Run comparison</button>
      <span style="color:#aeb9e8">Same 3 opponents (${opponents.map((o) => botById(o).name).join(', ')}), same seeds (${seeds.join(', ')}).</span>
    </div>
    <div class="panel">
      <h2 style="margin-top:0">${x.name} ${result.sumX} pts → ${y.name} ${result.sumY} pts
        <span class="${result.diff >= 0 ? 'delta-pos' : 'delta-neg'}">(${result.diff >= 0 ? '+' : ''}${result.diff})</span></h2>
      <table>
        <tr><th>Opponent</th><th>Seed</th><th>${x.name}</th><th>${y.name}</th><th>Difference</th></tr>
        ${result.rows.map((r) => `<tr><td>${botById(r.opponent).name}</td><td>${r.seed}</td><td>${r.scoreX}</td><td>${r.scoreY}</td><td class="${r.diff >= 0 ? 'delta-pos' : 'delta-neg'}">${r.diff >= 0 ? '+' : ''}${r.diff}</td></tr>`).join('')}
      </table>
    </div>
    <div class="panel">
      <h3 style="margin-top:0">Orders where the result changed (${result.changed.length})</h3>
      <table>
        <tr><th>Vs</th><th>Seed</th><th>Leg / Order</th><th>Size / Ceiling</th><th>With ${x.name}</th><th>With ${y.name}</th></tr>
        ${result.changed.slice(0, 14).map((c) => `<tr><td>${botById(c.opponent).name}</td><td>${c.seed}</td><td>L${c.leg} #${c.index}</td><td>${c.size} / ${c.ceiling}</td><td>${esc(c.before)}</td><td>${esc(c.after)}</td></tr>`).join('')}
      </table>
    </div>`;
  $('cmp-run').onclick = () => { s.x = $('cmp-x').value; s.y = $('cmp-y').value; renderCompare(); };
}

function renderDev() {
  const log = runDuel(state.arena.seed, state.arena.a, state.arena.b);
  $('screen-dev').innerHTML = `
    <div class="grid2">
      <div class="panel">
        <h2 style="margin-top:0">🛠 Bot interface</h2>
        <p>A bot is a JavaScript function that receives the visible state and returns an integer bid, or <code>null</code> to pass. A bid is valid only above cost (3 × size), at or below the ceiling, with enough capacity left.</p>
        <pre>// game/src/engine.js — add your bot to BOTS
{
  id: 'mybot', name: 'MyBot',
  color: '#37e08b', tagline: 'What it does',
  bid(state) {
    // state.order: { index, size, ceiling, cost }
    // state.capacityLeft, state.ordersLeft
    // state.score, state.opponentScore
    // state.seat ('A'|'B'), state.seed, state.leg
    if (state.capacityLeft &lt; state.order.size) return null;
    return state.order.cost + 2; // or null to pass
  }
}</pre>
        <p style="color:#aeb9e8">Determinism rule: never use Math.random or Date — derive randomness from state.seed with mulberry32/hashSeed like Zufall-fix does.</p>
      </div>
      <div class="panel">
        <h2 style="margin-top:0">⇅ Duel log export / import (JSON)</h2>
        <p>Current arena duel: seed <b>${esc(log.seed)}</b>, hash <b>${log.hash}</b>. Export it, paste it back anywhere — import re-runs the seed and rejects the log if the hash does not reproduce.</p>
        <textarea id="dev-json">${esc(exportDuelLog(log))}</textarea>
        <div style="display:flex;gap:10px;margin-top:10px">
          <button class="act" id="dev-export">Export current duel</button>
          <button class="ghost" id="dev-import">Import &amp; verify</button>
          <span id="dev-msg" style="align-self:center"></span>
        </div>
      </div>
    </div>`;
  $('dev-export').onclick = () => { $('dev-json').value = exportDuelLog(runDuel(state.arena.seed, state.arena.a, state.arena.b)); $('dev-msg').textContent = 'Exported.'; };
  $('dev-import').onclick = () => {
    try {
      const verified = importDuelLog($('dev-json').value);
      state.replay = { a: verified.botA, b: verified.botB, seed: verified.seed, step: 1 };
      $('dev-msg').innerHTML = '<span class="win">✓ Verified — hash reproduces. Opening replay…</span>';
      setTimeout(() => showScreen('replay'), 700);
    } catch (err) { $('dev-msg').innerHTML = '<span class="delta-neg">✗ ' + esc(err.message) + '</span>'; }
  };
}

// Screenshot presets: ?shot=1 arena, 2 replay, 3 leaderboard, 4 compare.
const shot = new URLSearchParams(location.search).get('shot');
if (shot === '2') showScreen('replay');
else if (shot === '3') showScreen('board');
else if (shot === '4') showScreen('compare');
else showScreen('arena');
