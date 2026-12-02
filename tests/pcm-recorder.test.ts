import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodeMonoPcm16Wav, PcmAudioRecorder } from '../src/audio/pcm-recorder';

afterEach(() => vi.unstubAllGlobals());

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


describe('microphone PCM capture', () => {
  function fakeAudioGraph(sampleRate = 8_000) {
    const processor = {
      onaudioprocess: null as ((event: AudioProcessingEvent) => void) | null,
      connect: () => undefined,
      disconnect: () => undefined,
    };
    const gain = {
      gain: { value: 1 },
      connect: () => undefined,
      disconnect: () => undefined,
    };
    const source = {
      connect: () => undefined,
      disconnect: () => undefined,
    };
    const context = {
      sampleRate,
      state: 'running',
      destination: {},
      createScriptProcessor: () => processor,
      createGain: () => gain,
    };
    return { processor, gain, source, context };
  }

  it('downmixes input channels to mono and caps the sample count', async () => {
    const graph = fakeAudioGraph();
    const recorder = new PcmAudioRecorder(
      graph.context as unknown as AudioContext,
      graph.source as unknown as MediaStreamAudioSourceNode,
      { maxDurationMs: 1, bufferSize: 256 },
    );
    await recorder.start();
    expect(graph.gain.gain.value).toBe(0);

    const left = new Float32Array([0.2, 0.4, 0.6, 0.8, 0.2, 0.4, 0.6, 0.8, 0.9, 0.9]);
    const right = new Float32Array([0.4, 0.2, 0, -0.2, 0.4, 0.2, 0, -0.2, -0.9, -0.9]);
    graph.processor.onaudioprocess?.({
      inputBuffer: {
        numberOfChannels: 2,
        length: left.length,
        getChannelData: (channel: number) => channel === 0 ? left : right,
      },
    } as unknown as AudioProcessingEvent);

    expect(recorder.durationMs).toBe(1);
    const blob = await recorder.stop();
    expect(blob?.type).toBe('audio/wav');
    expect(blob?.size).toBe(44 + 8 * 2);
    const view = new DataView(await blob!.arrayBuffer());
    expect(view.getInt16(44, true)).toBe(Math.round(0.3 * 0x7fff));
    expect(view.getInt16(44 + 7 * 2, true)).toBe(Math.round(0.3 * 0x7fff));
    expect(recorder.isRecording).toBe(false);
  });

  it('returns null for an empty capture and does not fabricate silence', async () => {
    const graph = fakeAudioGraph();
    const recorder = new PcmAudioRecorder(
      graph.context as unknown as AudioContext,
      graph.source as unknown as MediaStreamAudioSourceNode,
    );
    await recorder.start();
    expect(await recorder.stop()).toBeNull();
  });

  it('requires a running AudioContext', async () => {
    const graph = fakeAudioGraph();
    graph.context.state = 'suspended';
    const recorder = new PcmAudioRecorder(
      graph.context as unknown as AudioContext,
      graph.source as unknown as MediaStreamAudioSourceNode,
    );
    await expect(recorder.start()).rejects.toThrow(/AudioContext must be running/u);
  });
});


