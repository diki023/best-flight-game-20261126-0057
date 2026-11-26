// Synthesised sound, no audio files: an engine drone tied to the throttle,
// wind tied to speed, a chime for a cleared ring, an alarm, a touchdown thud.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let windSrc = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'sine';
    engineOsc2.frequency.value = 110;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineGain);
    engineOsc2.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();

    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 500;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ctx.destination);
    windSrc.start();
    return true;
  }

  function blip(freq, dur, type = 'sine', vol = 0.16, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    // Called every frame while flying: the drone follows throttle, the wind speed.
    update(throttle, speedNorm) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(48 + throttle * 70, t, 0.1);
      engineOsc2.frequency.setTargetAtTime(96 + throttle * 140, t, 0.1);
      engineGain.gain.setTargetAtTime(0.02 + throttle * 0.05, t, 0.1);
      windFilter.frequency.setTargetAtTime(350 + speedNorm * 900, t, 0.15);
      windGain.gain.setTargetAtTime(0.012 + speedNorm * 0.05, t, 0.15);
    },
    ring() {
      blip(880, 0.35);
      blip(1318, 0.4, 'sine', 0.14, 0.07);
      blip(1760, 0.5, 'sine', 0.1, 0.14);
    },
    graze() {
      blip(220, 0.25, 'square', 0.12);
    },
    alarm() {
      blip(660, 0.12, 'square', 0.1);
      blip(660, 0.12, 'square', 0.1, 0.18);
    },
    thud() {
      blip(70, 0.4, 'sine', 0.3);
      blip(140, 0.2, 'sine', 0.15, 0.02);
    },
    click() {
      blip(1200, 0.06, 'sine', 0.08);
    },
  };
}
