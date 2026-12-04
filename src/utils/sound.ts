type SoundKind = 'move' | 'capture' | 'check' | 'error' | 'success';

class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public play(kind: SoundKind) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    try {
      if (kind === 'move') {
        this.tone(ctx, 210, 110, 0.06, 'triangle', 0.16, now);
      } else if (kind === 'capture') {
        this.tone(ctx, 320, 90, 0.08, 'sawtooth', 0.18, now);
      } else if (kind === 'check') {
        this.tone(ctx, 520, 680, 0.11, 'sine', 0.15, now);
        this.tone(ctx, 680, 520, 0.11, 'sine', 0.12, now + 0.08);
      } else if (kind === 'error') {
        this.tone(ctx, 180, 125, 0.14, 'sawtooth', 0.14, now);
      } else if (kind === 'success') {
        this.tone(ctx, 440, 440, 0.09, 'sine', 0.12, now);
        this.tone(ctx, 554.37, 554.37, 0.09, 'sine', 0.12, now + 0.07);
        this.tone(ctx, 659.25, 659.25, 0.16, 'sine', 0.14, now + 0.14);
      }
    } catch {
      // Ignore audio failures when browser autoplay blocks audio
    }
  }

  private tone(
    ctx: AudioContext,
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime: number
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);

    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}

export const soundEngine = new SoundEngine();
