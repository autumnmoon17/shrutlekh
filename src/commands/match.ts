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
  | { id: 'likho'; text: string };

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

const YES_NORM = new Set([...YES].map(normalize));

export function isYes(alternatives: string[]): boolean {
  return alternatives.some((a) => YES_NORM.has(stripFillers(normalize(a))));
}

// --- Slot commands -------------------------------------------------------------------------

const Q_WORD = '(?:sawaa?l|savaa?l|prashna?|question|q|सवाल|प्रश्न|क्वेश्चन|क्वेश्चंस)';
const NUM_WORD = '(?:number|no|nambar|नंबर|नं)';
const GOTO = new RegExp(`^(?:go to |jump to )?${Q_WORD}(?: ${NUM_WORD})? (\\S+)(?: (?:par jao|pe jao|पर जाओ|पे जाओ|padho|पढ़ो))?$`);
const GOTO_HI = new RegExp(`^(\\S+) (?:${NUM_WORD} )?${Q_WORD}(?: (?:par jao|pe jao|पर जाओ|पे जाओ|padho|पढ़ो))?$`);

const OPT_WORD = '(?:option|opshan|vikalp|ऑप्शन|ओप्शन|विकल्प)';
const OPT_A = new RegExp(`^(?:answer is |jawab |जवाब )?${OPT_WORD} (\\S+)(?: (?:chuno|select|चुनो|सेलेक्ट|है|hai))?$`);
const OPT_B = new RegExp(`^(\\S+) ${OPT_WORD}(?: (?:chuno|select|चुनो|सेलेक्ट|सही है|sahi hai))?$`);

const REPLACE = [
  /^(.+?) (?:ko|को) (.+?) (?:se|से) (?:badlo|badal do|बदलो|बदल दो)$/,
  /^(.+?) (?:ki jagah|की जगह) (.+?) (?:likho|लिखो)$/,
  /^(?:replace|रिप्लेस) (.+?) (?:with|by|विद) (.+)$/,
  /^change (.+?) (?:to|into) (.+)$/,
];

const LANGUAGE = /^(?:bhasha|bhasa|language|भाषा|लैंग्वेज) (english|angrezi|hindi|इंग्लिश|अंग्रेजी|हिंदी)$/;
const LIKHO = /^(?:likho|लिखो) (.+)$/;

function slotMatch(s: string): Match | null {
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
  if (m) {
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
  return null;
}

/** Slot commands keep the student's original wording (case, script, nukta) for replace/likho. */
function restoreOriginal(match: Match, original: string): Match {
  const raw = original.trim().replace(/[।.!?]+$/, '').trim();
  if (match.id === 'likho') {
    const m = raw.match(/^\s*(?:likho|लिखो)[\s,:]+([\s\S]+)$/i);
    return m ? { id: 'likho', text: m[1].trim() } : match;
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
 * tried (up to 3); the best exact/fuzzy hit wins. Returns null for dictation.
 */
export function matchCommand(alternatives: string[]): Match | null {
  let best: { m: Match; dist: number } | null = null;
  for (const alt of alternatives) {
    const s = stripFillers(normalize(alt));
    if (!s) continue;
    const slot = slotMatch(s);
    if (slot) return restoreOriginal(slot, alt);
    const f = fixedMatch(s);
    if (f && (!best || f.dist < best.dist)) best = { m: { id: f.id }, dist: f.dist };
    if (best?.dist === 0) break;
  }
  return best?.m ?? null;
}
