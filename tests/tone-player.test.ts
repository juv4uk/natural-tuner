import { afterEach, describe, expect, it, vi } from 'vitest';
import { TonePlayer } from '../src/audio/tone';

class FakeAudioParam {
  value = 0;

  readonly setValueAtTime = vi.fn((value: number, _time: number) => {
    this.value = value;
  });

  readonly linearRampToValueAtTime = vi.fn((value: number, _time: number) => {
    this.value = value;
  });

  readonly cancelScheduledValues = vi.fn();
}

class FakeGainNode {
  readonly gain = new FakeAudioParam();
  readonly connect = vi.fn();
  readonly disconnect = vi.fn();
}

class FakeOscillatorNode {
  readonly frequency = new FakeAudioParam();
  type: OscillatorType = 'sine';
  onended: OscillatorNode['onended'] = null;
  readonly connect = vi.fn();
  readonly start = vi.fn();
  readonly stop = vi.fn();
  readonly disconnect = vi.fn();
}

class FakeAudioContext {
  state: AudioContextState;
  readonly currentTime = 0;
  readonly destination = {} as AudioNode;
  readonly oscillators: FakeOscillatorNode[] = [];
  readonly gains: FakeGainNode[] = [];
  private readonly resumeTask: () => Promise<void>;

  readonly resume = vi.fn(async () => {
    await this.resumeTask();
    this.state = 'running';
  });

  readonly createGain = vi.fn(() => {
    const gain = new FakeGainNode();
    this.gains.push(gain);
    return gain as unknown as GainNode;
  });

  readonly createOscillator = vi.fn(() => {
    const oscillator = new FakeOscillatorNode();
    this.oscillators.push(oscillator);
    return oscillator as unknown as OscillatorNode;
  });

  constructor(
    initialState: AudioContextState = 'suspended',
    resumeTask: () => Promise<void> = async () => {},
  ) {
    this.state = initialState;
    this.resumeTask = resumeTask;
  }
}

function installAudioContext(context: FakeAudioContext) {
  vi.stubGlobal('AudioContext', vi.fn().mockImplementation(() => context));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TonePlayer playback lifecycle', () => {
  it('does not start delayed oscillators when Stop is pressed during AudioContext.resume()', async () => {
    let finishResume!: () => void;
    const resumeGate = new Promise<void>((resolve) => {
      finishResume = resolve;
    });
    const context = new FakeAudioContext('suspended', () => resumeGate);
    installAudioContext(context);

    const player = new TonePlayer();
    const pendingPlayback = player.play([440, 660]);

    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(context.createOscillator).not.toHaveBeenCalled();

    player.stop();
    finishResume();
    await pendingPlayback;

    expect(context.createOscillator).not.toHaveBeenCalled();
    expect(player.isPlaying).toBe(false);
    expect(player.frequencies).toEqual([]);
  });

  it('starts each requested voice and releases all of them on Stop', async () => {
    const context = new FakeAudioContext();
    installAudioContext(context);

    const player = new TonePlayer();
    await player.play([440, 660], { gain: 0.2 });

    expect(context.createOscillator).toHaveBeenCalledTimes(2);
    expect(context.oscillators.map((voice) => voice.frequency.value)).toEqual([440, 660]);
    expect(player.isPlaying).toBe(true);
    expect(player.frequencies).toEqual([440, 660]);

    player.stop();

    expect(player.isPlaying).toBe(false);
    expect(player.frequencies).toEqual([]);
    expect(context.oscillators.every((voice) => voice.stop.mock.calls.length === 1)).toBe(true);
    expect(context.gains[0]!.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 0.06);
  });

  it('ignores invalid frequencies without creating an audio context', async () => {
    const audioContextConstructor = vi.fn();
    vi.stubGlobal('AudioContext', audioContextConstructor);

    const player = new TonePlayer();
    await player.play([0, Number.NaN, -440, 12_000]);

    expect(audioContextConstructor).not.toHaveBeenCalled();
    expect(player.isPlaying).toBe(false);
  });
});
