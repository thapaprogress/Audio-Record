export type SampleRateOption = 22050 | 24000 | 44100;

export type EmotionTag =
  | 'neutral'
  | 'happy'
  | 'serious'
  | 'whisper'
  | 'excited'
  | 'calm';

export type QualityRating = 'good' | 'redo' | 'unrated';

export type NormalizationMode = 'peak' | 'rms';

export type ScriptCategory =
  | 'phonetic'
  | 'conversational'
  | 'numbers'
  | 'expressive'
  | 'custom';

export interface ScriptPrompt {
  id: string;
  text: string;
  category: ScriptCategory;
  suggestedEmotion?: EmotionTag;
  order: number;
}

export interface RecordedClip {
  id: string;
  promptId: string;
  rawText: string;
  normalizedText: string;
  emotion: EmotionTag;
  quality: QualityRating;
  sampleRate: SampleRateOption;
  rawPcm: ArrayBuffer;
  processedPcm: ArrayBuffer;
  durationSec: number;
  rawDurationSec: number;
  peakDb: number;
  rmsDb: number;
  noiseFloorDb: number | null;
  isClipped: boolean;
  isTrimmed: boolean;
  isNormalized: boolean;
  normalizationMode: NormalizationMode | null;
  waveformPeaks: number[];
  createdAt: number;
  updatedAt: number;
}

export interface SpeakerProfile {
  speakerId: string;
  displayName: string;
  language: string;
  accentTags: string[];
  vocalRange: string;
  microphoneModel: string;
  recordingNotes: string;
  defaultSampleRate: SampleRateOption;
}

export interface StudioSettings {
  speakerName: string;
  speakerProfile: SpeakerProfile;
  sampleRate: SampleRateOption;
  selectedDeviceId: string;
  rawMicCapture: boolean;
  trimThresholdDb: number;
  trimPaddingMs: number;
  normalizationMode: NormalizationMode;
  targetPeakDb: number;
  targetRmsDb: number;
  includeMetadataJson: boolean;
  exportOnlyGood: boolean;
  lastNoiseFloorDb: number | null;
}

export const DEFAULT_SPEAKER_PROFILE: SpeakerProfile = {
  speakerId: 'speaker_01',
  displayName: '',
  language: 'en-US',
  accentTags: ['General American'],
  vocalRange: 'Neutral',
  microphoneModel: '',
  recordingNotes: '',
  defaultSampleRate: 22050,
};

export const DEFAULT_SETTINGS: StudioSettings = {
  speakerName: 'speaker_01',
  speakerProfile: DEFAULT_SPEAKER_PROFILE,
  sampleRate: 22050,
  selectedDeviceId: 'default',
  rawMicCapture: true,
  trimThresholdDb: -45,
  trimPaddingMs: 150,
  normalizationMode: 'rms',
  targetPeakDb: -1.5,
  targetRmsDb: -20,
  includeMetadataJson: true,
  exportOnlyGood: false,
  lastNoiseFloorDb: null,
};
