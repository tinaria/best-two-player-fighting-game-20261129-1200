// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a deterministic autopilot, so
// the frame is what a short game really looks like and the same seed always gives the same
// frame. The autopilot re-decides every few ticks: it closes distance, picks the move whose
// reach fits, blocks when the other fighter winds up, and fires Overdrive when its meter
// is full. The end scene's second fighter is passive on purpose, so the first knocks it
// out and the frame shows a round ending with a winner.
import { FIELD, STEP } from './config.js';
import { PHASE_KO, PHASE_MATCH_END, PHASE_ROUND_END } from './world.js';
import { SCREEN_MATCH_END, SCREEN_PLAY, SCREEN_ROUND_END, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 16;
const END_LIMIT_SECONDS = 150;
const DECIDE_EVERY = 0.2;

/** One fighter's autopilot personality: how keen it is to attack, to block, to jump in. */
function makePilot(random, style) {
  let nextDecide = 0;
  let current = { move: 0, jump: false, block: false, jab: false, hook: false, lunge: false, over: false };
  let blockUntil = 0;

  function decide(me, other, now) {
    const distance = Math.abs(other.x - me.x);
    const toward = other.x > me.x ? 1 : -1;
    const input = { move: 0, jump: false, block: false, jab: false, hook: false, lunge: false, over: false };
    const otherAttacking = other.state === 'attack' && other.attack !== null && other.attack.phase !== 'recovery';

    if (now < blockUntil) {
      input.block = true;
      return input;
    }
    if (otherAttacking && distance < 220 && random() < style.blockChance) {
      blockUntil = now + 0.3;
      input.block = true;
      return input;
    }
    if (me.meter >= 100 && distance < 260 && random() < 0.8) {
      input.over = true;
      return input;
    }
    if (distance > 170) {
      input.move = toward;
      if (random() < style.jumpChance) input.jump = true;
      return input;
    }
    if (distance > 105) {
      if (random() < style.aggression * 0.55) input.lunge = true;
      else input.move = toward;
      return input;
    }
    if (distance > 80) {
      const roll = random();
      if (roll < style.aggression * 0.5) input.hook = true;
      else if (roll < style.aggression * 0.8) input.jab = true;
      else input.move = toward;
      return input;
    }
    const roll = random();
    if (roll < style.aggression * 0.6) input.jab = true;
    else if (roll < style.aggression * 0.85) input.hook = true;
    else if (roll < style.aggression * 0.92) input.lunge = true;
    else input.move = -toward;
    return input;
  }

  return function pilot(me, other, now) {
    if (now >= nextDecide) {
      current = decide(me, other, now);
      nextDecide = now + DECIDE_EVERY;
    }
    // Edges fire only on the tick the decision starts; held inputs repeat every tick.
    const input = { ...current };
    if (now > nextDecide - DECIDE_EVERY) {
      input.jump = false;
      input.jab = false;
      input.hook = false;
      input.lunge = false;
      input.over = false;
    }
    return input;
  };
}

const STYLES = {
  balanced: { aggression: 0.75, blockChance: 0.3, jumpChance: 0.06 },
  aggressive: { aggression: 0.9, blockChance: 0.22, jumpChance: 0.08 },
  passive: { aggression: 0.2, blockChance: 0.04, jumpChance: 0.02 },
  /** The play scene's pilot: it trades blows but blocks often, so round 1 is still going at 16 s. */
  sparring: { aggression: 0.55, blockChance: 0.45, jumpChance: 0.05 },
};

/** Two autopilots for the title screen's attract mode, one per fighter. */
export function createAutopilot(random, style1, style2) {
  return [makePilot(random, STYLES[style1]), makePilot(random, STYLES[style2])];
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it.
 */
export function stageShot(name, world, random) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'end') {
    state.attract = true;
    const pilot1 = makePilot(random, STYLES.balanced);
    const pilot2 = makePilot(random, STYLES.balanced);
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      const now = index * STEP;
      world.step(STEP, pilot1(state.fighters[0], state.fighters[1], now), pilot2(state.fighters[1], state.fighters[0], now));
    }
    return { screen: SCREEN_TITLE };
  }
  state.attract = false;
  const pilot1 = makePilot(random, name === 'end' ? STYLES.aggressive : STYLES.sparring);
  const pilot2 = makePilot(random, name === 'end' ? STYLES.passive : STYLES.sparring);
  if (name === 'play') {
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      const now = index * STEP;
      world.step(STEP, pilot1(state.fighters[0], state.fighters[1], now), pilot2(state.fighters[1], state.fighters[0], now));
      // A round that ends early is replayed, and a match that ends early is restarted,
      // so the frame is always a fight in progress, never a banner. The round counter
      // advances here exactly as the world's own round-end transition would do it.
      if (state.phase === PHASE_ROUND_END) {
        state.round += 1;
        world.resetRound();
      }
      if (state.phase === PHASE_MATCH_END) world.reset();
    }
    return { screen: SCREEN_PLAY };
  }
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    const now = index * STEP;
    world.step(STEP, pilot1(state.fighters[0], state.fighters[1], now), pilot2(state.fighters[1], state.fighters[0], now));
    if (state.phase === PHASE_KO) return { screen: SCREEN_ROUND_END };
    if (state.phase === PHASE_ROUND_END) return { screen: SCREEN_ROUND_END };
  }
  return { screen: SCREEN_MATCH_END };
}
