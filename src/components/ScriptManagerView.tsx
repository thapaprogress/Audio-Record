import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  FilePlus2,
  ListPlus,
  Plus,
  Replace,
  Trash2,
} from 'lucide-react';
import {
  autoSplitScriptText,
  BUILTIN_SCRIPT_PACKS,
  buildPromptsFromPack,
  estimateSpeechSeconds,
} from '../data/scripts';
import { ScriptPrompt } from '../types/studio';

interface ScriptManagerViewProps {
  prompts: ScriptPrompt[];
  onReplacePrompts: (next: ScriptPrompt[]) => void;
  onAppendPrompts: (added: ScriptPrompt[]) => void;
  onJumpToBoothPrompt: (index: number) => void;
}

export const ScriptManagerView: React.FC<ScriptManagerViewProps> = ({
  prompts,
  onReplacePrompts,
  onAppendPrompts,
  onJumpToBoothPrompt,
}) => {
  const [pastedText, setPastedText] = useState('');
  const [minWords, setMinWords] = useState(7);
  const [maxWords, setMaxWords] = useState(24);
  const [singleLine, setSingleLine] = useState('');

  const splitPreview = useMemo(
    () => autoSplitScriptText(pastedText, minWords, maxWords),
    [pastedText, minWords, maxWords]
  );

  const handleImportSplit = (mode: 'append' | 'replace') => {
    if (splitPreview.length === 0) return;
    const baseOrder = mode === 'append' ? prompts.length : 0;
    const newPrompts: ScriptPrompt[] = splitPreview.map((text, idx) => ({
      id: `custom_${Date.now()}_${idx}`,
      text,
      category: 'custom',
      suggestedEmotion: 'neutral',
      order: baseOrder + idx,
    }));

    if (mode === 'replace') {
      onReplacePrompts(newPrompts);
    } else {
      onAppendPrompts(newPrompts);
    }
    setPastedText('');
  };

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = singleLine.trim();
    if (!trimmed) return;
    onAppendPrompts([
      {
        id: `custom_${Date.now()}`,
        text: trimmed,
        category: 'custom',
        suggestedEmotion: 'neutral',
        order: prompts.length,
      },
    ]);
    setSingleLine('');
  };

  const handleDeletePrompt = (id: string) => {
    const filtered = prompts
      .filter((p) => p.id !== id)
      .map((p, idx) => ({ ...p, order: idx }));
    onReplacePrompts(filtered);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Built-In Phonetically Balanced Packs */}
        <section className="lg:col-span-5 bg-[#10141A] border border-white/8 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-slate-400" />
            <h2 className="text-base font-semibold text-slate-100">
              Built-In TTS Training Packs
            </h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Phonetically balanced reading packs engineered for XTTS, Piper, StyleTTS2, Kokoro, and OpenVoice training corpora.
          </p>

          <div className="divide-y divide-white/6 border-t border-white/6">
            {BUILTIN_SCRIPT_PACKS.map((pack) => (
              <div key={pack.id} className="py-4 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-medium text-slate-100">
                    {pack.name}
                  </h3>
                  <span className="font-mono tabular-nums text-xs text-slate-400 whitespace-nowrap shrink-0">
                    {pack.items.length} lines
                  </span>
                </div>
                <p className="text-xs text-slate-400">{pack.description}</p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onAppendPrompts(
                        buildPromptsFromPack(pack.id, prompts.length)
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161B22] hover:bg-[#1E2530] border border-white/10 text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    <ListPlus className="w-3.5 h-3.5" />
                    Append to Queue
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onReplacePrompts(buildPromptsFromPack(pack.id, 0))
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161B22] hover:bg-[#1E2530] border border-white/10 text-slate-300 cursor-pointer whitespace-nowrap"
                  >
                    <Replace className="w-3.5 h-3.5" />
                    Load Only This Pack
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Custom Script Auto-Splitter */}
        <section className="lg:col-span-7 bg-[#10141A] border border-white/8 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FilePlus2 className="w-4 h-4 text-slate-400" />
              <h2 className="text-base font-semibold text-slate-100">
                Custom Script Auto-Splitter (3–12s Utterances)
              </h2>
            </div>
            <span className="font-mono tabular-nums text-xs text-slate-400">
              {splitPreview.length} utterances detected
            </span>
          </div>

          <textarea
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            rows={7}
            placeholder="Paste an article, book chapter, product script, or dialogue here. CloneDeck Studio automatically splits long paragraphs along sentence and clause boundaries into clean 3–12 second TTS training utterances..."
            className="w-full rounded-lg bg-[#090C10] border border-white/10 p-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <label className="flex items-center gap-2">
                <span className="text-slate-400">Min words:</span>
                <input
                  type="number"
                  min={3}
                  max={15}
                  value={minWords}
                  onChange={(e) => setMinWords(Number(e.target.value) || 6)}
                  className="w-14 rounded bg-[#090C10] border border-white/10 px-2 py-1 font-mono tabular-nums text-xs text-slate-100"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="text-slate-400">Max words (~12s):</span>
                <input
                  type="number"
                  min={12}
                  max={36}
                  value={maxWords}
                  onChange={(e) => setMaxWords(Number(e.target.value) || 24)}
                  className="w-14 rounded bg-[#090C10] border border-white/10 px-2 py-1 font-mono tabular-nums text-xs text-slate-100"
                />
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={splitPreview.length === 0}
                onClick={() => handleImportSplit('append')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <ListPlus className="w-3.5 h-3.5" />
                Append {splitPreview.length} Lines
              </button>
              <button
                type="button"
                disabled={splitPreview.length === 0}
                onClick={() => handleImportSplit('replace')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#161B22] hover:bg-[#1E2530] border border-white/10 text-slate-200 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Replace className="w-3.5 h-3.5" />
                Replace Queue
              </button>
            </div>
          </div>

          {splitPreview.length > 0 && (
            <div className="rounded-lg bg-[#090C10] border border-white/8 max-h-56 overflow-y-auto divide-y divide-white/6">
              {splitPreview.map((line, i) => {
                const est = estimateSpeechSeconds(line);
                const warn = est < 2 || est > 12;
                return (
                  <div
                    key={i}
                    className="px-3.5 py-2 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="font-mono tabular-nums text-slate-500 shrink-0">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span className="text-slate-200">{line}</span>
                    </div>
                    <span
                      className={`font-mono tabular-nums whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                        warn ? 'text-amber-400' : 'text-slate-400'
                      }`}
                    >
                      {warn && <AlertTriangle className="w-3 h-3" />}
                      ~{est}s
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Active Prompt Queue Editor */}
      <section className="bg-[#10141A] border border-white/8 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-100">
            Active Recording Queue ({prompts.length} prompts)
          </h2>

          <form
            onSubmit={handleAddSingle}
            className="flex items-center gap-2 flex-1 max-w-xl"
          >
            <input
              type="text"
              value={singleLine}
              onChange={(e) => setSingleLine(e.target.value)}
              placeholder="Add a single custom sentence..."
              className="flex-1 rounded-lg bg-[#090C10] border border-white/10 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161B22] hover:bg-[#1E2530] border border-white/10 text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Prompt
            </button>
          </form>
        </div>

        <div className="overflow-x-auto border border-white/8 rounded-lg">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/8 bg-[#090C10] text-xs text-slate-400">
                <th className="py-2.5 px-3 font-medium w-12">#</th>
                <th className="py-2.5 px-3 font-medium">Prompt Sentence</th>
                <th className="py-2.5 px-3 font-medium w-28">Category</th>
                <th className="py-2.5 px-3 font-medium w-24 text-right">
                  Est. Time
                </th>
                <th className="py-2.5 px-3 font-medium w-28 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6 text-xs">
              {prompts.map((p, idx) => (
                <tr key={p.id} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                    {String(idx + 1).padStart(2, '0')}
                  </td>
                  <td className="py-2.5 px-3 text-slate-200">{p.text}</td>
                  <td className="py-2.5 px-3 text-slate-400 capitalize">
                    {p.category}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400 text-right">
                    ~{estimateSpeechSeconds(p.text)}s
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onJumpToBoothPrompt(idx)}
                        className="text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
                      >
                        Record
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePrompt(p.id)}
                        aria-label="Remove prompt"
                        className="text-slate-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
