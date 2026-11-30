// One fighter: its body, its state machine and its moves. No drawing and no opponent in
// here: the world drives two of these and resolves hits between them. A fighter is always
// in exactly one state — idle, walk, jump, attack, block, hit, blockstun, ko or win — and
// the clock in each state is stateTime, in seconds.
import { FIGHTER, FIGHTER_MOVES, FIELD } from './config.js';

/** How long, in seconds, an attack pressed a moment too early is remembered for. */
const BUFFER_WINDOW = 0.15;

export const STATE_IDLE = 'idle';
export const STATE_WALK = 'walk';
export const STATE_JUMP = 'jump';
export const STATE_ATTACK = 'attack';
export const STATE_BLOCK = 'block';
export const STATE_HIT = 'hit';
export const STATE_BLOCKSTUN = 'blockstun';
export const STATE_KO = 'ko';
export const STATE_WIN = 'win';

export function createFighter(id, kind, x) {
  const isBolt = kind === 'bolt';
  const fighter = {
    id,
    kind,
    name: isBolt ? 'BOLT' : 'SPROCKET',
    x,
    y: FIELD.groundY,
    vx: 0,
    vy: 0,
    width: isBolt ? FIGHTER.bodyWidthBolt : FIGHTER.bodyWidthSprocket,
    height: isBolt ? FIGHTER.bodyHeightBolt : FIGHTER.bodyHeightSprocket,
    walkSpeed: isBolt ? FIGHTER.walkSpeedBolt : FIGHTER.walkSpeedSprocket,
    facing: id === 0 ? 1 : -1,
    hp: FIGHTER.maxHp,
    meter: 0,
    roundsWon: 0,
    state: STATE_IDLE,
    stateTime: 0,
    attack: null,
    buffer: null,
    onGround: true,
    walkPhase: 0,
    flash: 0,
    pop: 0,
    ko: false,
  };
  return fighter;
}

/** Put a fighter back on its mark for a new round; round wins and meter stay as they are. */
export function resetFighter(fighter, x) {
  fighter.x = x;
  fighter.y = FIELD.groundY;
  fighter.vx = 0;
  fighter.vy = 0;
  fighter.facing = fighter.id === 0 ? 1 : -1;
  fighter.hp = FIGHTER.maxHp;
  fighter.state = STATE_IDLE;
  fighter.stateTime = 0;
  fighter.attack = null;
  fighter.buffer = null;
  fighter.onGround = true;
  fighter.flash = 0;
  fighter.pop = 0;
  fighter.ko = false;
}

/** The move data for this fighter's named attack (BOLT hits harder, SPROCKET is quicker). */
export function moveData(fighter, name) {
  return FIGHTER_MOVES[fighter.kind][name];
}

function startAttack(fighter, name) {
  const move = moveData(fighter, name);
  if (name === 'overdrive') fighter.meter = 0;
  fighter.attack = { name, move, t: 0, phase: 'startup', hitDone: false };
  fighter.state = STATE_ATTACK;
  fighter.stateTime = 0;
  fighter.vx = 0;
}

/** An attack pressed while the fighter is busy is remembered briefly, then fires on recovery. */
function bufferAttack(fighter, name, now) {
  fighter.buffer = { name, at: now };
}

function takeBuffered(fighter, now) {
  if (fighter.buffer === null) return null;
  if (now - fighter.buffer.at > BUFFER_WINDOW) {
    fighter.buffer = null;
    return null;
  }
  const name = fighter.buffer.name;
  fighter.buffer = null;
  return name;
}

/**
 * Land a hit on this fighter. `move` is the attacker's move data, `blocked` says the
 * fighter was holding block. Returns the damage dealt. A KO flips the fighter to its
 * fallen state; anything else staggers it for the move's hitstun or blockstun.
 */
export function applyHit(fighter, move, blocked, direction) {
  const damage = blocked ? move.chip : move.damage;
  fighter.hp = Math.max(0, fighter.hp - damage);
  fighter.flash = 0.09;
  fighter.pop = 0.16;
  fighter.attack = null;
  fighter.buffer = null;
  if (fighter.hp === 0) {
    fighter.ko = true;
    fighter.state = STATE_KO;
    fighter.stateTime = 0;
    fighter.vx = direction * move.knockback * 1.4;
    fighter.vy = -260;
    fighter.onGround = false;
    return damage;
  }
  fighter.state = blocked ? STATE_BLOCKSTUN : STATE_HIT;
  fighter.stateTime = 0;
  fighter.hitstun = move.hitstun;
  fighter.blockstun = move.blockstun;
  fighter.vx = direction * move.knockback;
  if (!fighter.onGround) fighter.vy = Math.min(fighter.vy, -120);
  return damage;
}

/**
 * One fixed step of this fighter alone. `input` is { move, jump, block, jab, hook, lunge,
 * over } for this tick (edges are true only on the tick of the press). `now` is the match
 * clock, used to age the input buffer. Facing is set by the world after this runs.
 */
