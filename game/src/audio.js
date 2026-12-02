// Sound, synthesised — no audio files, no network. A WebAudio engine hum
// whose pitch follows the speed, tyre noise while drifting, and short beeps
// for the countdown and the finish. Everything starts on the first gesture,
// so a browser never blocks it.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      // Engine: two detuned saws through a low-pass, quiet enough to sit under.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      // Skid: looped white noise through a band-pass.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 950;
      band.Q.value = 0.8;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function beep(freq, dur, when = 0, vol = 0.16) {
    if (!ctx || muted) return;
    try {
      const t = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    } catch { /* sound is decoration, never a crash */ }
  }

  return {
    unlock,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    /** Call every frame while racing: engine pitch + skid level follow the car. */
    update(speed, drifting, scraping, racing) {
      if (!ctx || !started || muted) return;
      try {
        const s = Math.min(1, Math.abs(speed) / 560);
        const target = racing ? 0.028 + s * 0.05 : 0;
        engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
        const freq = 55 + s * 165 + (drifting ? 18 : 0);
        engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.05);
        engineOsc2.frequency.setTargetAtTime(freq * 1.494, ctx.currentTime, 0.05);
        const skidTarget = drifting || scraping ? 0.05 : 0;
        skidGain.gain.setTargetAtTime(skidTarget, ctx.currentTime, 0.06);
      } catch { /* ignore */ }
    },
    countBeep(final) {
      unlock();
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, final ? 0.2 : 0.16);
    },
    lapBeep() { beep(660, 0.12); beep(990, 0.2, 0.1); },
    finishFanfare() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.28, i * 0.13, 0.18));
    },
  };
}
