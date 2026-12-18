import { SampleRateOption } from '../types/studio';
import { linearToDb } from './dsp';
import { resampleMonoPcm } from './wavEncoder';

export interface AudioInputDevice {
  deviceId: string;
  label: string;
}

export interface LiveMeterSnapshot {
  timeDomain: Float32Array;
  frequencyData: Uint8Array;
  sampleRate: number;
  peakDb: number;
  rmsDb: number;
  isClipping: boolean;
}

export interface NoiseFloorResult {
  rmsDb: number;
  peakDb: number;
  rating: 'studio' | 'acceptable' | 'noisy';
  message: string;
}

export class MicrophoneEngine {
  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private muteGain: GainNode | null = null;

  private timeDomainBuffer: Float32Array<ArrayBuffer> = new Float32Array(
    new ArrayBuffer(2048 * 4)
  );
  private frequencyBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(
    new ArrayBuffer(1024)
  );
  private isCapturing = false;
  private capturedChunks: Float32Array[] = [];
  private isMeasuringNoise = false;
  private noiseSamples: Float32Array[] = [];

  async listInputDevices(): Promise<AudioInputDevice[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    const audioInputs = devices.filter((d) => d.kind === 'audioinput');
    return audioInputs.map((d, idx) => ({
      deviceId: d.deviceId || 'default',
      label: d.label || `Microphone ${idx + 1}`,
    }));
  }

  async startMonitoring(
    deviceId: string,
    rawMicCapture: boolean
  ): Promise<{ nativeSampleRate: number }> {
    await this.stopMonitoring();

    const constraints: MediaStreamConstraints = {
      audio: {
        deviceId:
          deviceId && deviceId !== 'default' ? { exact: deviceId } : undefined,
        channelCount: 1,
        echoCancellation: !rawMicCapture,
        noiseSuppression: !rawMicCapture,
        autoGainControl: !rawMicCapture,
      },
      video: false,
    };

    try {
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch {
      // Fallback without exact deviceId if previous device disconnected
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: !rawMicCapture,
          noiseSuppression: !rawMicCapture,
          autoGainControl: !rawMicCapture,
        },
        video: false,
      });
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    this.audioCtx = new AudioCtx();
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }

    this.sourceNode = this.audioCtx.createMediaStreamSource(this.stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.25;
    this.analyser.minDecibels = -90;
    this.analyser.maxDecibels = -10;
    this.timeDomainBuffer = new Float32Array(
      new ArrayBuffer(this.analyser.fftSize * 4)
    );
    this.frequencyBuffer = new Uint8Array(
      new ArrayBuffer(this.analyser.frequencyBinCount)
    );

    this.processor = this.audioCtx.createScriptProcessor(2048, 1, 1);
    this.muteGain = this.audioCtx.createGain();
    this.muteGain.gain.value = 0;

    this.processor.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      if (this.isCapturing) {
        this.capturedChunks.push(new Float32Array(input));
      }
      if (this.isMeasuringNoise) {
        this.noiseSamples.push(new Float32Array(input));
      }
    };

    this.sourceNode.connect(this.analyser);
    this.sourceNode.connect(this.processor);
    this.processor.connect(this.muteGain);
    this.muteGain.connect(this.audioCtx.destination);

    return { nativeSampleRate: this.audioCtx.sampleRate };
  }

  async stopMonitoring(): Promise<void> {
    this.isCapturing = false;
    this.isMeasuringNoise = false;

    if (this.processor) {
      this.processor.onaudioprocess = null;
      this.processor.disconnect();
      this.processor = null;
    }
    if (this.muteGain) {
      this.muteGain.disconnect();
      this.muteGain = null;
    }
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      await this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  isActive(): boolean {
    return this.audioCtx !== null && this.stream !== null;
  }

  getLiveSnapshot(): LiveMeterSnapshot {
    if (!this.analyser || !this.audioCtx) {
      return {
        timeDomain: this.timeDomainBuffer,
        frequencyData: this.frequencyBuffer,
        sampleRate: 48000,
        peakDb: -100,
        rmsDb: -100,
        isClipping: false,
      };
    }

    this.analyser.getFloatTimeDomainData(this.timeDomainBuffer);
    this.analyser.getByteFrequencyData(this.frequencyBuffer);
    let peak = 0;
    let sumSq = 0;
    for (let i = 0; i < this.timeDomainBuffer.length; i++) {
      const s = this.timeDomainBuffer[i];
      const a = Math.abs(s);
      if (a > peak) peak = a;
      sumSq += s * s;
    }

    const rms = Math.sqrt(sumSq / this.timeDomainBuffer.length);
    const peakDb = linearToDb(peak);
    const rmsDb = linearToDb(rms);

    return {
      timeDomain: this.timeDomainBuffer,
      frequencyData: this.frequencyBuffer,
      sampleRate: this.audioCtx.sampleRate,
      peakDb,
      rmsDb,
      isClipping: peakDb > -1.0,
    };
  }

  startRecording(): void {
    if (!this.audioCtx) {
      throw new Error('Microphone stream is not active.');
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    this.capturedChunks = [];
    this.isCapturing = true;
  }

  async stopRecording(
    targetSampleRate: SampleRateOption
  ): Promise<Float32Array> {
    this.isCapturing = false;
    const sourceRate = this.audioCtx?.sampleRate ?? 48000;

    const totalLen = this.capturedChunks.reduce(
      (sum, chunk) => sum + chunk.length,
      0
    );
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const chunk of this.capturedChunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    this.capturedChunks = [];

    return resampleMonoPcm(merged, sourceRate, targetSampleRate);
  }

  async measureNoiseFloor(durationMs = 2000): Promise<NoiseFloorResult> {
    if (!this.audioCtx) {
      throw new Error('Start microphone monitoring before running noise check.');
    }
    this.noiseSamples = [];
    this.isMeasuringNoise = true;

    await new Promise((resolve) => setTimeout(resolve, durationMs));
    this.isMeasuringNoise = false;

    const totalLen = this.noiseSamples.reduce((s, c) => s + c.length, 0);
    if (totalLen === 0) {
      return {
        rmsDb: -100,
        peakDb: -100,
        rating: 'studio',
        message: 'No signal detected — verify microphone mute switch.',
      };
    }

    let sumSq = 0;
    let peak = 0;
    for (const chunk of this.noiseSamples) {
      for (let i = 0; i < chunk.length; i++) {
        const s = chunk[i];
        sumSq += s * s;
        const a = Math.abs(s);
        if (a > peak) peak = a;
      }
    }
    this.noiseSamples = [];

    const rmsDb = linearToDb(Math.sqrt(sumSq / totalLen));
    const peakDb = linearToDb(peak);

    if (rmsDb <= -52) {
      return {
        rmsDb,
        peakDb,
        rating: 'studio',
        message: `Studio quiet (${rmsDb.toFixed(1)} dBFS RMS). Ready for clean TTS capture.`,
      };
    }
    if (rmsDb <= -40) {
      return {
        rmsDb,
        peakDb,
        rating: 'acceptable',
        message: `Moderate room tone (${rmsDb.toFixed(1)} dBFS RMS). Move closer to mic or reduce fan noise.`,
      };
    }
    return {
      rmsDb,
      peakDb,
      rating: 'noisy',
      message: `High ambient noise (${rmsDb.toFixed(1)} dBFS RMS). Silence AC/background noise before recording.`,
    };
  }
}
