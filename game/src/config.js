// Every tuning number and colour for SCRAP CLASH in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. Times are seconds, distances are logical pixels, damage is health points.

export const FIELD = { width: 1280, height: 720, groundY: 620 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds in a round, and rounds a fighter must win to take the match. */
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;

export const FIGHTER = {
  maxHp: 100,
  meterMax: 100,
  gravity: 2800,
  jumpVelocity: 1020,
  walkSpeedBolt: 300,
  walkSpeedSprocket: 365,
  bodyWidthBolt: 86,
  bodyWidthSprocket: 66,
  bodyHeightBolt: 148,
  bodyHeightSprocket: 162,
  /** How far apart the fighters stand when a round starts, and their start x positions. */
  startGap: 340,
  startX1: 320,
  startX2: 960,
};

/**
 * One move's numbers. range is the reach from the attacker's front edge, in pixels.
 * startup/active/recovery are seconds; hitstun/blockstun are seconds on the victim;
 * knockback is px/s of shove; chip is the damage a block still takes; step is the forward
 * speed while the move runs; meter is the meter gained by landing it.
 */
export const MOVES = {
  jab: {
    range: 78, damage: 6, startup: 0.07, active: 0.06, recovery: 0.13,
    hitstun: 0.26, blockstun: 0.12, knockback: 130, chip: 1, step: 0, meter: 8,
  },
  hook: {
    range: 100, damage: 10, startup: 0.13, active: 0.07, recovery: 0.20,
    hitstun: 0.32, blockstun: 0.15, knockback: 220, chip: 2, step: 0, meter: 10,
  },
  lunge: {
    range: 165, damage: 14, startup: 0.20, active: 0.09, recovery: 0.30,
    hitstun: 0.40, blockstun: 0.18, knockback: 340, chip: 3, step: 300, meter: 14,
  },
  overdrive: {
    range: 230, damage: 22, startup: 0.16, active: 0.12, recovery: 0.36,
    hitstun: 0.55, blockstun: 0.25, knockback: 560, chip: 5, step: 120, meter: 0,
  },
};

/** Per-fighter overrides: BOLT hits harder and walks slower, SPROCKET is quicker and lighter. */
export const FIGHTER_MOVES = {
  bolt: {
    jab: { ...MOVES.jab },
    hook: { ...MOVES.hook },
    lunge: { ...MOVES.lunge },
    overdrive: { ...MOVES.overdrive },
  },
  sprocket: {
    jab: { ...MOVES.jab, range: 66, damage: 5, startup: 0.05, recovery: 0.10, hitstun: 0.22, knockback: 110 },
    hook: { ...MOVES.hook, range: 92, damage: 8, startup: 0.10, recovery: 0.16, hitstun: 0.28, knockback: 190 },
    lunge: { ...MOVES.lunge, range: 150, damage: 11, startup: 0.16, recovery: 0.25, hitstun: 0.36, knockback: 300, step: 340 },
    overdrive: { ...MOVES.overdrive, range: 215, damage: 19, startup: 0.14, recovery: 0.32, hitstun: 0.50, knockback: 500 },
  },
};

export const METER = {
  onDealHit: 10,
  onTakeHit: 6,
  onDealBlocked: 4,
  onTakeBlocked: 2,
};

/** Hitstop (seconds of frozen action) and trauma (screen shake) per impact tier. */
export const FEEL = {
  hitstopJab: 0.045,
  hitstopHook: 0.06,
  hitstopLunge: 0.08,
  hitstopOverdrive: 0.12,
  hitstopKo: 0.16,
  traumaJab: 0.28,
  traumaHook: 0.42,
  traumaLunge: 0.55,
  traumaOverdrive: 0.8,
  traumaKo: 1.0,
  traumaDecay: 1.4,
  shakeMaxX: 14,
  shakeMaxY: 10,
  koSlowmoScale: 0.25,
  koSlowmoSeconds: 1.1,
  roundIntroSeconds: 0.9,
  roundBannerSeconds: 1.7,
};

/** How many hit particles can exist at once; the pool is allocated once, at boot. */
export const POOL_PARTICLES = 160;

export const PALETTE = {
  backdrop: '#14101c',
  skyTop: '#2b1e3f',
  skyMid: '#7a3b4f',
  skyLow: '#e07b39',
  sun: '#ffb347',
  sunGlow: '#ff8c42',
  farPiles: '#241a30',
  midPiles: '#1a1226',
  fence: '#33263f',
  ground: '#3a2c22',
  groundTop: '#57402e',
  hazardYellow: '#e8b93c',
  hazardDark: '#241a12',
  panel: '#1c1626',
  panelEdge: '#4a3560',
  text: '#f4ede1',
  muted: '#b9a8c9',
  boltBody: '#e8734a',
  boltDark: '#a34d28',
  boltLight: '#ffb08a',
  boltEye: '#ffd23f',
  sprocketBody: '#38b6ff',
  sprocketDark: '#1d6fb8',
  sprocketLight: '#9fdcff',
  sprocketEye: '#7dffd4',
  spark: '#ffe066',
  sparkHot: '#fff3b0',
  debris: '#8a7a68',
  healthP1: '#ff9e3d',
  healthP2: '#38b6ff',
  healthBack: '#2c2138',
  healthChip: '#fff3b0',
  meterP1: '#ffb347',
  meterP2: '#7dffd4',
  timer: '#f4ede1',
  ko: '#ff4d4d',
  win: '#ffd23f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
