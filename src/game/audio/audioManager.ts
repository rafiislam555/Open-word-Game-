import { GameSettings } from '../types';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private uiGain: GainNode | null = null;

  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineActiveGain: GainNode | null = null;

  private skidGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private initialized = false;
  private suspendedByTab = false;
  private lastFootstepAt = 0;

  public initOnGesture(settings: GameSettings['audio']): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended' && !this.suspendedByTab) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.engineGain = ctx.createGain();
      this.effectsGain = ctx.createGain();
      this.ambienceGain = ctx.createGain();
      this.uiGain = ctx.createGain();

      this.engineGain.connect(this.masterGain);
      this.effectsGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.uiGain.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // Shared white noise buffer
      const bufSize = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // Engine synth loop
      this.engineOsc1 = ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 55;
      this.engineOsc2 = ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 27.5;

      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 220;

      this.engineActiveGain = ctx.createGain();
      this.engineActiveGain.gain.value = 0;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineActiveGain);
      this.engineActiveGain.connect(this.engineGain);
      this.engineOsc1.start();
      this.engineOsc2.start();

      // Tire skid noise loop
      const skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1350;
      skidFilter.Q.value = 3.2;
      this.skidGain = ctx.createGain();
      this.skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(this.skidGain);
      this.skidGain.connect(this.effectsGain);
      skidSrc.start();

      // Rain ambience noise loop
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = buf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'lowpass';
      rainFilter.frequency.value = 950;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.ambienceGain);
      rainSrc.start();

      // Police siren osc
      this.sirenOsc = ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      this.sirenOsc.frequency.value = 640;
      this.sirenGain = ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(this.sirenGain);
      this.sirenGain.connect(this.effectsGain);
      this.sirenOsc.start();

      this.initialized = true;
      this.applyVolumes(settings);
    } catch {
      // Ignore audio init errors in restricted headless environments
    }
  }

  public applyVolumes(audio: GameSettings['audio']): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(audio.muted ? 0 : audio.master, now, 0.04);
    this.engineGain?.gain.setTargetAtTime(audio.engine, now, 0.04);
    this.effectsGain?.gain.setTargetAtTime(audio.effects, now, 0.04);
    this.ambienceGain?.gain.setTargetAtTime(audio.ambience, now, 0.04);
    this.uiGain?.gain.setTargetAtTime(audio.ui, now, 0.04);
  }

  public setTabSuspended(hidden: boolean): void {
    this.suspendedByTab = hidden;
    if (!this.ctx) return;
    if (hidden && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!hidden && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public updateContinuous(opts: {
    inVehicle: boolean;
    rpm: number;
    throttle: number;
    skidIntensity: number;
    wetness: number;
    policeActive: boolean;
    nearestPoliceDist: number;
    elapsed: number;
  }): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    if (this.engineActiveGain && this.engineOsc1 && this.engineOsc2 && this.engineFilter) {
      if (opts.inVehicle) {
        const rpmNorm = Math.max(0, Math.min(1, (opts.rpm - 800) / 7000));
        const baseFreq = 38 + rpmNorm * 135;
        this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
        this.engineOsc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);
        this.engineFilter.frequency.setTargetAtTime(180 + rpmNorm * 650 + opts.throttle * 260, now, 0.05);
        this.engineActiveGain.gain.setTargetAtTime(0.11 + opts.throttle * 0.09, now, 0.05);
      } else {
        this.engineActiveGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    if (this.skidGain) {
      this.skidGain.gain.setTargetAtTime(opts.inVehicle ? opts.skidIntensity * 0.14 : 0, now, 0.04);
    }

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(opts.wetness * 0.075, now, 0.25);
    }

    if (this.sirenGain && this.sirenOsc) {
      if (opts.policeActive && opts.nearestPoliceDist < 220) {
        const atten = Math.max(0, 1 - opts.nearestPoliceDist / 220);
        const sweep = 620 + Math.sin(opts.elapsed * 4.5) * 210;
        this.sirenOsc.frequency.setTargetAtTime(sweep, now, 0.03);
        this.sirenGain.gain.setTargetAtTime(0.065 * atten * atten, now, 0.05);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }
  }

  public playHorn(): void {
    if (!this.ctx || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    for (const freq of [340, 425]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(g);
      g.connect(this.effectsGain);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  public playDoorTransition(entering: boolean): void {
    if (!this.ctx || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(entering ? 130 : 165, now);
    osc.frequency.exponentialRampToValueAtTime(entering ? 62 : 78, now + 0.14);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playCollision(intensity01: number): void {
    if (!this.ctx || !this.effectsGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.45, Math.max(0.06, intensity01 * 0.4));

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.effectsGain);
    src.start(now);
    src.stop(now + 0.25);
  }

  public playFootstep(sprinting: boolean): void {
    if (!this.ctx || !this.effectsGain || !this.noiseBuffer) return;
    const nowMs = performance.now();
    const interval = sprinting ? 260 : 410;
    if (nowMs - this.lastFootstepAt < interval) return;
    this.lastFootstepAt = nowMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(sprinting ? 720 : 520, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(sprinting ? 0.06 : 0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(f);
    f.connect(g);
    g.connect(this.effectsGain);
    src.start(now);
    src.stop(now + 0.07);
  }

  public playUiChime(kind: 'click' | 'success' | 'reward' | 'alert' = 'click'): void {
    if (!this.ctx || !this.uiGain) return;
    const now = this.ctx.currentTime;
    const notes =
      kind === 'reward'
        ? [523.25, 659.25, 783.99]
        : kind === 'success'
          ? [440, 587.33]
          : kind === 'alert'
            ? [240, 190]
            : [620];

    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.uiGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(g);
      g.connect(this.uiGain);
      osc.start(t0);
      osc.stop(t0 + 0.2);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
