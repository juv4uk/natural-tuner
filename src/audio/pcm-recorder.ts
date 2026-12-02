export interface PcmAudioRecorderOptions {
  maxDurationMs?: number;
  bufferSize?: number;
  workletModuleUrl?: string;
  stopTimeoutMs?: number;
}

export type PcmCaptureBackend = 'audio-worklet' | 'script-processor';

const DEFAULT_MAX_DURATION_MS = 15_000;
const DEFAULT_BUFFER_SIZE = 4_096;
const DEFAULT_STOP_TIMEOUT_MS = 1_500;
const WORKLET_PROCESSOR_NAME = 'natural-tuner-pcm-capture';
const WORKLET_CHUNK_SIZE = 4_096;

const workletModules = new WeakMap<AudioContext, Map<string, Promise<void>>>();

function loadWorkletModule(context: AudioContext, url: string): Promise<void> {
  if (!context.audioWorklet) {
    return Promise.reject(new Error('AudioWorklet недоступний у цьому AudioContext.'));
  }

  let modules = workletModules.get(context);
  if (!modules) {
    modules = new Map<string, Promise<void>>();
    workletModules.set(context, modules);
  }

  const cached = modules.get(url);
  if (cached) return cached;

  const loading = context.audioWorklet.addModule(url).catch((error: unknown) => {
    modules?.delete(url);
    throw error;
  });
  modules.set(url, loading);
  return loading;
}

