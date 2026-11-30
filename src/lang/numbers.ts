// Small number and letter vocabularies used by voice commands ("question 4", "sawaal chaar",
// "option C", "teesra option") and by spelling mode ("P H O T O N", "pee aitch oh ...").

const NUMBER_WORDS: Record<string, number> = {
  // English
  one: 1, two: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, to: 2, too: 2, won: 1,
  // Hindi, romanised
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5, chhah: 6, chhe: 6, che: 6,
  saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10,
  // Hindi, Devanagari (already normalised: no nukta, anusvara form)
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'छह': 6, 'छः': 6, 'छे': 6, 'सात': 7, 'आठ': 8,
  'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12,
  // English words as Hindi recognisers write them
  'वन': 1, 'टू': 2, 'थ्री': 3, 'फोर': 4, 'फाइव': 5, 'सिक्स': 6, 'सेवन': 7, 'एट': 8, 'नाइन': 9, 'टेन': 10,
};

const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, last: -1,
  pehla: 1, pahla: 1, pehli: 1, doosra: 2, dusra: 2, doosri: 2, teesra: 3, tisra: 3, teesri: 3,
  chautha: 4, chotha: 4, chauthi: 4, aakhri: -1, akhri: -1,
  'पहला': 1, 'पहली': 1, 'दूसरा': 2, 'दूसरी': 2, 'तीसरा': 3, 'तीसरी': 3, 'चौथा': 4, 'चौथी': 4,
  'आखिरी': -1, 'फर्स्ट': 1, 'सेकंड': 2, 'थर्ड': 3, 'फोर्थ': 4,
};

/** Parses "4", "four", "chaar", "चार" → 4. Returns null when it is not a number. */
export function parseNumber(token: string): number | null {
  const t = token.trim();
  if (/^\d{1,3}$/.test(t)) return parseInt(t, 10);
  return NUMBER_WORDS[t] ?? null;
}

export function parseOrdinal(token: string): number | null {
  return ORDINALS[token.trim()] ?? null;
}

const OPTION_LETTERS: Record<string, string> = {
  a: 'A', b: 'B', c: 'C', d: 'D',
  ay: 'A', bee: 'B', be: 'B', bi: 'B', see: 'C', sea: 'C', si: 'C', dee: 'D', di: 'D',
  'ए': 'A', 'बी': 'B', 'सी': 'C', 'डी': 'D',
  // Hindi papers sometimes label options क ख ग घ
  'क': 'A', 'ख': 'B', 'ग': 'C', 'घ': 'D',
};

export function parseOptionLetter(token: string): string | null {
  return OPTION_LETTERS[token.trim()] ?? null;
}

/** Letter names an en-IN recogniser may return when a student spells a word aloud. */
const LETTER_NAMES: Record<string, string> = {
  ay: 'a', eh: 'a', bee: 'b', be: 'b', see: 'c', sea: 'c', si: 'c', dee: 'd', de: 'd', ee: 'e',
  ef: 'f', eff: 'f', gee: 'g', jee: 'g', ji: 'g', aitch: 'h', edge: 'h', ech: 'h', eye: 'i', aye: 'i',
  jay: 'j', jai: 'j', kay: 'k', kai: 'k', el: 'l', ell: 'l', em: 'm', en: 'n', oh: 'o', owe: 'o',
  pee: 'p', pea: 'p', pi: 'p', queue: 'q', cue: 'q', kyu: 'q', are: 'r', ar: 'r', es: 's', ess: 's',
  tee: 't', tea: 't', ti: 't', you: 'u', yu: 'u', vee: 'v', vi: 'v', ex: 'x', eks: 'x', why: 'y',
  wai: 'y', zed: 'z', zee: 'z', zet: 'z',
  'ए': 'a', 'बी': 'b', 'सी': 'c', 'डी': 'd', 'ई': 'e', 'एफ': 'f', 'जी': 'g', 'एच': 'h', 'आई': 'i',
  'जे': 'j', 'के': 'k', 'एल': 'l', 'एम': 'm', 'एन': 'n', 'ओ': 'o', 'पी': 'p', 'क्यू': 'q', 'आर': 'r',
  'एस': 's', 'टी': 't', 'यू': 'u', 'वी': 'v', 'डब्ल्यू': 'w', 'एक्स': 'x', 'वाई': 'y', 'जेड': 'z',
};

/**
 * Turns a spelled-out utterance into a word: "p h o t o n", "P-H-O-T-O-N", "pee aitch oh tee oh en",
 * "double u" → w. If the recogniser already joined the letters into a word ("photon"), keep it.
 * Returns null when nothing usable was heard.
 */
export function lettersToWord(heard: string): string | null {
  const tokens = heard
    .toLowerCase()
    .replace(/[.,\-_/]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!tokens.length) return null;
  if (tokens.length === 1 && /^[a-z]{2,}$/.test(tokens[0]) && !(tokens[0] in LETTER_NAMES)) return tokens[0];
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if ((t === 'double' || t === 'डबल') && i + 1 < tokens.length) {
      const next = tokens[i + 1];
      if (next === 'u' || next === 'you' || next === 'यू') {
        out.push('w');
        i++;
        continue;
      }
      const l = /^[a-z]$/.test(next) ? next : LETTER_NAMES[next];
      if (l) {
        out.push(l, l);
        i++;
        continue;
      }
    }
    if (/^[a-z]$/.test(t)) out.push(t);
    else if (LETTER_NAMES[t]) out.push(LETTER_NAMES[t]);
    else if (/^[a-z]{2,6}$/.test(t)) out.push(t); // recogniser merged a few letters ("ph oto n")
    else return null;
  }
  const word = out.join('');
  return word || null;
}
