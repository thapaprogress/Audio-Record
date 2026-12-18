import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  Scissors,
  Search,
  Sliders,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  EmotionTag,
  NormalizationMode,
  QualityRating,
  RecordedClip,
  StudioSettings,
} from '../types/studio';
import { ClipWaveformPlayer } from './ClipWaveformPlayer';

const EMOTIONS: EmotionTag[] = [
  'neutral',
  'happy',
  'serious',
  'whisper',
  'excited',
  'calm',
];

interface DatasetViewProps {
  clips: RecordedClip[];
  settings: StudioSettings;
  exportProgress: { active: boolean; percent: number; label: string };
  onUpdateSettings: (partial: Partial<StudioSettings>) => void;
  onTrimClip: (clipId: string) => void;
  onNormalizeClip: (clipId: string) => void;
  onBatchTrimAll: () => void;
  onBatchNormalizeAll: () => void;
  onUpdateClipMeta: (
    clipId: string,
    updates: Partial<
      Pick<RecordedClip, 'rawText' | 'normalizedText' | 'emotion' | 'quality'>
    >
  ) => void;
  onDeleteClip: (clipId: string) => void;
  onClearAllClips: () => void;
  onExportZip: () => Promise<void>;
  onExportSingleWav: (clip: RecordedClip, clipIndex: number) => void;
  onExportSingleJson: (clip: RecordedClip, clipIndex: number) => void;
  onExportSingleZip: (clip: RecordedClip, clipIndex: number) => Promise<void>;
  onOpenSpeakerProfile: () => void;
}

type FilterTab = 'all' | 'good' | 'redo' | 'warnings';

