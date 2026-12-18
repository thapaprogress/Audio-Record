import React, { useEffect, useState } from 'react';
import { Plus, UserCheck, X } from 'lucide-react';
import { SampleRateOption, SpeakerProfile } from '../types/studio';

const ACCENT_PRESETS = [
  'General American',
  'British RP',
  'Australian',
  'Canadian',
  'Irish',
  'Scottish',
  'Indian English',
  'Neutral / Studio',
];

const VOCAL_RANGES = [
  'Neutral',
  'Bass',
  'Baritone',
  'Tenor',
  'Alto',
  'Mezzo-Soprano',
  'Soprano',
];

interface SpeakerProfileModalProps {
  isOpen: boolean;
  profile: SpeakerProfile;
  onClose: () => void;
  onSave: (updated: SpeakerProfile) => void;
}

export const SpeakerProfileModal: React.FC<SpeakerProfileModalProps> = ({
  isOpen,
  profile,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<SpeakerProfile>(profile);
  const [customTag, setCustomTag] = useState('');

  useEffect(() => {
    if (isOpen) {
      setDraft(profile);
      setCustomTag('');
    }
  }, [isOpen, profile]);

  if (!isOpen) return null;

  const toggleAccentTag = (tag: string) => {
    setDraft((prev) => {
      const exists = prev.accentTags.includes(tag);
      return {
        ...prev,
        accentTags: exists
          ? prev.accentTags.filter((t) => t !== tag)
          : [...prev.accentTags, tag],
      };
    });
  };

  const handleAddCustomTag = () => {
    const clean = customTag.trim();
    if (!clean) return;
    if (!draft.accentTags.includes(clean)) {
      setDraft((prev) => ({
        ...prev,
        accentTags: [...prev.accentTags, clean],
      }));
    }
    setCustomTag('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      speakerId: draft.speakerId.trim() || 'speaker_01',
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="speaker-profile-title"
    >
      <div className="w-full max-w-xl rounded-xl bg-[#10141A] border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/8">
          <div className="flex items-center gap-2.5">
            <UserCheck className="w-4 h-4 text-rose-400" />
            <h2
              id="speaker-profile-title"
              className="text-base font-semibold text-slate-100"
            >
              Speaker Profile &amp; Export Metadata
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close speaker profile modal"
            className="text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <p className="text-xs text-slate-400 leading-relaxed">
            Saved profile attributes are stored locally in IndexedDB and automatically injected into <code className="font-mono text-slate-300">metadata.json</code> during dataset exports.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-300 block">
                Speaker ID (Dataset Slug)
              </span>
              <input
                type="text"
                required
                value={draft.speakerId}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, speakerId: e.target.value }))
                }
                placeholder="speaker_01"
                className="w-full rounded-lg bg-[#090C10] border border-white/10 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-300 block">
                Voice Actor Name / Alias
              </span>
              <input
                type="text"
                value={draft.displayName}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, displayName: e.target.value }))
                }
                placeholder="e.g. Jordan Vance"
                className="w-full rounded-lg bg-[#090C10] border border-white/10 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-300 block">
                Language / Locale Code
              </span>
              <input
                type="text"
                value={draft.language}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, language: e.target.value }))
                }
                placeholder="en-US"
                className="w-full rounded-lg bg-[#090C10] border border-white/10 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-300 block">
                Vocal Range / Timbre
              </span>
              <select
                value={draft.vocalRange}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, vocalRange: e.target.value }))
                }
                className="w-full rounded-lg bg-[#090C10] border border-white/10 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
              >
                {VOCAL_RANGES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Default Sample Rate */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300 block">
              Default Capture &amp; Export Sample Rate
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#090C10] border border-white/8">
              {([22050, 24000, 44100] as SampleRateOption[]).map((rate) => {
                const active = draft.defaultSampleRate === rate;
                const label =
                  rate === 22050
                    ? '22.05 kHz (XTTS / Piper)'
                    : rate === 24000
                      ? '24 kHz (StyleTTS2 / Kokoro)'
                      : '44.1 kHz (Studio Fullband)';
                return (
                  <button
                    key={rate}
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({ ...p, defaultSampleRate: rate }))
                    }
                    className={`py-2 px-2 rounded-md text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-800 text-slate-100 font-medium'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent / Dialect Tags */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-300 block">
              Accent &amp; Dialect Tags
            </span>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(
                new Set([...ACCENT_PRESETS, ...draft.accentTags])
              ).map((tag) => {
                const selected = draft.accentTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleAccentTag(tag)}
                    className={`px-2.5 py-1 rounded-md text-xs border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-rose-600/20 border-rose-500/50 text-rose-200 font-medium'
                        : 'bg-[#090C10] border-white/10 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={customTag}
                onChange={(e) => setCustomTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomTag();
                  }
                }}
                placeholder="Add custom accent tag (e.g. Pacific Northwest)"
                className="flex-1 rounded-lg bg-[#090C10] border border-white/10 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={handleAddCustomTag}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161B22] hover:bg-[#1E2530] border border-white/10 text-slate-200 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Tag
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-300 block">
                Microphone / Chain (Optional)
              </span>
              <input
                type="text"
                value={draft.microphoneModel}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, microphoneModel: e.target.value }))
                }
                placeholder="e.g. Shure SM7B + Scarlett 2i2"
                className="w-full rounded-lg bg-[#090C10] border border-white/10 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-300 block">
                Studio / Environment Notes
              </span>
              <input
                type="text"
                value={draft.recordingNotes}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, recordingNotes: e.target.value }))
                }
                placeholder="e.g. Treated vocal booth, 6in off-axis"
                className="w-full rounded-lg bg-[#090C10] border border-white/10 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/8">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/5 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
            >
              Save Speaker Profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
