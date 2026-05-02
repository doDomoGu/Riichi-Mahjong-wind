const API = '/api/games';
const NUDGE_AMOUNTS = [-5000, -1000, -100, 100, 1000, 5000];

let gameId = null;
let lastState = null;
/** 是否在「各家区内结算」模式（非弹窗） */
let settling = false;
const deltas = [0, 0, 0, 0];

/**
 * 本区为 self 时：三家相对「自家分数/核心区」的屏幕几何位置（右 / 上 / 左）→ 物理席号。
 * 0 下 3 右 2 上 1 左。以东家(物理席 3)为例：右=南(0)、上=西(1)、左=北(2)。
 */
const PEER_MAP = {
  0: { r: 3, t: 2, l: 1 },
  1: { r: 0, t: 3, l: 2 },
  2: { r: 1, t: 0, l: 3 },
  3: { r: 0, t: 1, l: 2 },
};

/** 每家独立：'score' = 三家持点；'diff' = 点差（自家 − 该家） */
const peerModeBySeat = ['score', 'score', 'score', 'score'];

function getSeatRow(state, seatIdx) {
  return state.seats.find((x) => x.seat === seatIdx) || null;
}

/** 场供为千点累计，1 根立直棒 = 1000 点 → 根数 */
function riichiStickCount(riichiPot) {
  return Math.trunc((Number(riichiPot) || 0) / 1000);
}

function formatPeerLine(selfSeat, peerSeat, state, mode) {
  const peer = getSeatRow(state, peerSeat);
  if (!peer) return '—';
  const self = getSeatRow(state, selfSeat);
  const selfScore = self?.score ?? 0;
  let val;
  if (mode === 'diff') {
    const d = selfScore - peer.score;
    val = `${d >= 0 ? '+' : ''}${d}`;
  } else {
    val = String(peer.score);
  }
  return `${peer.wind}家 ${val} 第${peer.rank}位`;
}

/** 左 / 上 / 右 围在 centerEl（自家分数卡或结算核心区）周围 */
function buildPeersAround(centerEl, selfSeat, state) {
  const m = PEER_MAP[selfSeat];
  if (!m) {
    const only = document.createElement('div');
    only.className = 'peers-around-center';
    only.appendChild(centerEl);
    return only;
  }
  const mode = peerModeBySeat[selfSeat] === 'diff' ? 'diff' : 'score';

  const around = document.createElement('div');
  around.className = 'peers-around';

  const top = document.createElement('div');
  top.className = 'peer-slot peer-slot--top';
  top.textContent = formatPeerLine(selfSeat, m.t, state, mode);

  const left = document.createElement('div');
  left.className = 'peer-slot peer-slot--left';
  left.textContent = formatPeerLine(selfSeat, m.l, state, mode);

  const right = document.createElement('div');
  right.className = 'peer-slot peer-slot--right';
  right.textContent = formatPeerLine(selfSeat, m.r, state, mode);

  const center = document.createElement('div');
  center.className = 'peers-around-center';
  center.appendChild(centerEl);

  around.appendChild(top);
  around.appendChild(left);
  around.appendChild(center);
  around.appendChild(right);
  return around;
}

/** 「東X局」「N本场」「供托xM」同一行（M=立直棒根数） */
function buildKyokuRow(state) {
  const sticks = riichiStickCount(state.riichiPot);
  const row = document.createElement('div');
  row.className = 'wedge-kyoku-row';
  const segKyoku = document.createElement('span');
  segKyoku.className = 'wedge-kyoku-seg wedge-kyoku-main';
  segKyoku.textContent = `${state.kyokuLabel}局`;
  const segHonba = document.createElement('span');
  segHonba.className = 'wedge-kyoku-seg wedge-kyoku-honba';
  segHonba.textContent = `${state.honba}本场`;
  const segPot = document.createElement('span');
  segPot.className = 'wedge-kyoku-seg wedge-kyoku-pot';
  segPot.textContent = `供托x${sticks}`;
  row.appendChild(segKyoku);
  row.appendChild(segHonba);
  row.appendChild(segPot);
  return row;
}

