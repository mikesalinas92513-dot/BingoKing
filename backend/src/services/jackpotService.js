"use strict";

const JP_TYPE = Object.freeze({
  GRAND: 0,
  MAJOR: 1,
  MINOR: 2,
  MINI: 3,
});

const INITIAL_POOLS = Object.freeze({
  grand: 55114,
  major: 21034,
  minor: 12761,
  mini: 3669,
});

const CONTRIBUTION_WEIGHTS = Object.freeze({
  grand: 0.46,
  major: 0.29,
  minor: 0.17,
  mini: 0.08,
});

const HIT_BASE_CHANCE_PER_MILLION = Object.freeze({
  grand: 1,
  major: 4,
  minor: 14,
  mini: 80,
});

// Probability (0–1) that a given spin actually contributes to the jackpot pools.
// 0.1 = only 1 in 10 spins increases the jackpot values.
const CONTRIBUTE_CHANCE = 0.1;

const state = {
  pools: { ...INITIAL_POOLS },
  centerJackpot: 26622,
};

function toSafeInt(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.floor(n));
}

function getBetScale(totalBet) {
  return Math.max(1, Math.floor(toSafeInt(totalBet) / 20));
}

function splitContribution(totalContribution) {
  const total = Math.max(0, toSafeInt(totalContribution));
  if (total === 0) {
    return { grand: 0, major: 0, minor: 0, mini: 0 };
  }

  const grand = Math.max(1, Math.floor(total * CONTRIBUTION_WEIGHTS.grand));
  const major = Math.max(1, Math.floor(total * CONTRIBUTION_WEIGHTS.major));
  const minor = Math.max(1, Math.floor(total * CONTRIBUTION_WEIGHTS.minor));
  const used = grand + major + minor;
  const mini = Math.max(1, total - used);

  return { grand, major, minor, mini };
}

function contribute(totalBet, jpBet) {
  const safeTotalBet = toSafeInt(totalBet);
  const safeJpBet = toSafeInt(jpBet);
  const contribution = Math.max(1, safeJpBet + Math.floor(safeTotalBet * 0.05));
  const split = splitContribution(contribution);

  state.pools.grand += split.grand;
  state.pools.major += split.major;
  state.pools.minor += split.minor;
  state.pools.mini += split.mini;

  // Center jackpot (middle black bar) progresses independently in local mode.
  state.centerJackpot += Math.max(1, safeJpBet + Math.floor(safeTotalBet * 0.02));
}

function rollHit(totalBet) {
  const betScale = getBetScale(totalBet);
  const roll = Math.floor(Math.random() * 1_000_000);

  const grandChance = HIT_BASE_CHANCE_PER_MILLION.grand * betScale;
  const majorChance = HIT_BASE_CHANCE_PER_MILLION.major * betScale;
  const minorChance = HIT_BASE_CHANCE_PER_MILLION.minor * betScale;
  const miniChance = HIT_BASE_CHANCE_PER_MILLION.mini * betScale;

  if (roll < grandChance) return "grand";
  if (roll < grandChance + majorChance) return "major";
  if (roll < grandChance + majorChance + minorChance) return "minor";
  if (roll < grandChance + majorChance + minorChance + miniChance) return "mini";
  return null;
}

function resetPool(tier) {
  const base = INITIAL_POOLS[tier] || 0;
  const bump = Math.floor(Math.random() * 120);
  state.pools[tier] = base + bump;
}

function toJpType(tier) {
  if (tier === "grand") return JP_TYPE.GRAND;
  if (tier === "major") return JP_TYPE.MAJOR;
  if (tier === "minor") return JP_TYPE.MINOR;
  return JP_TYPE.MINI;
}

function spin(totalBet, jpBet) {
  if (Math.random() < CONTRIBUTE_CHANCE) {
    contribute(totalBet, jpBet);
  }

  const tier = rollHit(totalBet);
  if (!tier) {
    return {
      hit: null,
      pools: getPools(),
    };
  }

  const payout = toSafeInt(state.pools[tier]);
  resetPool(tier);

  return {
    hit: {
      tier,
      type: toJpType(tier),
      payout,
    },
    pools: getPools(),
  };
}

function getPools() {
  return {
    grand: toSafeInt(state.pools.grand),
    major: toSafeInt(state.pools.major),
    minor: toSafeInt(state.pools.minor),
    mini: toSafeInt(state.pools.mini),
  };
}

function getCenterJackpotValue() {
  return toSafeInt(state.centerJackpot, 26622);
}

function buildJpValuePayload() {
  const pools = getPools();
  return {
    jp_rate: 1,
    exchange_rate: 1,
    jp0: pools.grand,
    jp1: pools.major,
    jp2: pools.minor,
    jp3: pools.mini,
    0: pools.grand,
    1: pools.major,
    2: pools.minor,
    3: pools.mini,
    jackpot: getCenterJackpotValue(),
  };
}

function buildReqAckPayload(cmdData = {}) {
  const machine =
    String(cmdData.machine || cmdData.machine_id || cmdData.kiosk_id || "1128");
  const jpSerial =
    String(cmdData.JPSerialID || cmdData.jp_serial_id || `local-${Date.now()}`);

  return {
    machine,
    JPSerialID: jpSerial,
  };
}

module.exports = {
  JP_TYPE,
  spin,
  getPools,
  getCenterJackpotValue,
  buildJpValuePayload,
  buildReqAckPayload,
};
