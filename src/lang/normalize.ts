// Text normalisation for matching spoken commands in Hindi (Devanagari), English and Hinglish.
// The recogniser is inconsistent about nukta, chandrabindu, nasal conjuncts and punctuation,
// so both the catalogue phrases and the heard text go through the same function.

const NUKTA_LETTERS: Record<string, string> = {
  'क़': 'क', // क़ → क
  'ख़': 'ख', // ख़ → ख
  'ग़': 'ग', // ग़ → ग
  'ज़': 'ज', // ज़ → ज
  'ड़': 'ड', // ड़ → ड
  'ढ़': 'ढ', // ढ़ → ढ
  'फ़': 'फ', // फ़ → फ
  'य़': 'य', // य़ → य
};

export function normalize(input: string): string {
  let s = (input || '').normalize('NFC').toLowerCase();
  // Devanagari digits to ASCII.
  s = s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
  s = s.replace(/[क़-य़]/g, (ch) => NUKTA_LETTERS[ch] ?? ch);
  s = s.replace(/़/g, ''); // nukta
  s = s.replace(/ँ/g, 'ं'); // chandrabindu ँ → anusvara ं
  // Nasal half-letter before a consonant → anusvara (हिन्दी = हिंदी, नम्बर = नंबर).
  s = s.replace(/[ङञणनम]्(?=[क-ह])/g, 'ं');
  // English loanwords: ऑ/ॉ are written both ways.
  s = s.replace(/ऑ/g, 'ओ').replace(/ॉ/g, 'ो');
  // Punctuation and symbols become spaces.
  s = s.replace(/[.,!?;:"'`’‘“”()[\]{}…।॥\-–—_/\\|*+=<>]+/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/** Words that people add around a command without changing it. */
const LEADING = /^(?:ok|okay|acha|achha|अच्छा|ओके|shrutlekh|श्रुतलेख|please|प्लीज)\s+/;
const TRAILING = /\s+(?:please|plz|ji|jee|जी|ना|na|प्लीज)$/;

export function stripFillers(s: string): string {
  let out = s;
  for (let i = 0; i < 2; i++) out = out.replace(LEADING, '').replace(TRAILING, '');
  return out.trim();
}

export function levenshtein(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (Math.abs(al - bl) > max) return max + 1;
  if (!al) return bl;
  if (!bl) return al;
  let prev = new Array<number>(bl + 1);
  let cur = new Array<number>(bl + 1);
  for (let j = 0; j <= bl; j++) prev[j] = j;
  for (let i = 1; i <= al; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= bl; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    [prev, cur] = [cur, prev];
  }
  return prev[bl];
}

/** Allowed edit distance for a catalogue phrase of this length (stricter for short phrases). */
export function tolerance(phrase: string): number {
  const n = phrase.replace(/\s/g, '').length;
  if (n <= 4) return 0;
  if (n < 6) return 1;
  return 2;
}

export function wordCount(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}
