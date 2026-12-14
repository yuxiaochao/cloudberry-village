class CozySoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    slideTo?: number,
    delay = 0
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTapVillager() {
    this.tone(523.25, 0.1, 'triangle', 0.14, 783.99);
    this.tone(1046.5, 0.12, 'sine', 0.09, undefined, 0.06);
  }

  playRoad() {
    this.tone(392, 0.055, 'triangle', 0.08, 440);
  }

  playPlace() {
    this.tone(330, 0.09, 'triangle', 0.13, 440);
    this.tone(523.25, 0.11, 'sine', 0.09, undefined, 0.05);
  }

  playRemove() {
    this.tone(330, 0.1, 'sine', 0.1, 220);
  }

  playHarvest() {
    this.tone(659.25, 0.09, 'sine', 0.1, 880);
  }

  playOrderDeliver() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.22, 'triangle', 0.12, undefined, i * 0.07));
  }

  playUnlockZone() {
    const chord = [440, 554.37, 659.25, 880, 1108.73];
    chord.forEach((n, i) => this.tone(n, 0.35, 'triangle', 0.13, undefined, i * 0.08));
  }
}

export const sound = new CozySoundEngine();
