// Synthesized sound only: every effect is oscillators through one gain node, no audio
// files and no network. The context is created on the first key press or click, since a
// browser will not let audio start before a gesture; until then every call is a no-op,
// so the game also runs silent in a headless screenshot.

export function createAudio() {
  let context = null;
  let master = null;

  function ensure() {
    if (context !== null) return context !== false;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext === undefined) {
        context = false;
        return false;
      }
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.4;
      master.connect(context.destination);
    } catch {
      context = false;
      return false;
    }
    return true;
  }

  /** Call from any key or pointer handler: the gesture that lets audio start. */
  function unlock() {
    if (!ensure() || context.state !== 'suspended') return;
    context.resume().catch(() => {});
  }

  function tone(type, from, to, seconds, volume, delay = 0) {
    if (!ensure() || context === false) return;
    try {
      const start = context.currentTime + delay;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, start);
      if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + seconds + 0.02);
    } catch {
      // Audio is decoration: a failure here never stops the game.
    }
  }

  return {
    unlock,
    /** A landed blow: a low thump plus a short square snap; heavier moves hit lower. */
    punch(move) {
      const heavy = move === 'overdrive' ? 1.6 : move === 'lunge' ? 1.25 : move === 'hook' ? 1.0 : 0.8;
      tone('sine', 150 * heavy, 55, 0.12 * heavy, 0.9);
      tone('square', 320, 90, 0.06, 0.35);
    },
    /** A blocked blow: a bright metallic tick, no thump. */
    block() {
      tone('square', 1250, 900, 0.05, 0.3);
      tone('triangle', 820, 620, 0.07, 0.25);
    },
    jump() {
      tone('sine', 280, 620, 0.13, 0.25);
    },
    /** The KO boom: a long low drop with a hard edge underneath. */
    ko() {
      tone('sine', 130, 32, 0.55, 1.0);
      tone('square', 70, 38, 0.4, 0.5);
    },
    /** The round bell: two clear tones, a beat apart. */
    bell() {
      tone('sine', 880, 880, 0.28, 0.5);
      tone('sine', 1318, 1318, 0.34, 0.4, 0.3);
    },
    /** Overdrive igniting: a rising saw sweep. */
    overdrive() {
      tone('sawtooth', 180, 1250, 0.35, 0.4);
      tone('sine', 90, 360, 0.35, 0.5);
    },
    click() {
      tone('square', 700, 500, 0.05, 0.25);
    },
  };
}
