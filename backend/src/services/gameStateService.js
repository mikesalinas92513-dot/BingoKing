const jackpotService = require("./jackpotService");
const CARD_NUMBERS = [
  [1, 55, 41, 59, 53, 36, 58, 46, 26, 57, 44, 18, 56, 43, 60],
  [3, 38, 19, 52, 35, 17, 49, 34, 15, 48, 29, 8, 40, 25, 54],
  [6, 30, 14, 42, 24, 13, 33, 23, 12, 32, 21, 9, 31, 20, 45],
  [2, 28, 10, 50, 27, 7, 47, 22, 5, 39, 16, 4, 37, 11, 51],
];

// Card numbers are maintained in row-major order:
//  0  1  2  3  4
//  5  6  7  8  9
// 10 11 12 13 14
//
// Frontend card payload arrays are column-major:
//  0  3  6  9 12
//  1  4  7 10 13
//  2  5  8 11 14
const LINE_MASKS_ROW_MAJOR = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // 0 line_1
  [1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1], // 1 line_2
  [1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1], // 2 line_3
  [1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1], // 3 line_4
  [1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1], // 4 line_5
  [1, 1, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0], // 5 line_6
  [1, 1, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0], // 6 line_7
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], // 7 line_8 (2L top+mid)
  [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // 8 line_8 (2L top+bot)
  [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // 9 line_8 (2L mid+bot)
  [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], // 10 line_11
  [1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0], // 11 line_12
  [0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1], // 12 line_13
  [1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1], // 13 line_14
  [0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1], // 14 line_15
  [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // 15 LINE_1
  [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], // 16 LINE_2
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // 17 LINE_3
];

const CARD_ROWS = 3;
const CARD_COLS = 5;
const CARD_ITEM_COUNT = CARD_ROWS * CARD_COLS;

function rowMajorToFrontendIndex(rowMajorIndex) {
  const row = Math.floor(rowMajorIndex / CARD_COLS);
  const col = rowMajorIndex % CARD_COLS;
  return col * CARD_ROWS + row;
}

function frontendToRowMajorIndex(frontendIndex) {
  const col = Math.floor(frontendIndex / CARD_ROWS);
  const row = frontendIndex % CARD_ROWS;
  return row * CARD_COLS + col;
}

function toFrontendOrder(values) {
  if (!Array.isArray(values) || values.length !== CARD_ITEM_COUNT) {
    return Array.isArray(values) ? values.slice() : [];
  }
  const out = new Array(CARD_ITEM_COUNT);
  for (let i = 0; i < CARD_ITEM_COUNT; i++) {
    out[rowMajorToFrontendIndex(i)] = values[i];
  }
  return out;
}

function toRowMajorOrder(values) {
  if (!Array.isArray(values) || values.length !== CARD_ITEM_COUNT) {
    return Array.isArray(values) ? values.slice() : [];
  }
  const out = new Array(CARD_ITEM_COUNT);
  for (let i = 0; i < CARD_ITEM_COUNT; i++) {
    out[frontendToRowMajorIndex(i)] = values[i];
  }
  return out;
}

function maskToLinePositions(mask) {
  const positions = [];
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === 1) positions.push(i);
  }
  return positions;
}

const LINE_DEFINITIONS_ROW_MAJOR = LINE_MASKS_ROW_MAJOR.map(maskToLinePositions);
const LINE_DEFINITIONS_FRONTEND = LINE_DEFINITIONS_ROW_MAJOR.map((line) =>
  line.map((pos) => rowMajorToFrontendIndex(pos))
);

// UI items read odds by line-id index, not by compact array order.
// Provide a dense line-id map so top pattern scores match the real site layout.
const BASE_ODDS_BY_LINE_ID = {
  0: 1500,
  1: 700,
  2: 700,
  3: 600,
  4: 300,
  5: 200,
  6: 100,
  7: 100,
  8: 100,
  9: 100,
  10: 45,
  11: 45,
  12: 13,
  13: 8,
  14: 3,
  // 1L item covers line IDs [15, 16, 17] in this scene.
  15: 3,
  16: 3,
  17: 3,
};
const MAX_LINE_ID = LINE_DEFINITIONS_ROW_MAJOR.length - 1;
const BASE_ODDS = Array.from(
  { length: MAX_LINE_ID + 1 },
  (_, lineId) => BASE_ODDS_BY_LINE_ID[lineId] ?? 0
);
const BASE_LINES_ROW_MAJOR = Array.from(
  { length: MAX_LINE_ID + 1 },
  (_, lineId) => (LINE_DEFINITIONS_ROW_MAJOR[lineId] || []).slice()
);
const BASE_LINES_FRONTEND = Array.from(
  { length: MAX_LINE_ID + 1 },
  (_, lineId) => (LINE_DEFINITIONS_FRONTEND[lineId] || []).slice()
);
const BET_RANGE = Array.from({ length: 15 }, (_, i) => (i + 1) * 5);
const SG_EXTRA_ID = "extra_game";
const SG_BONUS_ID = "bonus_game";
// Bonus mode must only start when BONUS patterns are actually matched.
// Top BONUS icons map to line_2, line_3, line_4.
const BONUS_TRIGGER_LINE_IDS = new Set([1, 2, 3]);
const EXTRA_SLOT_COUNT = 10;
const EXTRA_COST_WIN_DIVISOR_MULT = 2;
const EXTRA_COST_YELLOW_DIVISOR_MULT = 10;
const EXTRA_COST_GLOBAL_PRESSURE_DIVISOR_MULT = 12;
const EXTRA_COST_MAX_MULTIPLIER = 80;
const EXTRA_COST_ROUND_UNIT = 1;
const EXTRA_COST_PROGRESS_RATIOS = [1, 1.025, 1.05, 1.125, 1.2, 1.225, 1.375, 1.55, 2.15, 7.75];
const BONUS_REEL_COUNT = 4;
const BONUS_REEL_STRIP_LENGTH = 24;
const BONUS_SYMBOL_EXIT = 4;
// Real-site behavior target: bonus should not run too long.
// Force exit to main game after at most 5 spins.
const BONUS_MAX_SPINS = 5;
const BONUS_SYMBOL_WEIGHTS = [
  { symbol: 0, weight: 24 },
  { symbol: 1, weight: 22 },
  { symbol: 2, weight: 20 },
  { symbol: 3, weight: 18 },
  { symbol: BONUS_SYMBOL_EXIT, weight: 16 },
];
const BONUS_ODDS_TABLE = [
  [40, 250, 500],
  [25, 150, 400],
  [15, 90, 325],
  [10, 60, 250],
];

