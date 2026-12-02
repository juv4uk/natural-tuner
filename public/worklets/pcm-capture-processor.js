class NaturalTunerPcmCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const settings = options.processorOptions || {};
    this.maxSamples = Math.max(1, Math.floor(settings.maxSamples || 1));
    this.chunkSize = Math.max(128, Math.floor(settings.chunkSize || 4096));
    this.buffer = new Float32Array(this.chunkSize);
    this.chunkLength = 0;
    this.totalSamples = 0;
    this.stopped = false;
    this.port.onmessage = (event) => {
      if (event.data && event.data.type === 'stop') this.finish('stopped');
    };
  }
  process(inputs, outputs) {
    for (const output of outputs) for (const channel of output) channel.fill(0);
    if (this.stopped) return false;
    const channels = inputs[0] || [];
    if (channels.length === 0) return true;
    const frameCount = channels[0] ? channels[0].length : 0;
    for (let frame = 0; frame < frameCount; frame += 1) {
      let sum = 0;
      for (const channel of channels) sum += channel[frame] || 0;
      this.buffer[this.chunkLength++] = sum / channels.length;
      this.totalSamples += 1;
      if (this.chunkLength >= this.chunkSize) this.flush();
      if (this.totalSamples >= this.maxSamples) {
        this.finish('limit');
        return false;
      }
    }
    return true;
  }
  flush() {
    if (this.chunkLength === 0) return;
    const chunk = this.buffer.slice(0, this.chunkLength);
    this.port.postMessage({ type: 'chunk', samples: chunk.buffer }, [chunk.buffer]);
    this.buffer = new Float32Array(this.chunkSize);
    this.chunkLength = 0;
  }
  finish(reason) {
    if (this.stopped) return;
    this.flush();
    this.stopped = true;
    this.port.postMessage({ type: 'stopped', reason, totalSamples: this.totalSamples });
  }
}
registerProcessor('natural-tuner-pcm-capture', NaturalTunerPcmCaptureProcessor);
