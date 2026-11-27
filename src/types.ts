// Shared types for the exam model. Everything the student produces is a list of chunks,
// so read-back, undo and the printed script all work from the same data.

export type Lang = 'hi' | 'en';

export type QuestionKind = 'mcq' | 'short' | 'long' | 'maths' | 'describe';

export interface Question {
  id: number;
  marks: number;
  kind: QuestionKind;
  text: Record<Lang, string>;
  /** Spoken form when it differs from the printed text (e.g. maths symbols). */
  speak?: Record<Lang, string>;
  options?: Record<Lang, string[]>;
}

export interface Paper {
  id: string;
  title: Record<Lang, string>;
  subject: Record<Lang, string>;
  questions: Question[];
}

export type Chunk =
  | { kind: 'text'; text: string; at: number }
  | { kind: 'para'; at: number }
  | { kind: 'math'; latex: string; display: string; spoken: string; raw: string; at: number };

export interface Answer {
  chunks: Chunk[];
  /** MCQ choice, 'A'..'D'. */
  option?: string;
  /** Set when an utterance could not be transcribed (e.g. no network) and only audio exists. */
  audioOnly?: boolean;
  /** Recognition language override for this answer ("bhasha English"). */
  recogLang?: Lang;
}

export type Mode = 'normal' | 'maths' | 'spelling' | 'confirmSubmit' | 'confirmDictation';

export interface LogEntry {
  /** Wall-clock ms. */
  at: number;
  /** Question index (0-based) the student was on. */
  q: number;
  heard: string;
  alternatives: string[];
  confidence: number;
  durationMs: number;
  /** What the app did with it, in plain English for the examiner. */
  action: string;
  clipId?: string;
  clipHash?: string;
}

export interface ExamState {
  version: 1;
  paperId: string;
  lang: Lang;
  studentName: string;
  durationMin: number;
  extraMin: number;
  engine: 'on-device' | 'cloud';
  startedAt: number;
  endsAt: number;
  submittedAt?: number;
  autoSubmitted?: boolean;
  q: number;
  answers: Answer[];
  undo: { q: number; answer: Answer }[];
  mode: Mode;
  /** Mode to return to after spelling / confirmation. */
  returnMode?: 'normal' | 'maths';
  pending?: { text: string; alternatives: string[] };
  missStreak: number;
  lowConfStreak: number;
  warned: number[];
  log: LogEntry[];
}

/** One finished push-to-talk utterance from the recogniser. */
export interface Utterance {
  alternatives: string[];
  /** Lowest final-segment confidence; 0 means "not reported" and is treated as confident. */
  confidence: number;
  durationMs: number;
  clipId?: string;
  clipHash?: string;
  /** Set when recognition failed but audio was kept. */
  error?: 'network' | 'no-speech' | 'other';
}
