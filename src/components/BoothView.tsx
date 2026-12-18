import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CornerDownLeft,
  Edit3,
  RotateCcw,
  Scissors,
  Sliders,
  Square,
  Mic,
  Trash2,
  Undo2,
} from 'lucide-react';
import { AudioInputDevice, MicrophoneEngine, NoiseFloorResult } from '../audio/micEngine';
import { estimateSpeechSeconds } from '../data/scripts';
import {
  EmotionTag,
  QualityRating,
  RecordedClip,
  ScriptPrompt,
  StudioSettings,
} from '../types/studio';
import { ClipWaveformPlayer } from './ClipWaveformPlayer';
import { LiveMeterPanel } from './LiveMeterPanel';

const EMOTIONS: EmotionTag[] = [
  'neutral',
  'happy',
  'serious',
  'whisper',
  'excited',
  'calm',
];

interface BoothViewProps {
  prompts: ScriptPrompt[];
  activeIndex: number;
  clipsByPromptId: Map<string, RecordedClip>;
  isMicActive: boolean;
  isRecording: boolean;
  recordingElapsedSec: number;
  micError: string | null;
  devices: AudioInputDevice[];
  settings: StudioSettings;
  micEngine: MicrophoneEngine;
  onSelectPrompt: (index: number) => void;
  onEnableMic: () => Promise<void>;
  onRefreshDevices: () => Promise<void>;
  onUpdateSettings: (partial: Partial<StudioSettings>) => void;
  onNoiseMeasured: (res: NoiseFloorResult) => void;
  onOpenSpeakerProfile: () => void;
  onToggleRecord: () => void;
  onRerecord: () => void;
  onSaveAndNext: () => void;
  onTrimClip: (clipId: string) => void;
  onNormalizeClip: (clipId: string) => void;
  onRevertClipRaw: (clipId: string) => void;
  onUpdateClipMeta: (
    clipId: string,
    updates: Partial<
      Pick<RecordedClip, 'rawText' | 'normalizedText' | 'emotion' | 'quality'>
    >
  ) => void;
  onUpdatePromptText: (promptId: string, newText: string) => void;
  onDeleteClip: (clipId: string) => void;
}