export function updateFighter(fighter, dt, input, now) {
  fighter.stateTime += dt;
  if (fighter.flash > 0) fighter.flash = Math.max(0, fighter.flash - dt);
  if (fighter.pop > 0) fighter.pop = Math.max(0, fighter.pop - dt);
  if (fighter.ko) {
    fighter.x += fighter.vx * dt;
    fighter.vx *= Math.max(0, 1 - 6 * dt);
    if (!fighter.onGround) {
      fighter.vy += FIGHTER.gravity * dt;
      fighter.y += fighter.vy * dt;
      if (fighter.y >= FIELD.groundY) {
        fighter.y = FIELD.groundY;
        fighter.vy = 0;
        fighter.onGround = true;
      }
    }
    fighter.x = Math.min(FIELD.width - 30 - fighter.width / 2, Math.max(30 + fighter.width / 2, fighter.x));
    return;
  }

  const attackEdge = input.jab ? 'jab' : input.hook ? 'hook' : input.lunge ? 'lunge' : input.over ? 'overdrive' : null;

  switch (fighter.state) {
    case STATE_IDLE:
    case STATE_WALK: {
      if (attackEdge !== null) {
        if (attackEdge === 'overdrive' && fighter.meter < FIGHTER.meterMax) break;
        startAttack(fighter, attackEdge);
        break;
      }
      if (input.jump && fighter.onGround) {
        fighter.state = STATE_JUMP;
        fighter.stateTime = 0;
        fighter.vy = -FIGHTER.jumpVelocity;
        fighter.onGround = false;
        break;
      }
      if (input.block && fighter.onGround) {
        fighter.state = STATE_BLOCK;
        fighter.stateTime = 0;
        fighter.vx = 0;
        break;
      }
      if (input.move !== 0) {
        fighter.state = STATE_WALK;
        fighter.vx = input.move * fighter.walkSpeed;
        fighter.walkPhase += dt * 11;
      } else {
        fighter.state = STATE_IDLE;
        fighter.vx = 0;
      }
      break;
    }
    case STATE_JUMP: {
      fighter.vx = input.move * fighter.walkSpeed * 0.85;
      break;
    }
    case STATE_ATTACK: {
      const attack = fighter.attack;
      attack.t += dt;
      const total = attack.move.startup + attack.move.active + attack.move.recovery;
      attack.phase = attack.t < attack.move.startup ? 'startup' : attack.t < attack.move.startup + attack.move.active ? 'active' : 'recovery';
      if (attack.move.step > 0 && attack.phase !== 'recovery') {
        fighter.vx = fighter.facing * attack.move.step;
      } else if (attack.phase === 'recovery') {
        fighter.vx = 0;
      }
      if (attackEdge !== null && attack.phase === 'recovery') bufferAttack(fighter, attackEdge, now);
      if (attack.t >= total) {
        fighter.attack = null;
        fighter.state = STATE_IDLE;
        fighter.stateTime = 0;
        fighter.vx = 0;
        const next = takeBuffered(fighter, now);
        if (next !== null) {
          if (next === 'overdrive' && fighter.meter < FIGHTER.meterMax) break;
          startAttack(fighter, next);
        }
      }
      break;
    }
    case STATE_BLOCK: {
      fighter.vx = 0;
      if (!input.block || !fighter.onGround) {
        fighter.state = STATE_IDLE;
        fighter.stateTime = 0;
      } else if (attackEdge !== null) {
        bufferAttack(fighter, attackEdge, now);
      }
      break;
    }
    case STATE_HIT: {
      const stun = fighter.hitstun ?? 0.26;
      fighter.x += fighter.vx * dt;
      fighter.vx *= Math.max(0, 1 - 8 * dt);
      if (fighter.stateTime >= stun) {
        fighter.state = STATE_IDLE;
        fighter.stateTime = 0;
        fighter.vx = 0;
      }
      break;
    }
    case STATE_BLOCKSTUN: {
      const stun = fighter.blockstun ?? 0.12;
      fighter.x += fighter.vx * dt;
      fighter.vx *= Math.max(0, 1 - 8 * dt);
      if (fighter.stateTime >= stun) {
        fighter.state = STATE_IDLE;
        fighter.stateTime = 0;
        fighter.vx = 0;
      }
      break;
    }
    default:
      break;
  }

  // Air time: gravity pulls, the floor catches. A jump ends back on the ground.
  if (!fighter.onGround && fighter.state !== STATE_KO) {
    fighter.vy += FIGHTER.gravity * dt;
    fighter.y += fighter.vy * dt;
    if (fighter.y >= FIELD.groundY) {
      fighter.y = FIELD.groundY;
      fighter.vy = 0;
      fighter.onGround = true;
      if (fighter.state === STATE_JUMP) {
        fighter.state = STATE_IDLE;
        fighter.stateTime = 0;
      }
    }
  }

  if (fighter.state === STATE_WALK || fighter.state === STATE_ATTACK) {
    fighter.x += fighter.vx * dt;
  } else if (fighter.state === STATE_JUMP) {
    fighter.x += fighter.vx * dt;
  }
  fighter.x = Math.min(FIELD.width - 30 - fighter.width / 2, Math.max(30 + fighter.width / 2, fighter.x));
}