function appendPeerModeToggle(stack, selfSeat) {
  const mode = peerModeBySeat[selfSeat] === 'diff' ? 'diff' : 'score';

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'peer-toggle';
  toggle.textContent = mode === 'diff' ? '显示持点' : '显示分差';
  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    peerModeBySeat[selfSeat] = peerModeBySeat[selfSeat] === 'diff' ? 'score' : 'diff';
    if (lastState) renderTable(lastState);
  });

  stack.appendChild(toggle);
}

function $(sel) {
  return document.querySelector(sel);
}

function updateSettleCenterMeta(state) {
  const el = $('#settle-center-meta');
  if (el && state) {
    const m = riichiStickCount(state.riichiPot);
    el.textContent = `${state.kyokuLabel}局 ${state.honba}本场 供托x${m}`;
  }
}

function updateWinnerPickUI() {
  const box = $('#winner-pick');
  if (!box || !lastState?.seats) return;
  lastState.seats.forEach((s) => {
    const span = box.querySelector(`[data-ws-lbl="${s.seat}"]`);
    if (span) span.textContent = `${s.wind}家`;
  });
  const dealerSeat = lastState.dealerSeat;
  box.querySelectorAll('input[name="winnerSeat"]').forEach((inp) => {
    const seat = Number(inp.value);
    const lbl = inp.closest('.winner-pick-lbl');
    if (!lbl) return;
    const hide = seat === dealerSeat;
    lbl.classList.toggle('hidden', hide);
    if (hide && inp.checked) inp.checked = false;
  });
  const ryu = $('#chk-ryu')?.checked;
  const dw = $('#chk-dealer-won')?.checked;
  const pot = lastState.riichiPot || 0;
  const need = settling && !ryu && !dw && pot > 0;
  box.classList.toggle('hidden', !need);

  const hintDealerPot = $('#hint-dealer-riichi-pot');
  if (hintDealerPot) {
    const showDealerPot = settling && !ryu && dw && pot > 0;
    hintDealerPot.classList.toggle('hidden', !showDealerPot);
  }
}

function winnerSeatReadyForSubmit() {
  const ryu = $('#chk-ryu')?.checked;
  const dw = $('#chk-dealer-won')?.checked;
  const pot = lastState?.riichiPot || 0;
  if (ryu || dw || pot <= 0) return true;
  return !!document.querySelector('input[name="winnerSeat"]:checked');
}

/** 结算界面：场供将归哪一物理席（与 settle 接口一致）；未选胡牌者时返回 null */
function riichiPotRecipientForDisplay() {
  if (!lastState || !settling) return null;
  if ($('#chk-ryu')?.checked) return null;
  const pot = lastState.riichiPot || 0;
  if (pot <= 0) return null;
  if ($('#chk-dealer-won')?.checked) return lastState.dealerSeat;
  const wr = document.querySelector('input[name="winnerSeat"]:checked');
  if (!wr) return null;
  return Number(wr.value);
}

function showSetup() {
  settling = false;
  $('#screen-setup').classList.remove('hidden');
  $('#screen-play').classList.add('hidden');
}

function showPlay() {
  $('#screen-setup').classList.add('hidden');
  $('#screen-play').classList.remove('hidden');
}

function enterSettleMode() {
  if (!lastState || lastState.status !== 'playing' || !gameId) return;
  settling = true;
  renderTable(lastState);
}

function cancelSettleMode() {
  if (!settling) return;
  settling = false;
  const r = $('#chk-ryu');
  const t = $('#chk-dealer-tenpai');
  const w = $('#chk-dealer-won');
  if (r) r.checked = false;
  if (t) t.checked = false;
  if (w) w.checked = false;
  document.querySelectorAll('input[name="winnerSeat"]').forEach((r) => {
    r.checked = false;
  });
  resetDeltas();
  if (lastState) renderTable(lastState);
}