export const DatasetView: React.FC<DatasetViewProps> = ({
  clips,
  settings,
  exportProgress,
  onUpdateSettings,
  onTrimClip,
  onNormalizeClip,
  onBatchTrimAll,
  onBatchNormalizeAll,
  onUpdateClipMeta,
  onDeleteClip,
  onClearAllClips,
  onExportZip,
  onExportSingleWav,
  onExportSingleJson,
  onExportSingleZip,
  onOpenSpeakerProfile,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const stats = useMemo(() => {
    const totalClips = clips.length;
    const goodClips = clips.filter((c) => c.quality === 'good').length;
    const redoClips = clips.filter((c) => c.quality === 'redo').length;
    const totalSec = clips.reduce((sum, c) => sum + c.durationSec, 0);
    const avgSec = totalClips > 0 ? totalSec / totalClips : 0;
    const clippedCount = clips.filter((c) => c.isClipped).length;
    const outOfRangeCount = clips.filter(
      (c) => c.durationSec < 2.0 || c.durationSec > 12.0
    ).length;
    const noisyCount = clips.filter(
      (c) => c.noiseFloorDb !== null && c.noiseFloorDb > -40
    ).length;

    return {
      totalClips,
      goodClips,
      redoClips,
      totalSec,
      totalMinutes: totalSec / 60,
      avgSec,
      clippedCount,
      outOfRangeCount,
      noisyCount,
      totalWarnings: clippedCount + outOfRangeCount + noisyCount,
    };
  }, [clips]);

  const filteredClips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clips.filter((clip) => {
      if (filter === 'good' && clip.quality !== 'good') return false;
      if (filter === 'redo' && clip.quality !== 'redo') return false;
      if (
        filter === 'warnings' &&
        !clip.isClipped &&
        clip.durationSec >= 2.0 &&
        clip.durationSec <= 12.0 &&
        !(clip.noiseFloorDb !== null && clip.noiseFloorDb > -40)
      ) {
        return false;
      }
      if (
        q &&
        !clip.rawText.toLowerCase().includes(q) &&
        !clip.normalizedText.toLowerCase().includes(q) &&
        !clip.emotion.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [clips, filter, searchQuery]);

  const csvPreviewLines = useMemo(() => {
    const eligible = settings.exportOnlyGood
      ? clips.filter((c) => c.quality === 'good')
      : clips;
    return eligible.slice(0, 4).map((c, idx) => {
      const id = `clip_${String(idx + 1).padStart(4, '0')}`;
      return `${id}|${c.rawText.replace(/\|/g, ' ')}|${c.normalizedText.replace(/\|/g, ' ')}`;
    });
  }, [clips, settings.exportOnlyGood]);

  return (
    <div className="space-y-6">
      {/* Dataset Readiness Summary (4-column KPI strip) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#10141A] border border-white/8 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-400 block">Total Recorded Clips</span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-50">
              {stats.totalClips}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {stats.goodClips} Good · {stats.redoClips} Redo
            </span>
          </div>
        </div>

        <div className="bg-[#10141A] border border-white/8 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-400 block">
            Total Clean Duration
          </span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-50">
              {stats.totalMinutes.toFixed(2)}m
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {stats.totalSec.toFixed(1)}s total
            </span>
          </div>
        </div>

        <div className="bg-[#10141A] border border-white/8 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-400 block">
            Average Clip Length
          </span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-50">
              {stats.avgSec.toFixed(1)}s
            </span>
            <span className="text-xs text-slate-400">Target 3.0–12.0s</span>
          </div>
        </div>

        <div className="bg-[#10141A] border border-white/8 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-400 block">
            Clipping &amp; QC Warnings
          </span>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                stats.totalWarnings > 0 ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {stats.totalWarnings}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {stats.clippedCount} Clip · {stats.outOfRangeCount} Len
            </span>
          </div>
        </div>
      </section>

      {/* Batch Preprocessing & LJSpeech Export Controls */}
      <section className="bg-[#10141A] border border-white/8 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-3 flex-1 min-w-[280px]">
            <h2 className="text-base font-semibold text-slate-100">
              Dataset Preprocessing &amp; LJSpeech Export
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    Speaker Profile
                  </span>
                  <button
                    type="button"
                    onClick={onOpenSpeakerProfile}
                    className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
                  >
                    <UserCheck className="w-3 h-3" />
                    Edit Profile
                  </button>
                </div>
                <input
                  type="text"
                  value={settings.speakerName}
                  onChange={(e) =>
                    onUpdateSettings({
                      speakerName: e.target.value,
                      speakerProfile: {
                        ...settings.speakerProfile,
                        speakerId: e.target.value,
                      },
                    })
                  }
                  placeholder="speaker_01"
                  className="w-full rounded-lg bg-[#090C10] border border-white/10 px-3 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              <label className="space-y-1 block">
                <span className="text-xs text-slate-400 block">
                  Normalization Target
                </span>
                <select
                  value={settings.normalizationMode}
                  onChange={(e) =>
                    onUpdateSettings({
                      normalizationMode: e.target.value as NormalizationMode,
                    })
                  }
                  className="w-full rounded-lg bg-[#090C10] border border-white/10 px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                >
                  <option value="rms">
                    RMS Loudness ({settings.targetRmsDb} dBFS)
                  </option>
                  <option value="peak">
                    Peak Ceiling ({settings.targetPeakDb} dBFS)
                  </option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="text-xs text-slate-400 block">
                  Trim Silence Buffer (ms)
                </span>
                <input
                  type="number"
                  min={100}
                  max={200}
                  step={10}
                  value={settings.trimPaddingMs}
                  onChange={(e) =>
                    onUpdateSettings({
                      trimPaddingMs: Math.max(
                        100,
                        Math.min(200, Number(e.target.value) || 150)
                      ),
                    })
                  }
                  className="w-full rounded-lg bg-[#090C10] border border-white/10 px-3 py-1.5 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={clips.length === 0}
                onClick={onBatchTrimAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#161B22] hover:bg-[#1E2530] border border-white/10 text-slate-200 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Scissors className="w-3.5 h-3.5" />
                Batch Trim All Silence
              </button>

              <button
                type="button"
                disabled={clips.length === 0}
                onClick={onBatchNormalizeAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#161B22] hover:bg-[#1E2530] border border-white/10 text-slate-200 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Sliders className="w-3.5 h-3.5" />
                Batch Normalize Dataset
              </button>

              <span className="text-xs text-slate-400">
                {settings.speakerProfile.displayName || settings.speakerProfile.speakerId}
                {settings.speakerProfile.accentTags.length > 0
                  ? ` · ${settings.speakerProfile.accentTags.join(', ')}`
                  : ''}
              </span>
            </div>
          </div>

          {/* Export Box */}
          <div className="w-full lg:w-80 space-y-3 pt-2 lg:pt-0 lg:border-l lg:border-white/8 lg:pl-6">
            <div className="space-y-2 text-xs text-slate-300">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>Include metadata.json (rates &amp; tags)</span>
                <input
                  type="checkbox"
                  checked={settings.includeMetadataJson}
                  onChange={(e) =>
                    onUpdateSettings({ includeMetadataJson: e.target.checked })
                  }
                  className="accent-rose-500"
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>Export &ldquo;Good&rdquo; rated clips only</span>
                <input
                  type="checkbox"
                  checked={settings.exportOnlyGood}
                  onChange={(e) =>
                    onUpdateSettings({ exportOnlyGood: e.target.checked })
                  }
                  className="accent-rose-500"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={clips.length === 0 || exportProgress.active}
              onClick={() => void onExportZip()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Archive className="w-4 h-4" />
              {exportProgress.active
                ? `${exportProgress.label} (${exportProgress.percent}%)`
                : 'Download LJSpeech ZIP'}
            </button>

            {exportProgress.active && (
              <div className="h-1.5 w-full rounded bg-[#090C10] overflow-hidden">
                <div
                  className="h-full bg-rose-500 transition-[width] duration-150"
                  style={{ width: `${exportProgress.percent}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {csvPreviewLines.length > 0 && (
          <div className="rounded-lg bg-[#090C10] border border-white/8 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>LJSpeech metadata.csv preview (filename|raw_text|normalized_text)</span>
              <span className="font-mono">/wavs/clip_0001.wav ...</span>
            </div>
            <pre className="text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
              {csvPreviewLines.join('\n')}
            </pre>
          </div>
        )}
      </section>

      {/* Clips Inspector Table */}
      <section className="bg-[#10141A] border border-white/8 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#090C10] border border-white/8">
            {(
              [
                ['all', `All (${clips.length})`],
                ['good', `Good (${stats.goodClips})`],
                ['redo', `Redo (${stats.redoClips})`],
                ['warnings', `Warnings (${stats.totalWarnings})`],
              ] as Array<[FilterTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  filter === key
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search transcripts or tags..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-[#090C10] border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 w-56"
              />
            </div>

            {clips.length > 0 && (
              confirmClear ? (
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllClips();
                      setConfirmClear(false);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-500 text-white cursor-pointer whitespace-nowrap"
                  >
                    Confirm Clear All
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="px-3 py-1.5 rounded-lg text-xs text-red-300 hover:bg-red-950/40 border border-white/8 cursor-pointer whitespace-nowrap"
                >
                  Clear Session
                </button>
              )
            )}
          </div>
        </div>

        {filteredClips.length === 0 ? (
          <div className="py-12 text-center space-y-2 border border-dashed border-white/10 rounded-lg">
            <p className="text-sm font-medium text-slate-300">
              {clips.length === 0
                ? 'No takes recorded yet'
                : 'No clips match the active filter'}
            </p>
            <p className="text-xs text-slate-500">
              {clips.length === 0
                ? 'Switch to Recording Booth to capture your first voice utterance.'
                : 'Adjust your search query or status filter above.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/8 border border-white/8 rounded-lg">
            {filteredClips.map((clip) => {
              const globalIdx = clips.findIndex((c) => c.id === clip.id);
              const clipIndex = globalIdx >= 0 ? globalIdx : 0;
              const durationWarn =
                clip.durationSec < 2.0 || clip.durationSec > 12.0;
              return (
                <div key={clip.id} className="p-4 space-y-3 hover:bg-white/[0.015]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span className="font-mono tabular-nums font-semibold text-slate-100">
                        clip_{String(clipIndex + 1).padStart(4, '0')}.wav
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {clip.sampleRate} Hz
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-400">
                        Peak {clip.peakDb.toFixed(1)} dBFS / RMS{' '}
                        {clip.rmsDb.toFixed(1)} dBFS
                      </span>
                      {clip.isTrimmed && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-sky-400">Trimmed</span>
                        </>
                      )}
                      {clip.isNormalized && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-sky-400">Normalized</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      {durationWarn ? (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                          {clip.durationSec < 2.0
                            ? `Short (${clip.durationSec.toFixed(1)}s)`
                            : `Long (${clip.durationSec.toFixed(1)}s)`}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          {clip.durationSec.toFixed(1)}s
                        </span>
                      )}

                      {clip.isClipped && (
                        <span className="inline-flex items-center gap-1 text-red-300 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                          Clipped
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => onTrimClip(clip.id)}
                        className="text-slate-300 hover:text-sky-300 cursor-pointer"
                        title="Auto-trim silence"
                      >
                        Trim
                      </button>
                      <button
                        type="button"
                        onClick={() => onNormalizeClip(clip.id)}
                        className="text-slate-300 hover:text-sky-300 cursor-pointer"
                        title="Normalize volume"
                      >
                        Normalize
                      </button>

                      <span aria-hidden="true" className="text-slate-700">
                        |
                      </span>

                      <button
                        type="button"
                        onClick={() => onExportSingleWav(clip, clipIndex)}
                        className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-medium cursor-pointer whitespace-nowrap"
                        title="Download this clip as standalone 16-bit WAV"
                      >
                        <Download className="w-3 h-3" />
                        WAV
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportSingleJson(clip, clipIndex)}
                        className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 font-medium cursor-pointer whitespace-nowrap"
                        title="Download this clip's metadata JSON"
                      >
                        JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => void onExportSingleZip(clip, clipIndex)}
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-white font-medium cursor-pointer whitespace-nowrap"
                        title="Download single-clip LJSpeech ZIP bundle"
                      >
                        Clip ZIP
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteClip(clip.id)}
                        aria-label="Delete clip"
                        className="text-slate-500 hover:text-red-400 cursor-pointer ml-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <ClipWaveformPlayer clip={clip} compact />

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                    <div className="lg:col-span-5">
                      <input
                        type="text"
                        value={clip.rawText}
                        aria-label="Raw transcript"
                        onChange={(e) =>
                          onUpdateClipMeta(clip.id, { rawText: e.target.value })
                        }
                        className="w-full rounded bg-[#090C10] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div className="lg:col-span-5">
                      <input
                        type="text"
                        value={clip.normalizedText}
                        aria-label="Normalized transcript"
                        onChange={(e) =>
                          onUpdateClipMeta(clip.id, {
                            normalizedText: e.target.value,
                          })
                        }
                        className="w-full rounded bg-[#090C10] border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div className="lg:col-span-2 flex items-center gap-2">
                      <select
                        value={clip.emotion}
                        aria-label="Emotion tag"
                        onChange={(e) =>
                          onUpdateClipMeta(clip.id, {
                            emotion: e.target.value as EmotionTag,
                          })
                        }
                        className="flex-1 rounded bg-[#090C10] border border-white/10 px-2 py-1.5 text-xs text-slate-200 capitalize"
                      >
                        {EMOTIONS.map((emo) => (
                          <option key={emo} value={emo}>
                            {emo}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateClipMeta(clip.id, {
                            quality:
                              clip.quality === 'good'
                                ? ('redo' as QualityRating)
                                : ('good' as QualityRating),
                          })
                        }
                        className={`px-2.5 py-1.5 rounded text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
                          clip.quality === 'good'
                            ? 'bg-emerald-600/90 text-white'
                            : 'bg-amber-600/90 text-white'
                        }`}
                      >
                        {clip.quality}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
