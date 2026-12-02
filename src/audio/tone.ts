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
  /**
   * Bumped by every play() and stop().
   *
   * play() awaits the context resuming, and a browser may sit on that promise
   * for a noticeable time on a suspended context. Without this counter, pressing
   * Stop during that wait still produced a tone: the request was already in
   * flight and resumed afterwards. The player must be able to cancel a request
   * that has not produced sound yet.
   */
  private generation = 0;

  get isPlaying(): boolean {
    return this.current.length > 0;
  }

  get frequencies(): readonly number[] {
    return this.current;
  }

  async play(frequencies: number[], options: ToneOptions = {}): Promise<void> {
    const valid = frequencies.filter(
      (frequencyHz) => Number.isFinite(frequencyHz) && frequencyHz > 0 && frequencyHz < 12_000,
    );
    const gain = options.gain ?? 0.12;
    const request = ++this.generation;
    const context = await this.ensureContext();
    // stop() or a newer play() ran while the context was resuming: this request
    // is stale, and starting it now would play a tone the player cancelled.
    if (request !== this.generation) return;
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
    this.generation += 1;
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
