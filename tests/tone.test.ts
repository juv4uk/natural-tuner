import { afterEach, describe, expect, it, vi } from 'vitest';
import { TonePlayer } from '../src/audio/tone';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TonePlayer cancellation', () => {
  it('only starts the latest play request when multiple calls await the same resume', async () => {
    const resumeCallbacks: Array<() => void> = [];
    let gainNodesCreated = 0;
    let oscillatorsCreated = 0;

    class PendingAudioContext {
      state: AudioContextState = 'suspended';
      currentTime = 0;
      destination = {} as AudioNode;

      resume(): Promise<void> {
        return new Promise((resolve) => {
          resumeCallbacks.push(() => {
            this.state = 'running';
            resolve();
          });
        });
      }

      createGain(): GainNode {
        gainNodesCreated += 1;
        return {
          gain: {
            value: 0,
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            cancelScheduledValues: vi.fn(),
          },
          connect: vi.fn(),
          disconnect: vi.fn(),
        } as unknown as GainNode;
      }

      createOscillator(): OscillatorNode {
        oscillatorsCreated += 1;
        return {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
          disconnect: vi.fn(),
          onended: null,
        } as unknown as OscillatorNode;
      }
    }

    vi.stubGlobal('AudioContext', PendingAudioContext);

    const player = new TonePlayer();
    const stalePlayback = player.play([440]);
    const currentPlayback = player.play([660]);

    expect(resumeCallbacks).toHaveLength(2);
    resumeCallbacks[0]!();
    await Promise.resolve();
    expect(gainNodesCreated).toBe(0);

    resumeCallbacks[1]!();
    await Promise.all([stalePlayback, currentPlayback]);

    expect(gainNodesCreated).toBe(1);
    expect(oscillatorsCreated).toBe(1);
    expect(player.frequencies).toEqual([660]);
    expect(player.isPlaying).toBe(true);

    player.stop();
  });

  it('does not start a stale tone after Stop is pressed while AudioContext resumes', async () => {
    let finishResume: (() => void) | undefined;

    class PendingAudioContext {
      state: AudioContextState = 'suspended';
      currentTime = 0;
      destination = {};

      resume(): Promise<void> {
        return new Promise((resolve) => {
          finishResume = () => {
            this.state = 'running';
            resolve();
          };
        });
      }

      createGain(): never {
        throw new Error('A cancelled request must not create gain nodes.');
      }
    }

    vi.stubGlobal('AudioContext', PendingAudioContext);

    const player = new TonePlayer();
    const pendingPlayback = player.play([440]);

    expect(finishResume).toBeTypeOf('function');
    player.stop();
    finishResume!();
    await pendingPlayback;

    expect(player.isPlaying).toBe(false);
    expect(player.frequencies).toEqual([]);
  });
});
