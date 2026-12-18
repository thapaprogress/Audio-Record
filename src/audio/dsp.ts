import { NormalizationMode } from '../types/studio';

export interface AudioMetrics {
  peakLinear: number;
  peakDb: number;
  rmsLinear: number;
  rmsDb: number;
  isClipped: boolean;
  waveformPeaks: number[];
}

export function linearToDb(linear: number): number {
  if (linear <= 1e-6) return -100;
  return 20 * Math.log10(linear);
}

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

export function computeAudioMetrics(
  samples: Float32Array,
  bucketCount = 120
): AudioMetrics {
  if (samples.length === 0) {
    return {
      peakLinear: 0,
      peakDb: -100,
      rmsLinear: 0,
      rmsDb: -100,
      isClipped: false,
      waveformPeaks: new Array(bucketCount).fill(0),
    };
  }

  let peakLinear = 0;
  let sumSq = 0;

  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > peakLinear) peakLinear = abs;
    sumSq += samples[i] * samples[i];
  }

  const rmsLinear = Math.sqrt(sumSq / samples.length);
  const peakDb = linearToDb(peakLinear);
  const rmsDb = linearToDb(rmsLinear);
  const isClipped = peakDb > -1.0;

  const waveformPeaks = new Array<number>(bucketCount).fill(0);
  const step = Math.max(1, Math.floor(samples.length / bucketCount));

  for (let b = 0; b < bucketCount; b++) {
    const start = b * step;
    const end = Math.min(samples.length, start + step);
    let bucketPeak = 0;
    for (let j = start; j < end; j++) {
      const a = Math.abs(samples[j]);
      if (a > bucketPeak) bucketPeak = a;
    }
    waveformPeaks[b] = Math.min(1, bucketPeak);
  }

  return {
    peakLinear,
    peakDb,
    rmsLinear,
    rmsDb,
    isClipped,
    waveformPeaks,
  };
}

/**
 * Trims leading and trailing silence below thresholdDb while preserving
 * a 100–200ms padding buffer and applying 10ms smooth boundary fades.
 */
export function trimSilence(
  samples: Float32Array,
  sampleRate: number,
  thresholdDb = -45,
  paddingMs = 150
): Float32Array {
  if (samples.length === 0) return new Float32Array(0);

  const windowSize = Math.max(1, Math.round(sampleRate * 0.01)); // 10ms analysis frame
  const thresholdLinear = dbToLinear(thresholdDb);
  const frameCount = Math.floor(samples.length / windowSize);

  if (frameCount < 3) {
    return new Float32Array(samples);
  }

  let firstActiveFrame = -1;
  let lastActiveFrame = -1;

  for (let f = 0; f < frameCount; f++) {
    const start = f * windowSize;
    const end = Math.min(samples.length, start + windowSize);
    let frameSumSq = 0;
    let framePeak = 0;
    for (let i = start; i < end; i++) {
      const s = samples[i];
      frameSumSq += s * s;
      const a = Math.abs(s);
      if (a > framePeak) framePeak = a;
    }
    const frameRms = Math.sqrt(frameSumSq / (end - start));
    // Trigger on either RMS above threshold or clear vocal transient peak
    if (frameRms >= thresholdLinear || framePeak >= thresholdLinear * 2.2) {
      if (firstActiveFrame === -1) firstActiveFrame = f;
      lastActiveFrame = f;
    }
  }

  if (firstActiveFrame === -1 || lastActiveFrame === -1) {
    // Nothing exceeded threshold; keep original so silent takes aren't destroyed
    return new Float32Array(samples);
  }

  const paddingSamples = Math.round((paddingMs / 1000) * sampleRate);
  const startSample = Math.max(0, firstActiveFrame * windowSize - paddingSamples);
  const endSample = Math.min(
    samples.length,
    (lastActiveFrame + 1) * windowSize + paddingSamples
  );

  if (endSample <= startSample) {
    return new Float32Array(samples);
  }

  const trimmed = samples.slice(startSample, endSample);
  const fadeSamples = Math.min(
    Math.floor(trimmed.length / 4),
    Math.round(sampleRate * 0.01)
  );

  for (let i = 0; i < fadeSamples; i++) {
    const gain = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
    trimmed[i] *= gain;
    trimmed[trimmed.length - 1 - i] *= gain;
  }

  return trimmed;
}

/**
 * Normalizes audio either by Target Peak dBFS or Target RMS dBFS with
 * transparent soft-knee limiting above -1.0 dBFS to guarantee zero digital clipping.
 */
export function normalizeAudio(
  samples: Float32Array,
  mode: NormalizationMode,
  targetPeakDb = -1.5,
  targetRmsDb = -20
): Float32Array {
  if (samples.length === 0) return new Float32Array(0);

  const metrics = computeAudioMetrics(samples);
  if (metrics.peakLinear < 1e-6) {
    return new Float32Array(samples);
  }

  const out = new Float32Array(samples.length);

  if (mode === 'peak') {
    const targetLinear = dbToLinear(targetPeakDb);
    const gain = targetLinear / metrics.peakLinear;
    for (let i = 0; i < samples.length; i++) {
      out[i] = Math.max(-1, Math.min(1, samples[i] * gain));
    }
    return out;
  }

  // RMS loudness normalization with -1.0 dBFS ceiling soft-knee limiter
  const targetRmsLinear = dbToLinear(targetRmsDb);
  const rawGain =
    metrics.rmsLinear > 1e-6 ? targetRmsLinear / metrics.rmsLinear : 1;
  // Cap extreme gain boost on near-silent clips (+28 dB max)
  const gain = Math.min(rawGain, 25.0);
  const ceiling = dbToLinear(-1.0); // ~0.89125
  const kneeStart = ceiling * 0.85;

  for (let i = 0; i < samples.length; i++) {
    const val = samples[i] * gain;
    const abs = Math.abs(val);
    if (abs <= kneeStart) {
      out[i] = val;
    } else {
      const sign = val < 0 ? -1 : 1;
      const excess = abs - kneeStart;
      const headroom = ceiling - kneeStart;
      const compressed = kneeStart + headroom * Math.tanh(excess / headroom);
      out[i] = sign * Math.min(ceiling, compressed);
    }
  }

  return out;
}