describe('AudioWorklet PCM capture', () => {
  function installWorklet(options: { acknowledgeStop?: boolean; addModule?: () => Promise<void> } = {}) {
    const samples = new Float32Array([0.25, -0.25, 0.5, -0.5]);
    const nodes: Array<{
      processorName: string;
      processorOptions: AudioWorkletNodeOptions;
      port: {
        onmessage: ((event: MessageEvent<unknown>) => void) | null;
        postMessage: (message: unknown) => void;
        close: () => void;
      };
      onprocessorerror: (() => void) | null;
    }> = [];

    class FakeAudioWorkletNode {
      readonly processorName: string;
      readonly processorOptions: AudioWorkletNodeOptions;
      readonly port: {
        onmessage: ((event: MessageEvent<unknown>) => void) | null;
        postMessage: (message: unknown) => void;
        close: () => void;
      };
      onprocessorerror: (() => void) | null = null;
      connect = vi.fn();
      disconnect = vi.fn();

      constructor(_context: AudioContext, processorName: string, nodeOptions?: AudioWorkletNodeOptions) {
        this.processorName = processorName;
        this.processorOptions = nodeOptions ?? {};
        this.port = {
          onmessage: null,
          close: vi.fn(),
          postMessage: (message: unknown): void => {
            const payload = message as { type?: string };
            if (payload.type !== 'stop' || options.acknowledgeStop === false) return;
            const finalChunk = samples.slice();
            this.port.onmessage?.({
              data: { type: 'chunk', samples: finalChunk.buffer },
            } as MessageEvent<unknown>);
            this.port.onmessage?.({
              data: { type: 'stopped', reason: 'stopped', totalSamples: finalChunk.length },
            } as MessageEvent<unknown>);
          },
        };
        nodes.push(this);
      }
    }

    vi.stubGlobal('AudioWorkletNode', FakeAudioWorkletNode);
    const gain = {
      gain: { value: 1 },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const source = {
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const context = {
      sampleRate: 8_000,
      state: 'running',
      destination: {},
      audioWorklet: {
        addModule: options.addModule ?? vi.fn(async () => undefined),
      },
      createGain: () => gain,
      createScriptProcessor: vi.fn(() => ({
        onaudioprocess: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
      })),
    };
    return {
      context: context as unknown as AudioContext,
      source: source as unknown as MediaStreamAudioSourceNode,
      gain,
      sourceMock: source,
      nodes,
      samples,
    };
  }

  it('prefers AudioWorklet and includes the final transferred chunk in the WAV', async () => {
    const graph = installWorklet();
    const recorder = new PcmAudioRecorder(
      graph.context,
      graph.source,
      { maxDurationMs: 10, workletModuleUrl: '/worklets/pcm-capture-processor.js' },
    );

    await recorder.start();
    expect(recorder.backend).toBe('audio-worklet');
    expect(graph.context.audioWorklet.addModule).toBeDefined();
    expect(graph.nodes[0]?.processorName).toBe('natural-tuner-pcm-capture');
    expect(graph.gain.gain.value).toBe(0);

    const blob = await recorder.stop();
    expect(blob?.type).toBe('audio/wav');
    expect(blob?.size).toBe(44 + graph.samples.length * 2);
    const view = new DataView(await blob!.arrayBuffer());
    expect(view.getUint32(24, true)).toBe(8_000);
    expect(view.getInt16(44, true)).toBe(Math.round(0.25 * 0x7fff));
    expect(view.getInt16(46, true)).toBe(Math.round(-0.25 * 0x8000));
    expect(recorder.isRecording).toBe(false);
    expect(graph.nodes[0]?.port.close).toHaveBeenCalled();
  });

  it('falls back to ScriptProcessor when the worklet module cannot load', async () => {
    const graph = installWorklet({
      addModule: async () => { throw new Error('worklet asset missing'); },
    });
    const recorder = new PcmAudioRecorder(
      graph.context,
      graph.source,
      { maxDurationMs: 1, bufferSize: 256, workletModuleUrl: '/missing-worklet.js' },
    );

    await recorder.start();
    expect(recorder.backend).toBe('script-processor');
    expect(recorder.fallbackReason).toContain('worklet asset missing');
    expect(graph.context.createScriptProcessor).toHaveBeenCalledOnce();
    expect(await recorder.stop()).toBeNull();
  });

  it('waits for worklet setup when stop is requested during module loading', async () => {
    let finishModule!: () => void;
    const graph = installWorklet({
      addModule: () => new Promise<void>((resolve) => { finishModule = resolve; }),
    });
    const recorder = new PcmAudioRecorder(
      graph.context,
      graph.source,
      { workletModuleUrl: '/worklets/pcm-capture-processor.js' },
    );

    const startPromise = recorder.start();
    const stopPromise = recorder.stop();
    finishModule();
    await startPromise;
    const blob = await stopPromise;

    expect(recorder.backend).toBe('audio-worklet');
    expect(blob?.type).toBe('audio/wav');
    expect(blob?.size).toBe(44 + graph.samples.length * 2);
    expect(recorder.isRecording).toBe(false);
  });

  it('returns partial data rather than hanging when the worklet misses its stop acknowledgement', async () => {
    const graph = installWorklet({ acknowledgeStop: false });
    const recorder = new PcmAudioRecorder(
      graph.context,
      graph.source,
      { workletModuleUrl: '/worklets/pcm-capture-processor.js', stopTimeoutMs: 5 },
    );

    await recorder.start();
    const samples = new Float32Array([0.125, -0.125]);
    graph.nodes[0]?.port.onmessage?.({
      data: { type: 'chunk', samples: samples.buffer },
    } as MessageEvent<unknown>);

    const blob = await recorder.stop();
    expect(blob?.size).toBe(44 + samples.length * 2);
    expect(recorder.stopWarningMessage).toContain('не підтвердив зупинку');
    expect(recorder.isRecording).toBe(false);
  });
});
