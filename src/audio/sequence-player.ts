export interface SequenceTone {
  frequencyHz: number;
}

export interface SequencePlaybackOptions {
  /** Duration of each note, in seconds. */
  secondsPerNote?: number;
  /** Peak gain for each note, from 0.01 to 0.3. */
  gain?: number;
  onStep?: (index: number, note: SequenceTone) => void;
  onComplete?: () => void;
}

interface ActiveVoice {
  oscillator: OscillatorNode;
  envelope: GainNode;
}

/**
 * A short-note sequence player for raga reference exercises.
 *
 * It schedules notes against AudioContext time rather than chaining browser
 * timers. A generation token invalidates a pending AudioContext.resume(), so
 * pressing Stop cannot start sound later after the player was stopped.
 */
export class SequenceTonePlayer {
  private context: AudioContext | null = null;
  private voices: ActiveVoice[] = [];
  private timers: number[] = [];
  private generation = 0;
  private playing = false;

  get isPlaying(): boolean {
    return this.playing;
  }

  async play(
    notes: readonly SequenceTone[],
    options: SequencePlaybackOptions = {},
  ): Promise<boolean> {
    this.stop();

    if (notes.length === 0) {
      throw new RangeError('Немає нот для відтворення.');
    }

    const secondsPerNote = options.secondsPerNote ?? 0.8;
    const gain = options.gain ?? 0.14;
    if (!Number.isFinite(secondsPerNote) || secondsPerNote < 0.25 || secondsPerNote > 3) {
      throw new RangeError('Тривалість ноти має бути від 0,25 до 3 секунд.');
    }
    if (!Number.isFinite(gain) || gain < 0.01 || gain > 0.3) {
      throw new RangeError('Гучність має бути від 0,01 до 0,3.');
    }
    for (const [index, note] of notes.entries()) {
      if (!Number.isFinite(note.frequencyHz) || note.frequencyHz < 20 || note.frequencyHz >= 12_000) {
        throw new RangeError('Нота ' + (index + 1) + ' має некоректну частоту.');
      }
    }

    const request = this.generation;
    const context = this.getContext();
    if (context.state === 'suspended') await context.resume();
    if (request !== this.generation) return false;

    const startAt = context.currentTime + 0.035;
    const duration = secondsPerNote;
    const attack = Math.min(0.025, duration * 0.15);
    const release = Math.min(0.07, duration * 0.2);

    notes.forEach((note, index) => {
      const start = startAt + index * duration;
      const end = start + duration;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(note.frequencyHz, start);
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(gain, start + attack);
      envelope.gain.setValueAtTime(gain, Math.max(start + attack, end - release));
      envelope.gain.linearRampToValueAtTime(0, end);
      oscillator.connect(envelope);
      envelope.connect(context.destination);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(end + 0.01);
      this.voices.push({ oscillator, envelope });

      const timer = window.setTimeout(() => {
        if (request === this.generation) options.onStep?.(index, note);
      }, index * duration * 1000);
      this.timers.push(timer);
    });

    this.playing = true;
    const completionTimer = window.setTimeout(() => {
      if (request !== this.generation) return;
      this.timers = [];
      this.voices = [];
      this.playing = false;
      options.onComplete?.();
    }, notes.length * duration * 1000 + 90);
    this.timers.push(completionTimer);

    return true;
  }

  stop(): void {
    this.generation += 1;
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers = [];
    this.playing = false;

    const context = this.context;
    const voices = this.voices;
    this.voices = [];
    if (!context) return;

    const now = context.currentTime;
    for (const voice of voices) {
      try {
        voice.envelope.gain.cancelScheduledValues(now);
        voice.envelope.gain.setTargetAtTime(0, now, 0.015);
        voice.oscillator.stop(now + 0.07);
      } catch {
        // A voice may already have reached its scheduled end.
      }
    }
  }

  private getContext(): AudioContext {
    if (this.context) return this.context;
    if (typeof window.AudioContext !== 'function') {
      throw new Error('Цей браузер не підтримує Web Audio.');
    }
    this.context = new window.AudioContext();
    return this.context;
  }
}
