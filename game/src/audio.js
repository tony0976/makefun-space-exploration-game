// Synthesised sound: every blip and hum comes from WebAudio oscillators,
// no audio files. The context is created on the first user gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let humOsc = null;
  let humGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      humOsc = ctx.createOscillator();
      humOsc.type = 'sawtooth';
      humOsc.frequency.value = 52;
      humGain = ctx.createGain();
      humGain.gain.value = 0;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 320;
      humOsc.connect(filt);
      filt.connect(humGain);
      humGain.connect(master);
      humOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock() {
      ensure();
    },
    setMuted(m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    // The scan probe's ping, rising as the ring closes.
    ping(progress) {
      if (!ensure()) return;
      tone(620 + progress * 420, 0.16, 'sine', 0.16);
    },
    // A discovery lands: a short rising arpeggio.
    arpeggio() {
      if (!ensure()) return;
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.2, i * 0.07));
    },
    // A rock hit: a low thud.
    thud() {
      if (!ensure()) return;
      tone(120, 0.22, 'sine', 0.4, 0, 55);
      tone(70, 0.3, 'square', 0.12, 0, 40);
    },
    // The thrust hum follows the throttle.
    setThrust(on) {
      if (!ctx || !humGain) return;
      const target = muted ? 0 : on ? 0.06 : 0;
      humGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      if (humOsc) humOsc.frequency.setTargetAtTime(on ? 64 : 52, ctx.currentTime, 0.1);
    },
    // A soft click for UI actions.
    click() {
      if (!ensure()) return;
      tone(880, 0.07, 'sine', 0.12);
    },
  };
}
