/**
 * Procedural Web Audio engine for realistic driving, reversing, tire screech,
 * collision impact, parking fanfare, and crisp UI menu sounds.
 * Zero external audio files required.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private volume = 0.7;
  private muted = false;
  private reverseBeepTimer = 0;
  private started = false;

  unlock(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Engine harmonic drone (dual detuned sawtooth + triangle through lowpass)
      const engineFilter = this.ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 320;
      engineFilter.Q.value = 1.6;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 54;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 108;

      this.engineOsc1.connect(engineFilter);
      this.engineOsc2.connect(engineFilter);
      engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.engineOsc1.start();
      this.engineOsc2.start();

      // Tire friction / screech filtered white noise
      const bufferSize = this.ctx.sampleRate * 1.5;
      const noiseBuf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noiseSrc = this.ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      this.tireFilter = this.ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 1400;
      this.tireFilter.Q.value = 3.5;

      this.tireGain = this.ctx.createGain();
      this.tireGain.gain.value = 0;

      noiseSrc.connect(this.tireFilter);
      this.tireFilter.connect(this.tireGain);
      this.tireGain.connect(this.masterGain);
      noiseSrc.start();

      this.started = true;
    } catch {
      // Audio unavailable (e.g., restricted headless environment)
    }
  }

  setVolume(vol: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  updateDriving(
    active: boolean,
    rpm: number,
    throttle: number,
    speed: number,
    handbrake: boolean,
    steerAbs: number,
    reversing: boolean,
    dt: number,
  ): void {
    if (!this.started || !this.ctx || !this.engineGain || !this.engineOsc1 || !this.engineOsc2 || !this.tireGain) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.tireGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const baseFreq = 46 + rpm * 125;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.05);
    const engLevel = 0.055 + throttle * 0.065 + rpm * 0.035;
    this.engineGain.gain.setTargetAtTime(engLevel, now, 0.06);

    // Tire squeal on hard turns at speed or handbrake braking
    const slip = Math.max(
      handbrake && Math.abs(speed) > 1.8 ? Math.min(1, Math.abs(speed) / 8) : 0,
      steerAbs > 0.35 && Math.abs(speed) > 7 ? (Math.abs(speed) - 7) / 14 : 0,
    );
    this.tireGain.gain.setTargetAtTime(slip * 0.08, now, 0.04);

    // Reverse warning chime
    if (reversing && Math.abs(speed) > 0.1) {
      this.reverseBeepTimer -= dt;
      if (this.reverseBeepTimer <= 0) {
        this.reverseBeepTimer = 0.72;
        this.playTone(980, 0.12, 'sine', 0.045);
      }
    } else {
      this.reverseBeepTimer = 0.15;
    }
  }

  playCollision(intensity: number): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const gain = Math.min(0.45, 0.12 + intensity * 0.05);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playSuccess(): void {
    if (!this.started || !this.ctx || this.muted) return;
    this.playTone(523.25, 0.22, 'triangle', 0.11, 0);
    this.playTone(659.25, 0.24, 'triangle', 0.11, 0.1);
    this.playTone(783.99, 0.28, 'triangle', 0.11, 0.2);
    this.playTone(1046.5, 0.45, 'triangle', 0.13, 0.32);
  }

  playClick(): void {
    if (!this.started || !this.ctx || this.muted) return;
    this.playTone(620, 0.045, 'sine', 0.05);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  dispose(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.started = false;
  }
}
