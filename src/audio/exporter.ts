import JSZip from 'jszip';
import { RecordedClip, StudioSettings } from '../types/studio';
import { bufferToFloat32, encodeMonoWav16Bit } from './wavEncoder';

export interface ExportOptions {
  clips: RecordedClip[];
  settings: StudioSettings;
  onlyGood: boolean;
  includeMetadataJson: boolean;
  onProgress?: (percent: number, label: string) => void;
}

function buildSpeakerMetadataPayload(settings: StudioSettings) {
  const profile = settings.speakerProfile;
  return {
    speaker_id: profile.speakerId || settings.speakerName || 'speaker_01',
    display_name: profile.displayName || null,
    language: profile.language || 'en-US',
    accent_tags: profile.accentTags,
    vocal_range: profile.vocalRange || 'Neutral',
    microphone_model: profile.microphoneModel || null,
    recording_notes: profile.recordingNotes || null,
    default_sample_rate: profile.defaultSampleRate || settings.sampleRate,
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export async function buildLJSpeechZip({
  clips,
  settings,
  onlyGood,
  includeMetadataJson,
  onProgress,
}: ExportOptions): Promise<{ blob: Blob; filename: string; exportedCount: number }> {
  const zip = new JSZip();
  const wavsFolder = zip.folder('wavs');
  if (!wavsFolder) {
    throw new Error('Failed to initialize ZIP wavs directory');
  }

  const eligible = (onlyGood
    ? clips.filter((c) => c.quality === 'good')
    : clips
  ).sort((a, b) => a.createdAt - b.createdAt);

  const speakerProfile = buildSpeakerMetadataPayload(settings);
  const csvLines: string[] = [];
  const jsonEntries: Array<Record<string, unknown>> = [];

  for (let i = 0; i < eligible.length; i++) {
    const clip = eligible[i];
    const indexStr = String(i + 1).padStart(4, '0');
    const baseName = `clip_${indexStr}`;
    const wavFileName = `${baseName}.wav`;

    const samples = bufferToFloat32(clip.processedPcm);
    const wavBuffer = encodeMonoWav16Bit(samples, clip.sampleRate);
    wavsFolder.file(wavFileName, wavBuffer);

    const safeRaw = clip.rawText.replace(/\|/g, ' ').replace(/\r?\n/g, ' ').trim();
    const safeNorm = clip.normalizedText
      .replace(/\|/g, ' ')
      .replace(/\r?\n/g, ' ')
      .trim();

    csvLines.push(`${baseName}|${safeRaw}|${safeNorm}`);

    jsonEntries.push({
      id: baseName,
      audio_filepath: `wavs/${wavFileName}`,
      duration_sec: Number(clip.durationSec.toFixed(3)),
      sample_rate: clip.sampleRate,
      speaker: speakerProfile.speaker_id,
      accent_tags: speakerProfile.accent_tags,
      language: speakerProfile.language,
      emotion: clip.emotion,
      quality: clip.quality,
      peak_dbfs: Number(clip.peakDb.toFixed(2)),
      rms_dbfs: Number(clip.rmsDb.toFixed(2)),
      is_trimmed: clip.isTrimmed,
      is_normalized: clip.isNormalized,
      raw_text: safeRaw,
      normalized_text: safeNorm,
    });

    if (onProgress) {
      const pct = Math.round(((i + 1) / Math.max(1, eligible.length)) * 85);
      onProgress(pct, `Encoding ${wavFileName}`);
    }
  }

  zip.file('metadata.csv', csvLines.join('\n'));

  if (includeMetadataJson) {
    const totalDuration = eligible.reduce((acc, c) => acc + c.durationSec, 0);
    const payload = {
      dataset_format: 'LJSpeech-1.1',
      speaker_name: speakerProfile.speaker_id,
      speaker_profile: speakerProfile,
      target_sample_rate: settings.sampleRate,
      total_clips: eligible.length,
      total_duration_sec: Number(totalDuration.toFixed(3)),
      created_at: new Date().toISOString(),
      clips: jsonEntries,
    };
    zip.file('metadata.json', JSON.stringify(payload, null, 2));
  }

  if (onProgress) {
    onProgress(92, 'Compressing archive');
  }

  const blob = await zip.generateAsync(
    {
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 4 },
    },
    (meta) => {
      if (onProgress) {
        onProgress(92 + Math.round(meta.percent * 0.08), 'Compressing archive');
      }
    }
  );

  const safeSpeaker = (speakerProfile.speaker_id || 'clonedeck_dataset')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_');
  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `${safeSpeaker}_ljspeech_${datePart}.zip`;

  return { blob, filename, exportedCount: eligible.length };
}

/**
 * Exports a single clip as an uncompressed 16-bit mono WAV file directly.
 */
export function exportSingleClipWav(clip: RecordedClip, clipIndex: number): string {
  const baseName = `clip_${String(clipIndex + 1).padStart(4, '0')}`;
  const samples = bufferToFloat32(clip.processedPcm);
  const wavBuffer = encodeMonoWav16Bit(samples, clip.sampleRate);
  const blob = new Blob([wavBuffer], { type: 'audio/wav' });
  const filename = `${baseName}.wav`;
  triggerBlobDownload(blob, filename);
  return filename;
}

/**
 * Exports a single clip's metadata JSON sidecar file.
 */
export function exportSingleClipJson(
  clip: RecordedClip,
  settings: StudioSettings,
  clipIndex: number
): string {
  const baseName = `clip_${String(clipIndex + 1).padStart(4, '0')}`;
  const speakerProfile = buildSpeakerMetadataPayload(settings);
  const safeRaw = clip.rawText.replace(/\|/g, ' ').replace(/\r?\n/g, ' ').trim();
  const safeNorm = clip.normalizedText
    .replace(/\|/g, ' ')
    .replace(/\r?\n/g, ' ')
    .trim();

  const payload = {
    id: baseName,
    audio_filepath: `${baseName}.wav`,
    duration_sec: Number(clip.durationSec.toFixed(3)),
    sample_rate: clip.sampleRate,
    speaker_profile: speakerProfile,
    emotion: clip.emotion,
    quality: clip.quality,
    peak_dbfs: Number(clip.peakDb.toFixed(2)),
    rms_dbfs: Number(clip.rmsDb.toFixed(2)),
    is_trimmed: clip.isTrimmed,
    is_normalized: clip.isNormalized,
    raw_text: safeRaw,
    normalized_text: safeNorm,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const filename = `${baseName}.metadata.json`;
  triggerBlobDownload(blob, filename);
  return filename;
}

/**
 * Exports a single clip packaged with its own wavs/clip_XXXX.wav, metadata.csv, and metadata.json.
 */
export async function exportSingleClipZip(
  clip: RecordedClip,
  settings: StudioSettings,
  clipIndex: number
): Promise<string> {
  const baseName = `clip_${String(clipIndex + 1).padStart(4, '0')}`;
  const wavFileName = `${baseName}.wav`;
  const zip = new JSZip();
  const wavsFolder = zip.folder('wavs');
  const samples = bufferToFloat32(clip.processedPcm);
  const wavBuffer = encodeMonoWav16Bit(samples, clip.sampleRate);
  wavsFolder?.file(wavFileName, wavBuffer);

  const speakerProfile = buildSpeakerMetadataPayload(settings);
  const safeRaw = clip.rawText.replace(/\|/g, ' ').replace(/\r?\n/g, ' ').trim();
  const safeNorm = clip.normalizedText
    .replace(/\|/g, ' ')
    .replace(/\r?\n/g, ' ')
    .trim();

  zip.file('metadata.csv', `${baseName}|${safeRaw}|${safeNorm}`);
  zip.file(
    'metadata.json',
    JSON.stringify(
      {
        dataset_format: 'LJSpeech-1.1',
        speaker_name: speakerProfile.speaker_id,
        speaker_profile: speakerProfile,
        target_sample_rate: clip.sampleRate,
        total_clips: 1,
        total_duration_sec: Number(clip.durationSec.toFixed(3)),
        created_at: new Date().toISOString(),
        clips: [
          {
            id: baseName,
            audio_filepath: `wavs/${wavFileName}`,
            duration_sec: Number(clip.durationSec.toFixed(3)),
            sample_rate: clip.sampleRate,
            speaker: speakerProfile.speaker_id,
            accent_tags: speakerProfile.accent_tags,
            language: speakerProfile.language,
            emotion: clip.emotion,
            quality: clip.quality,
            peak_dbfs: Number(clip.peakDb.toFixed(2)),
            rms_dbfs: Number(clip.rmsDb.toFixed(2)),
            is_trimmed: clip.isTrimmed,
            is_normalized: clip.isNormalized,
            raw_text: safeRaw,
            normalized_text: safeNorm,
          },
        ],
      },
      null,
      2
    )
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const filename = `${baseName}_bundle.zip`;
  triggerBlobDownload(blob, filename);
  return filename;
}
