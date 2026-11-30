// The exam engine: a pure function from (state, utterance) to (new state, what to say, effects).
// No browser APIs here, so every voice flow can be tested without a microphone.

import { HELP_LINES } from '../commands/catalog';
import { isYes, matchCommand, type Match } from '../commands/match';
import { lettersToWord } from '../lang/numbers';
import { wordCount } from '../lang/normalize';
import { spokenToMath } from '../maths/spoken';
import { PUNCT, T } from '../i18n/prompts';
import type { Answer, Chunk, ExamState, Lang, LogEntry, Paper, Utterance } from '../types';

export type Effect =
  | { type: 'submitted'; auto: boolean }
  | { type: 'alert'; key: 'noise' | 'offline' | 'audioOnly'; text: string }
  | { type: 'tick' }
  | { type: 'rate'; delta: number }
  | { type: 'navigate'; q: number };

export interface StepResult {
  state: ExamState;
  say: string[];
  effects: Effect[];
}

const UNDO_LIMIT = 20;
const LOW_CONFIDENCE = 0.6;
const WARN_AT_MIN = [10, 2];

export function createExam(opts: {
  paper: Paper;
  lang: Lang;
  studentName: string;
  durationMin: number;
  extraMin: number;
  engine: 'on-device' | 'cloud';
  now: number;
}): ExamState {
  const total = opts.durationMin + opts.extraMin;
  return {
    version: 1,
    paperId: opts.paper.id,
    lang: opts.lang,
    studentName: opts.studentName.trim(),
    durationMin: opts.durationMin,
    extraMin: opts.extraMin,
    engine: opts.engine,
    startedAt: opts.now,
    endsAt: opts.now + total * 60_000,
    q: 0,
    answers: opts.paper.questions.map(() => ({ chunks: [] })),
    undo: [],
    mode: 'normal',
    missStreak: 0,
    lowConfStreak: 0,
    warned: [],
    log: [],
  };
}

/** Which language the recogniser should listen in right now. Maths and spelling use en-IN. */
export function recogLangFor(s: ExamState): Lang {
  if (s.mode === 'maths' || s.mode === 'spelling') return 'en';
  if (s.mode === 'confirmSubmit') return s.lang;
  return s.answers[s.q]?.recogLang ?? s.lang;
}

export function startSpeech(s: ExamState, paper: Paper): string[] {
  return [T.examStart(paper.questions.length, s.durationMin + s.extraMin)[s.lang]];
}

export function questionSpeech(paper: Paper, q: number, L: Lang): string[] {
  const qu = paper.questions[q];
  const out = [T.questionHeader(q + 1, qu.marks)[L], qu.speak?.[L] ?? qu.text[L]];
  const opts = qu.options?.[L];
  if (opts?.length) out.push(T.hasOptions(opts.length)[L]);
  return out;
}

export function optionsSpeech(paper: Paper, q: number, L: Lang): string[] {
  const opts = paper.questions[q].options?.[L];
  if (!opts?.length) return [T.noOptions[L]];
  return [T.optionsIntro[L], ...opts.map((o, i) => T.optionLine('ABCD'[i] ?? String(i + 1), o)[L])];
}

/**
 * Maths symbols that the recogniser writes into ordinary text ("X - 2√2") are read as words,
 * so the student hears exactly what was written. The written text itself is not changed.
 */
