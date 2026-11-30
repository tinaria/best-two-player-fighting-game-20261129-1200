// The match rules and state, with no drawing and no browser in it: two fighters, their
// physics, hit resolution, the round timer, best-of-three rounds, the special meter and
// the hit particles. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react (sound, shake, banners) without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.
import { FIELD, FIGHTER, FEEL, METER, POOL_PARTICLES, ROUND_TIME, ROUNDS_TO_WIN } from './config.js';
import { STATE_ATTACK, STATE_BLOCK, STATE_HIT, STATE_KO, STATE_WIN, applyHit, createFighter, resetFighter, updateFighter } from './fighter.js';

export const PHASE_INTRO = 'intro';
export const PHASE_FIGHT = 'fight';
export const PHASE_KO = 'ko';
export const PHASE_ROUND_END = 'roundEnd';
export const PHASE_MATCH_END = 'matchEnd';

export const EVENT_HIT = 1;
export const EVENT_BLOCK = 2;
export const EVENT_KO = 4;
export const EVENT_ROUND = 8;
export const EVENT_MATCH = 16;
export const EVENT_OVERDRIVE = 32;

const IDLE_INPUT = { move: 0, jump: false, block: false, jab: false, hook: false, lunge: false, over: false };

function overlapsVertically(a, b) {
  return a.y - a.height < b.y && a.y > b.y - b.height;
}

