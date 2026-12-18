const ONES = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];

const TENS = [
  '',
  '',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
];

const ORDINAL_ONES = [
  'zeroth',
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
  'thirteenth',
  'fourteenth',
  'fifteenth',
  'sixteenth',
  'seventeenth',
  'eighteenth',
  'nineteenth',
];

function integerToWords(n: number): string {
  if (!Number.isFinite(n) || n < 0) return String(n);
  const num = Math.floor(n);
  if (num < 20) return ONES[num];
  if (num < 100) {
    const t = Math.floor(num / 10);
    const o = num % 10;
    return o === 0 ? TENS[t] : `${TENS[t]} ${ONES[o]}`;
  }
  if (num < 1000) {
    const h = Math.floor(num / 100);
    const rem = num % 100;
    return rem === 0
      ? `${ONES[h]} hundred`
      : `${ONES[h]} hundred ${integerToWords(rem)}`;
  }
  if (num < 1_000_000) {
    const k = Math.floor(num / 1000);
    const rem = num % 1000;
    return rem === 0
      ? `${integerToWords(k)} thousand`
      : `${integerToWords(k)} thousand ${integerToWords(rem)}`;
  }
  if (num < 1_000_000_000) {
    const m = Math.floor(num / 1_000_000);
    const rem = num % 1_000_000;
    return rem === 0
      ? `${integerToWords(m)} million`
      : `${integerToWords(m)} million ${integerToWords(rem)}`;
  }
  return String(num);
}

function numberToOrdinalWords(n: number): string {
  if (n < 20 && n >= 0) return ORDINAL_ONES[n];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    if (o === 0) {
      return `${TENS[t].slice(0, -1)}ieth`;
    }
    return `${TENS[t]} ${ORDINAL_ONES[o]}`;
  }
  const base = integerToWords(n);
  if (base.endsWith('y')) return `${base.slice(0, -1)}ieth`;
  if (base.endsWith('one')) return `${base.slice(0, -3)}first`;
  if (base.endsWith('two')) return `${base.slice(0, -3)}second`;
  if (base.endsWith('three')) return `${base.slice(0, -5)}third`;
  if (base.endsWith('five')) return `${base.slice(0, -4)}fifth`;
  if (base.endsWith('eight')) return `${base}h`;
  if (base.endsWith('nine')) return `${base.slice(0, -1)}th`;
  return `${base}th`;
}

const ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\bMr\./gi, 'Mister'],
  [/\bMrs\./gi, 'Missus'],
  [/\bMs\./gi, 'Miz'],
  [/\bDr\./gi, 'Doctor'],
  [/\bProf\./gi, 'Professor'],
  [/\bSt\./gi, 'Saint'],
  [/\bvs\./gi, 'versus'],
  [/\betc\./gi, 'et cetera'],
  [/\be\.g\./gi, 'for example'],
  [/\bi\.e\./gi, 'that is'],
  [/&/g, ' and '],
  [/%/g, ' percent'],
];

/**
 * Produces LJSpeech-style normalized_text by expanding common abbreviations,
 * currencies, ordinals, decimals, and numbers while preserving clean punctuation.
 */
export function normalizeTextForLJSpeech(rawText: string): string {
  let text = rawText.trim().replace(/\s+/g, ' ');

  for (const [pattern, replacement] of ABBREVIATIONS) {
    text = text.replace(pattern, replacement);
  }

  // Currency like $42.50 or $1200
  text = text.replace(/\$(\d[\d,]*)(?:\.(\d{1,2}))?/g, (_, dollars, cents) => {
    const dNum = parseInt(dollars.replace(/,/g, ''), 10);
    const dWords = `${integerToWords(dNum)} ${dNum === 1 ? 'dollar' : 'dollars'}`;
    if (cents) {
      const cNum = parseInt(cents.padEnd(2, '0'), 10);
      if (cNum > 0) {
        return `${dWords} and ${integerToWords(cNum)} ${
          cNum === 1 ? 'cent' : 'cents'
        }`;
      }
    }
    return dWords;
  });

  // Ordinals like 1st, 2nd, 3rd, 24th
  text = text.replace(/\b(\d+)(?:st|nd|rd|th)\b/gi, (_, numStr) => {
    const num = parseInt(numStr, 10);
    return numberToOrdinalWords(num);
  });

  // Decimals like 3.14
  text = text.replace(/\b(\d+)\.(\d+)\b/g, (_, whole, frac) => {
    const wWords = integerToWords(parseInt(whole, 10));
    const fWords = frac
      .split('')
      .map((d: string) => ONES[parseInt(d, 10)])
      .join(' ');
    return `${wWords} point ${fWords}`;
  });

  // Years 1900-2099
  text = text.replace(/\b(19|20)(\d{2})\b/g, (_, century, yr) => {
    const c = parseInt(century, 10);
    const y = parseInt(yr, 10);
    if (c === 20 && y < 10) {
      return y === 0 ? 'two thousand' : `two thousand ${ONES[y]}`;
    }
    const yWords = y < 10 ? `oh ${ONES[y]}` : integerToWords(y);
    return `${integerToWords(c)} ${yWords}`;
  });

  // Remaining integers
  text = text.replace(/\b(\d[\d,]*)\b/g, (_, numStr) => {
    const num = parseInt(numStr.replace(/,/g, ''), 10);
    return integerToWords(num);
  });

  // Strip pipe delimiter to protect LJSpeech CSV format
  text = text.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();

  return text;
}
