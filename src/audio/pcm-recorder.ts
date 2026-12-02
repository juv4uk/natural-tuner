export interface PcmAudioRecorderOptions {
  /** Maximum captured audio duration, in milliseconds. */
  maxDurationMs?: number;
  /** Number of frames requested from the Web Audio processing node. */
  bufferSize?: number;
}

const DEFAULT_MAX_DURATION_MS = 15_000;
const DEFAULT_BUFFER_SIZE = 4_096;

/**
 * Encodes a mono floating-point PCM buffer as a standard 16-bit PCM WAV file.
 * The samples are the signal delivered by the browser's microphone input graph;
 * they are not a reconstructed pitch curve or a compressed audio recording.
 */
export function encodeMonoPcm16Wav(samples: Float32Array, sampleRate: number): Blob {
  if (!Number.isSafeInteger(sampleRate) || sampleRate < 8_000 || sampleRate > 384_000) {
    throw new RangeError('Sample rate must be an integer from 8000 to 384000 Hz.');
  }
  if (samples.length === 0) {
    throw new RangeError('At least one PCM sample is required.');
  }

  const bytesPerSample = 2;
  const dataBytes = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string): void => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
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

/**
 * Captures the microphone source as mono PCM alongside the pitch-trace
 * recorder. A silent gain node keeps ScriptProcessorNode in the audio graph
 * without monitoring the microphone back through the speakers.
 *
 * The 15-second cap deliberately matches the default PitchTraceRecorder
 * window. The captured WAV stays in memory until the user explicitly exports it.
 */
export class PcmAudioRecorder {
  private readonly maxSamples: number;
  private readonly bufferSize: number;
  private processor: ScriptProcessorNode | null = null;
  private silentOutput: GainNode | null = null;
  private chunks: Float32Array[] = [];
  private capturedSamples = 0;
  private recording = false;

  constructor(
    private readonly context: AudioContext,
    private readonly source: MediaStreamAudioSourceNode,
    options: PcmAudioRecorderOptions = {},
  ) {
    const maxDurationMs = options.maxDurationMs ?? DEFAULT_MAX_DURATION_MS;
    this.bufferSize = options.bufferSize ?? DEFAULT_BUFFER_SIZE;
    if (!Number.isFinite(maxDurationMs) || maxDurationMs <= 0 || maxDurationMs > 60_000) {
      throw new RangeError('Maximum audio duration must be from 1 to 60000 milliseconds.');
    }
    if (!Number.isSafeInteger(this.bufferSize) || this.bufferSize < 256 || this.bufferSize > 16_384 ||
        (this.bufferSize & (this.bufferSize - 1)) !== 0) {
      throw new RangeError('Audio buffer size must be a power of two from 256 to 16384.');
    }
    this.maxSamples = Math.floor(context.sampleRate * maxDurationMs / 1000);
  }

  get sampleRate(): number {
    return this.context.sampleRate;
  }

  get durationMs(): number {
    return this.capturedSamples / this.context.sampleRate * 1000;
  }

  get isRecording(): boolean {
    return this.recording;
  }

  start(): void {
    if (this.recording) throw new Error('Audio capture is already running.');
    if (this.context.state !== 'running') {
      throw new Error('AudioContext must be running before audio capture starts.');
    }
    if (typeof this.context.createScriptProcessor !== 'function') {
      throw new Error('This browser does not support PCM audio capture.');
    }

    this.chunks = [];
    this.capturedSamples = 0;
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
        for (const channel of channelData) sum += channel[frame] ?? 0;
        mono[frame] = sum / channels;
      }

      this.chunks.push(mono);
      this.capturedSamples += frameCount;
    };

    this.recording = true;
    this.processor = processor;
    this.silentOutput = silentOutput;
    try {
      this.source.connect(processor);
      processor.connect(silentOutput);
      silentOutput.connect(this.context.destination);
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

  /** Stop capture and return a WAV Blob, or null when no samples were received. */
  stop(): Blob | null {
    if (!this.recording || !this.processor || !this.silentOutput) return null;

    this.recording = false;
    this.processor.onaudioprocess = null;
    try {
      this.source.disconnect(this.processor);
    } catch {
      // The source may already have been disconnected when the microphone stopped.
    }
    this.processor.disconnect();
    this.silentOutput.disconnect();
    this.processor = null;
    this.silentOutput = null;

    if (this.capturedSamples === 0) {
      this.chunks = [];
      return null;
    }

    const samples = new Float32Array(this.capturedSamples);
    let offset = 0;
    for (const chunk of this.chunks) {
      samples.set(chunk, offset);
      offset += chunk.length;
    }
    this.chunks = [];
    return encodeMonoPcm16Wav(samples, this.context.sampleRate);
  }
}
