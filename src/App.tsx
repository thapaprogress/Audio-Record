import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Monitor, ShieldCheck } from 'lucide-react';
import {
  computeAudioMetrics,
  normalizeAudio,
  trimSilence,
} from './audio/dsp';
import {
  buildLJSpeechZip,
  exportSingleClipJson,
  exportSingleClipWav,
  exportSingleClipZip,
} from './audio/exporter';
import {
  AudioInputDevice,
  MicrophoneEngine,
  NoiseFloorResult,
} from './audio/micEngine';
import { normalizeTextForLJSpeech } from './audio/textNormalizer';
import { bufferToFloat32, float32ToBuffer } from './audio/wavEncoder';
import { BoothView } from './components/BoothView';
import { DatasetView } from './components/DatasetView';
import { DesktopAppModal } from './components/DesktopAppModal';
import { ScriptManagerView } from './components/ScriptManagerView';
import { SpeakerProfileModal } from './components/SpeakerProfileModal';
import { usePWAInstall } from './hooks/usePWAInstall';
import { buildDefaultPromptDeck } from './data/scripts';
import {
  clearAllClips,
  deleteClip,
  loadClips,
  loadPrompts,
  loadSettings,
  replaceAllPrompts,
  saveAllClips,
  saveClip,
  saveSettings,
  upsertPrompt,
} from './db/storage';
import {
  DEFAULT_SETTINGS,
  NormalizationMode,
  RecordedClip,
  ScriptPrompt,
  SpeakerProfile,
  StudioSettings,
} from './types/studio';

type WorkspaceTab = 'booth' | 'scripts' | 'dataset';

