import { EmotionTag, ScriptCategory, ScriptPrompt } from '../types/studio';

export interface ScriptPack {
  id: string;
  name: string;
  category: ScriptCategory;
  description: string;
  items: Array<{ text: string; suggestedEmotion?: EmotionTag }>;
}

export const BUILTIN_SCRIPT_PACKS: ScriptPack[] = [
  {
    id: 'phonetic-core',
    name: 'Phonetic Core (Consonant & Vowel Matrix)',
    category: 'phonetic',
    description:
      'Phonetically dense sentences covering plosives, fricatives, sibilants, consonant clusters, and diphthongs.',
    items: [
      {
        text: 'The quick beige fox jumped in the air over each thin dog, looking back at the quiet valley.',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'Bright copper kettles and crisp, freshly pressed linen sheets stacked neatly beside the oak doorway.',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'She sells smooth seashells along the windswept shoreline while silver waves crash against dark stones.',
        suggestedEmotion: 'calm',
      },
      {
        text: 'Thick fog drifted through the narrow pine forest, muting every distant whistle and crunching footstep.',
        suggestedEmotion: 'serious',
      },
      {
        text: 'Sphinx of black quartz, judge my vow carefully before twilight settles across the desert ridge.',
        suggestedEmotion: 'serious',
      },
      {
        text: 'Pack my box with five dozen liquor jugs and verify the fragile glass clasps before transit.',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'A gentle breeze rustled the birch leaves as three azure sparrows darted past the wooden fence.',
        suggestedEmotion: 'calm',
      },
      {
        text: 'Complex rhythmic patterns require clear articulation, steady breath control, and relaxed vocal phrasing.',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'The craftsman polished the bronze gears until every bevel caught the warm amber glow of the lamp.',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'Just beyond the harbor breakwater, freight barges churned through choppy, slate-gray currents.',
        suggestedEmotion: 'serious',
      },
    ],
  },
  {
    id: 'conversational-prosody',
    name: 'Conversational & Prosody Mix',
    category: 'conversational',
    description:
      'Questions, exclamations, natural pauses, and varied sentence lengths to teach pitch contour and cadence.',
    items: [
      {
        text: 'Wait a second — did you actually check whether the microphone gain was calibrated before we started?',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'Honestly, that was one of the cleanest studio takes I have heard all week!',
        suggestedEmotion: 'happy',
      },
      {
        text: 'Could you send me the updated acoustic report by Tuesday afternoon, or would Thursday work better?',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'Hold on, let me double-check the hallway door so no outside traffic bleeds into the room.',
        suggestedEmotion: 'serious',
      },
      {
        text: 'I cannot believe how natural the pacing sounds once you relax into the second half of the sentence!',
        suggestedEmotion: 'excited',
      },
      {
        text: 'When the rain finally stopped around midnight, the entire neighborhood fell completely, wonderfully still.',
        suggestedEmotion: 'calm',
      },
      {
        text: 'Why did the backup generator switch on right in the middle of our quietest reading session?',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'Take a slow breath, drop your shoulders, and speak directly toward the center of the capsule.',
        suggestedEmotion: 'calm',
      },
    ],
  },
  {
    id: 'numbers-entities',
    name: 'Numbers, Dates & Normalization',
    category: 'numbers',
    description:
      'Currency, decimals, ordinals, percentages, years, and acronyms for reliable TTS text normalization.',
    items: [
      {
        text: 'On October 14th, 2026, our studio recorded 48 clean utterances totaling $1,250 in production value.',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'Please calibrate the input level to minus 18.5 decibels and verify the 24-bit WAV header at 44,100 hertz.',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'Flight 742 departs from Gate B12 at 6:45 AM with 98.4 percent on-time reliability this quarter.',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'Dr. Rivera reviewed the 3rd revision on March 2nd and approved the $49.95 hardware adapter.',
        suggestedEmotion: 'neutral',
      },
      {
        text: 'Between 1998 and 2024, speech synthesis moved from robotic concatenation to expressive neural models.',
        suggestedEmotion: 'serious',
      },
      {
        text: 'The order weighs 12.75 kilograms and ships to 418 North Elm Street, Suite 300, by Friday.',
        suggestedEmotion: 'neutral',
      },
    ],
  },
  {
    id: 'expressive-range',
    name: 'Expressive & Dynamic Range',
    category: 'expressive',
    description:
      'Targeted emotional variations including happy, serious, calm, excited, and low-volume whisper takes.',
    items: [
      {
        text: 'We just passed every quality benchmark on the very first pass — let us celebrate tonight!',
        suggestedEmotion: 'excited',
      },
      {
        text: 'Keep your voice low for a moment; nobody else in the control room knows the surprise is ready.',
        suggestedEmotion: 'whisper',
      },
      {
        text: 'Under no circumstances should this archive leave the local workstation without full verification.',
        suggestedEmotion: 'serious',
      },
      {
        text: 'Good morning! It is wonderful to welcome everyone back into the studio for a fresh recording block.',
        suggestedEmotion: 'happy',
      },
      {
        text: 'Watch the horizon turn pale gold as the early mist lifts quietly off the silent lake.',
        suggestedEmotion: 'calm',
      },
      {
        text: 'Stay right here beside the console and listen closely to the faint resonance in the room.',
        suggestedEmotion: 'whisper',
      },
    ],
  },
];

