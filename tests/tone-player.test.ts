import { afterEach, describe, expect, it, vi } from 'vitest';
import { TonePlayer } from '../src/audio/tone';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TonePlayer cancellation', () => {
  it('does not start a delayed tone after Stop is pressed during AudioContext.resume()', async () => {
    let settleResume: (() => void) | null = null;
    let createdOscillators = 0;

    class DeferredAudioContext {
      state = 'suspended';
      currentTime = 0;
      destination = {};

      resume(): Promise<void> {
        return new Promise((resolve) => {
          settleResume = resolve;
        });
      }

      createGain(): never {
        throw new Error('A cancelled play request must not create an output gain node.');
      }

      createOscillator(): never {
        createdOscillators += 1;
        throw new Error('A cancelled play request must not create an oscillator.');
      }
    }

    vi.stubGlobal('AudioContext', DeferredAudioContext);

    const player = new TonePlayer();
    const pendingPlay = player.play([440]);

    player.stop();
    expect(settleResume).not.toBeNull();

    settleResume!();
    await pendingPlay;

    expect(createdOscillators).toBe(0);
    expect(player.isPlaying).toBe(false);
    expect(player.frequencies).toEqual([]);
  });
});
