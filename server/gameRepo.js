const { v4: uuidv4 } = require('uuid');
const { query } = require('./db');

function rowToState(row) {
  const scores = typeof row.scores === 'string' ? JSON.parse(row.scores) : row.scores;
  const riichiFlags =
    typeof row.riichi_flags === 'string' ? JSON.parse(row.riichi_flags) : row.riichi_flags;
  return {
    id: row.id,
    status: row.status,
    dealerSeat: row.dealer_seat,
    kyokuIndex: row.kyoku_index,
    honba: row.honba,
    riichiPot: row.riichi_pot,
    scores,
    riichiFlags,
    initialEastSeat: row.initial_east_seat,
  };
}

async function createGame(initialEastSeat) {
  const id = uuidv4();
  const scores = [25000, 25000, 25000, 25000];
  const riichiFlags = [false, false, false, false];
  await query(
    `INSERT INTO games (id, status, dealer_seat, kyoku_index, honba, riichi_pot, scores, riichi_flags, initial_east_seat)
     VALUES (?, 'playing', ?, 0, 0, 0, ?, ?, ?)`,
    [id, initialEastSeat, JSON.stringify(scores), JSON.stringify(riichiFlags), initialEastSeat],
  );
  await query(`INSERT INTO game_events (game_id, event_type, payload) VALUES (?, 'create', ?)`, [
    id,
    JSON.stringify({ initialEastSeat }),
  ]);
  return getGame(id);
}

async function getGame(id) {
  const rows = await query(`SELECT * FROM games WHERE id = ? LIMIT 1`, [id]);
  if (!rows.length) return null;
  return rowToState(rows[0]);
}

async function saveGame(state) {
  await query(
    `UPDATE games SET status=?, dealer_seat=?, kyoku_index=?, honba=?, riichi_pot=?, scores=?, riichi_flags=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    [
      state.status,
      state.dealerSeat,
      state.kyokuIndex,
      state.honba,
      state.riichiPot,
      JSON.stringify(state.scores),
      JSON.stringify(state.riichiFlags),
      state.id,
    ],
  );
}

async function logEvent(gameId, eventType, payload) {
  await query(`INSERT INTO game_events (game_id, event_type, payload) VALUES (?, ?, ?)`, [
    gameId,
    eventType,
    payload ? JSON.stringify(payload) : null,
  ]);
}

module.exports = { createGame, getGame, saveGame, logEvent, rowToState };
