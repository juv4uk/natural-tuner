const ATTACK_SECONDS = 0.02;
const RELEASE_SECONDS = 0.06;

export interface ToneOptions {
  /** Peak output gain for the whole chord, before clipping protection. */
  gain?: number;
}

interface Voice {
  oscillator: OscillatorNode;
}

/**
 * Sustained sine reference tones. Pure sines keep the pitch readable and make
 * beats between two notes easy to hear.
 */
export class TonePlayer {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private voices: Voice[] = [];
  private current: number[] = [];
  private playRequestVersion = 0;

  get isPlaying(): boolean {
    return this.current.length > 0;
  }

  get frequencies(): readonly number[] {
    return this.current;
  }

  async play(frequencies: number[], options: ToneOptions = {}): Promise<void> {
    const requestVersion = ++this.playRequestVersion;
    const valid = frequencies.filter(
      (frequencyHz) => Number.isFinite(frequencyHz) && frequencyHz > 0 && frequencyHz < 12_000,
    );
    const gain = options.gain ?? 0.12;
    const context = await this.ensureContext();

    // Stop (or a newer play request) may happen while resume() is pending.
    // A stale request must not create any audio nodes after it resumes.
    if (requestVersion !== this.playRequestVersion) return;

    this.releaseVoices();
    this.current = valid;
    if (valid.length === 0) return;

    const master = context.createGain();
    const now = context.currentTime;
    master.gain.setValueAtTime(0, now);
    master.gain.linearRampToValueAtTime(gain / Math.sqrt(valid.length), now + ATTACK_SECONDS);
    master.connect(context.destination);
    this.master = master;

    for (const frequencyHz of valid) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequencyHz, now);
      oscillator.connect(master);
      oscillator.start(now);
      this.voices.push({ oscillator });
    }
  }

  stop(): void {
    this.playRequestVersion += 1;
    this.current = [];
    this.releaseVoices();
  }

  private async ensureContext(): Promise<AudioContext> {
    if (!this.context) this.context = new AudioContext();
    if (this.context.state === 'suspended') await this.context.resume();
    return this.context;
  }

  private releaseVoices(): void {
    const context = this.context;
    const master = this.master;
    const voices = this.voices;
    this.voices = [];
    this.master = null;
    if (!context || !master) return;

    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + RELEASE_SECONDS);

    for (const { oscillator } of voices) {
      oscillator.stop(now + RELEASE_SECONDS + 0.02);
      oscillator.onended = () => {
        oscillator.disconnect();
        master.disconnect();
      };
    }
  }
}
