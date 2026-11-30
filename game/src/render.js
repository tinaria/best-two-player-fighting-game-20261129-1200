// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Every sprite is drawn in canvas code — two scrap robots with distinct
// silhouettes, a junkyard at dusk — and the HUD, banners and hit particles are drawn
// here too. Text that holds a number is rebuilt only when the number changes, so a
// frame allocates nothing.
import { FIELD, FONT, PALETTE } from './config.js';
import { PHASE_FIGHT, PHASE_INTRO, PHASE_KO, PHASE_MATCH_END, PHASE_ROUND_END } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_ROUND_END = 'roundEnd';
export const SCREEN_MATCH_END = 'matchEnd';

const HEALTH = { x: 40, y: 26, width: 470, height: 26 };
const TIMER = { x: 640, y: 18, size: 92 };
const METER = { width: 300, height: 12, y: 676 };

/** Fixed scrap the stage is littered with, so the backdrop is the same every run. */
const SCRAP_BITS = [
  { x: 90, y: 636, w: 46, h: 12, c: '#4a3a2c' }, { x: 210, y: 648, w: 30, h: 9, c: '#5a4632' },
  { x: 430, y: 642, w: 54, h: 10, c: '#453527' }, { x: 700, y: 650, w: 34, h: 8, c: '#5a4632' },
  { x: 880, y: 640, w: 48, h: 11, c: '#4a3a2c' }, { x: 1080, y: 646, w: 58, h: 10, c: '#453527' },
  { x: 1180, y: 652, w: 28, h: 8, c: '#5a4632' }, { x: 560, y: 654, w: 26, h: 7, c: '#4a3a2c' },
];

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const timerLabel = cachedLabel('');
  const shownHp = [100, 100];
  let shakeTime = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function font(size, weight = 700) {
    const key = `${weight}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight = 700) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function outlinedText(value, x, y, size, color, outline, align, weight = 900) {
    context.font = font(size, weight);
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.lineWidth = Math.max(3, size / 10);
    context.strokeStyle = outline;
    context.lineJoin = 'round';
    context.strokeText(value, x, y);
    context.fillStyle = color;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawStage() {
    const sky = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY + 2);
    // Low dusk sun and its glow.
    const glow = context.createRadialGradient(960, 470, 10, 960, 470, 260);
    glow.addColorStop(0, 'rgba(255, 179, 71, 0.55)');
    glow.addColorStop(1, 'rgba(255, 140, 66, 0)');
    context.fillStyle = glow;
    context.fillRect(700, 210, 520, 520);
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(960, 470, 52, 0, Math.PI * 2);
    context.fill();
    // Far scrap piles and a crane, all silhouette against the dusk.
    context.fillStyle = PALETTE.farPiles;
    context.beginPath();
    context.moveTo(0, 620);
    context.lineTo(0, 540); context.lineTo(90, 470); context.lineTo(190, 540);
    context.lineTo(260, 500); context.lineTo(360, 580); context.lineTo(430, 620);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(1080, 620);
    context.lineTo(1100, 500); context.lineTo(1180, 440); context.lineTo(1280, 520);
    context.lineTo(1280, 620);
    context.closePath();
    context.fill();
    context.fillRect(1120, 380, 10, 130);
    context.fillRect(1120, 380, 130, 12);
    context.fillRect(1230, 392, 8, 60);
    // Corrugated fence.
    context.fillStyle = PALETTE.fence;
    context.fillRect(0, 556, FIELD.width, 64);
    context.fillStyle = '#241a30';
    for (let x = 0; x < FIELD.width; x += 46) context.fillRect(x, 556, 3, 64);
    // The arena floor: packed dirt with a hazard strip along its top edge.
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.groundTop;
    context.fillRect(0, FIELD.groundY, FIELD.width, 10);
    for (let x = -20; x < FIELD.width; x += 56) {
      context.fillStyle = (x / 56) % 2 === 0 ? PALETTE.hazardYellow : PALETTE.hazardDark;
      context.beginPath();
      context.moveTo(x, FIELD.groundY + 10);
      context.lineTo(x + 28, FIELD.groundY + 10);
      context.lineTo(x + 14, FIELD.groundY + 26);
      context.lineTo(x - 14, FIELD.groundY + 26);
      context.closePath();
      context.fill();
    }
    for (const bit of SCRAP_BITS) {
      context.fillStyle = bit.c;
      context.fillRect(bit.x, bit.y, bit.w, bit.h);
    }
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      if (!particle.active) continue;
      const alpha = Math.max(0, particle.life / particle.maxLife);
      if (particle.kind === 'spark') {
        context.globalAlpha = alpha;
        context.strokeStyle = particle.color;
        context.lineWidth = particle.size * 0.7;
        context.beginPath();
        context.moveTo(particle.x, particle.y);
        context.lineTo(particle.x - particle.vx * 0.03, particle.y - particle.vy * 0.03);
        context.stroke();
      } else if (particle.kind === 'debris') {
        context.globalAlpha = alpha;
        context.fillStyle = particle.color;
        context.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size * 0.7);
      } else if (particle.kind === 'dust') {
        context.globalAlpha = alpha * 0.5;
        context.fillStyle = particle.color;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.size * (1.6 - alpha * 0.6), 0, Math.PI * 2);
        context.fill();
      } else if (particle.kind === 'ring') {
        context.globalAlpha = alpha * 0.8;
        context.strokeStyle = particle.color;
        context.lineWidth = 5;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        context.stroke();
      }
    }
    context.globalAlpha = 1;
  }

  /**
   * One robot, drawn facing right in local space (the caller mirrors it for P2). Poses:
   * idle bobs, walk swings the legs, each attack extends a different arm, block crosses
   * the arms with a shimmer, a hit leans back and flashes white, KO lies flat.
   */
  function drawFighter(fighter) {
    const isBolt = fighter.kind === 'bolt';
    const body = isBolt ? PALETTE.boltBody : PALETTE.sprocketBody;
    const dark = isBolt ? PALETTE.boltDark : PALETTE.sprocketDark;
    const light = isBolt ? PALETTE.boltLight : PALETTE.sprocketLight;
    const eye = isBolt ? PALETTE.boltEye : PALETTE.sprocketEye;
    const w = fighter.width;
    const h = fighter.height;
    const bob = fighter.state === 'idle' ? Math.sin(fighter.stateTime * 3) * 2 : 0;
    const lean = fighter.state === 'hit' ? -0.22 : fighter.state === 'attack' && fighter.attack !== null && fighter.attack.name === 'lunge' ? 0.3 : fighter.state === 'attack' ? 0.12 : 0;
    const popScale = fighter.pop > 0 ? 1 + (fighter.pop / 0.16) * 0.12 : 1;
    const flash = fighter.flash > 0 && fighter.state !== 'ko';

    context.save();
    context.translate(fighter.x, fighter.y + bob);
    context.scale(fighter.facing * popScale, (2 - popScale) * (fighter.ko ? 1 : 1));
    if (fighter.ko) {
      context.rotate(-Math.PI / 2 + 0.12);
      context.translate(0, -h * 0.12);
    } else {
      context.rotate(lean);
    }
    const main = flash ? '#ffffff' : body;
    const shade = flash ? '#ffffff' : dark;
    const glow = flash ? '#ffffff' : light;

    // Legs: pistons for BOLT, thin struts for SPROCKET; they swing while walking.
    const swing = fighter.state === 'walk' ? Math.sin(fighter.walkPhase) * 10 : 0;
    const airTuck = fighter.state === 'jump' ? 14 : 0;
    context.fillStyle = shade;
    if (isBolt) {
      context.fillRect(-w * 0.32 + swing, -46 + airTuck, 16, 46 - airTuck);
      context.fillRect(w * 0.32 - 16 - swing, -46 + airTuck, 16, 46 - airTuck);
      context.fillStyle = glow;
      context.fillRect(-w * 0.32 + swing, -8, 16, 8);
      context.fillRect(w * 0.32 - 16 - swing, -8, 16, 8);
    } else {
      context.fillRect(-w * 0.26 + swing * 0.7, -52 + airTuck, 9, 52 - airTuck);
      context.fillRect(w * 0.26 - 9 - swing * 0.7, -52 + airTuck, 9, 52 - airTuck);
    }

    // Torso: a wide riveted chest for BOLT, a narrow plated one for SPROCKET.
    context.fillStyle = main;
    if (isBolt) {
      roundRect(-w / 2, -h + 26, w, h - 72, 10);
      context.fill();
      context.fillStyle = shade;
      context.fillRect(-w / 2 + 8, -h + 40, 10, 10);
      context.fillRect(w / 2 - 18, -h + 40, 10, 10);
      context.fillRect(-w / 2 + 8, -h + 66, 10, 10);
      context.fillRect(w / 2 - 18, -h + 66, 10, 10);
      context.fillStyle = glow;
      context.fillRect(-w / 2 + 14, -h + 52, w - 28, 5);
    } else {
      roundRect(-w / 2, -h + 34, w, h - 86, 8);
      context.fill();
      context.fillStyle = shade;
      context.fillRect(-w / 2 + 6, -h + 48, w - 12, 4);
      context.fillRect(-w / 2 + 6, -h + 66, w - 12, 4);
      context.fillStyle = glow;
      context.fillRect(-4, -h + 40, 8, h - 92);
    }

    // Shoulders.
    context.fillStyle = shade;
    context.beginPath();
    context.arc(-w / 2 + 2, -h + 36, isBolt ? 17 : 12, 0, Math.PI * 2);
    context.arc(w / 2 - 2, -h + 36, isBolt ? 17 : 12, 0, Math.PI * 2);
    context.fill();

    // Head: BOLT's square helm with an amber visor and antenna; SPROCKET's gear helm
    // with a cyan eye slit.
    if (isBolt) {
      context.fillStyle = main;
      roundRect(-26, -h - 6, 52, 38, 7);
      context.fill();
      context.fillStyle = '#241a12';
      context.fillRect(-20, -h + 6, 40, 9);
      context.fillStyle = flash ? '#ffffff' : eye;
      context.fillRect(-16, -h + 8, 32, 5);
      context.fillStyle = shade;
      context.fillRect(10, -h - 20, 4, 16);
      context.fillStyle = eye;
      context.beginPath();
      context.arc(12, -h - 22, 4, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = main;
      context.beginPath();
      context.arc(0, -h + 12, 24, 0, Math.PI * 2);
      context.fill();
      for (let tooth = 0; tooth < 8; tooth += 1) {
        const a = (tooth / 8) * Math.PI * 2;
        context.fillRect(Math.cos(a) * 24 - 3, -h + 12 + Math.sin(a) * 24 - 3, 7, 7);
      }
      context.fillStyle = '#241a12';
      context.fillRect(-16, -h + 8, 32, 8);
      context.fillStyle = flash ? '#ffffff' : eye;
      context.fillRect(-13, -h + 10, 26, 4);
    }

    // Arms: the front arm is the one that strikes. Its reach depends on the move.
    const attack = fighter.attack;
    let reach = 0;
    let armAngle = 0;
    if (fighter.state === 'attack' && attack !== null) {
      const progress = attack.phase === 'active' ? 1 : attack.phase === 'startup' ? attack.t / attack.move.startup : 1 - (attack.t - attack.move.startup - attack.move.active) / attack.move.recovery;
      reach = (attack.name === 'jab' ? 34 : attack.name === 'hook' ? 30 : attack.name === 'lunge' ? 46 : 58) * Math.max(0, progress);
      armAngle = attack.name === 'hook' ? -0.5 * progress : 0;
    }
    const frontArmY = -h + 52;
    // Back arm, tucked.
    context.fillStyle = shade;
    context.fillRect(-w / 2 - 2, frontArmY + 16, 12, 30);
    // Front arm.
    context.save();
    context.translate(w / 2 - 4, frontArmY);
    context.rotate(armAngle);
    context.fillStyle = main;
    context.fillRect(0, -7, 30 + reach, 14);
    context.fillStyle = flash ? '#ffffff' : glow;
    if (isBolt) {
      context.fillRect(24 + reach, -13, 22, 26);
      context.fillStyle = shade;
      context.fillRect(24 + reach, -13, 22, 6);
    } else {
      context.beginPath();
      context.moveTo(26 + reach, -12);
      context.lineTo(44 + reach, 0);
      context.lineTo(26 + reach, 12);
      context.closePath();
      context.fill();
    }
    context.restore();

    // Block shimmer: crossed arms and a faint arc in front.
    if (fighter.state === 'block' || fighter.state === 'blockstun') {
      context.strokeStyle = 'rgba(157, 220, 255, 0.85)';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(w / 2 + 16, -h + 62, 34, -1.1, 1.1);
      context.stroke();
      context.fillStyle = main;
      context.fillRect(w / 2 - 6, -h + 44, 14, 44);
    }
    context.restore();
  }

  function drawHealthBar(x, y, width, height, ratio, ghostRatio, color, alignRight) {
    context.fillStyle = PALETTE.healthBack;
    roundRect(x, y, width, height, 5);
    context.fill();
    const fillW = Math.max(0, width * ratio);
    const ghostW = Math.max(0, width * ghostRatio);
    if (ghostW > fillW) {
      context.fillStyle = PALETTE.healthChip;
      if (alignRight) context.fillRect(x + width - ghostW, y, ghostW, height);
      else context.fillRect(x, y, ghostW, height);
    }
    context.fillStyle = color;
    if (alignRight) context.fillRect(x + width - fillW, y, fillW, height);
    else context.fillRect(x, y, fillW, height);
    context.strokeStyle = 'rgba(244, 237, 225, 0.35)';
    context.lineWidth = 2;
    roundRect(x, y, width, height, 5);
    context.stroke();
  }

  function drawPips(x, y, count, color) {
    for (let index = 0; index < 2; index += 1) {
      context.fillStyle = index < count ? color : 'rgba(244, 237, 225, 0.18)';
      context.beginPath();
      context.arc(x + index * 26, y, 9, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(244, 237, 225, 0.5)';
      context.lineWidth = 2;
      context.stroke();
    }
  }

  function drawMeter(x, y, width, height, ratio, color, ready, label) {
    context.fillStyle = PALETTE.healthBack;
    roundRect(x, y, width, height, 6);
    context.fill();
    if (ratio > 0) {
      context.fillStyle = ready ? '#ffffff' : color;
      context.globalAlpha = ready ? 0.65 + 0.35 * Math.sin(shakeTime * 6) : 1;
      roundRect(x + 2, y + 2, Math.max(0, (width - 4) * ratio), height - 4, 4);
      context.fill();
      context.globalAlpha = 1;
    }
    context.strokeStyle = 'rgba(244, 237, 225, 0.35)';
    context.lineWidth = 2;
    roundRect(x, y, width, height, 6);
    context.stroke();
    text(label, x + width / 2, y + height + 18, 13, ready ? '#ffffff' : PALETTE.muted, 'center', 800);
  }

  function drawHud(state, realDt) {
    const a = state.fighters[0];
    const b = state.fighters[1];
    for (let index = 0; index < 2; index += 1) {
      const fighter = state.fighters[index];
      const shown = shownHp[index];
      const target = fighter.hp;
      shownHp[index] = shown > target ? Math.max(target, shown - 55 * realDt) : target;
    }
    // Names and health.
    text('BOLT', HEALTH.x, HEALTH.y - 6, 20, PALETTE.text, 'left', 900);
    text('SPROCKET', FIELD.width - HEALTH.x, HEALTH.y - 6, 20, PALETTE.text, 'right', 900);
    drawHealthBar(HEALTH.x, HEALTH.y + 16, HEALTH.width, HEALTH.height, a.hp / 100, shownHp[0] / 100, PALETTE.healthP1, false);
    drawHealthBar(FIELD.width - HEALTH.x - HEALTH.width, HEALTH.y + 16, HEALTH.width, HEALTH.height, b.hp / 100, shownHp[1] / 100, PALETTE.healthP2, true);
    drawPips(HEALTH.x + 6, HEALTH.y + 62, a.roundsWon, PALETTE.healthP1);
    drawPips(FIELD.width - HEALTH.x - 52, HEALTH.y + 62, b.roundsWon, PALETTE.healthP2);
    // Timer in the middle.
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.arc(TIMER.x, TIMER.y + 34, 42, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.stroke();
    text(timerLabel(Math.max(0, Math.ceil(state.timer))), TIMER.x, TIMER.y + 48, 34, PALETTE.timer, 'center', 900);
    // Round marker under the timer.
    text(`ROUND ${state.round}`, TIMER.x, TIMER.y + 96, 15, PALETTE.muted, 'center', 800);
    // Special meters at the bottom corners.
    drawMeter(40, METER.y, METER.width, METER.height, a.meter / 100, PALETTE.meterP1, a.meter >= 100, a.meter >= 100 ? 'OVERDRIVE READY — press T' : 'OVERDRIVE');
    drawMeter(FIELD.width - 40 - METER.width, METER.y, METER.width, METER.height, b.meter / 100, PALETTE.meterP2, b.meter >= 100, b.meter >= 100 ? 'OVERDRIVE READY — press SHIFT' : 'OVERDRIVE');
  }

  function drawBanner(lines, prompt) {
    context.fillStyle = 'rgba(20, 16, 28, 0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    let y = FIELD.height / 2 - 40;
    for (const line of lines) {
      outlinedText(line.text, FIELD.width / 2, y, line.size, line.color, '#14101c', 'center', 900);
      y += line.size + 18;
    }
    if (prompt !== '') text(prompt, FIELD.width / 2, y + 30, 22, PALETTE.muted, 'center', 700);
  }

  function drawTitle(state) {
    context.fillStyle = 'rgba(20, 16, 28, 0.7)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    outlinedText('SCRAP CLASH', FIELD.width / 2, 190, 96, '#ffb347', '#14101c', 'center', 900);
    text('TWO SCRAP ROBOTS. ONE JUNKYARD. BEST OF THREE.', FIELD.width / 2, 232, 22, PALETTE.text, 'center', 800);
    // The two name plates.
    context.fillStyle = 'rgba(28, 22, 38, 0.85)';
    roundRect(240, 300, 360, 92, 10);
    context.fill();
    roundRect(680, 300, 360, 92, 10);
    context.fill();
    context.strokeStyle = PALETTE.boltBody;
    context.lineWidth = 3;
    roundRect(240, 300, 360, 92, 10);
    context.stroke();
    context.strokeStyle = PALETTE.sprocketBody;
    roundRect(680, 300, 360, 92, 10);
    context.stroke();
    text('P1 — BOLT', 420, 342, 30, PALETTE.boltBody, 'center', 900);
    text('P2 — SPROCKET', 860, 342, 30, PALETTE.sprocketBody, 'center', 900);
    text('Bulky. Hits like a dropped fridge.', 420, 374, 17, PALETTE.muted, 'center', 700);
    text('Slim. Fast hands, sharp feet.', 860, 374, 17, PALETTE.muted, 'center', 700);
    // Controls on their own dark strip, so the sparring robots behind never fight the text.
    context.fillStyle = 'rgba(20, 16, 28, 0.75)';
    roundRect(300, 428, 680, 168, 10);
    context.fill();
    text('P1 — A/D move · W jump · S block', FIELD.width / 2, 462, 20, PALETTE.text, 'center', 700);
    text('F jab · G hook · H lunge · T overdrive', FIELD.width / 2, 492, 20, PALETTE.text, 'center', 700);
    text('P2 — ←/→ move · ↑ jump · ↓ block', FIELD.width / 2, 532, 20, PALETTE.text, 'center', 700);
    text(', jab · . hook · / lunge · Right Shift overdrive', FIELD.width / 2, 562, 20, PALETTE.text, 'center', 700);
    text('P pause · first to 2 round wins takes the match', FIELD.width / 2, 592, 18, PALETTE.muted, 'center', 700);
    const pulse = 0.65 + 0.35 * Math.sin(shakeTime * 4);
    context.globalAlpha = pulse;
    text('CLICK OR PRESS SPACE TO FIGHT', FIELD.width / 2, 664, 24, PALETTE.win, 'center', 900);
    context.globalAlpha = 1;
  }

  /** Paint one frame: the stage, the fighters, the particles, the HUD, then the screen's overlay. */
  function draw(state, screen, realDt) {
    shakeTime += realDt;
    const trauma = state.trauma;
    const shake = trauma * trauma;
    const offsetX = 14 * shake * (Math.sin(shakeTime * 47) * 0.6 + Math.sin(shakeTime * 31) * 0.4);
    const offsetY = 10 * shake * (Math.sin(shakeTime * 53) * 0.6 + Math.sin(shakeTime * 37) * 0.4);

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x + offsetX * view.scale, view.y + offsetY * view.scale);

    drawStage();
    for (const fighter of state.fighters) drawFighter(fighter);
    drawParticles(state);
    if (screen !== SCREEN_TITLE) drawHud(state, realDt);

    if (screen === SCREEN_TITLE) {
      drawTitle(state);
    } else if (state.phase === PHASE_INTRO) {
      drawBanner([{ text: `ROUND ${state.round}`, size: 72, color: PALETTE.text }], '');
    } else if (state.phase === PHASE_KO) {
      outlinedText('K.O.!', FIELD.width / 2, FIELD.height / 2 - 30, 120, PALETTE.ko, '#14101c', 'center', 900);
    } else if (state.phase === PHASE_ROUND_END) {
      const winner = state.roundWinner;
      const lines = winner === null
        ? [{ text: 'TIME UP — DRAW', size: 64, color: PALETTE.text }]
        : [{ text: 'K.O.!', size: 88, color: PALETTE.ko }, { text: `${winner.name} WINS THE ROUND`, size: 44, color: PALETTE.win }];
      drawBanner(lines, '');
    } else if (state.phase === PHASE_MATCH_END) {
      const winner = state.winner;
      drawBanner(
        [{ text: `${winner.name} WINS`, size: 84, color: PALETTE.win }, { text: 'THE MATCH', size: 44, color: PALETTE.text }],
        'Press Space or click for a rematch',
      );
    } else if (screen === SCREEN_PAUSED) {
      drawBanner([{ text: 'PAUSED', size: 72, color: PALETTE.text }], 'Press P to resume');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
