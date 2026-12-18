import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  CheckCircle2,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import {
  AudioInputDevice,
  MicrophoneEngine,
  NoiseFloorResult,
} from '../audio/micEngine';
import { SampleRateOption, StudioSettings } from '../types/studio';

type VisualizerMode = 'dual' | 'waveform' | 'spectrogram';

interface LiveMeterPanelProps {
  micEngine: MicrophoneEngine;
  isMicActive: boolean;
  isRecording: boolean;
  micError: string | null;
  devices: AudioInputDevice[];
  settings: StudioSettings;
  onEnableMic: () => Promise<void>;
  onRefreshDevices: () => Promise<void>;
  onUpdateSettings: (partial: Partial<StudioSettings>) => void;
  onNoiseMeasured: (result: NoiseFloorResult) => void;
  onOpenSpeakerProfile: () => void;
}

function spectrogramColor(val: number): string {
  if (val < 18) return '#090C10';
  if (val < 70) {
    const t = (val - 18) / 52;
    const r = Math.round(9 + t * 6);
    const g = Math.round(12 + t * 48);
    const b = Math.round(16 + t * 114);
    return `rgb(${r},${g},${b})`;
  }
  if (val < 140) {
    const t = (val - 70) / 70;
    const r = Math.round(15 + t * 16);
    const g = Math.round(60 + t * 125);
    const b = Math.round(130 - t * 20);
    return `rgb(${r},${g},${b})`;
  }
  if (val < 205) {
    const t = (val - 140) / 65;
    const r = Math.round(31 + t * 214);
    const g = Math.round(185 - t * 27);
    const b = Math.round(110 - t * 99);
    return `rgb(${r},${g},${b})`;
  }
  const t = (val - 205) / 50;
  const r = Math.round(245 + t * 10);
  const g = Math.round(158 + t * 82);
  const b = Math.round(11 + t * 70);
  return `rgb(${r},${g},${b})`;
}

