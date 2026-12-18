import React, { useEffect, useRef, useState } from 'react';
import { Download, MicOff, Pause, Play, RotateCcw, Sparkles, VolumeX } from 'lucide-react';
import { bufferToFloat32 } from '../audio/wavEncoder';
import { encodeWavBlob, processVoiceEffect, VoiceEffectMode } from '../audio/voiceStudio';
import { RecordedClip } from '../types/studio';

interface ClipWaveformPlayerProps {
  clip: RecordedClip;
  externalPlayTrigger?: number;
  compact?: boolean;
}

export const ClipWaveformPlayer: React.FC<ClipWaveformPlayerProps> = ({
  clip,
  externalPlayTrigger = 0,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [fxMode, setFxMode] = useState<VoiceEffectMode>('original');
  const [isProcessing, setIsProcessing] = useState(false);
  const processedSamplesRef = useRef<Float32Array | null>(null);
  const startTimeRef = useRef<number>(0);
  const offsetSecRef = useRef<number>(0);

  const stopPlayback = (resetHead = false) => {
    cancelAnimationFrame(rafRef.current);
    if (sourceRef.current) {
      try {
        sourceRef.current.onended = null;
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // ignore if already stopped
      }
      sourceRef.current = null;
    }
    setIsPlaying(false);
    if (resetHead) {
      offsetSecRef.current = 0;
      setPlayheadSec(0);
    }
  };

  useEffect(() => {
    stopPlayback(true);
    setFxMode('original');
    processedSamplesRef.current = null;
    return () => {
      stopPlayback(true);
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [clip.id, clip.updatedAt]);

  const applyFx = async (mode: VoiceEffectMode) => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      const raw = bufferToFloat32(clip.processedPcm);
      const out = await processVoiceEffect(raw, clip.sampleRate, mode);
      processedSamplesRef.current = mode === 'original' ? null : out;
      setFxMode(mode);
      if (isPlaying) {
        void startFromOffset(playheadSec);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadWav = () => {
    const samples = processedSamplesRef.current ?? bufferToFloat32(clip.processedPcm);
    const blob = encodeWavBlob(samples, clip.sampleRate);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${clip.id}_${fxMode}.wav`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const startFromOffset = async (startOffset: number) => {
    stopPlayback(false);

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const samples = processedSamplesRef.current ?? bufferToFloat32(clip.processedPcm);
    if (samples.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, samples.length, clip.sampleRate);
    audioBuffer.copyToChannel(new Float32Array(samples), 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const clampedOffset = Math.max(
      0,
      Math.min(startOffset, Math.max(0, clip.durationSec - 0.02))
    );

    offsetSecRef.current = clampedOffset;
    startTimeRef.current = ctx.currentTime - clampedOffset;

    source.onended = () => {
      cancelAnimationFrame(rafRef.current);
      setIsPlaying(false);
      offsetSecRef.current = 0;
      setPlayheadSec(0);
      sourceRef.current = null;
    };

    sourceRef.current = source;
    source.start(0, clampedOffset);
    setIsPlaying(true);

    const tick = () => {
      if (!audioCtxRef.current || !sourceRef.current) return;
      const elapsed = audioCtxRef.current.currentTime - startTimeRef.current;
      if (elapsed >= clip.durationSec) {
        setPlayheadSec(clip.durationSec);
        return;
      }
      setPlayheadSec(elapsed);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const togglePlay = () => {
    if (isPlaying) {
      offsetSecRef.current = playheadSec;
      stopPlayback(false);
    } else {
      const startAt = playheadSec >= clip.durationSec - 0.05 ? 0 : playheadSec;
      void startFromOffset(startAt);
    }
  };

  useEffect(() => {
    if (externalPlayTrigger > 0) {
      togglePlay();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPlayTrigger]);

  // Draw waveform peaks + playhead
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (
      canvas.width !== Math.floor(width * dpr) ||
      canvas.height !== Math.floor(height * dpr)
    ) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const peaks = clip.waveformPeaks;
    const progress =
      clip.durationSec > 0
        ? Math.max(0, Math.min(1, playheadSec / clip.durationSec))
        : 0;
    const playX = progress * width;

    const barCount = peaks.length;
    const gap = 1.5;
    const barWidth = Math.max(1.5, (width - gap * (barCount - 1)) / barCount);

    for (let i = 0; i < barCount; i++) {
      const x = i * (barWidth + gap);
      const amp = Math.max(0.04, peaks[i]);
      const barHeight = amp * (height * 0.86);
      const y = (height - barHeight) / 2;

      const isPlayed = x <= playX;
      if (clip.isClipped && amp > 0.89) {
        ctx.fillStyle = '#EF4444';
      } else {
        ctx.fillStyle = isPlayed ? '#F43F5E' : '#475569';
      }

      ctx.fillRect(x, y, barWidth, barHeight);
    }

    if (playheadSec > 0) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(Math.min(width - 2, playX), 0, 1.5, height);
    }

    ctx.restore();
  }, [clip.waveformPeaks, clip.durationSec, clip.isClipped, playheadSec]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = ratio * clip.durationSec;
    setPlayheadSec(targetSec);
    offsetSecRef.current = targetSec;
    if (isPlaying) {
      void startFromOffset(targetSec);
    }
  };

  return (
    <div className="flex flex-col gap-2 w-full">
      <div className="flex items-center gap-3 w-full">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pause clip preview' : 'Play clip preview'}
          className={`inline-flex items-center justify-center rounded-lg bg-[#161B22] hover:bg-[#1E2530] border border-white/10 text-slate-100 transition-colors shrink-0 cursor-pointer ${
            compact ? 'w-8 h-8' : 'w-10 h-10'
          }`}
        >
          {isPlaying ? (
            <Pause className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          ) : (
            <Play className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} ml-0.5`} />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            className={`w-full block cursor-pointer rounded ${
              compact ? 'h-8' : 'h-12'
            }`}
            title="Click anywhere on waveform to seek"
          />
        </div>

        <span className="font-mono tabular-nums text-xs text-slate-400 whitespace-nowrap shrink-0">
          {playheadSec.toFixed(1)}s / {clip.durationSec.toFixed(1)}s
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <button
          type="button"
          disabled={isProcessing}
          onClick={() => void applyFx('enhance')}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border transition-colors cursor-pointer ${
            fxMode === 'enhance'
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : 'bg-[#161B22] border-white/10 text-slate-300 hover:bg-[#1E2530]'
          }`}
        >
          <Sparkles className="w-3 h-3" />
          Enhance Voice
        </button>

        <button
          type="button"
          disabled={isProcessing}
          onClick={() => void applyFx('remove-vocal')}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border transition-colors cursor-pointer ${
            fxMode === 'remove-vocal'
              ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
              : 'bg-[#161B22] border-white/10 text-slate-300 hover:bg-[#1E2530]'
          }`}
        >
          <MicOff className="w-3 h-3" />
          Remove Vocal
        </button>

        <button
          type="button"
          disabled={isProcessing}
          onClick={() => void applyFx('remove-bg')}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border transition-colors cursor-pointer ${
            fxMode === 'remove-bg'
              ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
              : 'bg-[#161B22] border-white/10 text-slate-300 hover:bg-[#1E2530]'
          }`}
        >
          <VolumeX className="w-3 h-3" />
          Remove Background
        </button>

        {fxMode !== 'original' && (
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => void applyFx('original')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border bg-[#161B22] border-white/10 text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Original
          </button>
        )}

        <button
          type="button"
          onClick={handleDownloadWav}
          className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md border bg-[#161B22] border-white/10 text-slate-300 hover:bg-[#1E2530] cursor-pointer"
        >
          <Download className="w-3 h-3" />
          WAV
        </button>
      </div>
    </div>
  );
};
