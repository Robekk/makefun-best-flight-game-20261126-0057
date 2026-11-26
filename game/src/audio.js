// Meridian Post — the sounds, all synthesised: a puttering engine
// whose note climbs with the throttle, wind that rises with speed, a
// brass chime for a ring flown clean, and a thud that tells the pilot
// exactly how the landing went. No audio files, nothing to load.

export class SoundBox {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  // Browsers only let sound start after a gesture; the title screen's
  // button is that gesture.
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;

    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(ctx.destination);
    this.engineOsc.start();

    const windBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = windBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource();
    wind.buffer = windBuffer; wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(windFilter).connect(this.windGain).connect(ctx.destination);
    wind.start();
  }

  // Called every frame with the flight state; the mix follows the plane.
  follow(s) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + s.throttle * 85 + s.speed * 0.4;
    this.engineOsc.frequency.setTargetAtTime(s.crashed ? 30 : rpm, t, 0.08);
    this.engineGain.gain.setTargetAtTime(s.crashed ? 0 : 0.028 + s.throttle * 0.05, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.11, s.speed * 0.0016), t, 0.15);
  }

  blip(freq, seconds, type = 'sine', gain = 0.12) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(g).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + seconds);
  }

  ring() { this.blip(880, 0.35, 'sine', 0.14); setTimeout(() => this.blip(1318, 0.4, 'sine', 0.1), 70); }
  thud(hard) { this.blip(hard ? 70 : 95, 0.28, 'triangle', 0.3); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.blip(f, 0.4, 'triangle', 0.12), i * 130)); }
  crash() { this.blip(48, 0.8, 'sawtooth', 0.32); }
}
