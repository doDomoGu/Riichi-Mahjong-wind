const WIND_NAMES = ['東', '南', '西', '北'];

/**
 * 前端牌桌物理席逆时针一圈（从下区席0起）：下→右→上→左 → 0, 3, 2, 1
 * 庄家在任一席时：其右手侧为南、对家为西、左手侧为北（东南西北逆时针）
 */
const PHYSICAL_CCW = [0, 3, 2, 1];

function nextDealerSeatCW(currentDealerSeat) {
  const i = PHYSICAL_CCW.indexOf(currentDealerSeat);
  return PHYSICAL_CCW[(i + 1) % 4];
}

/** 当前局的场风 + 局数（1-based） */
function kyokuLabel(kyokuIndex) {
  if (kyokuIndex <= 3) return { wind: '東', num: kyokuIndex + 1, raw: `東${kyokuIndex + 1}` };
  return { wind: '南', num: kyokuIndex - 3, raw: `南${kyokuIndex - 3}` };
}

function seatWindLabel(dealerSeat, seat) {
  const i = PHYSICAL_CCW.indexOf(seat);
  const j = PHYSICAL_CCW.indexOf(dealerSeat);
  return WIND_NAMES[(i - j + 4) % 4];
}

/** 同分同位：返回 1-based 名次数组 */
function rankPositions(scores) {
  const indexed = scores.map((s, i) => ({ s, i }));
  indexed.sort((a, b) => b.s - a.s);
  const ranks = new Array(4);
  let r = 1;
  for (let k = 0; k < 4; k++) {
    if (k > 0 && indexed[k].s < indexed[k - 1].s) {
      r = k + 1;
    }
    ranks[indexed[k].i] = r;
  }
  return ranks;
}

function assertDeltasBalance(deltas) {
  const sum = deltas.reduce((a, b) => a + b, 0);
  if (sum !== 0) {
    const err = new Error('分数变动之和须为 0');
    err.code = 'DELTA_SUM';
    throw err;
  }
}

/**
 * @param {object} state
 * @param {{ dealerWon: boolean, isRyukyoku: boolean, dealerTenpai: boolean }} hand
 */
function advanceAfterHand(state, hand) {
  const { dealerWon, isRyukyoku, dealerTenpai } = hand;
  const wasS4 = state.kyokuIndex === 7;

  if (isRyukyoku) {
    if (dealerTenpai) {
      // 流局庄家听牌：连庄，本场 +1，不换庄、不推进局数
      state.honba += 1;
    } else {
      // 流局庄家未听：换庄，局数 +1，本场清零
      state.honba = 0;
      state.dealerSeat = nextDealerSeatCW(state.dealerSeat);
      if (state.kyokuIndex < 7) state.kyokuIndex += 1;
      else state.status = 'finished';
    }
  } else {
    if (dealerWon) {
      state.honba += 1;
    } else {
      state.honba = 0;
      state.dealerSeat = nextDealerSeatCW(state.dealerSeat);
      if (state.kyokuIndex < 7) state.kyokuIndex += 1;
      else state.status = 'finished';
    }
  }

  if (wasS4) {
    const continues = dealerWon || (isRyukyoku && dealerTenpai);
    if (!continues) state.status = 'finished';
  }
}

function clearHandRiichi(state) {
  state.riichiFlags = [false, false, false, false];
}

module.exports = {
  kyokuLabel,
  seatWindLabel,
  rankPositions,
  assertDeltasBalance,
  advanceAfterHand,
  clearHandRiichi,
};
