import { afterEach, describe, expect, it, vi } from 'vitest';
import { TonePlayer } from '../src/audio/tone';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TonePlayer cancellation', () => {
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
