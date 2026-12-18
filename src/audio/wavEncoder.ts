/**
 * Encodes a mono Float32Array PCM signal into an uncompressed 16-bit PCM RIFF/WAVE ArrayBuffer.
 */
export function encodeMonoWav16Bit(
  samples: Float32Array,
  sampleRate: number
): ArrayBuffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  // RIFF chunk descriptor
  writeAsciiString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAsciiString(view, 8, 'WAVE');

  // fmt sub-chunk
  writeAsciiString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
  view.setUint16(20, 1, true); // AudioFormat (1 = PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data sub-chunk
  writeAsciiString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 =
      clamped < 0
        ? Math.round(clamped * 0x8000)
        : Math.round(clamped * 0x7fff);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return buffer;
}

function writeAsciiString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * High-quality resampling using browser's native OfflineAudioContext polyphase resampler.
 */
export async function resampleMonoPcm(
  samples: Float32Array,
  sourceRate: number,
  targetRate: number
): Promise<Float32Array> {
  if (sourceRate === targetRate || samples.length === 0) {
    return new Float32Array(samples);
  }

  const targetLength = Math.max(
    1,
    Math.round((samples.length * targetRate) / sourceRate)
  );
  const offlineCtx = new OfflineAudioContext(1, targetLength, targetRate);
  const audioBuffer = offlineCtx.createBuffer(1, samples.length, sourceRate);
  audioBuffer.copyToChannel(new Float32Array(samples), 0);

  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start(0);

  const rendered = await offlineCtx.startRendering();
  return new Float32Array(rendered.getChannelData(0));
}

export function float32ToBuffer(samples: Float32Array): ArrayBuffer {
  const copy = new Float32Array(samples.length);
  copy.set(samples);
  return copy.buffer;
}

export function bufferToFloat32(buffer: ArrayBuffer): Float32Array {
  return new Float32Array(buffer);
}