export function speakSymbols(t: string): string {
  return t
    .replace(/√\s*/g, ' root ')
    .replace(/∛\s*/g, ' cube root ')
    .replace(/²/g, ' squared ')
    .replace(/³/g, ' cubed ')
    .replace(/([A-Za-z]|\d|[²³)])\s*[−–-]\s*/g, '$1 minus ')
    .replace(/(^|\s)[−–-](?=\s*[\dA-Za-z(√])/g, '$1minus ')
    .replace(/\s*\+\s*/g, ' plus ')
    .replace(/\s*=\s*/g, ' equals ')
    .replace(/\s*[×*]\s*/g, ' times ')
    .replace(/\s*÷\s*/g, ' divided by ')
    .replace(/\^\s*/g, ' to the power ')
    .replace(/π/g, ' pi ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Read-back: exactly what is written, chunk by chunk. */
export function answerSpeech(a: Answer, L: Lang): string[] {
  const out: string[] = [];
  if (a.option) out.push(T.chosenOptionIs(a.option)[L]);
  for (const c of a.chunks) {
    if (c.kind === 'text') out.push(speakSymbols(c.text));
    else if (c.kind === 'para') out.push(T.newParagraphSpoken[L]);
    else out.push(c.spoken);
  }
  return out;
}

export function answerWords(a: Answer): number {
  return a.chunks.reduce((n, c) => n + (c.kind === 'text' ? wordCount(c.text) : c.kind === 'math' ? 1 : 0), 0);
}

/** Plain text of an answer, used for the printed script and its SHA-256. */
export function answerPlain(a: Answer): string {
  const parts: string[] = [];
  if (a.option) parts.push(`[Option ${a.option}]`);
  let line: string[] = [];
  for (const c of a.chunks) {
    if (c.kind === 'para') {
      parts.push(line.join(' '));
      line = [];
    } else line.push(c.kind === 'text' ? c.text : c.display);
  }
  parts.push(line.join(' '));
  return parts.filter((p) => p.trim()).join('\n\n');
}

export function isAnswered(a: Answer): boolean {
  return !!a.option || a.chunks.some((c) => c.kind !== 'para') || !!a.audioOnly;
}

function minutesLeft(s: ExamState, now: number): number {
  return Math.max(0, Math.ceil((s.endsAt - now) / 60_000));
}

function pushUndo(s: ExamState) {
  s.undo.push({ q: s.q, answer: structuredClone(s.answers[s.q]) });
  if (s.undo.length > UNDO_LIMIT) s.undo.shift();
}

function append(s: ExamState, chunk: Chunk) {
  pushUndo(s);
  s.answers[s.q].chunks.push(chunk);
}

function lastIndex(chunks: Chunk[], kind?: Chunk['kind']): number {
  for (let i = chunks.length - 1; i >= 0; i--) if (!kind || chunks[i].kind === kind) return i;
  return -1;
}

/** Case-insensitive replace of the last occurrence of `from` across the answer's text chunks. */
function replaceLast(a: Answer, from: string, to: string): boolean {
  const needle = from.toLowerCase();
  for (let i = a.chunks.length - 1; i >= 0; i--) {
    const c = a.chunks[i];
    if (c.kind !== 'text') continue;
    const at = c.text.toLowerCase().lastIndexOf(needle);
    if (at >= 0) {
      a.chunks[i] = { ...c, text: c.text.slice(0, at) + to + c.text.slice(at + from.length) };
      return true;
    }
  }
  return false;
}

function submit(s: ExamState, now: number, auto: boolean): Effect {
  s.submittedAt = now;
  s.autoSubmitted = auto;
  s.mode = 'normal';
  return { type: 'submitted', auto };
}

interface Ctx {
  s: ExamState;
  paper: Paper;
  L: Lang;
  now: number;
  say: string[];
  effects: Effect[];
  action: string;
}

/** Plain-English names for the examiner's utterance log. */
const COMMAND_LABEL: Record<Match['id'], string> = {
  readQuestion: 'read the question',
  readOptions: 'read the options',
  nextQuestion: 'next question',
  prevQuestion: 'previous question',
  gotoQuestion: 'go to question',
  chooseOption: 'choose option',
  readAnswer: 'read the answer back',
  readLast: 'read the last sentence',
  deleteSentence: 'delete last sentence',
  deleteWord: 'delete last word',
  newParagraph: 'new paragraph',
  fullStop: 'full stop',
  comma: 'comma',
  questionMark: 'question mark',
  undo: 'undo',
  spelling: 'spelling mode',
  mathsOn: 'maths on',
  mathsOff: 'maths off',
  timeLeft: 'time left',
  help: 'help',
  submit: 'submit (asked to confirm)',
  slower: 'read slower',
  faster: 'read faster',
  cancel: 'cancel',
  endAnswer: 'end of answer',
  replace: 'replace',
  language: 'answer language',
  likho: 'write as text',
  deleteCount: 'delete the last few',
  deletePhrase: 'delete words',
  deleteAfter: 'delete everything after',
  deleteSentenceWith: 'delete the sentence with',
};

/** Last place the spoken phrase occurs in the answer, ignoring case and punctuation between words. */
function findLast(a: Answer, phrase: string): { i: number; start: number; end: number } | null {
  const words = phrase
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[.,?!।]+$/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .filter(Boolean);
  if (!words.length) return null;
  const re = new RegExp(words.join('[\\s,.;:!?।]+'), 'giu');
  for (let i = a.chunks.length - 1; i >= 0; i--) {
    const c = a.chunks[i];
    if (c.kind !== 'text') continue;
    let hit: RegExpExecArray | null = null;
    let m: RegExpExecArray | null;
    re.lastIndex = 0;
    while ((m = re.exec(c.text))) {
      hit = m;
      if (m[0].length === 0) re.lastIndex++;
    }
    if (hit) return { i, start: hit.index, end: hit.index + hit[0].length };
  }
  return null;
}

const tidy = (t: string) => t.replace(/\s+([.,?।])/g, '$1').replace(/\s{2,}/g, ' ').trim();

function runCommand(c: Ctx, m: Match) {
  const { s, paper, L } = c;
  const a = s.answers[s.q];
  const n = paper.questions.length;
  const go = (q: number) => {
    s.q = q;
    s.mode = 'normal';
    c.effects.push({ type: 'navigate', q });
    c.say.push(...questionSpeech(paper, q, L));
  };
  c.action = `command: ${COMMAND_LABEL[m.id]}${m.id === 'gotoQuestion' ? ` ${m.n}` : m.id === 'language' ? ` ${m.lang === 'en' ? 'English' : 'Hindi'}` : ''}`;
  switch (m.id) {
    case 'readQuestion':
      c.say.push(...questionSpeech(paper, s.q, L));
      break;
    case 'readOptions':
      c.say.push(...optionsSpeech(paper, s.q, L));
      break;
    case 'chooseOption': {
      const opts = paper.questions[s.q].options?.[L];
      if (!opts?.length) c.say.push(T.noOptions[L]);
      else if ('ABCD'.indexOf(m.letter) >= opts.length) c.say.push(T.noSuchOption[L]);
      else {
        pushUndo(s);
        a.option = m.letter;
        c.say.push(T.optionChosen(m.letter)[L]);
        c.action = `chose option ${m.letter}`;
      }
      break;
    }
    case 'nextQuestion':
      if (s.q < n - 1) go(s.q + 1);
      else c.say.push(T.lastQuestion[L]);
      break;
    case 'prevQuestion':
      if (s.q > 0) go(s.q - 1);
      else c.say.push(T.firstQuestion[L]);
      break;
    case 'gotoQuestion':
      if (m.n >= 1 && m.n <= n) go(m.n - 1);
      else c.say.push(T.noSuchQuestion(m.n, n)[L]);
      break;
    case 'readAnswer': {
      const words = answerWords(a);
      if (!words && !a.option) c.say.push(T.emptyAnswer[L]);
      else c.say.push(...answerSpeech(a, L), T.answerEnd(words)[L]);
      break;
    }
    case 'readLast': {
      const i = lastIndex(a.chunks);
      if (i < 0) c.say.push(T.emptyAnswer[L]);
      else c.say.push(...answerSpeech({ chunks: [a.chunks[i]] }, L));
      break;
    }
    case 'deleteSentence': {
      const i = lastIndex(a.chunks);
      if (i < 0) c.say.push(T.nothingToDelete[L]);
      else {
        pushUndo(s);
        a.chunks.splice(i, 1);
        c.say.push(T.deletedSentence[L]);
      }
      break;
    }
    case 'deleteWord': {
      const i = lastIndex(a.chunks);
      if (i < 0) {
        c.say.push(T.nothingToDelete[L]);
        break;
      }
      pushUndo(s);
      const ch = a.chunks[i];
      if (ch.kind === 'text') {
        const words = ch.text.trim().split(/\s+/);
        const removed = words.pop() ?? '';
        if (words.length) a.chunks[i] = { ...ch, text: words.join(' ') };
        else a.chunks.splice(i, 1);
        c.say.push(T.deletedWord(removed.replace(/[।.,?!]+$/, ''))[L]);
      } else {
        a.chunks.splice(i, 1);
        c.say.push(T.deletedWord(ch.kind === 'math' ? ch.spoken : T.newParagraph[L])[L]);
      }
      break;
    }
    case 'newParagraph': {
      const last = a.chunks[a.chunks.length - 1];
      if (last && last.kind !== 'para') append(s, { kind: 'para', at: c.now });
      c.say.push(T.newParagraph[L]);
      break;
    }
    case 'fullStop':
    case 'comma':
    case 'questionMark': {
      const p = PUNCT[m.id];
      const i = lastIndex(a.chunks);
      const ch = i >= 0 ? a.chunks[i] : undefined;
      if (ch && ch.kind === 'text') {
        pushUndo(s);
        const mark = /[ऀ-ॿ]/.test(ch.text) ? p.mark.hi : p.mark.en;
        a.chunks[i] = { ...ch, text: ch.text.replace(/[\s।.,?]*$/, '') + mark };
      }
      c.say.push(p.name[L]);
      break;
    }
    case 'undo': {
      const u = s.undo.pop();
      if (!u) c.say.push(T.nothingToUndo[L]);
      else {
        s.answers[u.q] = u.answer;
        if (u.q !== s.q) {
          s.q = u.q;
          c.effects.push({ type: 'navigate', q: u.q });
        }
        c.say.push(T.undone[L]);
      }
      break;
    }
    case 'spelling':
      s.returnMode = s.mode === 'maths' ? 'maths' : 'normal';
      s.mode = 'spelling';
      c.say.push(T.spellingStart[L]);
      break;
    case 'mathsOn':
      s.mode = 'maths';
      c.say.push(T.mathsOn[L]);
      break;
    case 'mathsOff':
      s.mode = 'normal';
      c.say.push(T.mathsOff[L]);
      break;
    case 'timeLeft': {
      const ms = s.endsAt - c.now;
      c.say.push(ms < 60_000 ? T.timeLeftSeconds(Math.max(0, Math.round(ms / 1000)))[L] : T.timeLeft(minutesLeft(s, c.now))[L]);
      break;
    }
    case 'help':
      c.say.push(...HELP_LINES[L]);
      break;
    case 'submit': {
      s.returnMode = s.mode === 'maths' ? 'maths' : 'normal';
      s.mode = 'confirmSubmit';
      const answered = s.answers.filter(isAnswered).length;
      c.say.push(T.confirmSubmit(answered, n)[L]);
      break;
    }
    case 'slower':
      c.effects.push({ type: 'rate', delta: -0.15 });
      c.say.push(T.slower[L]);
      break;
    case 'faster':
      c.effects.push({ type: 'rate', delta: 0.15 });
      c.say.push(T.faster[L]);
      break;
    case 'cancel':
      s.mode = s.mode === 'maths' ? 'maths' : 'normal';
      c.say.push(T.cancelled[L]);
      break;
    case 'replace': {
      const before = structuredClone(a);
      if (replaceLast(a, m.from, m.to)) {
        pushUndoBefore(s, before);
        c.say.push(T.replaced(m.from, m.to)[L]);
        c.action = `replaced "${m.from}" with "${m.to}"`;
      } else c.say.push(T.notFound(m.from)[L]);
      break;
    }
    case 'language':
      a.recogLang = m.lang;
      c.say.push(T.languageSet(m.lang)[L]);
      break;
    case 'endAnswer': {
      s.mode = 'normal';
      c.say.push(T.answerSaved(answerWords(a))[L]);
      if (s.q < n - 1) go(s.q + 1);
      else c.say.push(T.lastDone[L]);
      break;
    }
    case 'deleteCount': {
      pushUndo(s);
      let removed = 0;
      for (let k = 0; k < m.n; k++) {
        const i = lastIndex(a.chunks);
        if (i < 0) break;
        const ch = a.chunks[i];
        if (m.what === 'word' && ch.kind === 'text') {
          const words = ch.text.trim().split(/\s+/);
          words.pop();
          if (words.length) a.chunks[i] = { ...ch, text: words.join(' ') };
          else a.chunks.splice(i, 1);
        } else a.chunks.splice(i, 1);
        removed++;
      }
      if (!removed) {
        s.undo.pop();
        c.say.push(T.nothingToDelete[L]);
      } else c.say.push(T.deletedCount(removed, m.what)[L]);
      break;
    }
    case 'deletePhrase': {
      const hit = findLast(a, m.text);
      if (!hit) {
        c.say.push(T.notFound(m.text)[L]);
        break;
      }
      pushUndo(s);
      const ch = a.chunks[hit.i] as Extract<Chunk, { kind: 'text' }>;
      const rest = tidy(ch.text.slice(0, hit.start) + ' ' + ch.text.slice(hit.end));
      if (rest) a.chunks[hit.i] = { ...ch, text: rest };
      else a.chunks.splice(hit.i, 1);
      c.say.push(T.deletedPhrase(m.text)[L]);
      c.action = `deleted "${m.text}"`;
      break;
    }
    case 'deleteAfter': {
      const hit = findLast(a, m.text);
      if (!hit) {
        c.say.push(T.notFound(m.text)[L]);
        break;
      }
      pushUndo(s);
      const ch = a.chunks[hit.i] as Extract<Chunk, { kind: 'text' }>;
      const keep = tidy(ch.text.slice(0, hit.end));
      a.chunks.splice(hit.i);
      if (keep) a.chunks.push({ ...ch, text: keep });
      c.say.push(T.deletedAfter(m.text)[L]);
      c.action = `deleted everything after "${m.text}"`;
      break;
    }
    case 'deleteSentenceWith': {
      const hit = findLast(a, m.text);
      if (!hit) {
        c.say.push(T.notFound(m.text)[L]);
        break;
      }
      pushUndo(s);
      const ch = a.chunks[hit.i] as Extract<Chunk, { kind: 'text' }>;
      const parts = [...ch.text.matchAll(/[^.?!।]+[.?!।]*/g)];
      const p = parts.find((x) => x.index! <= hit.start && hit.start < x.index! + x[0].length);
      const removed = p ? p[0].trim() : ch.text;
      const rest = p ? tidy(ch.text.slice(0, p.index) + ' ' + ch.text.slice(p.index! + p[0].length)) : '';
      if (rest) a.chunks[hit.i] = { ...ch, text: rest };
      else a.chunks.splice(hit.i, 1);
      c.say.push(T.deletedSentenceWith(removed)[L]);
      c.action = `deleted the sentence "${removed}"`;
      break;
    }
    case 'likho':
      append(s, { kind: 'text', text: m.text, at: c.now });
      c.effects.push({ type: 'tick' });
      c.action = 'wrote (likho)';
      break;
  }
}

/** replaceLast mutates in place, so record the pre-change copy for undo. */
function pushUndoBefore(s: ExamState, before: Answer) {
  s.undo.push({ q: s.q, answer: before });
  if (s.undo.length > UNDO_LIMIT) s.undo.shift();
}

export function handleUtterance(state: ExamState, paper: Paper, u: Utterance, now: number): StepResult {
  const s = structuredClone(state);
  const L = s.lang;
  const c: Ctx = { s, paper, L, now, say: [], effects: [], action: '' };
  const heard = (u.alternatives[0] ?? '').trim();
  const alts = u.alternatives.map((x) => x.trim()).filter(Boolean);

  if (s.submittedAt) {
    c.say.push(T.examOver[L]);
    c.action = 'ignored: exam submitted';
  } else if (u.error === 'network' && !heard) {
    s.answers[s.q].audioOnly = true;
    c.say.push(T.offline[L]);
    c.effects.push({ type: 'alert', key: 'offline', text: 'No internet: speech saved as audio only.' });
    c.action = 'audio only (no internet)';
  } else if (!heard) {
    c.say.push(T.silence[L]);
    c.action = 'nothing heard';
  } else {
    const conf = u.confidence === 0 ? 1 : u.confidence;
    const low = conf < LOW_CONFIDENCE;
    s.lowConfStreak = low ? s.lowConfStreak + 1 : 0;
    step(c, alts, heard, low);
    if (s.lowConfStreak >= 3) {
      s.lowConfStreak = 0;
      c.say.push(T.noise[L]);
      c.effects.push({ type: 'alert', key: 'noise', text: 'Three unclear utterances in a row: check noise and mic position.' });
    }
  }

  const entry: LogEntry = {
    at: now,
    q: state.q,
    heard,
    alternatives: alts.slice(1),
    confidence: u.confidence,
    durationMs: u.durationMs,
    action: c.action,
    clipId: u.clipId,
    clipHash: u.clipHash,
  };
  s.log.push(entry);
  return { state: s, say: c.say, effects: c.effects };
}

function step(c: Ctx, alts: string[], heard: string, low: boolean) {
  const { s, L } = c;
  switch (s.mode) {
    case 'confirmSubmit': {
      if (isYes(alts)) {
        c.effects.push(submit(s, c.now, false));
        c.say.push(T.submitted[L]);
        c.action = 'submitted (confirmed)';
      } else {
        s.mode = s.returnMode ?? 'normal';
        c.say.push(T.notSubmitted[L]);
        c.action = 'submit cancelled';
      }
      return;
    }
    case 'confirmDictation': {
      const pending = s.pending;
      s.pending = undefined;
      s.mode = s.returnMode ?? 'normal';
      if (pending && isYes(alts)) {
        append(s, { kind: 'text', text: pending.text, at: c.now });
        s.missStreak = 0;
        c.effects.push({ type: 'tick' });
        c.action = `confirmed and wrote: ${pending.text}`;
        return;
      }
      const m = matchCommand(alts);
      if (m) {
        runCommand(c, m);
        return;
      }
      s.missStreak += 1;
      c.say.push(s.missStreak >= 2 ? T.suggestSpelling[L] : T.sayAgain[L]);
      c.action = 'not confirmed; asked to repeat';
      return;
    }
    case 'spelling': {
      const m = matchCommand(alts);
      s.mode = s.returnMode ?? 'normal';
      if (m && (m.id === 'cancel' || m.id === 'mathsOff')) {
        runCommand(c, m);
        return;
      }
      const word = alts.map(lettersToWord).find(Boolean);
      if (!word) {
        c.say.push(T.spellingFailed[L]);
        c.action = 'spelling not understood';
        return;
      }
      append(s, { kind: 'text', text: word, at: c.now });
      s.missStreak = 0;
      c.effects.push({ type: 'tick' });
      c.say.push(T.spelled(word, word.toUpperCase().split('').join(' '))[L]);
      c.action = `spelled: ${word}`;
      return;
    }
    case 'maths': {
      const m = matchCommand(alts);
      if (m) {
        runCommand(c, m);
        return;
      }
      const r = spokenToMath(heard);
      append(s, { kind: 'math', latex: r.latex, display: r.display, spoken: r.spoken, raw: heard, at: c.now });
      c.effects.push({ type: 'tick' });
      c.say.push(T.mathWritten(r.spoken)[L]);
      c.action = `wrote maths: ${r.display}`;
      return;
    }
    default: {
      const m = matchCommand(alts);
      if (m) {
        runCommand(c, m);
        return;
      }
      if (low || wordCount(heard) === 1) {
        s.pending = { text: heard, alternatives: alts };
        s.returnMode = 'normal';
        s.mode = 'confirmDictation';
        c.say.push(T.heardConfirm(heard)[L]);
        c.action = low ? 'unclear; asked to confirm' : 'single word; asked to confirm';
        return;
      }
      append(s, { kind: 'text', text: heard, at: c.now });
      s.missStreak = 0;
      c.effects.push({ type: 'tick' });
      c.action = 'wrote';
    }
  }
}

/** Called every second: time warnings and auto-submit at zero. */
export function timeCheck(state: ExamState, now: number): StepResult | null {
  if (state.submittedAt) return null;
  const left = state.endsAt - now;
  if (left <= 0) {
    const s = structuredClone(state);
    const e = submit(s, now, true);
    s.log.push({ at: now, q: s.q, heard: '', alternatives: [], confidence: 0, durationMs: 0, action: 'auto-submitted: time up' });
    return { state: s, say: [T.autoSubmitted[s.lang]], effects: [e] };
  }
  const due = WARN_AT_MIN.find((w) => left <= w * 60_000 && !state.warned.includes(w));
  if (due === undefined) return null;
  const s = structuredClone(state);
  // Mark every threshold already passed so a resumed exam does not warn twice.
  s.warned = WARN_AT_MIN.filter((w) => left <= w * 60_000);
  return { state: s, say: [T.warn(Math.ceil(left / 60_000))[s.lang]], effects: [] };
}
