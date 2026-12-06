// Audio synthesis engine using Web Audio API for tactical duel sound effects
// Does not require external audio files or network requests

class SoundFXEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private initCtx(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSeconds: number): AudioBuffer {
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * durationSeconds));
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  // 1. Play / Place card slam on stone mat with thud impact
  public playPlaceCard(): void {
    try {
      const ctx = this.initCtx();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.13);

      gain.gain.setValueAtTime(0.65, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.16);

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = this.createNoiseBuffer(ctx, 0.06);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.28, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.06);

      whiteNoise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);

      whiteNoise.start(now);
    } catch {
      // AudioContext fallback safe
    }
  }

  // 2. Draw card whoosh sound (sliding from deck)
  public playDrawCard(): void {
    try {
      const ctx = this.initCtx();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(450, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.09);

      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.11);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.12);
    } catch {
      // AudioContext fallback safe
    }
  }

  // 3. Flip card snap & mystic reveal chime
  public playFlipCard(hasFlipEffect: boolean = false): void {
    try {
      const ctx = this.initCtx();
      if (!ctx) return;

      const now = ctx.currentTime;

      // Crisp paper flick noise
      const flick = ctx.createBufferSource();
      flick.buffer = this.createNoiseBuffer(ctx, 0.07);
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.setValueAtTime(1400, now);
      band.frequency.exponentialRampToValueAtTime(2800, now + 0.06);
      band.Q.setValueAtTime(1.5, now);

      const flickGain = ctx.createGain();
      flickGain.gain.setValueAtTime(0.32, now);
      flickGain.gain.exponentialRampToValueAtTime(0.01, now + 0.07);

      flick.connect(band);
      band.connect(flickGain);
      flickGain.connect(ctx.destination);
      flick.start(now);

      // Ascending reveal tone (brighter dual harmonic for FLIP effect monsters)
      const freqs = hasFlipEffect ? [523.25, 783.99, 1046.5] : [380, 620];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.045;
        osc.type = hasFlipEffect ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t + 0.16);

        gain.gain.setValueAtTime(hasFlipEffect ? 0.24 : 0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.2);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.22);
      });
    } catch {
      // AudioContext fallback safe
    }
  }

  // 4. Attack lunge whoosh & energy strike
  public playAttackStrike(): void {
    try {
      const ctx = this.initCtx();
      if (!ctx) return;

      const now = ctx.currentTime;

      // Directional blade/charge punch
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.25);

      gain.gain.setValueAtTime(0.65, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.27);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.29);

      // Sharp air slash burst
      const slash = ctx.createBufferSource();
      slash.buffer = this.createNoiseBuffer(ctx, 0.14);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(1800, now);
      hp.frequency.exponentialRampToValueAtTime(420, now + 0.13);

      const slashGain = ctx.createGain();
      slashGain.gain.setValueAtTime(0.35, now);
      slashGain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);

      slash.connect(hp);
      hp.connect(slashGain);
      slashGain.connect(ctx.destination);
      slash.start(now);
    } catch {
      // AudioContext fallback safe
    }
  }

  // 5. Monster collision / direct hit shockwave impact
  public playCollisionImpact(heavy: boolean = false): void {
    try {
      const ctx = this.initCtx();
      if (!ctx) return;

      const now = ctx.currentTime;

      // Sub-bass clash thud
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(heavy ? 130 : 165, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + (heavy ? 0.26 : 0.18));

      subGain.gain.setValueAtTime(heavy ? 0.8 : 0.55, now);
      subGain.gain.exponentialRampToValueAtTime(0.01, now + (heavy ? 0.28 : 0.2));

      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + (heavy ? 0.3 : 0.22));

      // Metallic transient spark
      const spark = ctx.createBufferSource();
      spark.buffer = this.createNoiseBuffer(ctx, 0.09);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(heavy ? 1200 : 2200, now);
      bp.Q.setValueAtTime(2.0, now);

      const sparkGain = ctx.createGain();
      sparkGain.gain.setValueAtTime(heavy ? 0.45 : 0.3, now);
      sparkGain.gain.exponentialRampToValueAtTime(0.01, now + 0.09);

      spark.connect(bp);
      bp.connect(sparkGain);
      sparkGain.connect(ctx.destination);
      spark.start(now);
    } catch {
      // AudioContext fallback safe
    }
  }

  // 6. Multi-layered destruction explosion & card shatter sound
  public playDestruction(): void {
    try {
      const ctx = this.initCtx();
      if (!ctx) return;

      const now = ctx.currentTime;

      // Layer A: Deep explosion sub-boom
      const boom = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boom.type = 'triangle';
      boom.frequency.setValueAtTime(160, now);
      boom.frequency.exponentialRampToValueAtTime(24, now + 0.44);

      boomGain.gain.setValueAtTime(0.75, now);
      boomGain.gain.exponentialRampToValueAtTime(0.01, now + 0.46);

      boom.connect(boomGain);
      boomGain.connect(ctx.destination);
      boom.start(now);
      boom.stop(now + 0.48);

      // Layer B: Filtered explosion rumble / debris crackle
      const rumble = ctx.createBufferSource();
      rumble.buffer = this.createNoiseBuffer(ctx, 0.45);
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(2600, now);
      lowpass.frequency.exponentialRampToValueAtTime(160, now + 0.42);

      const rumbleGain = ctx.createGain();
      rumbleGain.gain.setValueAtTime(0.55, now);
      rumbleGain.gain.exponentialRampToValueAtTime(0.01, now + 0.44);

      rumble.connect(lowpass);
      lowpass.connect(rumbleGain);
      rumbleGain.connect(ctx.destination);
      rumble.start(now);

      // Layer C: Descending shatter resonance
      const shatter = ctx.createOscillator();
      const shatterGain = ctx.createGain();
      shatter.type = 'square';
      shatter.frequency.setValueAtTime(620, now);
      shatter.frequency.exponentialRampToValueAtTime(65, now + 0.3);

      shatterGain.gain.setValueAtTime(0.22, now);
      shatterGain.gain.exponentialRampToValueAtTime(0.01, now + 0.32);

      shatter.connect(shatterGain);
      shatterGain.connect(ctx.destination);
      shatter.start(now);
      shatter.stop(now + 0.34);
    } catch {
      // AudioContext fallback safe
    }
  }

  // 7. Card return to hand / bounce whoosh sound
  public playReturnToHand(): void {
    try {
      const ctx = this.initCtx();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.18);

      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.25);
    } catch {
      // AudioContext fallback safe
    }
  }

  // 8. Magic shield / Kuriboh / Waboku barrier sound
  public playMagicShield(): void {
    try {
      const ctx = this.initCtx();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.15);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.35);

      gain.gain.setValueAtTime(0.55, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.38);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.4);
    } catch {
      // AudioContext fallback safe
    }
  }

  // 9. Healing chime (GAIN_LP spells like Dian Keto)
  public playHeal(): void {
    try {
      const ctx = this.initCtx();
      if (!ctx) return;

      const now = ctx.currentTime;
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + i * 0.055;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.26);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.28);
      });
    } catch {
      // AudioContext fallback safe
    }
  }

  // 10. Time Wizard roulette spin / rapid ticking sound
  public playRouletteSpin(): void {
    try {
      const ctx = this.initCtx();
      if (!ctx) return;

      const now = ctx.currentTime;
      for (let i = 0; i < 8; i++) {
        const tickTime = now + i * 0.09;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'square';
        osc.frequency.setValueAtTime(700 + i * 70, tickTime);
        gain.gain.setValueAtTime(0.22, tickTime);
        gain.gain.exponentialRampToValueAtTime(0.01, tickTime + 0.04);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(tickTime);
        osc.stop(tickTime + 0.05);
      }
    } catch {
      // AudioContext fallback safe
    }
  }
}

export const soundFX = new SoundFXEngine();
