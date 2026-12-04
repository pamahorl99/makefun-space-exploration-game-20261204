// Synthesised sound, no audio files: a tiny WebAudio kit for thrust, pickups, scans,
// alarms and the win chord. Everything is an oscillator or filtered noise, so the game
// loads nothing over the network and stays silent until the player first presses a key.

export function createAudio() {
  let context = null;
  let master = null;
  let thrustGain = null;
  let thrustOsc = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
      // The thrust hum: a low sawtooth whose gain follows the throttle.
      thrustOsc = context.createOscillator();
      thrustOsc.type = 'sawtooth';
      thrustOsc.frequency.value = 52;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      thrustGain = context.createGain();
      thrustGain.gain.value = 0;
      thrustOsc.connect(filter);
      filter.connect(thrustGain);
      thrustGain.connect(master);
      thrustOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, volume, slideTo) {
    if (!ensure() || muted) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  return {
    /** Call from any user gesture so the browser unlocks audio. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    setThrust(on) {
      if (!ensure() || muted) return;
      thrustGain.gain.setTargetAtTime(on ? 0.12 : 0, context.currentTime, 0.08);
    },
    pickup() { tone(660, 0.12, 'sine', 0.25, 990); },
    fuel() { tone(440, 0.15, 'triangle', 0.22, 660); },
    scan() { tone(880, 0.3, 'sine', 0.2, 1320); tone(1320, 0.4, 'sine', 0.12, 1760); },
    chart() { tone(523, 0.14, 'triangle', 0.25); setTimeout(() => tone(784, 0.2, 'triangle', 0.25), 120); },
    artifact() { tone(392, 0.16, 'triangle', 0.25); setTimeout(() => tone(523, 0.16, 'triangle', 0.25), 140); setTimeout(() => tone(659, 0.3, 'triangle', 0.25), 280); },
    hit() { tone(160, 0.18, 'square', 0.2, 70); },
    alarm() { tone(220, 0.25, 'square', 0.14, 180); },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.25), i * 160));
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.35;
      return muted;
    },
    isMuted() { return muted; },
  };
}
