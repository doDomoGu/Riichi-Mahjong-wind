const express = require('express');
const {
  assertDeltasBalance,
  advanceAfterHand,
  clearHandRiichi,
  rankPositions,
  kyokuLabel,
  seatWindLabel,
} = require('../gameLogic');
const { createGame, getGame, saveGame, logEvent } = require('../gameRepo');

const router = express.Router();

function enrich(state) {
  const ranks = rankPositions(state.scores);
  const ky = kyokuLabel(state.kyokuIndex);
  const seats = [0, 1, 2, 3].map((i) => ({
    seat: i,
    score: state.scores[i],
    rank: ranks[i],
    wind: seatWindLabel(state.dealerSeat, i),
    riichi: !!state.riichiFlags[i],
    isDealer: i === state.dealerSeat,
  }));
  return {
    ...state,
    kyokuLabel: ky.raw,
    kyokuWind: ky.wind,
    kyokuNum: ky.num,
    seats,
  };
}

router.post('/', async (req, res) => {
  try {
    const initialEastSeat = Number(req.body?.initialEastSeat);
    if (!Number.isInteger(initialEastSeat) || initialEastSeat < 0 || initialEastSeat > 3) {
      return res.status(400).json({ error: 'initialEastSeat 须为 0-3 的整数' });
    }
    const state = await createGame(initialEastSeat);
    res.status(201).json(enrich(state));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message || '创建对局失败' });
  }
});

router.get('/:id', async (req, res) => {
  const state = await getGame(req.params.id);
  if (!state) return res.status(404).json({ error: '对局不存在' });
  res.json(enrich(state));
});

router.post('/:id/riichi', async (req, res) => {
  try {
    const seat = Number(req.body?.seat);
    if (!Number.isInteger(seat) || seat < 0 || seat > 3) {
      return res.status(400).json({ error: 'seat 须为 0-3' });
    }
    const state = await getGame(req.params.id);
    if (!state) return res.status(404).json({ error: '对局不存在' });
    if (state.status !== 'playing') return res.status(400).json({ error: '对局已结束' });
    if (state.riichiFlags[seat]) return res.status(400).json({ error: '该席本局已立直' });
    if (state.scores[seat] < 1000) return res.status(400).json({ error: '点数不足 1000' });

    state.scores[seat] -= 1000;
    state.riichiPot += 1000;
    state.riichiFlags[seat] = true;
    await saveGame(state);
    await logEvent(state.id, 'riichi', { seat });
    res.json(enrich(state));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message || '立直失败' });
  }
});

router.post('/:id/settle', async (req, res) => {
  try {
    const deltas = req.body?.deltas;
    const dealerWon = !!req.body?.dealerWon;
    let isRyukyoku = !!req.body?.isRyukyoku;
    const dealerTenpai = !!req.body?.dealerTenpai;
    /** 流局庄家听牌：只连庄加本场，不换庄；须按流局分支处理（未勾选「流局」时也视为流局） */
    if (dealerTenpai && !dealerWon) isRyukyoku = true;

    if (!Array.isArray(deltas) || deltas.length !== 4 || !deltas.every((n) => Number.isFinite(n))) {
      return res.status(400).json({ error: 'deltas 须为长度 4 的数字数组' });
    }
    assertDeltasBalance(deltas);

    const state = await getGame(req.params.id);
    if (!state) return res.status(404).json({ error: '对局不存在' });
    if (state.status !== 'playing') return res.status(400).json({ error: '对局已结束' });

    for (let i = 0; i < 4; i++) state.scores[i] += deltas[i];

    let riichiPotRecipient;

    if (isRyukyoku) {
      // 流局：立直供托保留在桌上，不因本局结算清零
    } else {
      const pot = state.riichiPot;
      if (pot > 0) {
        let winnerSeat;
        if (dealerWon) {
          // 庄家胡：场供全部归庄家，与请求体 winnerSeat 无关
          winnerSeat = state.dealerSeat;
        } else {
          const ws = Number(req.body?.winnerSeat);
          if (Number.isInteger(ws) && ws >= 0 && ws <= 3) {
            winnerSeat = ws;
          } else {
            return res.status(400).json({
              error: '场上有供托且非庄家胡时，请在请求体中指定胡牌者座位 winnerSeat（0–3）。供托将自动加至该家得分（分数变动请勿重复计入全场供托）。',
            });
          }
        }
        state.scores[winnerSeat] += pot;
        riichiPotRecipient = winnerSeat;
      }
      state.riichiPot = 0;
    }
    clearHandRiichi(state);

    advanceAfterHand(state, { dealerWon, isRyukyoku, dealerTenpai });

    await saveGame(state);
    await logEvent(state.id, 'settle', {
      deltas,
      dealerWon,
      isRyukyoku,
      dealerTenpai,
      winnerSeat: riichiPotRecipient,
    });
    res.json(enrich(state));
  } catch (e) {
    if (e.code === 'DELTA_SUM') {
      return res.status(400).json({ error: e.message });
    }
    console.error(e);
    res.status(500).json({ error: e.message || '结算失败' });
  }
});

module.exports = router;