export const LiveMeterPanel: React.FC<LiveMeterPanelProps> = ({
  micEngine,
  isMicActive,
  isRecording,
  micError,
  devices,
  settings,
  onEnableMic,
  onRefreshDevices,
  onUpdateSettings,
  onNoiseMeasured,
  onOpenSpeakerProfile,
}) => {
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spectroCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spectroScratchRef = useRef<HTMLCanvasElement | null>(null);

  const [vizMode, setVizMode] = useState<VisualizerMode>('dual');
  const [livePeakDb, setLivePeakDb] = useState<number>(-100);
  const [liveRmsDb, setLiveRmsDb] = useState<number>(-100);
  const [peakHoldDb, setPeakHoldDb] = useState<number>(-100);
  const [clipWarningActive, setClipWarningActive] = useState(false);
  const [spectralSummary, setSpectralSummary] = useState<{
    peakHz: number;
    hissLevel: number;
  }>({ peakHz: 0, hissLevel: 0 });

  const [checkingNoise, setCheckingNoise] = useState(false);
  const [noiseResult, setNoiseResult] = useState<NoiseFloorResult | null>(() =>
    settings.lastNoiseFloorDb !== null
      ? {
          rmsDb: settings.lastNoiseFloorDb,
          peakDb: settings.lastNoiseFloorDb + 6,
          rating:
            settings.lastNoiseFloorDb <= -52
              ? 'studio'
              : settings.lastNoiseFloorDb <= -40
                ? 'acceptable'
                : 'noisy',
          message: `Last measured floor: ${settings.lastNoiseFloorDb.toFixed(1)} dBFS RMS`,
        }
      : null
  );

  const peakHoldRef = useRef<number>(-100);
  const peakHoldTimestampRef = useRef<number>(0);
  const clipTimestampRef = useRef<number>(0);
  const lastSpectroStatsRef = useRef<number>(0);

  useEffect(() => {
    let rafId = 0;

    const renderLoop = () => {
      const snap = isMicActive ? micEngine.getLiveSnapshot() : null;
      const now = performance.now();

      if (snap) {
        setLivePeakDb(snap.peakDb);
        setLiveRmsDb(snap.rmsDb);

        if (
          snap.peakDb >= peakHoldRef.current ||
          now - peakHoldTimestampRef.current > 1600
        ) {
          peakHoldRef.current = snap.peakDb;
          peakHoldTimestampRef.current = now;
          setPeakHoldDb(snap.peakDb);
        }

        if (snap.isClipping) {
          clipTimestampRef.current = now;
          setClipWarningActive(true);
        } else if (now - clipTimestampRef.current > 1800) {
          setClipWarningActive(false);
        }
      } else {
        setLivePeakDb(-100);
        setLiveRmsDb(-100);
      }

      // 1. Render Waveform Oscilloscope
      const waveCanvas = waveCanvasRef.current;
      if (waveCanvas && (vizMode === 'dual' || vizMode === 'waveform')) {
        const ctx = waveCanvas.getContext('2d');
        if (ctx) {
          const dpr = window.devicePixelRatio || 1;
          const width = waveCanvas.clientWidth;
          const height = waveCanvas.clientHeight;
          if (
            width > 0 &&
            height > 0 &&
            (waveCanvas.width !== Math.floor(width * dpr) ||
              waveCanvas.height !== Math.floor(height * dpr))
          ) {
            waveCanvas.width = Math.floor(width * dpr);
            waveCanvas.height = Math.floor(height * dpr);
          }

          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.fillStyle = '#090C10';
          ctx.fillRect(0, 0, width, height);

          ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, height / 2);
          ctx.lineTo(width, height / 2);
          ctx.stroke();

          if (snap) {
            const data = snap.timeDomain;
            ctx.strokeStyle = snap.isClipping
              ? '#EF4444'
              : isRecording
                ? '#F43F5E'
                : snap.peakDb > -6
                  ? '#F59E0B'
                  : '#38BDF8';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            const sliceWidth = width / data.length;
            let x = 0;
            for (let i = 0; i < data.length; i++) {
              const y = height / 2 - data[i] * (height * 0.44);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
              x += sliceWidth;
            }
            ctx.stroke();
          }

          ctx.restore();
        }
      }

      // 2. Render Real-Time Scrolling Spectrogram (0 Hz – 12 kHz for formants & hiss)
      const spectroCanvas = spectroCanvasRef.current;
      if (
        spectroCanvas &&
        (vizMode === 'dual' || vizMode === 'spectrogram')
      ) {
        const ctx = spectroCanvas.getContext('2d');
        if (ctx) {
          const width = spectroCanvas.clientWidth;
          const height = spectroCanvas.clientHeight;
          if (
            width > 0 &&
            height > 0 &&
            (spectroCanvas.width !== width || spectroCanvas.height !== height)
          ) {
            spectroCanvas.width = width;
            spectroCanvas.height = height;
            ctx.fillStyle = '#090C10';
            ctx.fillRect(0, 0, width, height);
          }

          if (snap && width > 4 && height > 4) {
            if (!spectroScratchRef.current) {
              spectroScratchRef.current = document.createElement('canvas');
            }
            const scratch = spectroScratchRef.current;
            if (scratch.width !== width || scratch.height !== height) {
              scratch.width = width;
              scratch.height = height;
            }
            const sCtx = scratch.getContext('2d');
            if (sCtx) {
              sCtx.drawImage(spectroCanvas, 0, 0);
              ctx.fillStyle = '#090C10';
              ctx.fillRect(0, 0, width, height);
              const stepPx = 2;
              ctx.drawImage(
                scratch,
                stepPx,
                0,
                width - stepPx,
                height,
                0,
                0,
                width - stepPx,
                height
              );

              const freqData = snap.frequencyData;
              const nyquist = snap.sampleRate / 2;
              const maxDisplayHz = Math.min(12000, nyquist);
              const maxBin = Math.max(
                1,
                Math.min(
                  freqData.length - 1,
                  Math.floor((maxDisplayHz / nyquist) * freqData.length)
                )
              );

              // Draw newest spectral slice on right edge
              for (let y = 0; y < height; y++) {
                const normY = 1 - y / (height - 1); // 0 at bottom, 1 at top
                const binIndex = Math.min(
                  maxBin,
                  Math.floor(normY * maxBin)
                );
                const mag = freqData[binIndex];
                ctx.fillStyle = spectrogramColor(mag);
                ctx.fillRect(width - stepPx, y, stepPx, 1);
              }

              // Update peak frequency & 6–12kHz hiss telemetry every 180ms
              if (now - lastSpectroStatsRef.current > 180) {
                lastSpectroStatsRef.current = now;
                let maxMag = 0;
                let peakBin = 0;
                let hissSum = 0;
                let hissCount = 0;
                const hissStartBin = Math.floor(
                  (6000 / nyquist) * freqData.length
                );

                for (let b = 1; b <= maxBin; b++) {
                  const m = freqData[b];
                  if (m > maxMag) {
                    maxMag = m;
                    peakBin = b;
                  }
                  if (b >= hissStartBin) {
                    hissSum += m;
                    hissCount++;
                  }
                }
                const peakHz = Math.round(
                  (peakBin / freqData.length) * nyquist
                );
                const hissAvg = hissCount > 0 ? hissSum / hissCount : 0;
                setSpectralSummary({
                  peakHz: maxMag > 25 ? peakHz : 0,
                  hissLevel: Math.round((hissAvg / 255) * 100),
                });
              }
            }
          }
        }
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [isMicActive, isRecording, micEngine, vizMode]);

  const handleNoiseCheck = async () => {
    if (!isMicActive) {
      await onEnableMic();
    }
    if (!micEngine.isActive()) return;
    setCheckingNoise(true);
    try {
      const res = await micEngine.measureNoiseFloor(2000);
      setNoiseResult(res);
      onNoiseMeasured(res);
    } finally {
      setCheckingNoise(false);
    }
  };

  const dbToPercent = (db: number) => {
    if (db <= -60) return 0;
    if (db >= 0) return 100;
    return ((db + 60) / 60) * 100;
  };

  const peakPct = dbToPercent(livePeakDb);
  const rmsPct = dbToPercent(liveRmsDb);
  const holdPct = dbToPercent(peakHoldDb);
  const clipThresholdPct = dbToPercent(-1);

  return (
    <div className="bg-[#10141A] border border-white/8 rounded-xl p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AudioLines className="w-4 h-4 text-slate-400 shrink-0" />
          <h3 className="text-sm font-semibold text-slate-100 truncate">
            Input &amp; Calibration
          </h3>
        </div>
        {!isMicActive ? (
          <button
            type="button"
            onClick={() => void onEnableMic()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-600 hover:bg-rose-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            Arm Microphone
          </button>
        ) : (
          <span className="text-xs font-mono tabular-nums text-emerald-400 whitespace-nowrap shrink-0">
            {isRecording ? 'CAPTURING' : 'MONITORING'}
          </span>
        )}
      </div>

      {/* Speaker Profile Summary Pill-Free Strip */}
      <div className="flex items-center justify-between gap-2 rounded-lg bg-[#090C10] border border-white/8 px-3 py-2 text-xs">
        <div className="min-w-0 truncate text-slate-300">
          <span className="font-mono text-slate-100 font-medium">
            {settings.speakerProfile.speakerId || settings.speakerName}
          </span>
          {settings.speakerProfile.accentTags.length > 0 && (
            <>
              <span className="text-slate-600 mx-1.5">·</span>
              <span className="text-slate-400">
                {settings.speakerProfile.accentTags.slice(0, 2).join(', ')}
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onOpenSpeakerProfile}
          className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserCheck className="w-3.5 h-3.5" />
          Profile
        </button>
      </div>

      {micError && (
        <div className="flex items-start gap-2 rounded-lg bg-red-950/40 border border-red-500/30 px-3 py-2 text-xs text-red-200">
          <MicOff className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span>{micError}</span>
        </div>
      )}

      {/* Visualizer Mode Switcher */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#090C10] border border-white/8 text-[11px]">
            {(
              [
                ['dual', 'Dual'],
                ['waveform', 'Waveform'],
                ['spectrogram', 'Spectrogram'],
              ] as Array<[VisualizerMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setVizMode(mode)}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  vizMode === mode
                    ? 'bg-slate-800 text-slate-100 font-medium'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {isMicActive && (vizMode === 'dual' || vizMode === 'spectrogram') && (
            <span className="font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
              {spectralSummary.peakHz > 0
                ? `${spectralSummary.peakHz} Hz`
                : '0 Hz'}{' '}
              · Hiss {spectralSummary.hissLevel}%
            </span>
          )}
        </div>

        {/* Waveform Oscilloscope */}
        {(vizMode === 'dual' || vizMode === 'waveform') && (
          <div className="relative rounded-lg overflow-hidden border border-white/8 bg-[#090C10]">
            <canvas
              ref={waveCanvasRef}
              className={`w-full block ${vizMode === 'waveform' ? 'h-28' : 'h-16'}`}
              aria-label="Live microphone waveform"
            />
            {!isMicActive && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#090C10]/75 text-xs text-slate-400">
                Arm microphone to preview waveform
              </div>
            )}
          </div>
        )}

        {/* Real-Time Spectrogram (Formants & High-Frequency Hiss) */}
        {(vizMode === 'dual' || vizMode === 'spectrogram') && (
          <div className="relative rounded-lg overflow-hidden border border-white/8 bg-[#090C10]">
            <canvas
              ref={spectroCanvasRef}
              className={`w-full block ${vizMode === 'spectrogram' ? 'h-32' : 'h-24'}`}
              aria-label="Real-time frequency spectrogram"
            />
            {/* Frequency scale labels */}
            <div className="pointer-events-none absolute inset-y-1 left-1.5 flex flex-col justify-between text-[10px] font-mono tabular-nums text-slate-400/90 drop-shadow">
              <span>12 kHz (Hiss)</span>
              <span>4 kHz (Sibilance)</span>
              <span>1 kHz (Formants)</span>
            </div>
            {!isMicActive && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#090C10]/75 text-xs text-slate-400">
                Spectrogram (0–12 kHz)
              </div>
            )}
          </div>
        )}
      </div>

      {/* Real-time Peak / Clipping Meter */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Peak / RMS Level</span>
          <span className="font-mono tabular-nums text-slate-200">
            {livePeakDb > -99 ? `${livePeakDb.toFixed(1)}` : '-inf'} /{' '}
            {liveRmsDb > -99 ? `${liveRmsDb.toFixed(1)}` : '-inf'} dBFS
          </span>
        </div>

        <div className="relative h-3 rounded bg-[#090C10] border border-white/8 overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-emerald-500/80 transition-[width] duration-75"
            style={{ width: `${rmsPct}%` }}
          />
          <div
            className={`absolute inset-y-0 left-0 transition-[width] duration-75 ${
              livePeakDb > -1
                ? 'bg-red-500/75'
                : livePeakDb > -6
                  ? 'bg-amber-400/65'
                  : 'bg-sky-400/45'
            }`}
            style={{ width: `${peakPct}%` }}
          />
          {peakHoldDb > -60 && (
            <div
              className={`absolute inset-y-0 w-0.5 ${
                peakHoldDb > -1 ? 'bg-red-400' : 'bg-slate-100'
              }`}
              style={{ left: `${holdPct}%` }}
            />
          )}
          <div
            className="absolute inset-y-0 w-px bg-red-500/90"
            style={{ left: `${clipThresholdPct}%` }}
            title="-1.0 dBFS Clipping Threshold"
          />
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
          <span>-60</span>
          <span>-30</span>
          <span>-12</span>
          <span className="text-red-400/90">-1 dBFS</span>
        </div>

        {clipWarningActive && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg bg-red-950/60 border border-red-500/40 px-2.5 py-1.5 text-xs font-medium text-red-200"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span>Clipping detected above -1.0 dBFS — lower mic gain</span>
          </div>
        )}
      </div>

      {/* Device & Sample Rate Controls */}
      <div className="space-y-3 pt-2 border-t border-white/6">
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label
              htmlFor="mic-device-select"
              className="text-xs font-medium text-slate-400"
            >
              Microphone Input
            </label>
            <button
              type="button"
              onClick={() => void onRefreshDevices()}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
              title="Refresh audio devices"
            >
              <RefreshCw className="w-3 h-3" />
              Refresh
            </button>
          </div>
          <select
            id="mic-device-select"
            value={settings.selectedDeviceId}
            disabled={isRecording}
            onChange={(e) =>
              onUpdateSettings({ selectedDeviceId: e.target.value })
            }
            className="w-full rounded-lg bg-[#090C10] border border-white/10 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500 disabled:opacity-50"
          >
            <option value="default">System Default Microphone</option>
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <span className="text-xs font-medium text-slate-400 block">
            Export Sample Rate (Mono 16-bit PCM)
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#090C10] border border-white/8">
            {([22050, 24000, 44100] as SampleRateOption[]).map((rate) => {
              const active = settings.sampleRate === rate;
              const label =
                rate === 22050
                  ? '22.05 kHz'
                  : rate === 24000
                    ? '24 kHz'
                    : '44.1 kHz';
              return (
                <button
                  key={rate}
                  type="button"
                  disabled={isRecording}
                  onClick={() => onUpdateSettings({ sampleRate: rate })}
                  className={`py-1.5 px-2 rounded-md text-xs font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-slate-800 text-slate-100 font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  } disabled:opacity-50`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer select-none">
          <span>Bypass browser AGC / noise suppression</span>
          <input
            type="checkbox"
            checked={settings.rawMicCapture}
            disabled={isRecording}
            onChange={(e) =>
              onUpdateSettings({ rawMicCapture: e.target.checked })
            }
            className="rounded border-white/20 bg-[#090C10] accent-rose-500"
          />
        </label>
      </div>

      {/* Room Noise Floor Check */}
      <div className="pt-2 border-t border-white/6 space-y-2">
        <button
          type="button"
          disabled={isRecording || checkingNoise}
          onClick={() => void handleNoiseCheck()}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-[#161B22] hover:bg-[#1D242E] border border-white/10 text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Radio
            className={`w-3.5 h-3.5 ${checkingNoise ? 'text-amber-400' : 'text-slate-400'}`}
          />
          {checkingNoise
            ? 'Sampling room silence (2.0s)...'
            : 'Check Background Noise Floor'}
        </button>

        {noiseResult && (
          <div
            className={`flex items-start gap-2 rounded-lg px-2.5 py-2 text-xs border ${
              noiseResult.rating === 'studio'
                ? 'bg-emerald-950/30 border-emerald-500/25 text-emerald-200'
                : noiseResult.rating === 'acceptable'
                  ? 'bg-amber-950/30 border-amber-500/25 text-amber-200'
                  : 'bg-red-950/35 border-red-500/30 text-red-200'
            }`}
          >
            {noiseResult.rating === 'studio' ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                  noiseResult.rating === 'acceptable'
                    ? 'text-amber-400'
                    : 'text-red-400'
                }`}
              />
            )}
            <span>{noiseResult.message}</span>
          </div>
        )}
      </div>
    </div>
  );
};