function syncDeltaInputsFromArray() {
  for (let i = 0; i < 4; i++) {
    const el = document.getElementById(`delta-inp-${i}`);
    if (el) el.value = String(deltas[i]);
  }
}

function readDeltasFromInputs() {
  for (let i = 0; i < 4; i++) {
    const el = document.getElementById(`delta-inp-${i}`);
    if (!el) continue;
    const v = parseInt(el.value, 10);
    deltas[i] = Number.isFinite(v) ? v : 0;
  }
}

function renderDeltas() {
  readDeltasFromInputs();
  const sum = deltas.reduce((a, b) => a + b, 0);
  const pot = lastState?.riichiPot || 0;
  const potSeat = riichiPotRecipientForDisplay();
  const sumEl = $('#settle-sum-line');
  if (sumEl) {
    sumEl.textContent = `四家合计变动：${sum}`;
    sumEl.classList.toggle('ok', sum === 0);
    sumEl.classList.toggle('bad', sum !== 0);
  }
  for (let i = 0; i < 4; i++) {
    const show = document.getElementById(`settle-delta-show-${i}`);
    if (!show) continue;
    const bonus = potSeat === i ? pot : 0;
    const v = deltas[i] + bonus;
    show.textContent = `变动 ${v >= 0 ? '+' : ''}${v}`;
  }
  const finished = lastState?.status === 'finished';
  const btn = $('#btn-settle');
  if (btn) {
    btn.disabled =
      !settling || sum !== 0 || !gameId || finished || !winnerSeatReadyForSubmit();
  }
}

function resetDeltas() {
  deltas.fill(0);
  syncDeltaInputsFromArray();
  renderDeltas();
}

function buildSettleWedge(inner, state, seat) {
  const s = state.seats.find((x) => x.seat === seat);
  if (!s) return;

  const stack = document.createElement('div');
  stack.className = 'settle-stack';

  const title = document.createElement('div');
  title.className = 'settle-wind';
  title.textContent = `${s.wind}家${s.isDealer ? ' · 庄' : ''}`;

  const scoreLine = document.createElement('div');
  scoreLine.className = 'settle-score-line';
  scoreLine.textContent = `持点 ${s.score}`;

  const show = document.createElement('div');
  show.className = 'settle-delta-show';
  show.id = `settle-delta-show-${seat}`;

  const inp = document.createElement('input');
  inp.type = 'number';
  inp.step = '100';
  inp.className = 'delta-input settle-delta-input';
  inp.id = `delta-inp-${seat}`;
  inp.value = String(deltas[seat]);
  inp.addEventListener('input', () => {
    readDeltasFromInputs();
    renderDeltas();
  });

  const nudges = document.createElement('div');
  nudges.className = 'nudges nudges-compact';
  for (const a of NUDGE_AMOUNTS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'eb';
    b.textContent = (a > 0 ? '+' : '') + String(a);
    b.addEventListener('click', () => {
      readDeltasFromInputs();
      deltas[seat] += a;
      syncDeltaInputsFromArray();
      renderDeltas();
    });
    nudges.appendChild(b);
  }
  const clr = document.createElement('button');
  clr.type = 'button';
  clr.className = 'eb';
  clr.textContent = '清零';
  clr.addEventListener('click', () => {
    readDeltasFromInputs();
    deltas[seat] = 0;
    syncDeltaInputsFromArray();
    renderDeltas();
  });
  nudges.appendChild(clr);

  const core = document.createElement('div');
  core.className = 'settle-core';
  core.appendChild(title);
  core.appendChild(scoreLine);
  core.appendChild(show);
  core.appendChild(inp);
  core.appendChild(nudges);

  stack.appendChild(buildKyokuRow(state));
  stack.appendChild(buildPeersAround(core, seat, state));
  appendPeerModeToggle(stack, seat);
  inner.appendChild(stack);
}

