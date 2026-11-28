/**
 * Lightweight Web Audio synthesizer for SushiRadar's Futomaki roll slicing game.
 * Produces crisp Japanese Yanagiba blade slices, Hinoki board taps, countdown ticks,
 * and pentatonic victory chimes with zero heavy audio assets.
 */

interface WebkitAudioWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export class SushiSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private isMuted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext || (window as unknown as WebkitAudioWindow).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }

    if (!this.noiseBuffer && this.ctx) {
      const length = Math.floor(this.ctx.sampleRate * 0.25);
      const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
  }

  public playSlice(cutIndex: number): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Crisp high-passed nori & rice Yanagiba slice swish
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(3400 + cutIndex * 180, now);
      hp.Q.setValueAtTime(1.4, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.14, now + 0.01);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

      noise.connect(hp);
      hp.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.095);
    }

    // 2. Clean Japanese steel shimmer
    const steelOsc = ctx.createOscillator();
    const steelGain = ctx.createGain();
    steelOsc.type = 'sine';
    steelOsc.frequency.setValueAtTime(2150 + cutIndex * 95, now);
    steelOsc.frequency.exponentialRampToValueAtTime(1450 + cutIndex * 70, now + 0.065);
    steelGain.gain.setValueAtTime(0.0001, now);
    steelGain.gain.linearRampToValueAtTime(0.04, now + 0.006);
    steelGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    steelOsc.connect(steelGain);
    steelGain.connect(ctx.destination);
    steelOsc.start(now);
    steelOsc.stop(now + 0.075);

    // 3. Warm Hinoki wood cutting-board thock slightly after blade contact
    const woodOsc = ctx.createOscillator();
    const woodGain = ctx.createGain();
    woodOsc.type = 'triangle';
    woodOsc.frequency.setValueAtTime(180, now + 0.025);
    woodOsc.frequency.exponentialRampToValueAtTime(76, now + 0.11);
    woodGain.gain.setValueAtTime(0.0001, now + 0.025);
    woodGain.gain.linearRampToValueAtTime(0.14, now + 0.033);
    woodGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    woodOsc.connect(woodGain);
    woodGain.connect(ctx.destination);
    woodOsc.start(now + 0.025);
    woodOsc.stop(now + 0.125);
  }

  public playInvalidCut(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.08);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playTick(urgent: boolean): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(urgent ? 940 : 680, now);
    gain.gain.setValueAtTime(urgent ? 0.08 : 0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playFinish(accuracy: number): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Japanese Yo pentatonic chord arpeggio for strong symmetry
    const notes =
      accuracy >= 72 ? [587.3, 659.3, 784.0, 880.0, 1174.7] : [440, 392, 329.6];

    notes.forEach((freq, idx) => {
      const start = ctx.currentTime + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.noiseBuffer = null;
  }
}