export function createWorld(random) {
  const fighters = [
    createFighter(0, 'bolt', FIGHTER.startX1),
    createFighter(1, 'sprocket', FIGHTER.startX2),
  ];
  const particles = [];
  for (let index = 0; index < POOL_PARTICLES; index += 1) {
    particles.push({ active: false, kind: 'spark', x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#ffe066', gravity: 0 });
  }
  const state = {
    fighters,
    particles,
    round: 1,
    timer: ROUND_TIME,
    phase: PHASE_INTRO,
    phaseTime: 0,
    elapsed: 0,
    winner: null,
    roundWinner: null,
    trauma: 0,
    hitstop: 0,
    slowmo: 0,
    lastHit: null,
    attract: false,
  };

  function freeParticle() {
    for (let index = 0; index < particles.length; index += 1) {
      if (!particles[index].active) return particles[index];
    }
    return null;
  }

  function spawnParticle(kind, x, y, vx, vy, life, size, color, gravity) {
    const particle = freeParticle();
    if (particle === null) return;
    particle.active = true;
    particle.kind = kind;
    particle.x = x;
    particle.y = y;
    particle.vx = vx;
    particle.vy = vy;
    particle.life = life;
    particle.maxLife = life;
    particle.size = size;
    particle.color = color;
    particle.gravity = gravity;
  }

  /** A burst of sparks and scrap where a blow lands; bigger bursts for heavier moves. */
  function spawnHitSparks(x, y, count, power, color) {
    for (let index = 0; index < count; index += 1) {
      const angle = random() * Math.PI * 2;
      const speed = (140 + random() * 420) * power;
      spawnParticle('spark', x, y, Math.cos(angle) * speed, Math.sin(angle) * speed - 120,
        0.18 + random() * 0.25, 2 + random() * 3, index % 3 === 0 ? '#fff3b0' : color, 900);
    }
    for (let index = 0; index < Math.floor(count / 3); index += 1) {
      spawnParticle('debris', x, y, (random() - 0.5) * 500 * power, -100 - random() * 260,
        0.3 + random() * 0.3, 3 + random() * 4, '#8a7a68', 1600);
    }
  }

  function spawnDust(x, y, count) {
    for (let index = 0; index < count; index += 1) {
      spawnParticle('dust', x + (random() - 0.5) * 36, y - random() * 6,
        (random() - 0.5) * 90, -20 - random() * 50, 0.3 + random() * 0.25, 5 + random() * 7, '#6b5a49', -60);
    }
  }

  function spawnRing(x, y, color) {
    spawnParticle('ring', x, y, 0, 0, 0.45, 6, color, 0);
  }

  function updateParticles(dt) {
    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.vy += particle.gravity * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      if (particle.kind === 'ring') particle.size += 620 * dt;
    }
  }

  function resetRound() {
    resetFighter(fighters[0], FIGHTER.startX1);
    resetFighter(fighters[1], FIGHTER.startX2);
    state.timer = ROUND_TIME;
    state.phase = PHASE_INTRO;
    state.phaseTime = 0;
    state.roundWinner = null;
    state.winner = null;
    state.hitstop = 0;
    state.slowmo = 0;
  }

  function reset() {
    fighters[0].roundsWon = 0;
    fighters[1].roundsWon = 0;
    fighters[0].meter = 0;
    fighters[1].meter = 0;
    state.round = 1;
    resetRound();
  }

  /** Each fighter faces the other while free to turn; mid-attack and staggered fighters keep theirs. */
  function faceEachOther() {
    for (let index = 0; index < 2; index += 1) {
      const fighter = fighters[index];
      const other = fighters[1 - index];
      if (fighter.state === STATE_ATTACK || fighter.state === STATE_HIT || fighter.ko) continue;
      fighter.facing = other.x >= fighter.x ? 1 : -1;
    }
  }

  /** Bodies cannot pass through each other: shove overlapping fighters apart. */
  function separateBodies() {
    const a = fighters[0];
    const b = fighters[1];
    const overlap = (a.width + b.width) / 2 - Math.abs(a.x - b.x);
    if (overlap <= 0) return;
    const push = overlap / 2;
    if (a.x < b.x) {
      a.x -= push;
      b.x += push;
    } else {
      a.x += push;
      b.x -= push;
    }
    a.x = Math.min(FIELD.width - 30 - a.width / 2, Math.max(30 + a.width / 2, a.x));
    b.x = Math.min(FIELD.width - 30 - b.width / 2, Math.max(30 + b.width / 2, b.x));
  }

  /** Resolve one attacker's active frames against the defender; returns EVENT_HIT or EVENT_BLOCK. */
  function resolveAttack(attacker, defender) {
    const attack = attacker.attack;
    if (attack === null || attack.phase !== 'active' || attack.hitDone) return 0;
    const move = attack.move;
    const front = attacker.x + attacker.facing * attacker.width / 2;
    const reach = front + attacker.facing * move.range;
    const hitLeft = Math.min(front, reach);
    const hitRight = Math.max(front, reach);
    const defLeft = defender.x - defender.width / 2;
    const defRight = defender.x + defender.width / 2;
    if (defRight < hitLeft || defLeft > hitRight) return 0;
    if (!overlapsVertically(attacker, defender)) return 0;
    attack.hitDone = true;

    const blocked = defender.state === STATE_BLOCK && defender.facing === -attacker.facing;
    const direction = attacker.facing;
    const hitX = defender.x - defender.facing * defender.width / 2;
    const hitY = defender.y - defender.height * 0.62;
    applyHit(defender, move, blocked, direction);
    state.lastHit = {
      attacker: attacker.id, defender: defender.id, move: attack.name, blocked,
      damage: blocked ? move.chip : move.damage, x: hitX, y: hitY,
    };
    if (blocked) {
      attacker.meter = Math.min(FIGHTER.meterMax, attacker.meter + METER.onDealBlocked);
      defender.meter = Math.min(FIGHTER.meterMax, defender.meter + METER.onTakeBlocked);
      spawnHitSparks(hitX, hitY, 6, 0.7, '#9fdcff');
      state.trauma = Math.min(1, state.trauma + 0.18);
      return EVENT_BLOCK;
    }
    attacker.meter = Math.min(FIGHTER.meterMax, attacker.meter + move.meter);
    defender.meter = Math.min(FIGHTER.meterMax, defender.meter + METER.onTakeHit);
    const power = attack.name === 'overdrive' ? 1.6 : attack.name === 'lunge' ? 1.25 : attack.name === 'hook' ? 1.0 : 0.8;
    spawnHitSparks(hitX, hitY, attack.name === 'overdrive' ? 34 : attack.name === 'lunge' ? 22 : 14, power, '#ffe066');
    if (attack.name === 'overdrive') spawnRing(hitX, hitY, '#ffb347');
    state.trauma = Math.min(1, state.trauma + (attack.name === 'overdrive' ? FEEL.traumaOverdrive : attack.name === 'lunge' ? FEEL.traumaLunge : attack.name === 'hook' ? FEEL.traumaHook : FEEL.traumaJab));
    state.hitstop = attack.name === 'overdrive' ? FEEL.hitstopOverdrive : attack.name === 'lunge' ? FEEL.hitstopLunge : attack.name === 'hook' ? FEEL.hitstopHook : FEEL.hitstopJab;
    if (defender.ko) {
      state.trauma = 1;
      state.hitstop = FEEL.hitstopKo;
      state.slowmo = FEEL.koSlowmoSeconds;
      return EVENT_HIT | EVENT_KO;
    }
    return EVENT_HIT;
  }

  function endRound(winner) {
    state.roundWinner = winner;
    if (winner !== null) winner.roundsWon += 1;
    if (state.attract) {
      state.round += 1;
      resetRound();
      return EVENT_ROUND;
    }
    if (winner !== null && winner.roundsWon >= ROUNDS_TO_WIN) {
      state.winner = winner;
      winner.state = STATE_WIN;
      winner.stateTime = 0;
      state.phase = PHASE_MATCH_END;
      state.phaseTime = 0;
      return EVENT_ROUND | EVENT_MATCH;
    }
    state.phase = PHASE_ROUND_END;
    state.phaseTime = 0;
    return EVENT_ROUND;
  }

  /**
   * One fixed step. `input1`/`input2` are the per-fighter inputs for this tick. With
   * `harmless` set (the title screen's backdrop) the fighters spar but no round can end.
   * Returns what happened as EVENT_* bit flags.
   */
  function step(dt, input1, input2) {
    let events = 0;
    state.elapsed += dt;
    state.phaseTime += dt;
    updateParticles(dt);

    if (state.phase === PHASE_INTRO) {
      if (state.phaseTime >= FEEL.roundIntroSeconds) {
        state.phase = PHASE_FIGHT;
        state.phaseTime = 0;
      }
      return events;
    }
    if (state.phase === PHASE_KO) {
      updateFighter(fighters[0], dt, IDLE_INPUT, state.elapsed);
      updateFighter(fighters[1], dt, IDLE_INPUT, state.elapsed);
      if (state.phaseTime >= 1.4) events |= endRound(fighters[0].ko ? fighters[1] : fighters[0]);
      return events;
    }
    if (state.phase === PHASE_ROUND_END) {
      if (state.phaseTime >= FEEL.roundBannerSeconds) {
        state.round += 1;
        resetRound();
      }
      return events;
    }
    if (state.phase === PHASE_MATCH_END) return events;

    // PHASE_FIGHT
    state.timer -= dt;
    const wasOverdrive1 = input1.over && fighters[0].meter >= FIGHTER.meterMax;
    const wasOverdrive2 = input2.over && fighters[1].meter >= FIGHTER.meterMax;
    updateFighter(fighters[0], dt, input1, state.elapsed);
    updateFighter(fighters[1], dt, input2, state.elapsed);
    faceEachOther();
    separateBodies();
    if (wasOverdrive1 && fighters[0].attack !== null && fighters[0].attack.name === 'overdrive') events |= EVENT_OVERDRIVE;
    if (wasOverdrive2 && fighters[1].attack !== null && fighters[1].attack.name === 'overdrive') events |= EVENT_OVERDRIVE;
    events |= resolveAttack(fighters[0], fighters[1]);
    events |= resolveAttack(fighters[1], fighters[0]);

    if (fighters[0].ko || fighters[1].ko) {
      state.phase = PHASE_KO;
      state.phaseTime = 0;
      return events;
    }
    if (state.timer <= 0) {
      state.timer = 0;
      const winner = fighters[0].hp === fighters[1].hp ? null : fighters[0].hp > fighters[1].hp ? fighters[0] : fighters[1];
      events |= endRound(winner);
    }
    return events;
  }

  /** Trauma decays in real time (not game time) so the shake settles even during hitstop. */
  function decayTrauma(realDt) {
    state.trauma = Math.max(0, state.trauma - FEEL.traumaDecay * realDt);
  }

  reset();
  return { state, reset, resetRound, step, decayTrauma, spawnDust };
}