function renderTable(state) {
  lastState = state;
  if (state.status === 'finished') settling = false;

  const table = $('#table');
  const playing = state.status === 'playing';
  const finished = state.status === 'finished';

  updateSettleCenterMeta(state);
  table.classList.toggle('is-settling', settling && playing);

  const btnMenu = $('#btn-menu');
  const settleCenter = $('#settle-center');
  const endScreen = $('#table-end-screen');

  if (finished) {
    if (btnMenu) btnMenu.classList.add('hidden');
    if (settleCenter) settleCenter.classList.add('hidden');
    if (endScreen) endScreen.classList.remove('hidden');
  } else if (settling && playing) {
    if (endScreen) endScreen.classList.add('hidden');
    if (btnMenu) btnMenu.classList.add('hidden');
    if (settleCenter) settleCenter.classList.remove('hidden');
  } else {
    if (endScreen) endScreen.classList.add('hidden');
    if (settleCenter) settleCenter.classList.add('hidden');
    if (btnMenu) btnMenu.classList.remove('hidden');
  }

  table.querySelectorAll('.wedge-inner').forEach((el) => {
    el.innerHTML = '';
  });

  if (finished) {
    state.seats.forEach((s) => {
      const inner = table.querySelector(`.wedge[data-seat="${s.seat}"] .wedge-inner`);
      if (!inner) return;
      const stack = document.createElement('div');
      stack.className = 'play-stack';
      const card = document.createElement('div');
      card.className = 'seat-card' + (s.isDealer ? ' dealer' : '');
      card.innerHTML = `
        <div class="rank">第${s.rank}位</div>
        ${s.riichi ? '<div class="riichi-badge">立直</div>' : '<div class="riichi-badge" style="visibility:hidden">立直</div>'}
        <div class="wind">${s.wind}家${s.isDealer ? ' · 庄' : ''}</div>
        <div class="score">${s.score}</div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'riichi-btn';
      btn.textContent = '立直';
      btn.disabled = true;
      card.appendChild(btn);
      stack.appendChild(buildKyokuRow(state));
      stack.appendChild(buildPeersAround(card, s.seat, state));
      appendPeerModeToggle(stack, s.seat);
      inner.appendChild(stack);
    });
  } else if (settling && playing) {
    state.seats.forEach((s) => {
      const inner = table.querySelector(`.wedge[data-seat="${s.seat}"] .wedge-inner`);
      if (!inner) return;
      buildSettleWedge(inner, state, s.seat);
    });
  } else {
    state.seats.forEach((s) => {
      const inner = table.querySelector(`.wedge[data-seat="${s.seat}"] .wedge-inner`);
      if (!inner) return;
      const stack = document.createElement('div');
      stack.className = 'play-stack';
      const card = document.createElement('div');
      card.className = 'seat-card' + (s.isDealer ? ' dealer' : '');
      card.innerHTML = `
        <div class="rank">第${s.rank}位</div>
        ${s.riichi ? '<div class="riichi-badge">立直</div>' : '<div class="riichi-badge" style="visibility:hidden">立直</div>'}
        <div class="wind">${s.wind}家${s.isDealer ? ' · 庄' : ''}</div>
        <div class="score">${s.score}</div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'riichi-btn';
      btn.textContent = '立直';
      btn.disabled = state.status !== 'playing' || s.riichi || s.score < 1000;
      btn.addEventListener('click', () => onRiichi(s.seat));
      card.appendChild(btn);
      stack.appendChild(buildKyokuRow(state));
      stack.appendChild(buildPeersAround(card, s.seat, state));
      appendPeerModeToggle(stack, s.seat);
      inner.appendChild(stack);
    });
  }

  updateWinnerPickUI();
  renderDeltas();
}

async function api(path, opts = {}) {
  const r = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || r.statusText);
  return data;
}

