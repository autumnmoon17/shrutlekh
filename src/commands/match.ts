import { PHRASES, YES, type CommandId } from './catalog';
import { levenshtein, normalize, stripFillers, tolerance } from '../lang/normalize';
import { parseNumber, parseOptionLetter, parseOrdinal } from '../lang/numbers';
import type { Lang } from '../types';

export type Match =
  | { id: CommandId }
  | { id: 'gotoQuestion'; n: number }
  | { id: 'chooseOption'; letter: string }
  | { id: 'replace'; from: string; to: string }
  | { id: 'language'; lang: Lang }
  | { id: 'likho'; text: string }
  | { id: 'deleteCount'; what: 'word' | 'sentence'; n: number }
  | { id: 'deletePhrase'; text: string }
  | { id: 'deleteAfter'; text: string }
  | { id: 'deleteSentenceWith'; text: string };

interface Entry {
  id: CommandId;
  norm: string;
  squashed: string;
  tol: number;
}

const ENTRIES: Entry[] = (Object.keys(PHRASES) as CommandId[]).flatMap((id) =>
  PHRASES[id].map((p) => {
    const norm = normalize(p);
    return { id, norm, squashed: norm.replace(/ /g, ''), tol: tolerance(norm) };
  }),
);
const EXACT = new Map(ENTRIES.map((e) => [e.norm, e.id] as const));

const YES_NORM = new Set([...YES].map(normalize));

export function isYes(alternatives: string[]): boolean {
  return alternatives.some((a) => YES_NORM.has(stripFillers(normalize(a))));
}

// --- Conversational wording ----------------------------------------------------------------
// People talk to it: "could you please delete the last sentence", "read my answer back to me".
// Politeness and filler words are dropped before matching, and the recogniser's usual slips
// on "delete" ("didn't", "Delhi") are repaired when a deletion target follows.

const POLITE =
  /\b(?:could you|can you|would you|will you|please|kindly|just|now|okay|ok|again|for me|to me|once more|one more time|actually|ji|jara|zara|जरा|जी|प्लीज)\b/g;
const DELETE_SLIPS =
  /^(?:didn t|didnt|did not|delhi|dilit|deleat|delite|delight|the lead|the leet|daily|vineet|dlt|tilt)\s+(?=(?:the |all |everything |last |from |word|sentence|line))/;