export function buildDefaultPromptDeck(): ScriptPrompt[] {
  const prompts: ScriptPrompt[] = [];
  let order = 0;
  for (const pack of BUILTIN_SCRIPT_PACKS) {
    for (const item of pack.items) {
      prompts.push({
        id: `${pack.id}_${order + 1}`,
        text: item.text,
        category: pack.category,
        suggestedEmotion: item.suggestedEmotion ?? 'neutral',
        order,
      });
      order++;
    }
  }
  return prompts;
}

export function buildPromptsFromPack(
  packId: string,
  startOrder = 0
): ScriptPrompt[] {
  const pack = BUILTIN_SCRIPT_PACKS.find((p) => p.id === packId);
  if (!pack) return [];
  return pack.items.map((item, idx) => ({
    id: `${pack.id}_${Date.now()}_${idx}`,
    text: item.text,
    category: pack.category,
    suggestedEmotion: item.suggestedEmotion ?? 'neutral',
    order: startOrder + idx,
  }));
}

/**
 * Estimates spoken duration in seconds (~2.5 words/sec natural studio pace).
 */
export function estimateSpeechSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Number((words / 2.5).toFixed(1));
}

/**
 * Splits pasted custom text into natural 3–12 second TTS utterances (~7–24 words),
 * respecting sentence boundaries first and clause punctuation second.
 */
export function autoSplitScriptText(
  rawInput: string,
  minWords = 7,
  maxWords = 24
): string[] {
  const cleaned = rawInput
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();

  if (!cleaned) return [];

  // Step 1: Split paragraphs and sentences
  const rawSentences = cleaned
    .split(/\n+/)
    .flatMap((para) =>
      para
        .trim()
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean)
    );

  // Step 2: Break overly long sentences at clause boundaries (, ; : —) or word limit
  const clauses: string[] = [];
  for (const sentence of rawSentences) {
    const words = sentence.split(/\s+/).filter(Boolean);
    if (words.length <= maxWords) {
      clauses.push(sentence);
      continue;
    }

    const subParts = sentence
      .split(/(?<=[,;:\u2014])\s+/)
      .map((p) => p.trim())
      .filter(Boolean);

    let buffer = '';
    for (const part of subParts) {
      const candidate = buffer ? `${buffer} ${part}` : part;
      const candWords = candidate.split(/\s+/).filter(Boolean).length;

      if (candWords <= maxWords) {
        buffer = candidate;
      } else {
        if (buffer) {
          clauses.push(buffer);
          buffer = '';
        }
        const partWords = part.split(/\s+/).filter(Boolean);
        if (partWords.length <= maxWords) {
          buffer = part;
        } else {
          // Hard split long clause into balanced segments
          for (let i = 0; i < partWords.length; i += maxWords - 2) {
            clauses.push(partWords.slice(i, i + (maxWords - 2)).join(' '));
          }
        }
      }
    }
    if (buffer) {
      clauses.push(buffer);
    }
  }

  // Step 3: Merge tiny trailing/short utterances (< minWords) into neighbors if <= maxWords
  const merged: string[] = [];
  for (const chunk of clauses) {
    const chunkCount = chunk.split(/\s+/).filter(Boolean).length;
    if (merged.length > 0 && chunkCount < minWords) {
      const prev = merged[merged.length - 1];
      const prevCount = prev.split(/\s+/).filter(Boolean).length;
      if (prevCount + chunkCount <= maxWords && !/[.!?]$/.test(prev)) {
        merged[merged.length - 1] = `${prev} ${chunk}`;
        continue;
      }
    }
    merged.push(chunk);
  }

  return merged.map((s) => s.trim()).filter(Boolean);
}