function reprocessClip(
  clip: RecordedClip,
  shouldTrim: boolean,
  shouldNormalize: boolean,
  normMode: NormalizationMode,
  settings: StudioSettings
): RecordedClip {
  let samples = bufferToFloat32(clip.rawPcm);
  if (shouldTrim) {
    samples = trimSilence(
      samples,
      clip.sampleRate,
      settings.trimThresholdDb,
      settings.trimPaddingMs
    );
  }
  if (shouldNormalize) {
    samples = normalizeAudio(
      samples,
      normMode,
      settings.targetPeakDb,
      settings.targetRmsDb
    );
  }

  const metrics = computeAudioMetrics(samples);
  const durationSec = samples.length / clip.sampleRate;

  return {
    ...clip,
    processedPcm: float32ToBuffer(samples),
    durationSec,
    peakDb: metrics.peakDb,
    rmsDb: metrics.rmsDb,
    isClipped: metrics.isClipped,
    isTrimmed: shouldTrim,
    isNormalized: shouldNormalize,
    normalizationMode: shouldNormalize ? normMode : null,
    waveformPeaks: metrics.waveformPeaks,
    updatedAt: Date.now(),
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('booth');
  const [isHydrated, setIsHydrated] = useState(false);

  const [settings, setSettings] = useState<StudioSettings>(DEFAULT_SETTINGS);
  const [prompts, setPrompts] = useState<ScriptPrompt[]>([]);
  const [clips, setClips] = useState<RecordedClip[]>([]);
  const [activePromptIndex, setActivePromptIndex] = useState(0);

  // Microphone & recording state
  const micEngineRef = useRef<MicrophoneEngine>(new MicrophoneEngine());
  const [isMicActive, setIsMicActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingElapsedSec, setRecordingElapsedSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [devices, setDevices] = useState<AudioInputDevice[]>([]);

  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isSpeakerProfileOpen, setIsSpeakerProfileOpen] = useState(false);
  const [isDesktopModalOpen, setIsDesktopModalOpen] = useState(false);
  const { isInstallable, isInstalled, install: installPWA } = usePWAInstall();
  const [exportProgress, setExportProgress] = useState({
    active: false,
    percent: 0,
    label: '',
  });

  const recordStartMsRef = useRef<number>(0);

  // Hydrate IndexedDB on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [loadedSettings, loadedPrompts, loadedClips] = await Promise.all([
          loadSettings(),
          loadPrompts(),
          loadClips(),
        ]);

        if (!mounted) return;

        let initialPrompts = loadedPrompts;
        if (initialPrompts.length === 0) {
          initialPrompts = buildDefaultPromptDeck();
          await replaceAllPrompts(initialPrompts);
        }

        setSettings(loadedSettings);
        setPrompts(initialPrompts);
        setClips(loadedClips);

        // Position booth at first unrecorded prompt if available
        const recordedPromptIds = new Set(loadedClips.map((c) => c.promptId));
        const firstPending = initialPrompts.findIndex(
          (p) => !recordedPromptIds.has(p.id)
        );
        if (firstPending >= 0) {
          setActivePromptIndex(firstPending);
        }

        const list = await micEngineRef.current.listInputDevices();
        if (mounted) setDevices(list);
      } finally {
        if (mounted) setIsHydrated(true);
      }
    })();

    const engine = micEngineRef.current;
    return () => {
      mounted = false;
      void engine.stopMonitoring();
    };
  }, []);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) {
      setRecordingElapsedSec(0);
      return;
    }
    recordStartMsRef.current = performance.now();
    const timer = window.setInterval(() => {
      setRecordingElapsedSec((performance.now() - recordStartMsRef.current) / 1000);
    }, 100);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  // Transient status notice auto-clear
  useEffect(() => {
    if (!statusNotice) return;
    const t = window.setTimeout(() => setStatusNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [statusNotice]);

  const clipsByPromptId = useMemo(() => {
    const map = new Map<string, RecordedClip>();
    for (const clip of clips) {
      map.set(clip.promptId, clip);
    }
    return map;
  }, [clips]);

  const refreshDevices = useCallback(async () => {
    const list = await micEngineRef.current.listInputDevices();
    setDevices(list);
  }, []);

  const enableMic = useCallback(
    async (
      overrideDeviceId?: string,
      overrideRaw?: boolean
    ): Promise<boolean> => {
      setMicError(null);
      try {
        await micEngineRef.current.startMonitoring(
          overrideDeviceId ?? settings.selectedDeviceId,
          overrideRaw ?? settings.rawMicCapture
        );
        setIsMicActive(true);
        await refreshDevices();
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Microphone access denied or unavailable.';
        setMicError(msg);
        setIsMicActive(false);
        return false;
      }
    },
    [refreshDevices, settings.rawMicCapture, settings.selectedDeviceId]
  );

  const handleUpdateSettings = useCallback(
    (partial: Partial<StudioSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        void saveSettings(next);

        if (
          isMicActive &&
          !isRecording &&
          (partial.selectedDeviceId !== undefined ||
            partial.rawMicCapture !== undefined)
        ) {
          void enableMic(next.selectedDeviceId, next.rawMicCapture);
        }
        return next;
      });
    },
    [enableMic, isMicActive, isRecording]
  );

  const handleNoiseMeasured = useCallback(
    (res: NoiseFloorResult) => {
      handleUpdateSettings({ lastNoiseFloorDb: res.rmsDb });
    },
    [handleUpdateSettings]
  );

  const startCapture = useCallback(async () => {
    if (!micEngineRef.current.isActive()) {
      const ok = await enableMic();
      if (!ok) return;
    }
    try {
      micEngineRef.current.startRecording();
      setIsRecording(true);
    } catch (err) {
      setMicError(
        err instanceof Error ? err.message : 'Unable to start capture.'
      );
    }
  }, [enableMic]);

  const stopCaptureAndSave = useCallback(async () => {
    if (!isRecording) return;
    setIsRecording(false);
    const activePrompt = prompts[activePromptIndex];
    if (!activePrompt) return;

    const samples = await micEngineRef.current.stopRecording(
      settings.sampleRate
    );
    if (samples.length === 0) {
      setStatusNotice('No audio samples captured. Check microphone input.');
      return;
    }

    const metrics = computeAudioMetrics(samples);
    const rawDurationSec = samples.length / settings.sampleRate;
    const rawBuffer = float32ToBuffer(samples);

    const existing = clipsByPromptId.get(activePrompt.id);
    const rawText = existing?.rawText ?? activePrompt.text;
    const normalizedText =
      existing?.normalizedText ?? normalizeTextForLJSpeech(rawText);

    const clip: RecordedClip = {
      id: existing?.id ?? `clip_${activePrompt.id}_${Date.now()}`,
      promptId: activePrompt.id,
      rawText,
      normalizedText,
      emotion:
        existing?.emotion ?? activePrompt.suggestedEmotion ?? 'neutral',
      quality:
        metrics.isClipped || rawDurationSec < 2.0 || rawDurationSec > 12.0
          ? 'redo'
          : 'good',
      sampleRate: settings.sampleRate,
      rawPcm: rawBuffer,
      processedPcm: rawBuffer.slice(0),
      durationSec: rawDurationSec,
      rawDurationSec,
      peakDb: metrics.peakDb,
      rmsDb: metrics.rmsDb,
      noiseFloorDb: settings.lastNoiseFloorDb,
      isClipped: metrics.isClipped,
      isTrimmed: false,
      isNormalized: false,
      normalizationMode: null,
      waveformPeaks: metrics.waveformPeaks,
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };

    await saveClip(clip);
    setClips((prev) => {
      const filtered = prev.filter((c) => c.id !== clip.id);
      return [...filtered, clip].sort((a, b) => a.createdAt - b.createdAt);
    });
  }, [
    activePromptIndex,
    clipsByPromptId,
    isRecording,
    prompts,
    settings.lastNoiseFloorDb,
    settings.sampleRate,
  ]);

  const handleToggleRecord = useCallback(() => {
    if (isRecording) {
      void stopCaptureAndSave();
    } else {
      void startCapture();
    }
  }, [isRecording, startCapture, stopCaptureAndSave]);

  const handleRerecord = useCallback(() => {
    if (isRecording) {
      void (async () => {
        setIsRecording(false);
        await micEngineRef.current.stopRecording(settings.sampleRate);
        await startCapture();
      })();
    } else {
      void startCapture();
    }
  }, [isRecording, settings.sampleRate, startCapture]);

  const handleSaveAndNext = useCallback(() => {
    if (isRecording) return;
    if (activePromptIndex < prompts.length - 1) {
      setActivePromptIndex((i) => i + 1);
    }
  }, [activePromptIndex, isRecording, prompts.length]);

  const handleTrimClip = useCallback(
    (clipId: string) => {
      setClips((prev) =>
        prev.map((c) => {
          if (c.id !== clipId) return c;
          const nextTrimmed = !c.isTrimmed;
          const updated = reprocessClip(
            c,
            nextTrimmed,
            c.isNormalized,
            c.normalizationMode ?? settings.normalizationMode,
            settings
          );
          void saveClip(updated);
          return updated;
        })
      );
    },
    [settings]
  );

  const handleNormalizeClip = useCallback(
    (clipId: string) => {
      setClips((prev) =>
        prev.map((c) => {
          if (c.id !== clipId) return c;
          const nextNormalized = !c.isNormalized;
          const updated = reprocessClip(
            c,
            c.isTrimmed,
            nextNormalized,
            settings.normalizationMode,
            settings
          );
          void saveClip(updated);
          return updated;
        })
      );
    },
    [settings]
  );

  const handleRevertClipRaw = useCallback(
    (clipId: string) => {
      setClips((prev) =>
        prev.map((c) => {
          if (c.id !== clipId) return c;
          const updated = reprocessClip(
            c,
            false,
            false,
            settings.normalizationMode,
            settings
          );
          void saveClip(updated);
          return updated;
        })
      );
    },
    [settings]
  );

  const handleBatchTrimAll = useCallback(() => {
    setClips((prev) => {
      const updated = prev.map((c) =>
        reprocessClip(
          c,
          true,
          c.isNormalized,
          c.normalizationMode ?? settings.normalizationMode,
          settings
        )
      );
      void saveAllClips(updated);
      return updated;
    });
    setStatusNotice(
      `Trimmed silence across ${clips.length} clips (${settings.trimPaddingMs}ms buffer).`
    );
  }, [clips.length, settings]);

  const handleBatchNormalizeAll = useCallback(() => {
    setClips((prev) => {
      const updated = prev.map((c) =>
        reprocessClip(
          c,
          c.isTrimmed,
          true,
          settings.normalizationMode,
          settings
        )
      );
      void saveAllClips(updated);
      return updated;
    });
    setStatusNotice(
      `Normalized ${clips.length} clips to ${
        settings.normalizationMode === 'rms'
          ? `${settings.targetRmsDb} dBFS RMS`
          : `${settings.targetPeakDb} dBFS Peak`
      }.`
    );
  }, [clips.length, settings]);

  const handleUpdateClipMeta = useCallback(
    (
      clipId: string,
      updates: Partial<
        Pick<RecordedClip, 'rawText' | 'normalizedText' | 'emotion' | 'quality'>
      >
    ) => {
      setClips((prev) =>
        prev.map((c) => {
          if (c.id !== clipId) return c;
          const nextRawText = updates.rawText ?? c.rawText;
          const nextNormText =
            updates.normalizedText !== undefined
              ? updates.normalizedText
              : updates.rawText !== undefined
                ? normalizeTextForLJSpeech(nextRawText)
                : c.normalizedText;

          const updated: RecordedClip = {
            ...c,
            ...updates,
            rawText: nextRawText,
            normalizedText: nextNormText,
            updatedAt: Date.now(),
          };
          void saveClip(updated);
          return updated;
        })
      );
    },
    []
  );

  const handleUpdatePromptText = useCallback(
    (promptId: string, newText: string) => {
      setPrompts((prev) =>
        prev.map((p) => {
          if (p.id !== promptId) return p;
          const updated = { ...p, text: newText };
          void upsertPrompt(updated);
          return updated;
        })
      );
    },
    []
  );

  const handleDeleteClip = useCallback((clipId: string) => {
    void deleteClip(clipId);
    setClips((prev) => prev.filter((c) => c.id !== clipId));
  }, []);

  const handleClearAllClips = useCallback(() => {
    void clearAllClips();
    setClips([]);
    setStatusNotice('Cleared all recorded clips from local IndexedDB storage.');
  }, []);

  const handleReplacePrompts = useCallback((next: ScriptPrompt[]) => {
    const normalized = next.map((p, idx) => ({ ...p, order: idx }));
    setPrompts(normalized);
    setActivePromptIndex(0);
    void replaceAllPrompts(normalized);
    setStatusNotice(`Loaded ${normalized.length} prompts into queue.`);
  }, []);

  const handleAppendPrompts = useCallback(
    (added: ScriptPrompt[]) => {
      const merged = [...prompts, ...added].map((p, idx) => ({
        ...p,
        order: idx,
      }));
      setPrompts(merged);
      void replaceAllPrompts(merged);
      setStatusNotice(`Appended ${added.length} prompts to queue.`);
    },
    [prompts]
  );

  const handleExportZip = useCallback(async () => {
    const eligibleCount = settings.exportOnlyGood
      ? clips.filter((c) => c.quality === 'good').length
      : clips.length;

    if (eligibleCount === 0) {
      setStatusNotice(
        settings.exportOnlyGood
          ? 'No clips rated "Good" to export. Rate clips or disable "Good only".'
          : 'Record at least one clip before exporting.'
      );
      return;
    }

    setExportProgress({ active: true, percent: 5, label: 'Preparing WAVs' });
    try {
      const { blob, filename, exportedCount } = await buildLJSpeechZip({
        clips,
        settings,
        onlyGood: settings.exportOnlyGood,
        includeMetadataJson: settings.includeMetadataJson,
        onProgress: (percent, label) => {
          setExportProgress({ active: true, percent, label });
        },
      });

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);

      setStatusNotice(
        `Exported ${exportedCount} WAV clips and metadata.csv as ${filename}`
      );
    } catch (err) {
      setStatusNotice(
        err instanceof Error ? err.message : 'Failed to build ZIP archive.'
      );
    } finally {
      setExportProgress({ active: false, percent: 0, label: '' });
    }
  }, [clips, settings]);

  const handleSaveSpeakerProfile = useCallback(
    (profile: SpeakerProfile) => {
      handleUpdateSettings({
        speakerName: profile.speakerId,
        sampleRate: profile.defaultSampleRate,
        speakerProfile: profile,
      });
      setStatusNotice(
        `Saved speaker profile "${profile.speakerId}" (${profile.defaultSampleRate} Hz).`
      );
    },
    [handleUpdateSettings]
  );

  const handleExportSingleWav = useCallback(
    (clip: RecordedClip, clipIndex: number) => {
      const filename = exportSingleClipWav(clip, clipIndex);
      setStatusNotice(`Downloaded ${filename}`);
    },
    []
  );

  const handleExportSingleJson = useCallback(
    (clip: RecordedClip, clipIndex: number) => {
      const filename = exportSingleClipJson(clip, settings, clipIndex);
      setStatusNotice(`Downloaded ${filename}`);
    },
    [settings]
  );

  const handleExportSingleZip = useCallback(
    async (clip: RecordedClip, clipIndex: number) => {
      const filename = await exportSingleClipZip(clip, settings, clipIndex);
      setStatusNotice(`Downloaded ${filename}`);
    },
    [settings]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#090B0E] text-[#F1F5F9]">
      {/* Strict 3-Zone Top Bar */}
      <header className="border-b border-white/8 bg-[#090B0E]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-[1380px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <a
            href="#booth"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('booth');
            }}
            className="text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 font-[var(--font-display)]"
          >
            CloneDeck Studio
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('booth')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'booth'
                  ? 'border-rose-500 text-slate-50'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Recording Booth
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('scripts')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'scripts'
                  ? 'border-rose-500 text-slate-50'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Script Engine
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dataset')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'dataset'
                  ? 'border-rose-500 text-slate-50'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Dataset &amp; Export
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              disabled={clips.length === 0 || exportProgress.active}
              onClick={() => void handleExportZip()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Archive className="w-3.5 h-3.5" />
              Export ZIP ({clips.length})
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-6 py-6">
        {statusNotice && (
          <div className="mb-5 rounded-lg bg-[#10141A] border border-sky-500/30 px-4 py-2.5 text-xs text-sky-200 flex items-center justify-between gap-4">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {!isHydrated ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 h-80 rounded-xl bg-[#10141A] border border-white/8 animate-pulse" />
            <div className="lg:col-span-4 h-80 rounded-xl bg-[#10141A] border border-white/8 animate-pulse" />
          </div>
        ) : activeTab === 'booth' ? (
          <BoothView
            prompts={prompts}
            activeIndex={activePromptIndex}
            clipsByPromptId={clipsByPromptId}
            isMicActive={isMicActive}
            isRecording={isRecording}
            recordingElapsedSec={recordingElapsedSec}
            micError={micError}
            devices={devices}
            settings={settings}
            micEngine={micEngineRef.current}
            onSelectPrompt={setActivePromptIndex}
            onEnableMic={() => enableMic().then(() => undefined)}
            onRefreshDevices={refreshDevices}
            onUpdateSettings={handleUpdateSettings}
            onNoiseMeasured={handleNoiseMeasured}
            onOpenSpeakerProfile={() => setIsSpeakerProfileOpen(true)}
            onToggleRecord={handleToggleRecord}
            onRerecord={handleRerecord}
            onSaveAndNext={handleSaveAndNext}
            onTrimClip={handleTrimClip}
            onNormalizeClip={handleNormalizeClip}
            onRevertClipRaw={handleRevertClipRaw}
            onUpdateClipMeta={handleUpdateClipMeta}
            onUpdatePromptText={handleUpdatePromptText}
            onDeleteClip={handleDeleteClip}
          />
        ) : activeTab === 'scripts' ? (
          <ScriptManagerView
            prompts={prompts}
            onReplacePrompts={handleReplacePrompts}
            onAppendPrompts={handleAppendPrompts}
            onJumpToBoothPrompt={(idx) => {
              setActivePromptIndex(idx);
              setActiveTab('booth');
            }}
          />
        ) : (
          <DatasetView
            clips={clips}
            settings={settings}
            exportProgress={exportProgress}
            onUpdateSettings={handleUpdateSettings}
            onTrimClip={handleTrimClip}
            onNormalizeClip={handleNormalizeClip}
            onBatchTrimAll={handleBatchTrimAll}
            onBatchNormalizeAll={handleBatchNormalizeAll}
            onUpdateClipMeta={handleUpdateClipMeta}
            onDeleteClip={handleDeleteClip}
            onClearAllClips={handleClearAllClips}
            onExportZip={handleExportZip}
            onExportSingleWav={handleExportSingleWav}
            onExportSingleJson={handleExportSingleJson}
            onExportSingleZip={handleExportSingleZip}
            onOpenSpeakerProfile={() => setIsSpeakerProfileOpen(true)}
          />
        )}
      </main>

      <SpeakerProfileModal
        isOpen={isSpeakerProfileOpen}
        profile={settings.speakerProfile}
        onClose={() => setIsSpeakerProfileOpen(false)}
        onSave={handleSaveSpeakerProfile}
      />

      <DesktopAppModal
        isOpen={isDesktopModalOpen}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        onInstallPWA={installPWA}
        onClose={() => setIsDesktopModalOpen(false)}
      />

      {/* Privacy & Local Processing Footer */}
      <footer className="border-t border-white/6 py-4 px-6 mt-8">
        <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500/80 shrink-0" />
            <span>
              100% Local Processing: Audio capture, DSP trimming, normalization, IndexedDB persistence, and LJSpeech ZIP packaging run exclusively inside your browser. Zero audio leaves your device.
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="whitespace-nowrap">
              Compatible with XTTS · Piper · StyleTTS2 · Kokoro · OpenVoice
            </span>
            <button
              type="button"
              onClick={() => setIsDesktopModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white font-medium cursor-pointer whitespace-nowrap"
            >
              <Monitor className="w-3.5 h-3.5 text-sky-400" />
              PC App / .exe
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
