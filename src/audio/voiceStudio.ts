export type VoiceEffectMode = 'original' | 'enhance' | 'remove-vocal' | 'remove-bg';

/**
 * Normalize peak amplitude to target (default 0.92) without clipping.
 */
function normalizePeak(samples: Float32Array, target = 0.92): Float32Array {
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs < 1e-5) return samples;
  const gain = target / maxAbs;
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    out[i] = Math.max(-1, Math.min(1, samples[i] * gain));
  }
  return out;
}

/**
 * Process mono Float32Array audio using OfflineAudioContext DSP.
 */
export async function processVoiceEffect(
  samples: Float32Array,
  sampleRate: number,
  mode: VoiceEffectMode
): Promise<Float32Array> {
  if (mode === 'original' || samples.length === 0) {
    return new Float32Array(samples);
  }

  const ctx = new OfflineAudioContext(1, samples.length, sampleRate);
  const buffer = ctx.createBuffer(1, samples.length, sampleRate);
  buffer.copyToChannel(new Float32Array(samples), 0);

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  if (mode === 'enhance') {
    // Broadcast Voice Enhancement:
    // 1. High-pass @ 85Hz (remove rumble)
    // 2. Warmth low-shelf @ 180Hz (+2.5dB)
    // 3. Presence peak @ 3.2kHz (+4.5dB)
    // 4. Dynamics compressor for punchy, even speech
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 85;

    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 180;
    lowShelf.gain.value = 2.5;

    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 3200;
    presence.Q.value = 1.1;
    presence.gain.value = 4.5;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -22;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.12;

    src.connect(hp);
    hp.connect(lowShelf);
    lowShelf.connect(presence);
    presence.connect(comp);
    comp.connect(ctx.destination);
  } else if (mode === 'remove-vocal') {
    // Vocal Removal / Instrumental Isolation for mono/center-dominant audio:
    // Attenuate primary vocal fundamental & formant band (280Hz - 3.6kHz)
    const notchLow = ctx.createBiquadFilter();
    notchLow.type = 'notch';
    notchLow.frequency.value = 850;
    notchLow.Q.value = 0.8;

    const notchHigh = ctx.createBiquadFilter();
    notchHigh.type = 'notch';
    notchHigh.frequency.value = 2400;
    notchHigh.Q.value = 0.9;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowshelf';
    lp.frequency.value = 200;
    lp.gain.value = 3.0;

    src.connect(notchLow);
    notchLow.connect(notchHigh);
    notchHigh.connect(lp);
    lp.connect(ctx.destination);
  } else if (mode === 'remove-bg') {
    // Background Noise Removal:
    // 1. Tight speech band-pass (110Hz - 7.2kHz)
    // 2. Soft noise-gate envelope in post-pass
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 110;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 7200;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(ctx.destination);
  }

  src.start(0);
  const rendered = await ctx.startRendering();
  const out = new Float32Array(rendered.getChannelData(0));

  if (mode === 'remove-bg') {
    // Simple RMS noise gate to suppress quiet room hum/fan noise
    const win = Math.max(1, Math.floor(sampleRate * 0.02));
    const gateThreshold = 0.018;
    for (let i = 0; i < out.length; i += win) {
      let sum = 0;
      const end = Math.min(out.length, i + win);
      for (let j = i; j < end; j++) sum += out[j] * out[j];
      const rms = Math.sqrt(sum / (end - i));
      if (rms < gateThreshold) {
        for (let j = i; j < end; j++) out[j] *= 0.12;
      }
    }
  }

  return normalizePeak(out, 0.92);
}

/**
 * Encode mono Float32Array into a downloadable 16-bit PCM WAV Blob.
 */
export function encodeWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const numBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + numBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numBytes, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
