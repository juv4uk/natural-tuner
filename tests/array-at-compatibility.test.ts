import { describe, expect, it } from 'vitest';
import { RadialPitchHistory } from '../src/core/radial-pitch-history';
import { PitchTraceRecorder } from '../src/core/trace-recorder';

describe('legacy WebView array compatibility', () => {
  it('keeps the live pitch-history render path working without Array.prototype.at', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(Array.prototype, 'at');
    let latestFrequency: number | undefined;

    try {
      Object.defineProperty(Array.prototype, 'at', {
        configurable: true,
        writable: true,
        value: undefined,
      });

      const history = new RadialPitchHistory();
      history.add(0, 440, 440);
      history.add(30, 441, 440);
      latestFrequency = history.getGeometry(30, 440).latestPoint?.frequencyHz;
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(Array.prototype, 'at', originalDescriptor);
      } else {
        delete (Array.prototype as Array<unknown> & { at?: unknown }).at;
      }
    }

    expect(latestFrequency).toBe(441);
  });

  it('keeps pitch-trace recording compatible without Array.prototype.at', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(Array.prototype, 'at');
    let durationMs: number | undefined;

    try {
      Object.defineProperty(Array.prototype, 'at', {
        configurable: true,
        writable: true,
        value: undefined,
      });

      const recorder = new PitchTraceRecorder({ minSampleIntervalMs: 10 });
      recorder.start();
      recorder.add(100, 440);
      recorder.add(120, 442);
      durationMs = recorder.durationMs;
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(Array.prototype, 'at', originalDescriptor);
      } else {
        delete (Array.prototype as Array<unknown> & { at?: unknown }).at;
      }
    }

    expect(durationMs).toBe(20);
  });
});
