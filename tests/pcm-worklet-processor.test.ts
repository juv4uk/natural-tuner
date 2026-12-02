import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { detectPitchYin } from '../src/audio/yin';
import { encodeMonoPcm16Wav } from '../src/audio/pcm-recorder';

interface WorkletMessage {
  type: 'chunk' | 'stopped';
  samples?: ArrayBuffer;
  reason?: string;
  totalSamples?: number;
}

interface WorkletPort {
  onmessage: ((event: { data: unknown }) => void) | null;
  postMessage(message: unknown, transfer?: ArrayBuffer[]): void;
}

interface WorkletProcessorInstance {
  port: WorkletPort;
  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean;
}

type WorkletProcessorConstructor = new (
  options: { processorOptions?: Record<string, number> },
) => WorkletProcessorInstance;

function loadWorklet(options: { maxSamples: number; chunkSize: number }) {
  const messages: WorkletMessage[] = [];
  const transferLists: ArrayBuffer[][] = [];
  let processorName = '';
  let Processor: WorkletProcessorConstructor | null = null;

  class TestAudioWorkletProcessor {
    port: WorkletPort = {
      onmessage: null,
      postMessage: (message: unknown, transfer: ArrayBuffer[] = []): void => {
        messages.push(message as WorkletMessage);
        transferLists.push(transfer);
      },
    };
  }

  const source = readFileSync(
    new URL('../public/worklets/pcm-capture-processor.js', import.meta.url),
    'utf8',
  );

  runInNewContext(source, {
    AudioWorkletProcessor: TestAudioWorkletProcessor,
    registerProcessor: (name: string, constructor: WorkletProcessorConstructor): void => {
      processorName = name;
      Processor = constructor;
    },
  });

  if (!Processor) throw new Error('AudioWorklet processor did not register.');

  const registeredProcessor = Processor as unknown as WorkletProcessorConstructor;
  return {
    name: processorName,
    messages,
    transferLists,
    processor: new registeredProcessor({ processorOptions: options }),
  };
}

function chunksOf(messages: readonly WorkletMessage[]): Float32Array[] {
  return messages
    .filter((message) => message.type === 'chunk' && message.samples)
    .map((message) => new Float32Array(message.samples!));
}

describe('AudioWorklet PCM processor itself', () => {
  it('downmixes stereo input, silences output and flushes the final partial block', () => {
    const worklet = loadWorklet({ maxSamples: 1_000, chunkSize: 128 });
    const left = new Float32Array([0.2, 0.4, 0.6, 0.8]);
    const right = new Float32Array([0.4, 0.2, 0, -0.2]);
    const output = new Float32Array(4).fill(0.75);

    expect(worklet.name).toBe('natural-tuner-pcm-capture');
    expect(worklet.processor.process([[left, right]], [[output]])).toBe(true);
    expect(Array.from(output)).toEqual([0, 0, 0, 0]);
    expect(worklet.messages).toHaveLength(0);

    worklet.processor.port.onmessage?.({ data: { type: 'stop' } });

    expect(worklet.messages.map((message) => message.type)).toEqual(['chunk', 'stopped']);
    const downmixed = Array.from(chunksOf(worklet.messages)[0]!);
    expect(downmixed).toHaveLength(4);
    for (const sample of downmixed) expect(sample).toBeCloseTo(0.3, 6);
    expect(worklet.messages[1]).toMatchObject({
      type: 'stopped',
      reason: 'stopped',
      totalSamples: 4,
    });
    expect(worklet.transferLists[0]).toHaveLength(1);
    expect(worklet.processor.process([[left, right]], [[output]])).toBe(false);
  });

  it('splits long input into transferable chunks and stops exactly at the sample limit', () => {
    const worklet = loadWorklet({ maxSamples: 130, chunkSize: 128 });
    const left = new Float32Array(256).fill(0.25);
    const right = new Float32Array(256).fill(0.25);
    const output = new Float32Array(256);

    expect(worklet.processor.process([[left, right]], [[output]])).toBe(false);

    const chunks = chunksOf(worklet.messages);
    expect(chunks.map((chunk) => chunk.length)).toEqual([128, 2]);
    expect(chunks.flatMap((chunk) => Array.from(chunk)).every((sample) => sample === 0.25)).toBe(true);
    // Two chunk messages transfer their buffers; the final stopped message has no transfer list.
    expect(worklet.transferLists).toHaveLength(3);
    expect(worklet.transferLists.slice(0, 2).every((transfer) => transfer.length === 1)).toBe(true);
    expect(worklet.transferLists.at(-1)).toHaveLength(0);
    expect(worklet.messages.at(-1)).toMatchObject({
      type: 'stopped',
      reason: 'limit',
      totalSamples: 130,
    });
  });

  it('preserves a known 177.5 Hz control tone through the worklet and WAV encoder', async () => {
    const sampleRate = 8_000;
    const frequencyHz = 177.5;
    const sampleCount = 4_000;
    // Keep the automatic cap one sample beyond this test; stop manually to check the final partial block.
    const worklet = loadWorklet({ maxSamples: sampleCount + 1, chunkSize: 512 });

    for (let offset = 0; offset < sampleCount; offset += 128) {
      const length = Math.min(128, sampleCount - offset);
      const left = new Float32Array(length);
      const right = new Float32Array(length);
      for (let frame = 0; frame < length; frame += 1) {
        const phase = 2 * Math.PI * frequencyHz * (offset + frame) / sampleRate;
        left[frame] = 0.3 * Math.sin(phase);
        right[frame] = 0.1 * Math.sin(phase);
      }
      const output = new Float32Array(length);
      const keepRunning = worklet.processor.process([[left, right]], [[output]]);
      expect(keepRunning).toBe(true);
      expect(output.every((sample) => sample === 0)).toBe(true);
    }

    worklet.processor.port.onmessage?.({ data: { type: 'stop' } });
    const chunks = chunksOf(worklet.messages);
    const captured = new Float32Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
    let cursor = 0;
    for (const chunk of chunks) {
      captured.set(chunk, cursor);
      cursor += chunk.length;
    }

    expect(captured).toHaveLength(sampleCount);
    const wav = encodeMonoPcm16Wav(captured, sampleRate);
    expect(wav.type).toBe('audio/wav');
    expect(wav.size).toBe(44 + sampleCount * 2);

    const decoded = new Float32Array(sampleCount);
    const view = new DataView(await wav.arrayBuffer());
    for (let index = 0; index < sampleCount; index += 1) {
      decoded[index] = view.getInt16(44 + index * 2, true) / 0x7fff;
    }
    const estimate = detectPitchYin(decoded, sampleRate, {
      minFrequencyHz: 100,
      maxFrequencyHz: 300,
    });

    expect(estimate).not.toBeNull();
    expect(estimate!.frequencyHz).toBeCloseTo(frequencyHz, 0);
    expect(estimate!.periodicity).toBeGreaterThan(0.98);
  });
});
