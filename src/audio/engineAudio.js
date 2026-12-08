// Procedural Web Audio Engine for realistic manual car feedback
// Generates: engine idle/rev hum, low-RPM lugging shudder, stall clunk,
// starter crank, gear clunk, gear grind, curb thump, and checkpoint chime.

export class EngineAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.oscMain = null;
    this.oscSub = null;
    this.engineGain = null;
    this.filter = null;
  }

  init() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.started = true;

    // Master engine gain
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    // Warm low-pass filter so the sawtooth sounds like a small 4-cyl engine
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 260;
    this.filter.Q.value = 2.5;

    // Primary cylinder oscillator
    this.oscMain = this.ctx.createOscillator();
    this.oscMain.type = 'sawtooth';
    this.oscMain.frequency.value = 42;

    // Sub-harmonic rumble oscillator
    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'triangle';
    this.oscSub.frequency.value = 21;

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.65;

    this.oscMain.connect(this.filter);
    this.oscSub.connect(subGain);
    subGain.connect(this.filter);
    this.filter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);

    this.oscMain.start();
    this.oscSub.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.engineGain && this.ctx) {
      if (muted) this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  update(rpm, gas, engineState, isShuddering) {
    if (!this.started || !this.ctx || this.muted) return;

    const now = this.ctx.currentTime;
    if (engineState === 'STALLED' || rpm < 120) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    if (engineState === 'STARTING') {
      // Cranking starter pulse
      const crankFreq = 26 + Math.sin(now * 28) * 6;
      this.oscMain.frequency.setTargetAtTime(crankFreq, now, 0.02);
      this.oscSub.frequency.setTargetAtTime(crankFreq * 0.5, now, 0.02);
      this.filter.frequency.setTargetAtTime(320, now, 0.03);
      this.engineGain.gain.setTargetAtTime(0.11, now, 0.02);
      return;
    }

    // Running engine: 4-cyl firing frequency ~ (RPM / 60) * 2
    let baseFreq = Math.max(24, (rpm / 60) * 1.9);
    if (isShuddering) {
      // Audible chugging/lugging when close to stalling!
      baseFreq += Math.sin(now * 38) * 4.5;
    }

    this.oscMain.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.03);

    const cutoff = 180 + (rpm / 6500) * 950 + gas * 380;
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.04);

    const vol = 0.055 + gas * 0.06 + (rpm / 6500) * 0.05 + (isShuddering ? 0.03 : 0);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.04);
  }

  playShiftClunk() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.07);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playGearGrind() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Harsh metallic buzz + noise burst
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.linearRampToValueAtTime(75, now + 0.25);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 650;
    filter.Q.value = 1.5;

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.30);
  }

  playStall() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(65, now);
    osc.frequency.exponentialRampToValueAtTime(18, now + 0.25);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.30);
  }

  playCurbThump() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.12);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playSuccessChime() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + i * 0.09);
      gain.gain.linearRampToValueAtTime(0.12, now + i * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.32);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.35);
    });
  }
}