/** Encodes mono floating-point PCM as standard 16-bit little-endian RIFF/WAVE. */
export function encodeMonoPcm16Wav(samples: Float32Array, sampleRate: number): Blob {
  if (!Number.isSafeInteger(sampleRate) || sampleRate < 8_000 || sampleRate > 384_000) {
    throw new RangeError('Sample rate must be an integer from 8000 to 384000 Hz.');
  }
  if (samples.length === 0) throw new RangeError('At least one PCM sample is required.');

  const bytesPerSample = 2;
  const dataBytes = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string): void => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };

  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, dataBytes, true);

  for (let index = 0; index < samples.length; index += 1) {
    const sample = Number.isFinite(samples[index]) ? samples[index]! : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    const pcm = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(44 + index * bytesPerSample, pcm, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/** AudioWorklet is preferred; ScriptProcessorNode remains a compatibility fallback. */
export class PcmAudioRecorder {
  private readonly maxSamples: number;
  private readonly bufferSize: number;
  private readonly workletModuleUrl?: string;
  private readonly stopTimeoutMs: number;

  private processor: ScriptProcessorNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private silentOutput: GainNode | null = null;
  private chunks: Float32Array[] = [];
  private capturedSamples = 0;
  private recording = false;
  private workletStopped = false;
  private resolveWorkletStop: (() => void) | null = null;
  private startPromise: Promise<void> | null = null;
  private stopPromise: Promise<Blob | null> | null = null;
  private captureBackend: PcmCaptureBackend | null = null;
  private fallbackMessage: string | null = null;
  private stopWarning: string | null = null;

  constructor(
    private readonly context: AudioContext,
    private readonly source: MediaStreamAudioSourceNode,
    options: PcmAudioRecorderOptions = {},
  ) {
    const maxDurationMs = options.maxDurationMs ?? DEFAULT_MAX_DURATION_MS;
    this.bufferSize = options.bufferSize ?? DEFAULT_BUFFER_SIZE;
    this.workletModuleUrl = options.workletModuleUrl;
    this.stopTimeoutMs = options.stopTimeoutMs ?? DEFAULT_STOP_TIMEOUT_MS;

    if (!Number.isFinite(maxDurationMs) || maxDurationMs <= 0 || maxDurationMs > 60_000) {
      throw new RangeError('Maximum audio duration must be from 1 to 60000 milliseconds.');
    }
    if (!Number.isSafeInteger(this.bufferSize) || this.bufferSize < 256 || this.bufferSize > 16_384 ||
        (this.bufferSize & (this.bufferSize - 1)) !== 0) {
      throw new RangeError('Audio buffer size must be a power of two from 256 to 16384.');
    }
    if (!Number.isFinite(this.stopTimeoutMs) || this.stopTimeoutMs < 1 || this.stopTimeoutMs > 10_000) {
      throw new RangeError('Stop timeout must be from 1 to 10000 milliseconds.');
    }
    this.maxSamples = Math.floor(context.sampleRate * maxDurationMs / 1000);
  }

  get sampleRate(): number { return this.context.sampleRate; }
  get durationMs(): number { return this.capturedSamples / this.context.sampleRate * 1000; }
  get isRecording(): boolean { return this.recording; }
  get backend(): PcmCaptureBackend | null { return this.captureBackend; }
  get fallbackReason(): string | null { return this.fallbackMessage; }
  get stopWarningMessage(): string | null { return this.stopWarning; }

  start(): Promise<void> {
    if (this.recording || this.startPromise || this.stopPromise) {
      return Promise.reject(new Error('Audio capture is already starting, running, or stopping.'));
    }

    const task = this.startInternal();
    this.startPromise = task;
    void task.then(
      () => { if (this.startPromise === task) this.startPromise = null; },
      () => { if (this.startPromise === task) this.startPromise = null; },
    );
    return task;
  }

  private async startInternal(): Promise<void> {
    if (this.context.state !== 'running') {
      throw new Error('AudioContext must be running before audio capture starts.');
    }

    this.chunks = [];
    this.capturedSamples = 0;
    this.workletStopped = false;
    this.captureBackend = null;
    this.fallbackMessage = null;
    this.stopWarning = null;

    try {
      if (!this.workletModuleUrl || typeof AudioWorkletNode === 'undefined') {
        throw new Error('AudioWorkletNode або URL модуля не підтримується.');
      }
      await loadWorkletModule(this.context, this.workletModuleUrl);
      if (this.context.state !== 'running') {
        throw new Error('AudioContext змінив стан під час завантаження AudioWorklet.');
      }
      this.startWorklet();
      this.captureBackend = 'audio-worklet';
      return;
    } catch (error) {
      this.recording = false;
      this.cleanupWorklet();
      this.fallbackMessage = error instanceof Error ? error.message : 'AudioWorklet недоступний.';
    }

    if (this.context.state !== 'running') {
      throw new Error('AudioContext недоступний; резервний запис не запущено. ' + (this.fallbackMessage ?? ''));
    }
    this.startScriptProcessor();
    this.captureBackend = 'script-processor';
  }

  private startWorklet(): void {
    const node = new AudioWorkletNode(this.context, WORKLET_PROCESSOR_NAME, {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      channelCount: 1,
      channelCountMode: 'explicit',
      channelInterpretation: 'speakers',
      processorOptions: { maxSamples: this.maxSamples, chunkSize: WORKLET_CHUNK_SIZE },
    });
    const silentOutput = this.context.createGain();
    silentOutput.gain.value = 0;

    node.port.onmessage = (event: MessageEvent<unknown>): void => {
      if (typeof event.data !== 'object' || event.data === null) return;
      const message = event.data as { type?: unknown; samples?: unknown; reason?: unknown };
      if (message.type === 'chunk') {
        const samples = message.samples instanceof ArrayBuffer
          ? new Float32Array(message.samples)
          : message.samples instanceof Float32Array ? message.samples : null;
        if (samples && samples.length > 0) {
          this.chunks.push(samples);
          this.capturedSamples += samples.length;
        }
      } else if (message.type === 'stopped') {
        this.workletStopped = true;
        if (message.reason === 'limit') this.stopWarning = 'Досягнуто ліміт тривалості запису.';
        this.resolveWorkletStop?.();
        this.resolveWorkletStop = null;
      }
    };
    node.onprocessorerror = (): void => {
      this.workletStopped = true;
      this.stopWarning = 'AudioWorklet повідомив про помилку обробника; збережено лише отримані блоки.';
      this.resolveWorkletStop?.();
      this.resolveWorkletStop = null;
    };

    this.workletNode = node;
    this.silentOutput = silentOutput;
    try {
      this.source.connect(node);
      node.connect(silentOutput);
      silentOutput.connect(this.context.destination);
      this.recording = true;
    } catch (error) {
      this.cleanupWorklet();
      throw error;
    }
  }

  private startScriptProcessor(): void {
    if (typeof this.context.createScriptProcessor !== 'function') {
      throw new Error('AudioWorklet не запустився, а ScriptProcessor fallback відсутній. ' + (this.fallbackMessage ?? ''));
    }

    const processor = this.context.createScriptProcessor(this.bufferSize, 2, 1);
    const silentOutput = this.context.createGain();
    silentOutput.gain.value = 0;
    processor.onaudioprocess = (event: AudioProcessingEvent): void => {
      if (!this.recording) return;
      const input = event.inputBuffer;
      const channels = input.numberOfChannels;
      const remaining = this.maxSamples - this.capturedSamples;
      if (channels < 1 || remaining <= 0) return;

      const frameCount = Math.min(input.length, remaining);
      const mono = new Float32Array(frameCount);
      const channelData = Array.from({ length: channels }, (_, channel) => input.getChannelData(channel));
      for (let frame = 0; frame < frameCount; frame += 1) {
        let sum = 0;
        for (const channel of channelData) {
          const sample = channel[frame] ?? 0;
          if (Number.isFinite(sample)) sum += sample;
        }
        mono[frame] = sum / channels;
      }

      this.chunks.push(mono);
      this.capturedSamples += frameCount;
    };

    this.processor = processor;
    this.silentOutput = silentOutput;
    try {
      this.source.connect(processor);
      processor.connect(silentOutput);
      silentOutput.connect(this.context.destination);
      this.recording = true;
    } catch (error) {
      this.recording = false;
      processor.onaudioprocess = null;
      try { this.source.disconnect(processor); } catch { /* Best-effort cleanup. */ }
      try { processor.disconnect(); } catch { /* Best-effort cleanup. */ }
      try { silentOutput.disconnect(); } catch { /* Best-effort cleanup. */ }
      this.processor = null;
      this.silentOutput = null;
      throw error;
    }
  }

  private cleanupWorklet(): void {
    const node = this.workletNode;
    const silentOutput = this.silentOutput;
    if (node) {
      node.port.onmessage = null;
      node.onprocessorerror = null;
      try { this.source.disconnect(node); } catch { /* Best-effort cleanup. */ }
      try { node.disconnect(); } catch { /* Best-effort cleanup. */ }
      try { node.port.close(); } catch { /* Best-effort cleanup. */ }
    }
    if (silentOutput) {
      try { silentOutput.disconnect(); } catch { /* Best-effort cleanup. */ }
    }
    this.workletNode = null;
    this.silentOutput = null;
    this.resolveWorkletStop = null;
  }

  private buildWav(): Blob | null {
    if (this.capturedSamples === 0) {
      this.chunks = [];
      return null;
    }

    const samples = new Float32Array(this.capturedSamples);
    let offset = 0;
    for (const chunk of this.chunks) {
      const length = Math.min(chunk.length, samples.length - offset);
      if (length <= 0) break;
      samples.set(chunk.subarray(0, length), offset);
      offset += length;
    }
    this.chunks = [];
    if (offset === 0) return null;
    const aligned = offset === samples.length ? samples : samples.subarray(0, offset);
    return encodeMonoPcm16Wav(aligned, this.context.sampleRate);
  }

  stop(): Promise<Blob | null> {
    if (this.stopPromise) return this.stopPromise;

    const task = this.stopInternal();
    this.stopPromise = task;
    void task.then(
      () => { if (this.stopPromise === task) this.stopPromise = null; },
      () => { if (this.stopPromise === task) this.stopPromise = null; },
    );
    return task;
  }

  private async stopInternal(): Promise<Blob | null> {
    if (this.startPromise) {
      try { await this.startPromise; }
      catch { return null; }
    }
    if (!this.recording) return null;

    this.recording = false;
    if (this.workletNode) {
      const node = this.workletNode;
      if (!this.workletStopped) {
        let timeoutId: ReturnType<typeof setTimeout> | null = null;
        await new Promise<void>((resolve) => {
          this.resolveWorkletStop = resolve;
          node.port.postMessage({ type: 'stop' });
          timeoutId = setTimeout(resolve, this.stopTimeoutMs);
        });
        if (timeoutId !== null) clearTimeout(timeoutId);
        this.resolveWorkletStop = null;
        if (!this.workletStopped && !this.stopWarning) {
          this.stopWarning = 'AudioWorklet не підтвердив зупинку вчасно; збережено отримані блоки.';
        }
      }
      this.cleanupWorklet();
      return this.buildWav();
    }

    if (this.processor) {
      this.processor.onaudioprocess = null;
      try { this.source.disconnect(this.processor); } catch { /* Microphone may already be disconnected. */ }
      try { this.processor.disconnect(); } catch { /* Best-effort cleanup. */ }
      this.processor = null;
    }
    if (this.silentOutput) {
      try { this.silentOutput.disconnect(); } catch { /* Best-effort cleanup. */ }
      this.silentOutput = null;
    }
    return this.buildWav();
  }
}
