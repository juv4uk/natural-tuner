import { afterEach, describe, expect, it, vi } from 'vitest';
import { SequenceTonePlayer } from '../src/audio/sequence-player';

class FakeAudioParam {
  value = 0;
  setValueAtTime(value: number) { this.value = value; }
  linearRampToValueAtTime(value: number) { this.value = value; }
  cancelScheduledValues() {}
  setTargetAtTime(value: number) { this.value = value; }
}

class FakeOscillator {
  type = 'sine';
  frequency = new FakeAudioParam();
  onended: (() => void) | null = null;
  connect() {}
  disconnect() {}
  start = vi.fn();
  stop = vi.fn();
}

class FakeGain {
  gain = new FakeAudioParam();
  connect() {}
  disconnect() {}
}

class FakeAudioContext {
  state: AudioContextState = 'running';
  currentTime = 1;
  destination = {};
  oscillators: FakeOscillator[] = [];
  gains: FakeGain[] = [];
  resume = vi.fn(async () => { this.state = 'running'; });
  createOscillator = vi.fn(() => {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  });
  createGain = vi.fn(() => {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('SequenceTonePlayer', () => {
  it('schedules one voice per swara and exposes step callbacks', async () => {
    const context = new FakeAudioContext();
    const timers: Array<() => void> = [];
    const audioWindow = {
      AudioContext: class extends FakeAudioContext {
        constructor() { super(); Object.assign(this, context); }
      },
      setTimeout: vi.fn((callback: TimerHandler) => {
        timers.push(callback as () => void);
        return timers.length;
      }),
      clearTimeout: vi.fn(),
    };
    vi.stubGlobal('window', audioWindow);

    const player = new SequenceTonePlayer();
    const onStep = vi.fn();
    const onComplete = vi.fn();
    const started = await player.play(
      [{ frequencyHz: 220 }, { frequencyHz: 247.5 }, { frequencyHz: 264 }],
      { secondsPerNote: 0.5, onStep, onComplete },
    );

    expect(started).toBe(true);
    expect(player.isPlaying).toBe(true);
    expect(context.createOscillator).toHaveBeenCalledTimes(3);
    expect(audioWindow.setTimeout).toHaveBeenCalledTimes(4);

    timers[1]?.();
    expect(onStep).toHaveBeenCalledWith(1, { frequencyHz: 247.5 });

    timers[3]?.();
    expect(onComplete).toHaveBeenCalledOnce();
    expect(player.isPlaying).toBe(false);
  });

  it('invalidates a pending audio resume when Stop is pressed', async () => {
    let finishResume!: () => void;
    const context = new FakeAudioContext();
    context.state = 'suspended';
    context.resume = vi.fn(() => new Promise<void>((resolve) => { finishResume = () => {
      context.state = 'running';
      resolve();
    }; }));

    const audioWindow = {
      AudioContext: class extends FakeAudioContext {
        constructor() { super(); Object.assign(this, context); }
      },
      setTimeout: vi.fn(() => 1),
      clearTimeout: vi.fn(),
    };
    vi.stubGlobal('window', audioWindow);

    const player = new SequenceTonePlayer();
    const pending = player.play([{ frequencyHz: 220 }]);
    player.stop();
    finishResume();

    await expect(pending).resolves.toBe(false);
    expect(context.createOscillator).not.toHaveBeenCalled();
    expect(player.isPlaying).toBe(false);
  });

  it('rejects an empty sequence and invalid pitch values', async () => {
    vi.stubGlobal('window', {
      AudioContext: FakeAudioContext,
      setTimeout: vi.fn(() => 1),
      clearTimeout: vi.fn(),
    });
    const player = new SequenceTonePlayer();
    await expect(player.play([])).rejects.toThrow(/Немає нот/u);
    await expect(player.play([{ frequencyHz: Number.NaN }])).rejects.toThrow(/некоректну частоту/u);
  });
});