function soften(s: string): string {
  let t = s.replace(POLITE, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(DELETE_SLIPS, 'delete ');
  t = t.replace(/\s+(?:back|out|aloud|out loud)$/, '').trim();
  return t;
}

// --- Slot commands -------------------------------------------------------------------------

const Q_WORD = '(?:sawaa?l|savaa?l|prashna?|question|q|सवाल|प्रश्न|क्वेश्चन|क्वेश्चंस)';
const NUM_WORD = '(?:number|no|nambar|नंबर|नं)';
const GOTO = new RegExp(`^(?:go to |jump to )?${Q_WORD}(?: ${NUM_WORD})? (\\S+)(?: (?:par jao|pe jao|पर जाओ|पे जाओ|padho|पढ़ो))?$`);
const GOTO_HI = new RegExp(`^(\\S+) (?:${NUM_WORD} )?${Q_WORD}(?: (?:par jao|pe jao|पर जाओ|पे जाओ|padho|पढ़ो))?$`);

const OPT_WORD = '(?:option|opshan|vikalp|ऑप्शन|ओप्शन|विकल्प)';
// "option B", "option B carbon dioxide", "option bi select"
const OPT_A = new RegExp(`^(?:answer is |the answer is |jawab |जवाब )?${OPT_WORD} (\\S+)(?: .*)?$`);
// "third option", "teesra option", "C option"
const OPT_B = new RegExp(`^(\\S+) ${OPT_WORD}(?: (?:chuno|select|चुनो|सेलेक्ट|सही है|sahi hai))?$`);

const REPLACE = [
  /^(.+?) (?:ko|को) (.+?) (?:se|से) (?:badlo|badal do|बदलो|बदल दो)$/,
  /^(.+?) (?:ki jagah|की जगह) (.+?) (?:likho|लिखो)$/,
  /^(?:replace|रिप्लेस) (.+?) (?:with|by|विद) (.+)$/,
  /^change (.+?) (?:to|into) (.+)$/,
];

const LANGUAGE = /^(?:bhasha|bhasa|language|भाषा|लैंग्वेज) (english|angrezi|hindi|इंग्लिश|अंग्रेजी|हिंदी)$/;
const LIKHO = /^(?:likho|लिखो) (.+)$/;

const DEL = '(?:delete|erase|डिलीट)';
const DEL_COUNT = new RegExp(`^${DEL} (?:the )?last (\\S+) (words?|sentences?|lines?)$`);
const DEL_COUNT_HI = /^(?:आखिरी|पिछले|पिछली|aakhri|akhri|pichhle) (\S+) (शब्द|लाइन|लाइनें|वाक्य|shabd|line|lines) (?:हटाओ|मिटाओ|hatao|mitao)$/;
const DEL_AFTER = new RegExp(`^${DEL} (?:all |everything |all the |the )?(?:words? |text |things )?(?:written )?after (.+)$`);
const DEL_AFTER_HI = /^(.+) (?:के बाद|ke baad|ke bad) (?:का |के |ka |ke )?(?:सब|सब कुछ|सारे शब्द|sab|sab kuch) (?:हटाओ|मिटाओ|हटा दो|hatao|mitao|hata do)$/;
const DEL_SENT_WITH = new RegExp(`^${DEL} (?:the )?(?:sentence|line) (?:with|containing|that has|having|about|which has|that says|saying) (.+)$`);
const DEL_SENT_WITH_HI = /^(.+) (?:वाली|wali|vali) (?:लाइन|वाक्य|line) (?:हटाओ|मिटाओ|hatao|mitao)$/;
const DEL_PHRASE = new RegExp(`^${DEL} (?:the )?(?:word |words |phrase )?(.+)$`);
const DEL_PHRASE_HI = /^(.+?) (?:को )?(?:हटाओ|मिटाओ|हटा दो|ko hatao|hatao|mitao)$/;
/** Targets that are commands of their own, never text to look for. */
const NOT_A_PHRASE = /^(?:(?:the |that |this )?(?:last|previous)\b.*|that|it|this|everything|all|sentence|word|line|that sentence|this sentence|that word|this word)$/;

// "are my answer", "repeat back my answer": a short utterance ending in "my answer" is a read-back.
const READ_ANSWER = /^(?!delete |erase |डिलीट )(?:\S+ ){0,2}(?:my|mera|meri|the) (?:answer|answers|jawab|jawaab|uttar)$/;

function slotMatch(s: string): Match | null {
  if (READ_ANSWER.test(s)) return { id: 'readAnswer' };
  let m = s.match(GOTO) || s.match(GOTO_HI);
  if (m) {
    const n = parseNumber(m[1]);
    if (n) return { id: 'gotoQuestion', n };
  }
  m = s.match(OPT_A);
  if (m) {
    const letter = parseOptionLetter(m[1]);
    if (letter) return { id: 'chooseOption', letter };
  }
  m = s.match(OPT_B);
  if (m && m[1] !== 'a' && m[1] !== 'an' && m[1] !== 'the') {
    const ord = parseOrdinal(m[1]);
    if (ord && ord > 0 && ord <= 4) return { id: 'chooseOption', letter: 'ABCD'[ord - 1] };
    const letter = parseOptionLetter(m[1]);
    if (letter) return { id: 'chooseOption', letter };
  }
  m = s.match(LANGUAGE);
  if (m) return { id: 'language', lang: /hindi|हिंदी/.test(m[1]) ? 'hi' : 'en' };
  m = s.match(LIKHO);
  if (m) return { id: 'likho', text: m[1] };
  for (const re of REPLACE) {
    m = s.match(re);
    if (m && m[1].trim() && m[2].trim()) return { id: 'replace', from: m[1].trim(), to: m[2].trim() };
  }
  m = s.match(DEL_COUNT) || s.match(DEL_COUNT_HI);
  if (m) {
    const n = parseNumber(m[1]);
    if (n && n <= 20) return { id: 'deleteCount', what: /^(?:word|shabd|शब्द)/.test(m[2]) ? 'word' : 'sentence', n };
  }
  m = s.match(DEL_AFTER) || s.match(DEL_AFTER_HI);
  if (m && m[1].trim()) return { id: 'deleteAfter', text: m[1].trim() };
  m = s.match(DEL_SENT_WITH) || s.match(DEL_SENT_WITH_HI);
  if (m && m[1].trim()) return { id: 'deleteSentenceWith', text: m[1].trim() };
  m = s.match(DEL_PHRASE) || s.match(DEL_PHRASE_HI);
  if (m && m[1].trim() && !NOT_A_PHRASE.test(m[1].trim())) return { id: 'deletePhrase', text: m[1].trim() };
  return null;
}

/** Slot commands keep the student's original wording (case, script, nukta) for replace/likho. */
function restoreOriginal(match: Match, original: string): Match {
  const raw = original.trim().replace(/[।.!?]+$/, '').trim();
  if (match.id === 'likho') {
    const m = raw.match(/^\s*(?:likho|लिखो)[\s,:]+([\s\S]+)$/i);
    return m ? { id: 'likho', text: m[1].trim() } : match;
  }
  if (match.id === 'deletePhrase' || match.id === 'deleteAfter' || match.id === 'deleteSentenceWith') {
    // Search the answer with the words as the recogniser wrote them (script, nukta, ऑ).
    const plain = raw.toLowerCase().replace(/[।.!?,]/g, ' ').replace(/\s+/g, ' ').trim();
    const res =
      match.id === 'deleteAfter'
        ? [DEL_AFTER, DEL_AFTER_HI]
        : match.id === 'deleteSentenceWith'
          ? [DEL_SENT_WITH, DEL_SENT_WITH_HI]
          : [DEL_PHRASE, DEL_PHRASE_HI];
    for (const form of [plain, soften(plain)]) {
      for (const re of res) {
        const m = form.match(re);
        if (m && m[1].trim()) return { ...match, text: m[1].trim() };
      }
    }
    return match;
  }
  if (match.id === 'replace') {
    for (const re of REPLACE) {
      const m = raw.match(new RegExp(re.source, 'i'));
      if (m && m[1].trim() && m[2].trim()) return { id: 'replace', from: m[1].trim(), to: m[2].trim() };
    }
  }
  return match;
}

function fixedMatch(s: string): { id: CommandId; dist: number } | null {
  const squashed = s.replace(/ /g, '');
  let best: { id: CommandId; dist: number } | null = null;
  for (const e of ENTRIES) {
    if (e.norm === s) return { id: e.id, dist: 0 };
    if (e.tol === 0) continue;
    const d = Math.min(levenshtein(s, e.norm, e.tol), levenshtein(squashed, e.squashed, e.tol));
    if (d <= e.tol && (!best || d < best.dist)) best = { id: e.id, dist: d };
  }
  return best;
}

/**
 * Matches the whole utterance against the command catalogue. Every recogniser alternative is
 * tried (up to 3), as said and with conversational padding removed. Exact commands win, then
 * slot commands (numbers, options, deletions), then near matches. Returns null for dictation.
 */
export function matchCommand(alternatives: string[]): Match | null {
  const forms: { s: string; alt: string }[] = [];
  for (const alt of alternatives) {
    const s = stripFillers(normalize(alt));
    if (!s) continue;
    forms.push({ s, alt });
    const soft = stripFillers(soften(s));
    if (soft && soft !== s) forms.push({ s: soft, alt });
  }
  for (const f of forms) {
    const id = EXACT.get(f.s);
    if (id) return { id };
  }
  for (const f of forms) {
    const slot = slotMatch(f.s);
    if (slot) return restoreOriginal(slot, f.alt);
  }
  let best: { m: Match; dist: number } | null = null;
  for (const f of forms) {
    const fx = fixedMatch(f.s);
    if (fx && (!best || fx.dist < best.dist)) best = { m: { id: fx.id }, dist: fx.dist };
  }
  return best?.m ?? null;
}
