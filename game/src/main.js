// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title (with the two robots sparring
// behind it), play, paused, round end and match end. Hitstop freezes the world for a
// few real milliseconds after a blow lands; a KO slows time to a quarter for a second.
//
// ?seed=N fixes the match. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { FEEL, STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_BLOCK, EVENT_HIT, EVENT_KO, EVENT_MATCH, EVENT_OVERDRIVE, PHASE_FIGHT, PHASE_MATCH_END, createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_MATCH_END, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAutopilot, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const renderer = createRenderer(canvas);
const audio = createAudio();

// A handle for headless play-testing: the page's world, readable from outside.
window.__scrapclash = { world, seed };

function runShot(name) {
  const scene = stageShot(name, world, random);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 1 / 60);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const pilots = createAutopilot(random, 'balanced', 'balanced');
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let prevPhase = world.state.phase;
  let prevJump = [false, false];
  let prevGround = [true, true];
  world.state.attract = true;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.reset();
    world.state.attract = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Fight! BOLT versus SPROCKET, best of three rounds.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_MATCH_END) {
        audio.click();
        startMatch();
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function reactToEvents(events) {
    const hit = world.state.lastHit;
    if (events & EVENT_KO) audio.ko();
    else if (events & EVENT_HIT && hit !== null) audio.punch(hit.move);
    if (events & EVENT_BLOCK) audio.block();
    if (events & EVENT_OVERDRIVE) audio.overdrive();
    if (events & EVENT_MATCH) announce(`${world.state.winner.name} wins the match.`);
  }

  function stepWorld() {
    const state = world.state;
    const now = state.elapsed;
    let events = 0;
    if (screen === SCREEN_TITLE) {
      events = world.step(STEP, pilots[0](state.fighters[0], state.fighters[1], now), pilots[1](state.fighters[1], state.fighters[0], now));
    } else {
      const inputs = input.takeInputs();
      events = world.step(STEP, inputs.p1, inputs.p2);
    }
    reactToEvents(events);
    // Jump whooshes, landing dust and the round bell come from state changes, not the step.
    for (let index = 0; index < 2; index += 1) {
      const fighter = state.fighters[index];
      if (fighter.state === 'jump' && !prevJump[index]) audio.jump();
      if (!prevGround[index] && fighter.onGround) world.spawnDust(fighter.x, fighter.y, 6);
      prevJump[index] = fighter.state === 'jump';
      prevGround[index] = fighter.onGround;
    }
    if (prevPhase !== PHASE_FIGHT && state.phase === PHASE_FIGHT) audio.bell();
    prevPhase = state.phase;
    if (state.phase === PHASE_MATCH_END && screen !== SCREEN_MATCH_END) {
      screen = SCREEN_MATCH_END;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const realDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    world.decayTrauma(realDt);
    if (world.state.hitstop > 0) {
      world.state.hitstop -= realDt;
    } else if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let scaledDt = realDt;
      if (world.state.slowmo > 0) {
        world.state.slowmo -= realDt;
        scaledDt = realDt * FEEL.koSlowmoScale;
      }
      accumulator += scaledDt;
      let guard = 0;
      while (accumulator >= STEP && guard < 8 && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        stepWorld();
        accumulator -= STEP;
        guard += 1;
      }
      if (guard >= 8) accumulator = 0;
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, realDt);
  }

  // Leaving the tab pauses a running game rather than letting a round run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Scrap Clash. Two players, one keyboard. Press Space or click to fight.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