export const BoothView: React.FC<BoothViewProps> = ({
  prompts,
  activeIndex,
  clipsByPromptId,
  isMicActive,
  isRecording,
  recordingElapsedSec,
  micError,
  devices,
  settings,
  micEngine,
  onSelectPrompt,
  onEnableMic,
  onRefreshDevices,
  onUpdateSettings,
  onNoiseMeasured,
  onOpenSpeakerProfile,
  onToggleRecord,
  onRerecord,
  onSaveAndNext,
  onTrimClip,
  onNormalizeClip,
  onRevertClipRaw,
  onUpdateClipMeta,
  onUpdatePromptText,
  onDeleteClip,
}) => {
  const activePrompt = prompts[activeIndex];
  const activeClip = activePrompt
    ? clipsByPromptId.get(activePrompt.id)
    : undefined;

  const [isEditingPrompt, setIsEditingPrompt] = useState(false);
  const [promptDraft, setPromptDraft] = useState('');
  const [playTrigger, setPlayTrigger] = useState(0);

  useEffect(() => {
    setIsEditingPrompt(false);
    setPromptDraft(activePrompt?.text ?? '');
  }, [activePrompt?.id, activePrompt?.text]);

  // Hands-free keyboard shortcuts (ignored when typing inside inputs/textareas/selects)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      if (
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        onToggleRecord();
      } else if (e.key === 'r' || e.key === 'R') {
        if (!e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          onRerecord();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onSaveAndNext();
      } else if (e.key === 'p' || e.key === 'P') {
        if (activeClip && !isRecording) {
          e.preventDefault();
          setPlayTrigger((n) => n + 1);
        }
      } else if (e.key === 'ArrowLeft') {
        if (!isRecording && activeIndex > 0) {
          e.preventDefault();
          onSelectPrompt(activeIndex - 1);
        }
      } else if (e.key === 'ArrowRight') {
        if (!isRecording && activeIndex < prompts.length - 1) {
          e.preventDefault();
          onSelectPrompt(activeIndex + 1);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeClip,
    activeIndex,
    isRecording,
    onRerecord,
    onSaveAndNext,
    onSelectPrompt,
    onToggleRecord,
    prompts.length,
  ]);

  if (!activePrompt) {
    return (
      <div className="max-w-3xl mx-auto my-12 bg-[#10141A] border border-white/8 rounded-xl p-8 text-center space-y-3">
        <h2 className="text-lg font-semibold text-slate-100">
          No prompts in recording queue
        </h2>
        <p className="text-sm text-slate-400">
          Open the Script Engine tab to load a phonetically balanced pack or paste your own script.
        </p>
      </div>
    );
  }

  const estSec = estimateSpeechSeconds(activePrompt.text);
  const durationTooShort = activeClip ? activeClip.durationSec < 2.0 : false;
  const durationTooLong = activeClip ? activeClip.durationSec > 12.0 : false;
  const durationOutOfBounds = durationTooShort || durationTooLong;

  const handleSavePromptEdit = () => {
    const trimmed = promptDraft.trim();
    if (trimmed) {
      onUpdatePromptText(activePrompt.id, trimmed);
      if (activeClip) {
        onUpdateClipMeta(activeClip.id, { rawText: trimmed });
      }
    }
    setIsEditingPrompt(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Distraction-Free Teleprompter & DSP Stage */}
      <div className="lg:col-span-8 space-y-5">
        <section className="bg-[#10141A] border border-white/8 rounded-xl p-6 lg:p-8 space-y-6">
          {/* Prompt Header Metadata */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-mono tabular-nums text-slate-200 font-medium">
                Prompt {activeIndex + 1} / {prompts.length}
              </span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{activePrompt.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">~{estSec}s est.</span>
              {activePrompt.suggestedEmotion && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize text-slate-300">
                    Target tone: {activePrompt.suggestedEmotion}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isRecording || activeIndex === 0}
                onClick={() => onSelectPrompt(activeIndex - 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#161B22] hover:bg-[#1E2530] border border-white/8 text-slate-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={isRecording || activeIndex >= prompts.length - 1}
                onClick={() => onSelectPrompt(activeIndex + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#161B22] hover:bg-[#1E2530] border border-white/8 text-slate-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Next
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* High-Contrast Teleprompter */}
          <div className="rounded-xl bg-[#090C10] border border-white/8 px-6 py-10 lg:px-10 lg:py-12 min-h-[210px] flex flex-col justify-center relative">
            {isRecording && (
              <div className="absolute top-4 right-4 flex items-center gap-2 font-mono tabular-nums text-xs text-rose-400">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span>REC {recordingElapsedSec.toFixed(1)}s</span>
              </div>
            )}

            {isEditingPrompt ? (
              <div className="space-y-3">
                <textarea
                  value={promptDraft}
                  onChange={(e) => setPromptDraft(e.target.value)}
                  rows={3}
                  className="w-full rounded-lg bg-[#10141A] border border-white/15 p-3 text-lg text-slate-100 focus:outline-none focus:border-sky-500"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingPrompt(false)}
                    className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSavePromptEdit}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Update Prompt
                  </button>
                </div>
              </div>
            ) : (
              <p
                className="text-[clamp(1.5rem,2.6vw,2.25rem)] font-medium leading-[1.38] text-slate-50 tracking-normal"
                style={{ textWrap: 'balance' }}
              >
                {activePrompt.text}
              </p>
            )}

            {!isEditingPrompt && !isRecording && (
              <button
                type="button"
                onClick={() => setIsEditingPrompt(true)}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-colors cursor-pointer"
                title="Edit prompt text"
              >
                <Edit3 className="w-3 h-3" />
                Edit text
              </button>
            )}
          </div>

          {/* Transport Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onToggleRecord}
                className={`inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isRecording
                    ? 'bg-rose-600 hover:bg-rose-500 text-white ring-2 ring-rose-400/40'
                    : 'bg-rose-600 hover:bg-rose-500 text-white'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="w-4 h-4 fill-current" />
                    Stop Recording
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    {activeClip ? 'Record New Take' : 'Start Recording'}
                  </>
                )}
              </button>

              {activeClip && !isRecording && (
                <button
                  type="button"
                  onClick={onRerecord}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#161B22] hover:bg-[#1E2530] border border-white/10 text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4" />
                  Re-record
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={isRecording || activeIndex >= prompts.length - 1}
              onClick={onSaveAndNext}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <CornerDownLeft className="w-4 h-4" />
              {activeClip ? 'Save & Next' : 'Skip & Next'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-1 border-t border-white/6">
            <span>
              <kbd className="font-mono text-slate-300">Space</kbd> Record / Stop
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <kbd className="font-mono text-slate-300">R</kbd> Re-record
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <kbd className="font-mono text-slate-300">P</kbd> Play / Pause
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <kbd className="font-mono text-slate-300">Enter</kbd> Save &amp; Next
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <kbd className="font-mono text-slate-300">← / →</kbd> Navigate
            </span>
          </div>
        </section>

        {/* Recorded Take Inspection, Preprocessing & Transcript Verification */}
        {activeClip && (
          <section className="bg-[#10141A] border border-white/8 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="font-semibold text-slate-100 text-sm">
                  Recorded Take Review
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="font-mono tabular-nums text-slate-300">
                  {(activeClip.sampleRate / 1000).toFixed(
                    activeClip.sampleRate === 22050 || activeClip.sampleRate === 44100 ? 2 : 0
                  )}{' '}
                  kHz 16-bit WAV
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="font-mono tabular-nums text-slate-300">
                  Peak {activeClip.peakDb.toFixed(1)} dBFS / RMS{' '}
                  {activeClip.rmsDb.toFixed(1)} dBFS
                </span>
              </div>

              <div className="flex items-center gap-2">
                {durationOutOfBounds ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                    {durationTooShort
                      ? `Too short (${activeClip.durationSec.toFixed(1)}s < 2.0s)`
                      : `Too long (${activeClip.durationSec.toFixed(1)}s > 12.0s)`}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    Duration nominal ({activeClip.durationSec.toFixed(1)}s)
                  </span>
                )}

                {activeClip.isClipped && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-red-300 ml-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                    Clipped (&gt; -1 dBFS)
                  </span>
                )}
              </div>
            </div>

            <ClipWaveformPlayer
              clip={activeClip}
              externalPlayTrigger={playTrigger}
            />

            {/* One-Click Preprocessing Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/6">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onTrimClip(activeClip.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    activeClip.isTrimmed
                      ? 'bg-sky-950/50 border-sky-500/40 text-sky-200'
                      : 'bg-[#161B22] hover:bg-[#1E2530] border-white/10 text-slate-200'
                  }`}
                >
                  <Scissors className="w-3.5 h-3.5" />
                  {activeClip.isTrimmed
                    ? `Trimmed (${settings.trimPaddingMs}ms pad)`
                    : `Auto-Trim Silence (${settings.trimPaddingMs}ms pad)`}
                </button>

                <button
                  type="button"
                  onClick={() => onNormalizeClip(activeClip.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    activeClip.isNormalized
                      ? 'bg-sky-950/50 border-sky-500/40 text-sky-200'
                      : 'bg-[#161B22] hover:bg-[#1E2530] border-white/10 text-slate-200'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  {activeClip.isNormalized
                    ? `Normalized (${
                        activeClip.normalizationMode === 'peak'
                          ? `${settings.targetPeakDb} dBFS Peak`
                          : `${settings.targetRmsDb} dBFS RMS`
                      })`
                    : `Normalize (${
                        settings.normalizationMode === 'peak'
                          ? `Peak ${settings.targetPeakDb} dBFS`
                          : `RMS ${settings.targetRmsDb} dBFS`
                      })`}
                </button>

                {(activeClip.isTrimmed || activeClip.isNormalized) && (
                  <button
                    type="button"
                    onClick={() => onRevertClipRaw(activeClip.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161B22] hover:bg-[#1E2530] border border-white/10 text-slate-300 cursor-pointer whitespace-nowrap"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    Revert to Raw
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => onDeleteClip(activeClip.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-300 hover:bg-red-950/40 border border-transparent hover:border-red-500/30 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Take
              </button>
            </div>

            {/* Inline Transcript Verification + Emotion & Quality Rating */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-white/6">
              <div className="space-y-1.5">
                <label
                  htmlFor="clip-raw-text"
                  className="text-xs font-medium text-slate-400 block"
                >
                  Verified Transcript (raw_text)
                </label>
                <textarea
                  id="clip-raw-text"
                  rows={2}
                  value={activeClip.rawText}
                  onChange={(e) =>
                    onUpdateClipMeta(activeClip.id, { rawText: e.target.value })
                  }
                  className="w-full rounded-lg bg-[#090C10] border border-white/10 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="clip-norm-text"
                  className="text-xs font-medium text-slate-400 block"
                >
                  LJSpeech Normalized Text (normalized_text)
                </label>
                <textarea
                  id="clip-norm-text"
                  rows={2}
                  value={activeClip.normalizedText}
                  onChange={(e) =>
                    onUpdateClipMeta(activeClip.id, {
                      normalizedText: e.target.value,
                    })
                  }
                  className="w-full rounded-lg bg-[#090C10] border border-white/10 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="space-y-1">
                <span className="text-xs text-slate-400 block">
                  Emotion / Style Tag
                </span>
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#090C10] border border-white/8">
                  {EMOTIONS.map((emo) => (
                    <button
                      key={emo}
                      type="button"
                      onClick={() =>
                        onUpdateClipMeta(activeClip.id, { emotion: emo })
                      }
                      className={`px-2.5 py-1 rounded-md text-xs capitalize transition-colors cursor-pointer whitespace-nowrap ${
                        activeClip.emotion === emo
                          ? 'bg-slate-800 text-slate-100 font-medium'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {emo}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-slate-400 block">
                  Quality Rating
                </span>
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#090C10] border border-white/8">
                  {(['good', 'redo'] as QualityRating[]).map((rating) => {
                    const active = activeClip.quality === rating;
                    return (
                      <button
                        key={rating}
                        type="button"
                        onClick={() =>
                          onUpdateClipMeta(activeClip.id, { quality: rating })
                        }
                        className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                          active && rating === 'good'
                            ? 'bg-emerald-600 text-white'
                            : active && rating === 'redo'
                              ? 'bg-amber-600 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {rating}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Right Rail: Live Meter + Utterance Queue */}
      <aside className="lg:col-span-4 space-y-5">
        <LiveMeterPanel
          micEngine={micEngine}
          isMicActive={isMicActive}
          isRecording={isRecording}
          micError={micError}
          devices={devices}
          settings={settings}
          onEnableMic={onEnableMic}
          onRefreshDevices={onRefreshDevices}
          onUpdateSettings={onUpdateSettings}
          onNoiseMeasured={onNoiseMeasured}
          onOpenSpeakerProfile={onOpenSpeakerProfile}
        />

        <div className="bg-[#10141A] border border-white/8 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/8">
            <h3 className="text-sm font-semibold text-slate-100">
              Utterance Queue
            </h3>
            <span className="font-mono tabular-nums text-xs text-slate-400">
              {clipsByPromptId.size} / {prompts.length} recorded
            </span>
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y divide-white/6">
            {prompts.map((prompt, idx) => {
              const clip = clipsByPromptId.get(prompt.id);
              const isActive = idx === activeIndex;
              return (
                <button
                  key={prompt.id}
                  type="button"
                  disabled={isRecording}
                  onClick={() => onSelectPrompt(idx)}
                  className={`w-full text-left px-4 py-2.5 flex items-start gap-3 transition-colors cursor-pointer disabled:opacity-60 ${
                    isActive
                      ? 'bg-white/[0.06]'
                      : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="font-mono tabular-nums text-xs text-slate-500 pt-0.5 w-6 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-xs line-clamp-2 ${
                        isActive ? 'text-slate-100 font-medium' : 'text-slate-300'
                      }`}
                    >
                      {prompt.text}
                    </p>
                    <div className="flex items-center gap-2 mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                      {clip ? (
                        <>
                          <span
                            className={
                              clip.quality === 'good'
                                ? 'text-emerald-400'
                                : clip.quality === 'redo'
                                  ? 'text-amber-400'
                                  : 'text-slate-300'
                            }
                          >
                            {clip.quality === 'good'
                              ? 'Good'
                              : clip.quality === 'redo'
                                ? 'Redo'
                                : 'Recorded'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{clip.durationSec.toFixed(1)}s</span>
                          {clip.isClipped && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-red-400">Clip</span>
                            </>
                          )}
                        </>
                      ) : (
                        <span>Pending</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
};
