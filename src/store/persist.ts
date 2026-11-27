// Autosave: the exam survives a refresh or a crash and resumes on the same question and time.
import { del, get, set } from 'idb-keyval';
import type { ExamState, Paper } from '../types';

export interface Saved {
  state: ExamState;
  paper: Paper;
}

const KEY = 'shrutlekh:exam';

export const saveExam = (s: Saved) => set(KEY, s).catch(() => undefined);
export const loadExam = () => get<Saved>(KEY).catch(() => undefined);
export const clearExam = () => del(KEY).catch(() => undefined);

export function examId(s: ExamState): string {
  return `${s.paperId}-${s.startedAt}`;
}
