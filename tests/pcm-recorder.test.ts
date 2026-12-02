import { describe, expect, it } from 'vitest';
import { encodeMonoPcm16Wav } from '../src/audio/pcm-recorder';

describe('mono PCM WAV encoding', () => {
  it('writes a valid 16-bit mono RIFF/WAVE header and signed little-endian samples', async () => {
    const blob = encodeMonoPcm16Wav(new Float32Array([-1, -0.5, 0, 0.5, 1]), 48_000);
    const buffer = await blob.arrayBuffer();
    const view = new DataView(buffer);
    const readText = (offset: number, length: number): string =>
      String.fromCharCode(...new Uint8Array(buffer, offset, length));

    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBe(54);
    expect(readText(0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(46);
    expect(readText(8, 4)).toBe('WAVE');
    expect(readText(12, 4)).toBe('fmt ');
    expect(view.getUint32(16, true)).toBe(16);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(48_000);
    expect(view.getUint32(28, true)).toBe(96_000);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(readText(36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(10);
    expect(Array.from({ length: 5 }, (_, index) => view.getInt16(44 + index * 2, true)))
      .toEqual([-32768, -16384, 0, 16384, 32767]);
  });

  it('clips samples outside the PCM range and replaces non-finite samples with silence', async () => {
    const blob = encodeMonoPcm16Wav(
      new Float32Array([-2, Number.NaN, Number.POSITIVE_INFINITY, 2]),
      44_100,
    );
    const view = new DataView(await blob.arrayBuffer());
    expect(Array.from({ length: 4 }, (_, index) => view.getInt16(44 + index * 2, true)))
      .toEqual([-32768, 0, 0, 32767]);
  });

  it('rejects invalid rates and empty recordings', () => {
    expect(() => encodeMonoPcm16Wav(new Float32Array([0]), 7_999)).toThrow(RangeError);
    expect(() => encodeMonoPcm16Wav(new Float32Array([0]), 44_100.5)).toThrow(RangeError);
    expect(() => encodeMonoPcm16Wav(new Float32Array(), 44_100)).toThrow(RangeError);
  });
});