async function createGame(initialEastSeat) {
  const state = await api(API, {
    method: 'POST',
    body: JSON.stringify({ initialEastSeat }),
  });
  gameId = state.id;
  settling = false;
  resetDeltas();
  renderTable(state);
  showPlay();
}

async function onRiichi(seat) {
  if (!gameId || settling) return;
  speakRiichi();
  flashRiichiAnim();
  const state = await api(`${API}/${gameId}/riichi`, {
    method: 'POST',
    body: JSON.stringify({ seat }),
  });
  renderTable(state);
}

function speakRiichi() {
  const u = new SpeechSynthesisUtterance('立直');
  u.lang = 'zh-CN';
  u.rate = 1;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

function flashRiichiAnim() {
  const el = $('#riichi-overlay');
  el.classList.remove('hidden');
  el.setAttribute('aria-hidden', 'false');
  setTimeout(() => {
    el.classList.add('hidden');
    el.setAttribute('aria-hidden', 'true');
  }, 1100);
}

async function onSettle() {
  if (!gameId || !settling) return;
  readDeltasFromInputs();
  const isRyukyoku = $('#chk-ryu').checked;
  const dealerTenpai = $('#chk-dealer-tenpai').checked;
  const dealerWon = $('#chk-dealer-won').checked;
  const pot = lastState?.riichiPot || 0;
  let winnerSeat;
  if (!isRyukyoku && !dealerWon && pot > 0) {
    const wr = document.querySelector('input[name="winnerSeat"]:checked');
    if (!wr) {
      alert('请选择胡牌者（供托将自动加给该家）');
      return;
    }
    winnerSeat = Number(wr.value);
  }
  const body = {
    deltas: [...deltas],
    dealerWon,
    isRyukyoku,
    dealerTenpai,
  };
  if (dealerWon && !isRyukyoku && pot > 0 && lastState) {
    body.winnerSeat = lastState.dealerSeat;
  } else if (winnerSeat !== undefined) {
    body.winnerSeat = winnerSeat;
  }

  const state = await api(`${API}/${gameId}/settle`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  settling = false;
  $('#chk-ryu').checked = false;
  $('#chk-dealer-tenpai').checked = false;
  $('#chk-dealer-won').checked = false;
  document.querySelectorAll('input[name="winnerSeat"]').forEach((r) => {
    r.checked = false;
  });
  resetDeltas();
  renderTable(state);
}

function wire() {
  document.querySelectorAll('.pick-east').forEach((btn) => {
    btn.addEventListener('click', () => {
      const east = Number(btn.getAttribute('data-east'));
      createGame(east).catch((e) => alert(e.message));
    });
  });

  const menu = $('#btn-menu');
  if (menu) {
    menu.addEventListener('click', (e) => {
      e.stopPropagation();
      enterSettleMode();
    });
  }

  $('#btn-settle-cancel').addEventListener('click', () => cancelSettleMode());
  $('#btn-settle').addEventListener('click', () => onSettle().catch((e) => alert(e.message)));

  const chkRyu = $('#chk-ryu');
  const chkDealerTen = $('#chk-dealer-tenpai');
  if (chkDealerTen && chkRyu) {
    chkDealerTen.addEventListener('change', () => {
      if (chkDealerTen.checked) chkRyu.checked = true;
      updateWinnerPickUI();
      renderDeltas();
    });
    chkRyu.addEventListener('change', () => {
      if (!chkRyu.checked) chkDealerTen.checked = false;
      updateWinnerPickUI();
      renderDeltas();
    });
  }
  const chkDw = $('#chk-dealer-won');
  if (chkDw) {
    chkDw.addEventListener('change', () => {
      updateWinnerPickUI();
      renderDeltas();
    });
  }
  document.querySelectorAll('input[name="winnerSeat"]').forEach((r) => {
    r.addEventListener('change', () => renderDeltas());
  });

  $('#btn-new').addEventListener('click', () => {
    gameId = null;
    lastState = null;
    settling = false;
    showSetup();
  });

  renderDeltas();
}

wire();