const sessions = new Map();

function makeRng(seed) {
  let x = seed >>> 0;
  return function next() {
    x += 0x6d2b79f5;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeBallSequence(round) {
  const arr = Array.from({ length: 60 }, (_, i) => i + 1);
  const rand = makeRng(1000 + round * 7919);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr.slice(0, 30);
}

function buildBingoTableStatus() {
  return { win: [], pre_win: [] };
}

function buildCard(id, numbers, openedSet, win = 0) {
  return {
    id,
    is_play: true,
    number: numbers.slice(),
    number_state: numbers.map((n) => (openedSet.has(n) ? 1 : 0)),
    number_score: numbers.map((n) => (openedSet.has(n) ? 15 : 0)),
    win_line: [],
    pre_win_line: [],
    win,
  };
}

function makeSession() {
  return {
    round: 0,
    entries: 16983,
    winning: 0,
    jpBet: 2,
    bet: 5,
    betRange: BET_RANGE.slice(),
    cardRange: [1, 2, 3, 4],
    playCard: CARD_NUMBERS.map(() => true),
    cardNumbers: CARD_NUMBERS.map((card) => card.slice()),
    lastBalls: makeBallSequence(0),
    extra: null,
    bonus: null,
    pendingBonus: false,
  };
}

function getSession(sessionKey) {
  if (!sessions.has(sessionKey)) sessions.set(sessionKey, makeSession());
  return sessions.get(sessionKey);
}

function resolveCid(cmdData, fallback = 0) {
  const cid = Number(cmdData?.cid);
  return Number.isFinite(cid) ? cid : fallback;
}

function normalizePlayCardFlags(playCard) {
  if (!Array.isArray(playCard)) return null;
  return CARD_NUMBERS.map((_, i) => Boolean(playCard[i]));
}

function normalizeCardNumbers(allCardNumber) {
  if (!Array.isArray(allCardNumber) || allCardNumber.length !== CARD_NUMBERS.length) return null;
  const normalized = [];
  for (let i = 0; i < allCardNumber.length; i++) {
    const srcCard = allCardNumber[i];
    if (!Array.isArray(srcCard) || srcCard.length !== CARD_NUMBERS[i].length) return null;
    const card = srcCard.map((n) => Number(n));
    if (card.some((n) => !Number.isFinite(n))) return null;
    normalized.push(toRowMajorOrder(card));
  }
  return normalized;
}

function applyClientSpinSettings(session, cmdData) {
  const nextBet = Number(cmdData?.bet);
  if (BET_RANGE.includes(nextBet)) session.bet = nextBet;

  const nextJpBet = Number(cmdData?.jp_bet);
  if (Number.isInteger(nextJpBet) && nextJpBet >= 0) session.jpBet = nextJpBet;

  const nextPlayCard = normalizePlayCardFlags(cmdData?.play_card);
  if (nextPlayCard) session.playCard = nextPlayCard;

  const nextCardNumbers = normalizeCardNumbers(cmdData?.all_card_number);
  if (nextCardNumbers) session.cardNumbers = nextCardNumbers;
}

function evaluateCardState(numbers, openedSet, bet, isPlay) {
  const numberState = numbers.map((n) => (openedSet.has(n) ? 1 : 0));
  const numberScore = numbers.map(() => 0);
  const winLine = [];
  const preWinLine = [];
  const preWinMissingPosByLine = new Map();
  const winPositions = new Set();
  let win = 0;

  if (!isPlay) {
    return {
      numberState: numberState.map(() => 0),
      numberScore,
      winLine,
      preWinLine,
      preWinMissingPosByLine,
      win,
    };
  }

  for (let lineId = 0; lineId <= MAX_LINE_ID; lineId++) {
    const line = BASE_LINES_ROW_MAJOR[lineId];
    if (!line || line.length === 0) continue;

    let openedCount = 0;
    let missingPos = -1;

    for (let i = 0; i < line.length; i++) {
      const pos = line[i];
      if (openedSet.has(numbers[pos])) {
        openedCount++;
      } else {
        missingPos = pos;
      }
    }

    if (openedCount === line.length) {
      winLine.push(lineId);
      win += BASE_ODDS[lineId] * bet;
      for (let i = 0; i < line.length; i++) {
        winPositions.add(line[i]);
      }
      continue;
    }

    if (openedCount === line.length - 1 && missingPos >= 0) {
      preWinLine.push(lineId);
      if (!preWinMissingPosByLine.has(lineId)) {
        preWinMissingPosByLine.set(lineId, new Set());
      }
      preWinMissingPosByLine.get(lineId).add(missingPos);
      numberScore[missingPos] += BASE_ODDS[lineId] * bet;
    }
  }

  // Matched pattern numbers should remain in WIN state (red) on card UI.
  for (const pos of winPositions) {
    numberState[pos] = 2; // WIN
    numberScore[pos] = 0;
  }

  for (let i = 0; i < numberState.length; i++) {
    if (numberState[i] === 0 && numberScore[i] > 0) {
      numberState[i] = 3; // LISTEN
    }
  }

  return { numberState, numberScore, winLine, preWinLine, preWinMissingPosByLine, win };
}

function buildCardPayload(id, numbers, isPlay, cardState) {
  return {
    id,
    is_play: Boolean(isPlay),
    number: toFrontendOrder(numbers),
    number_state: toFrontendOrder(cardState.numberState),
    number_score: toFrontendOrder(cardState.numberScore),
    win_line: cardState.winLine.slice(),
    pre_win_line: cardState.preWinLine.slice(),
    win: cardState.win,
  };
}

function evaluateRoundSnapshot(session, openedSet) {
  const winLineSet = new Set();
  const preWinByLine = new Map();

  const cards = session.cardNumbers.map((numbers, id) => {
    const isPlay = session.playCard[id] !== false;
    const cardState = evaluateCardState(numbers, openedSet, session.bet, isPlay);
    for (const lineId of cardState.winLine) winLineSet.add(lineId);
    for (const [lineId, missingPosSet] of cardState.preWinMissingPosByLine.entries()) {
      if (!preWinByLine.has(lineId)) preWinByLine.set(lineId, new Set());
      const agg = preWinByLine.get(lineId);
      for (const rowMajorPos of missingPosSet) {
        agg.add(rowMajorToFrontendIndex(rowMajorPos));
      }
    }
    return buildCardPayload(id, numbers, isPlay, cardState);
  });

  const preWin = Array.from(preWinByLine.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([id, posSet]) => ({ id, pos: Array.from(posSet).sort((a, b) => a - b) }));

  return {
    cards,
    bingoTableStatus: {
      win: Array.from(winLineSet).sort((a, b) => a - b),
      pre_win: preWin,
    },
  };
}

function computeSnapshotTotalWin(snapshot) {
  let total = 0;
  for (const card of snapshot.cards) total += Number(card.win || 0);
  return total;
}

function buildCardUpdate(snapshot, stepWin) {
  return {
    card: snapshot.cards,
    bingo_table_status: snapshot.bingoTableStatus,
    win: stepWin,
  };
}

function collectUnopenedNumbers(session, openedSet) {
  const out = [];
  const seen = new Set();
  for (let cardId = 0; cardId < session.cardNumbers.length; cardId++) {
    if (!session.playCard[cardId]) continue;
    const numbers = session.cardNumbers[cardId];
    for (const n of numbers) {
      if (openedSet.has(n)) continue;
      if (seen.has(n)) continue;
      seen.add(n);
      out.push(n);
    }
  }
  return out;
}

function getOpenCardCount(session) {
  return session.playCard.reduce((acc, enabled) => acc + (enabled ? 1 : 0), 0);
}

function getTotalBet(session) {
  return session.bet * getOpenCardCount(session);
}

function computeYellowScoreSum(snapshot) {
  return snapshot.cards.reduce((acc, card) => {
    if (!card.is_play || !Array.isArray(card.number_score) || !Array.isArray(card.number_state)) {
      return acc;
    }
    for (let i = 0; i < card.number_score.length; i++) {
      if (card.number_state[i] === 3) acc += Number(card.number_score[i]) || 0;
    }
    return acc;
  }, 0);
}

function computeBallYellowScore(snapshot, ballNumber) {
  let total = 0;
  for (const card of snapshot.cards) {
    if (!card.is_play) continue;
    const numbers = Array.isArray(card.number) ? card.number : [];
    const states = Array.isArray(card.number_state) ? card.number_state : [];
    const scores = Array.isArray(card.number_score) ? card.number_score : [];
    const limit = Math.min(numbers.length, states.length, scores.length);
    for (let i = 0; i < limit; i++) {
      if (numbers[i] === ballNumber && states[i] === 3) total += Number(scores[i]) || 0;
    }
  }
  return total;
}

function computeDynamicExtraBet(session, snapshot, totalWin, previousExtraBet = 0) {
  const totalBet = getTotalBet(session);
  const safeTotalWin = Math.max(0, Number(totalWin) || 0);
  const yellowScoreSum = computeYellowScoreSum(snapshot);
  const winDivisor = Math.max(1, totalBet * EXTRA_COST_WIN_DIVISOR_MULT);
  const yellowDivisor = Math.max(1, totalBet * EXTRA_COST_YELLOW_DIVISOR_MULT);
  const baseExtraBet =
    totalBet + Math.floor(safeTotalWin / winDivisor) + Math.floor(yellowScoreSum / yellowDivisor);

  const maxAllowed = totalBet * EXTRA_COST_MAX_MULTIPLIER;
  const cappedExtraBet = Math.min(baseExtraBet, maxAllowed);
  const roundedExtraBet =
    EXTRA_COST_ROUND_UNIT > 0
      ? Math.ceil(cappedExtraBet / EXTRA_COST_ROUND_UNIT) * EXTRA_COST_ROUND_UNIT
      : cappedExtraBet;
  return Math.max(previousExtraBet, roundedExtraBet);
}

function computeProgressiveExtraBet(totalBet, openedCount) {
  const idx = Math.max(0, Math.min(EXTRA_COST_PROGRESS_RATIOS.length - 1, openedCount));
  const ratio = EXTRA_COST_PROGRESS_RATIOS[idx];
  return Math.ceil(totalBet * ratio);
}

function shuffleInPlace(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

function pickBestCase(snapshot) {
  for (const card of snapshot.cards) {
    if (!card.is_play) continue;
    const state = card.number_state || [];
    for (let pos = 0; pos < state.length; pos++) {
      if (state[pos] === 3) return { id: card.id, pos };
    }
  }
  return { id: 0, pos: 0 };
}

function createExtraState(session, openedSet, snapshot, totalWin, nextSgId = "none") {
  const candidateNumbers = collectUnopenedNumbers(session, openedSet);
  // Randomize extra-spin draw order for this round.
  const rand = makeRng(700000 + session.round * 911 + session.entries * 13);
  shuffleInPlace(candidateNumbers, rand);
  const totalBet = getTotalBet(session);
  const curveInitBet = computeProgressiveExtraBet(totalBet, 0);
  const dynamicInitBet = computeDynamicExtraBet(session, snapshot, totalWin, 0);
  const initialExtraBet = Math.max(curveInitBet, dynamicInitBet);
  return {
    sgId: SG_EXTRA_ID,
    nextSgId,
    initialized: false,
    openedSet: new Set(openedSet),
    extraBalls: Array(EXTRA_SLOT_COUNT).fill(-1),
    candidateNumbers,
    snapshot,
    totalWin,
    extraBet: initialExtraBet,
    // Real-site EXTRA flow charges center EXTRA cost directly (JP side-bet is not added here).
    jpBet: 0,
  };
}

function takeExtraBall(extra, roundSeed) {
  if (extra.candidateNumbers.length > 0) return extra.candidateNumbers.shift();
  const rand = makeRng(900000 + roundSeed * 97 + extra.openedSet.size * 13);
  for (let i = 0; i < 200; i++) {
    const n = 1 + Math.floor(rand() * 60);
    if (!extra.openedSet.has(n)) return n;
  }
  return 1;
}

function buildFakeExtraBingoNumbers(extra, roundSeed) {
  const revealed = extra.extraBalls.slice();
  const used = new Set(revealed.filter((n) => Number.isFinite(n) && n > 0));

  for (let i = 0; i < revealed.length; i++) {
    if (revealed[i] !== -1) continue;

    let n = takeExtraBall(extra, roundSeed + i);
    let guard = 0;
    while (used.has(n) && guard < 120) {
      n = takeExtraBall(extra, roundSeed + i + guard + 1);
      guard++;
    }

    if (used.has(n)) {
      const rand = makeRng(990000 + roundSeed * 31 + i * 17);
      for (let k = 0; k < 200; k++) {
        const candidate = 1 + Math.floor(rand() * 60);
        if (!used.has(candidate)) {
          n = candidate;
          break;
        }
      }
    }

    used.add(n);
    revealed[i] = n;
  }

  return revealed;
}

function applyExtraSelection(session, cmdData, extra) {
  let slotPos = Number(cmdData?.pos);
  if (!Number.isInteger(slotPos) || slotPos < 0 || slotPos >= extra.extraBalls.length) {
    slotPos = extra.extraBalls.findIndex((n) => n === -1);
  }
  if (slotPos < 0) slotPos = extra.extraBalls.length - 1;

  // Extra spin result is server-randomized (ignore client requested bingo_number).
  const selectedBall = takeExtraBall(extra, session.round);
  const selectedBallYellowScore = computeBallYellowScore(extra.snapshot, selectedBall);

  extra.extraBalls[slotPos] = selectedBall;
  extra.openedSet.add(selectedBall);

  const snapshot = evaluateRoundSnapshot(session, extra.openedSet);
  const nextTotalWin = computeSnapshotTotalWin(snapshot);
  const stepWin = Math.max(0, nextTotalWin - extra.totalWin);

  extra.snapshot = snapshot;
  extra.totalWin = nextTotalWin;
  // Bonus patterns are often completed during EXTRA (not only in base 30 balls).
  // Once matched, keep bonus queued for SG chain when EXTRA ends/collects.
  if (hasBonusTrigger(snapshot)) {
    extra.nextSgId = SG_BONUS_ID;
  }

  const inputUseWin = Number(cmdData?.use_win);
  const chargeBet = Math.max(0, Number(extra.extraBet) || 0);
  const chargeJp = 0;
  extra.jpBet = 0;
  const totalBet = getTotalBet(session);
  const openedCount = extra.extraBalls.reduce((acc, n) => acc + (n !== -1 ? 1 : 0), 0);
  const curveTarget = computeProgressiveExtraBet(totalBet, openedCount);
  const globalPressureStep = Math.floor(
    computeYellowScoreSum(snapshot) / Math.max(1, totalBet * EXTRA_COST_GLOBAL_PRESSURE_DIVISOR_MULT)
  );
  const selectedBallStep = Math.floor(selectedBallYellowScore / Math.max(1, session.bet));
  const winStep = Math.floor(stepWin / Math.max(1, session.bet));
  const incrementalStep = Math.max(1, selectedBallStep, winStep, globalPressureStep);
  const incrementalTarget = chargeBet + incrementalStep;
  const dynamicTarget = computeDynamicExtraBet(session, snapshot, nextTotalWin, chargeBet);
  const maxAllowed = totalBet * EXTRA_COST_MAX_MULTIPLIER;
  extra.extraBet = Math.min(maxAllowed, Math.max(curveTarget, dynamicTarget, incrementalTarget));
  const maxUseWin = Math.min(extra.totalWin, chargeBet);
  const useWin = Math.min(Number.isFinite(inputUseWin) ? Math.max(0, inputUseWin) : 0, maxUseWin);
  const charge = Math.max(0, chargeBet + chargeJp - useWin);

  session.entries = Math.max(0, session.entries - charge + stepWin);
  session.winning = extra.totalWin;

  // Keep EXTRA active across multiple picks.
  // Ending on "no pre_win" can terminate after a single click depending on board state.
  // Real flow should continue until player collects or all extra slots are opened.
  const noSlotsLeft = extra.extraBalls.every((n) => n !== -1);
  const sgState = noSlotsLeft ? "end" : "process";

  return {
    sgState,
    stepWin,
    snapshot,
  };
}

function hasBonusTrigger(snapshot) {
  for (const card of snapshot.cards) {
    if (!card.is_play || !Array.isArray(card.win_line)) continue;
    for (const lineId of card.win_line) {
      if (BONUS_TRIGGER_LINE_IDS.has(lineId)) return true;
    }
  }
  return false;
}

function pickWeightedBonusSymbol(rand, includeExit = true) {
  const weights = includeExit
    ? BONUS_SYMBOL_WEIGHTS
    : BONUS_SYMBOL_WEIGHTS.filter((item) => item.symbol !== BONUS_SYMBOL_EXIT);
  let total = 0;
  for (const item of weights) total += item.weight;
  let cursor = rand() * total;
  for (const item of weights) {
    cursor -= item.weight;
    if (cursor <= 0) return item.symbol;
  }
  return weights[weights.length - 1].symbol;
}

function buildBonusReelStrip(seed) {
  const rand = makeRng(seed);
  const strips = [];
  for (let reel = 0; reel < BONUS_REEL_COUNT; reel++) {
    const strip = [];
    for (let i = 0; i < BONUS_REEL_STRIP_LENGTH; i++) {
      strip.push(pickWeightedBonusSymbol(rand, true));
    }
    if (!strip.includes(BONUS_SYMBOL_EXIT)) {
      const pos = Math.floor(rand() * strip.length);
      strip[pos] = BONUS_SYMBOL_EXIT;
    }
    strips.push(strip);
  }
  return strips;
}

function buildEmptyBonusLine() {
  return [
    Array(BONUS_REEL_COUNT).fill(0),
    Array(BONUS_REEL_COUNT).fill(0),
  ];
}

function buildBonusSpinOutcome(reelResult, bet) {
  const leftSymbol = reelResult[0];
  const rightSymbol = reelResult[BONUS_REEL_COUNT - 1];
  const leftLine = Array(BONUS_REEL_COUNT).fill(0);
  const rightLine = Array(BONUS_REEL_COUNT).fill(0);

  if (leftSymbol !== BONUS_SYMBOL_EXIT) {
    for (let i = 0; i < BONUS_REEL_COUNT; i++) {
      if (reelResult[i] === leftSymbol) leftLine[i] = 1;
    }
  }

  if (rightSymbol !== BONUS_SYMBOL_EXIT) {
    for (let i = 0; i < BONUS_REEL_COUNT; i++) {
      if (reelResult[i] === rightSymbol) rightLine[i] = 1;
    }
  }

  let leftCount = leftLine.reduce((acc, v) => acc + v, 0);
  let rightCount = rightLine.reduce((acc, v) => acc + v, 0);

  if (leftSymbol === rightSymbol) {
    rightLine.fill(0);
    rightCount = 0;
  }

  const leftMultiplier =
    leftSymbol !== BONUS_SYMBOL_EXIT && leftCount >= 2 && leftCount <= 4
      ? BONUS_ODDS_TABLE[leftSymbol]?.[leftCount - 2] || 0
      : 0;
  const rightMultiplier =
    rightSymbol !== BONUS_SYMBOL_EXIT && rightCount >= 2 && rightCount <= 4
      ? BONUS_ODDS_TABLE[rightSymbol]?.[rightCount - 2] || 0
      : 0;

  const bonusThisWin = leftMultiplier * bet + rightMultiplier * bet;
  const exitCount = reelResult.reduce((acc, symbol) => acc + (symbol === BONUS_SYMBOL_EXIT ? 1 : 0), 0);
  return {
    bonusThisWin,
    exitCount,
    bingoLine: [leftLine, rightLine],
  };
}

function enforceBonusExitResult(reelResult, rand) {
  const fixed = reelResult.slice();
  const exitPositions = [];

  for (let i = 0; i < fixed.length; i++) {
    if (fixed[i] === BONUS_SYMBOL_EXIT) exitPositions.push(i);
  }

  while (exitPositions.length < 2) {
    const pos = Math.floor(rand() * fixed.length);
    if (exitPositions.includes(pos)) continue;
    fixed[pos] = BONUS_SYMBOL_EXIT;
    exitPositions.push(pos);
  }

  return fixed;
}

function createBonusState(session, baseGameWin) {
  const seed = 510000 + session.round * 997 + session.entries * 13 + Math.max(0, Number(baseGameWin) || 0);
  const rand = makeRng(seed);
  return {
    sgId: SG_BONUS_ID,
    initialized: false,
    baseGameWin: Math.max(0, Number(baseGameWin) || 0),
    totalWin: Math.max(0, Number(baseGameWin) || 0),
    bonusThisWin: 0,
    bonusTotalWin: 0,
    spins: 0,
    reelStrip: buildBonusReelStrip(seed + 37),
    reelResult: Array.from({ length: BONUS_REEL_COUNT }, () => pickWeightedBonusSymbol(rand, false)),
    oddsTable: BONUS_ODDS_TABLE.map((row) => row.slice()),
    bingoLine: buildEmptyBonusLine(),
  };
}

function applyBonusSpin(session, bonus) {
  const rand = makeRng(
    520000 + session.round * 1613 + bonus.spins * 131 + session.entries * 7 + bonus.bonusTotalWin
  );
  const nextSpin = bonus.spins + 1;
  const hitSpinCap = nextSpin >= BONUS_MAX_SPINS;

  let reelResult = Array.from({ length: BONUS_REEL_COUNT }, () => pickWeightedBonusSymbol(rand, true));
  let outcome = buildBonusSpinOutcome(reelResult, session.bet);

  // Frontend exits bonus flow when 2 exit symbols are shown on the ending spin.
  if (hitSpinCap && outcome.exitCount < 2) {
    reelResult = enforceBonusExitResult(reelResult, rand);
    outcome = buildBonusSpinOutcome(reelResult, session.bet);
  }

  bonus.reelResult = reelResult;
  bonus.bingoLine = outcome.bingoLine;
  bonus.bonusThisWin = outcome.bonusThisWin;
  bonus.bonusTotalWin += outcome.bonusThisWin;
  bonus.totalWin = bonus.baseGameWin + bonus.bonusTotalWin;
  bonus.spins = nextSpin;

  session.entries = Math.max(0, session.entries + outcome.bonusThisWin);
  session.winning = bonus.totalWin;

  const shouldEnd = outcome.exitCount >= 2 || hitSpinCap;
  return { shouldEnd, outcome };
}

function buildJoinPayload(session, cid, cmdData = {}) {
  applyClientSpinSettings(session, cmdData);
  const openedSet = new Set(session.lastBalls);
  const snapshot = evaluateRoundSnapshot(session, openedSet);
  const jpFeature = [{ id: "jp", data: { jackpot: jackpotService.getCenterJackpotValue() } }];

  return {
    cid,
    ratio: 1,
    max_balance: 999999,
    min_balance: 1,
    jp_bet: session.jpBet,
    jp_info: jackpotService.buildJpValuePayload(),
    bet_range: session.betRange.slice(),
    card_range: session.cardRange.slice(),
    player_info: {
      entries: session.entries,
      winning: session.winning,
      winnings: session.winning,
    },
    bingo_table: {
      odds: BASE_ODDS.slice(),
      line: BASE_LINES_FRONTEND.map((line) => line.slice()),
    },
    sg_id: "none",
    total_win: 0,
    bet: session.bet,
    bingo_number: session.lastBalls.slice(),
    extra_bingo_number: [],
    fake_extra_bingo_number: [],
    card: snapshot.cards,
    bingo_table_status: snapshot.bingoTableStatus,
    feature: jpFeature,
    play: { feature: jpFeature },
  };
}

function buildPlayPayload(session, cid, cmdData = {}) {
  applyClientSpinSettings(session, cmdData);

  const nextRound = session.round + 1;
  const balls = makeBallSequence(nextRound);
  const openedSet = new Set();
  const seenWinLineByCard = session.cardNumbers.map(() => new Set());
  const snapshots = [];
  let totalWin = 0;

  for (let i = 0; i < balls.length; i++) {
    openedSet.add(balls[i]);
    const snapshot = evaluateRoundSnapshot(session, openedSet);
    let stepWin = 0;

    snapshot.cards.forEach((card, cardId) => {
      if (!card.is_play) return;
      const seen = seenWinLineByCard[cardId];
      for (const lineId of card.win_line) {
        if (seen.has(lineId)) continue;
        seen.add(lineId);
        stepWin += BASE_ODDS[lineId] * session.bet;
      }
    });

    totalWin += stepWin;
    snapshots.push({
      card: snapshot.cards,
      bingo_table_status: snapshot.bingoTableStatus,
      win: stepWin,
    });
  }

  const finalSnapshot = snapshots.length
    ? {
      cards: snapshots[snapshots.length - 1].card,
      bingoTableStatus: snapshots[snapshots.length - 1].bingo_table_status,
    }
    : evaluateRoundSnapshot(session, openedSet);
  const totalBet = getTotalBet(session);
  const jackpotSpin = jackpotService.spin(totalBet, session.jpBet);
  if (jackpotSpin.hit) {
    totalWin += jackpotSpin.hit.payout;
  }

  const hasMatchedPattern = finalSnapshot.cards.some(
    (card) => card.is_play && Array.isArray(card.win_line) && card.win_line.length > 0
  );
  const hasBonusPattern = hasBonusTrigger(finalSnapshot);
  const yellowScoreSum = computeYellowScoreSum(finalSnapshot);
  const hasHighYellowScore = yellowScoreSum > totalBet * 4;
  const shouldStartExtra = hasMatchedPattern || hasHighYellowScore;

  // Deduct bet before affordability check so entries reflects the real post-round balance.
  const entriesAfterBet = Math.max(0, session.entries - totalBet - session.jpBet + totalWin);

  let sgId = "none";
  session.pendingBonus = hasBonusPattern;
  if (shouldStartExtra) {
    const nextSgId = hasBonusPattern ? SG_BONUS_ID : "none";
    const extraState = createExtraState(session, openedSet, finalSnapshot, totalWin, nextSgId);
    const canAffordFirstBall = (entriesAfterBet + totalWin) >= extraState.extraBet;
    if (canAffordFirstBall) {
      session.extra = extraState;
      session.bonus = null;
      sgId = SG_EXTRA_ID;
    } else if (hasBonusPattern) {
      session.extra = null;
      session.bonus = createBonusState(session, totalWin);
      session.pendingBonus = false;
      sgId = SG_BONUS_ID;
    } else {
      session.extra = null;
      session.bonus = null;
      session.pendingBonus = false;
    }
  } else if (hasBonusPattern) {
    session.extra = null;
    session.bonus = createBonusState(session, totalWin);
    session.pendingBonus = false;
    sgId = SG_BONUS_ID;
  } else {
    session.extra = null;
    session.bonus = null;
    session.pendingBonus = false;
  }

  session.entries = entriesAfterBet;
  session.winning = totalWin;
  session.round = nextRound;
  session.lastBalls = balls;
  const jpFeature = [{ id: "jp", data: { jackpot: jackpotService.getCenterJackpotValue() } }];

  return {
    cid,
    win_type: totalWin > 0 ? 1 : 0,
    total_win: totalWin,
    sg_id: sgId,
    jackpot_win: jackpotSpin.hit
      ? {
        tier: jackpotSpin.hit.tier,
        type: jackpotSpin.hit.type,
        payout: jackpotSpin.hit.payout,
      }
      : null,
    jp_info: jackpotService.buildJpValuePayload(),
    player_info: {
      entries: session.entries,
      winning: session.winning,
      winnings: session.winning,
    },
    // BingoKing runtime reads these fields from package root (not nested under "play").
    bingo_number: balls,
    card_update_sequence: snapshots,
    feature: jpFeature,
    // Keep a nested copy for compatibility with any alternate parsers.
    play: {
      bingo_number: balls,
      card_update_sequence: snapshots,
      feature: jpFeature,
    },
  };
}

function buildSgPlayPayload(session, cid, cmdData = {}) {
  function isTruthyFlag(value) {
    if (value === true) return true;
    if (typeof value === "number") return Number.isFinite(value) && value !== 0;
    if (typeof value === "string") {
      const v = value.trim().toLowerCase();
      return v === "1" || v === "true" || v === "yes" || v === "y" || v === "on";
    }
    return false;
  }

  const sgId = String(cmdData?.sg_id || "");
  const normalizedSgId =
    sgId === "extra" ? SG_EXTRA_ID : sgId === "bonus" ? SG_BONUS_ID : sgId;

  const extra = session.extra;
  const isExtraRequest = Boolean(extra) && (!normalizedSgId || normalizedSgId === extra.sgId);

  if (isExtraRequest) {
    if (!extra.initialized) {
      // If the player cannot afford even the first ball, skip the extra game entirely.
      const canAffordInit = (session.entries + extra.totalWin) >= extra.extraBet;
      if (!canAffordInit) {
        const nextSgId = extra.nextSgId || "none";
        const fakeExtra = buildFakeExtraBingoNumbers(extra, session.round);
        const payload = {
          cid,
          sg_id: extra.sgId,
          sg_state: "end",
          next_sg_id: nextSgId,
          jp_bet: 0,
          extra_bet: extra.extraBet,
          win_type: extra.totalWin > 0 ? 1 : 0,
          total_win: extra.totalWin,
          player_info: {
            entries: session.entries,
            winning: session.winning,
            winnings: session.winning,
          },
          extra_bingo_number: extra.extraBalls.slice(),
          fake_extra_bingo_number: fakeExtra,
          card_update: buildCardUpdate(extra.snapshot, 0),
          best_case: pickBestCase(extra.snapshot),
        };
        session.extra = null;
        if (nextSgId === SG_BONUS_ID) {
          session.bonus = createBonusState(session, session.winning);
          session.pendingBonus = false;
        }
        return payload;
      }

      extra.initialized = true;
      return {
        cid,
        sg_id: extra.sgId,
        sg_state: "init",
        jp_bet: extra.jpBet,
        extra_bet: extra.extraBet,
        total_win: extra.totalWin,
        extra_bingo_number: extra.extraBalls.slice(),
        player_info: {
          entries: session.entries,
          winning: session.winning,
          winnings: session.winning,
        },
        best_case: pickBestCase(extra.snapshot),
      };
    }

    const isCollect = isTruthyFlag(cmdData?.is_collect);

    // Force-collect when the player cannot afford the next extra ball.
    // Affordable means: entries + accumulated winnings >= extra_bet.
    const canAffordExtra = (session.entries + extra.totalWin) >= extra.extraBet;

    if (isCollect || !canAffordExtra) {
      const collectExtraBet = Number(cmdData?.extra_bet);
      const outExtraBet = Number.isFinite(collectExtraBet) ? Math.max(0, collectExtraBet) : extra.extraBet;
      const outJpBet = 0;
      const nextSgId = extra.nextSgId || "none";
      const fakeExtra = buildFakeExtraBingoNumbers(extra, session.round);
      const payload = {
        cid,
        sg_id: extra.sgId,
        sg_state: "end",
        next_sg_id: nextSgId,
        jp_bet: outJpBet,
        extra_bet: outExtraBet,
        win_type: extra.totalWin > 0 ? 1 : 0,
        total_win: extra.totalWin,
        player_info: {
          entries: session.entries,
          winning: session.winning,
          winnings: session.winning,
        },
        extra_bingo_number: extra.extraBalls.slice(),
        fake_extra_bingo_number: fakeExtra,
        // Keep collect-end payload shape close to normal end payload so frontend
        // won't freeze even if its local IsCollect flag differs.
        card_update: buildCardUpdate(extra.snapshot, 0),
        best_case: pickBestCase(extra.snapshot),
      };
      session.extra = null;
      if (nextSgId === SG_BONUS_ID) {
        session.bonus = createBonusState(session, session.winning);
        session.pendingBonus = false;
      }
      return payload;
    }

    const applied = applyExtraSelection(session, cmdData, extra);
    const nextSgId = applied.sgState === "end" ? extra.nextSgId || "none" : "none";
    const payload = {
      cid,
      sg_id: extra.sgId,
      sg_state: applied.sgState,
      next_sg_id: nextSgId,
      jp_bet: extra.jpBet,
      extra_bet: extra.extraBet,
      win_type: extra.totalWin > 0 ? 1 : 0,
      total_win: extra.totalWin,
      player_info: {
        entries: session.entries,
        winning: session.winning,
        winnings: session.winning,
      },
      extra_bingo_number: extra.extraBalls.slice(),
      card_update: buildCardUpdate(applied.snapshot, applied.stepWin),
      best_case: pickBestCase(applied.snapshot),
    };

    if (applied.sgState === "end") {
      payload.fake_extra_bingo_number = buildFakeExtraBingoNumbers(extra, session.round);
      session.extra = null;
      if (nextSgId === SG_BONUS_ID) {
        session.bonus = createBonusState(session, session.winning);
        session.pendingBonus = false;
      }
    }

    return payload;
  }

  let bonus = session.bonus;
  if (!bonus && normalizedSgId === SG_BONUS_ID && session.pendingBonus) {
    bonus = createBonusState(session, session.winning);
    session.bonus = bonus;
    session.pendingBonus = false;
  }

  const isBonusRequest = Boolean(bonus) && (!normalizedSgId || normalizedSgId === bonus.sgId);
  if (isBonusRequest) {
    if (!bonus.initialized) {
      bonus.initialized = true;
      return {
        cid,
        sg_id: bonus.sgId,
        sg_state: "init",
        bonus_this_win: bonus.bonusThisWin,
        bonus_total_win: bonus.bonusTotalWin,
        total_win: bonus.totalWin,
        player_info: {
          entries: session.entries,
          winning: session.winning,
          winnings: session.winning,
        },
        reel_strip: bonus.reelStrip.map((strip) => strip.slice()),
        reel_result: bonus.reelResult.slice(),
        odds_table: bonus.oddsTable.map((row) => row.slice()),
      };
    }

    const applied = applyBonusSpin(session, bonus);
    const sgState = applied.shouldEnd ? "end" : "process";
    const payload = {
      cid,
      sg_id: bonus.sgId,
      sg_state: sgState,
      next_sg_id: "none",
      win_type: bonus.totalWin > 0 ? 1 : 0,
      total_win: bonus.totalWin,
      bonus_this_win: bonus.bonusThisWin,
      bonus_total_win: bonus.bonusTotalWin,
      reel_result: bonus.reelResult.slice(),
      bingo_line: bonus.bingoLine.map((line) => line.slice()),
      player_info: {
        entries: session.entries,
        winning: session.winning,
        winnings: session.winning,
      },
    };

    if (sgState === "end") {
      payload.game_win = bonus.baseGameWin;
      session.bonus = null;
      session.pendingBonus = false;
    }

    return payload;
  }

  return {
    cid,
    sg_id: normalizedSgId || "none",
    sg_state: "end",
    next_sg_id: "none",
    jp_bet: 0,
    extra_bet: 0,
    bonus_this_win: 0,
    bonus_total_win: 0,
    win_type: session.winning > 0 ? 1 : 0,
    total_win: session.winning,
    player_info: {
      entries: session.entries,
      winning: session.winning,
      winnings: session.winning,
    },
    extra_bingo_number: [],
    fake_extra_bingo_number: [],
    reel_result: [],
    bingo_line: buildEmptyBonusLine(),
  };
}

function buildSgPlayPayloadLegacy(session, cid) {
  return {
    cid,
    sg_state: 0,
    next_sg_id: "none",
    total_win: 0,
    player_info: {
      entries: session.entries,
      winning: session.winning,
      winnings: session.winning,
    },
  };
}

function buildDefaultPayload(session, cid) {
  return {
    cid,
    err_code: 0,
    status: 0,
    message: "ok",
    player_info: {
      entries: session.entries,
      winning: session.winning,
      winnings: session.winning,
    },
  };
}

module.exports = {
  getSession,
  resolveCid,
  buildJoinPayload,
  buildPlayPayload,
  buildSgPlayPayload,
  buildSgPlayPayloadLegacy,
  buildDefaultPayload,
};



