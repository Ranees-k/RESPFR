export const INPUT_RATE = 16_000;
export const OUTPUT_RATE = 24_000;

export function downsampleToPcm16(input: Float32Array, inputRate: number) {
  if (input.length === 0) return new Int16Array();
  const rate = inputRate > 0 ? inputRate : INPUT_RATE;
  const outLength = Math.max(1, Math.round((input.length * INPUT_RATE) / rate));
  const pcm = new Int16Array(outLength);
  for (let index = 0; index < outLength; index += 1) {
    const position = (index * rate) / INPUT_RATE;
    const left = Math.floor(position);
    const right = Math.min(left + 1, input.length - 1);
    const mix = position - left;
    const sample = (input[left] ?? 0) * (1 - mix) + (input[right] ?? 0) * mix;
    const clamped = Math.max(-1, Math.min(1, sample));
    pcm[index] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return pcm;
}

export function pcm16FromBuffer(buffer: ArrayBuffer) {
  return new Int16Array(buffer, 0, Math.floor(buffer.byteLength / 2));
}

export class PcmPlayer {
  private context: AudioContext | null = null;
  private next = 0;
  private pending = 0;
  private sources: AudioBufferSourceNode[] = [];
  onIdle: (() => void) | null = null;

  async resume() {
    this.context ??= new AudioContext({ sampleRate: OUTPUT_RATE });
    if (this.context.state === "suspended") await this.context.resume();
  }

  enqueue(pcm: Int16Array) {
    const context = this.context;
    if (!context || pcm.length === 0) return;
    const buffer = context.createBuffer(1, pcm.length, OUTPUT_RATE);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < pcm.length; index += 1) channel[index] = (pcm[index] ?? 0) / 32768;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    const start = Math.max(context.currentTime + 0.03, this.next);
    source.start(start);
    this.next = start + buffer.duration;
    this.pending += 1;
    source.onended = () => {
      this.pending = Math.max(0, this.pending - 1);
      this.sources = this.sources.filter((item) => item !== source);
      if (this.pending === 0) this.onIdle?.();
    };
    this.sources.push(source);
  }

  get playing() {
    return this.pending > 0;
  }

  interrupt() {
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        // The buffer already finished.
      }
    }
    this.sources = [];
    this.pending = 0;
    this.next = 0;
  }

  async close() {
    this.interrupt();
    const context = this.context;
    this.context = null;
    if (context) await context.close();
  }
}

export type MicCapture = {
  stop: () => void;
};

export async function startMicrophone(onPcm: (pcm: ArrayBuffer) => void, onLevel: (level: number) => void): Promise<MicCapture> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  let stopped = false;
  const levelTimer = window.setInterval(() => {
    if (stopped) return;
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    onLevel(Math.min(1, Math.sqrt(sum / samples.length) * 5));
  }, 80);

  const pending: number[] = [];
  const chunkSamples = Math.round(INPUT_RATE * 0.1);
  const push = (input: Float32Array) => {
    const pcm = downsampleToPcm16(input, context.sampleRate);
    for (const sample of pcm) pending.push(sample);
    while (pending.length >= chunkSamples) {
      const frame = new Int16Array(pending.splice(0, chunkSamples));
      onPcm(frame.buffer);
    }
  };

  let worklet: AudioWorkletNode | null = null;
  let processor: ScriptProcessorNode | null = null;
  let sink: GainNode | null = null;
  try {
    await context.audioWorklet.addModule(new URL("./pcm-capture.worklet.js", import.meta.url));
    worklet = new AudioWorkletNode(context, "pcm-capture");
    worklet.port.onmessage = (event: MessageEvent<Float32Array>) => {
      if (!stopped) push(event.data);
    };
    source.connect(worklet);
  } catch {
    processor = context.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = (event) => {
      if (!stopped) push(event.inputBuffer.getChannelData(0));
    };
    sink = context.createGain();
    sink.gain.value = 0;
    source.connect(processor);
    processor.connect(sink);
    sink.connect(context.destination);
  }

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      window.clearInterval(levelTimer);
      worklet?.disconnect();
      processor?.disconnect();
      sink?.disconnect();
      source.disconnect();
      for (const track of stream.getTracks()) track.stop();
      void context.close();
    },
  };
}

export function microphoneError(error: unknown) {
  const name = error instanceof DOMException ? error.name : error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "The browser blocked the microphone. Allow microphone access and start again.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No microphone was found on this device.";
  }
  return "The microphone could not be opened.";
}
