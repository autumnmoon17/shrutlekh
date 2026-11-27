import { describe, expect, it } from 'vitest';
import { answerPlain, createExam, handleUtterance, recogLangFor, timeCheck } from './engine';
import { SEED_PAPER } from '../papers/seed';
import type { ExamState, Lang } from '../types';

const T0 = Date.UTC(2026, 10, 27, 4, 30);

function exam(lang: Lang): ExamState {
  return createExam({ paper: SEED_PAPER, lang, studentName: 'Priya', durationMin: 60, extraMin: 20, engine: 'cloud', now: T0 });
}

/** Feeds utterances through the engine like the app does, collecting everything said. */
function run(s: ExamState, lines: (string | { text: string; confidence?: number })[]) {
  const said: string[][] = [];
  let state = s;
  let t = T0 + 1000;
  for (const line of lines) {
    const u = typeof line === 'string' ? { text: line } : line;
    const r = handleUtterance(state, SEED_PAPER, { alternatives: [u.text], confidence: u.confidence ?? 0.9, durationMs: 1500 }, (t += 5000));
    state = r.state;
    said.push(r.say);
  }
  return { state, said, last: said[said.length - 1].join(' ') };
}

describe('English session', () => {
  it('reads questions and navigates', () => {
    const r = run(exam('en'), ['read question', 'next question', 'question 5', 'next question', 'next question', 'question 9', 'previous question']);
    expect(r.said[0].join(' ')).toContain('Question 1, 1 mark.');
    expect(r.said[0].join(' ')).toContain('It has 4 options');
    expect(r.said[1][0]).toBe('Question 2, 2 marks.');
    expect(r.said[2].join(' ')).toContain('x squared plus 2 x minus 8');
    expect(r.said[4].join(' ')).toBe('This is the last question.');
    expect(r.said[5].join(' ')).toBe('There is no question 9. There are 6 questions.');
    expect(r.state.q).toBe(4);
  });

  it('reads and chooses options', () => {
    const r = run(exam('en'), ['read options', 'option B', 'read my answer', 'next question', 'read options']);
    expect(r.said[0].join(' ')).toContain('Option B: Carbon dioxide.');
    expect(r.said[1].join(' ')).toBe('Option B chosen.');
    expect(r.said[2].join(' ')).toContain('Chosen option: B.');
    expect(r.said[4].join(' ')).toBe('This question has no options.');
    expect(r.state.answers[0].option).toBe('B');
  });

  it('dictates, punctuates, reads back exactly and edits', () => {
    const r = run(exam('en'), [
      'question 2',
      'photosynthesis is the process by which green plants make food',
      'full stop',
      'they use sunlight water and carbon dioxide',
      'read my answer',
      'delete last word',
      'delete last sentence',
      'undo',
      'replace food with glucose',
      'replace banana with apple',
      'new paragraph',
    ]);
    expect(r.said[4].join(' ')).toBe(
      'photosynthesis is the process by which green plants make food. they use sunlight water and carbon dioxide End of answer, 17 words.',
    );
    expect(r.said[5].join(' ')).toBe('Deleted: dioxide.');
    expect(r.said[6].join(' ')).toBe('Last sentence deleted.');
    expect(r.said[7].join(' ')).toBe('Undone.');
    expect(r.said[8].join(' ')).toBe('Replaced food with glucose.');
    expect(r.said[9].join(' ')).toBe('banana was not found.');
    expect(answerPlain(r.state.answers[1])).toBe(
      'photosynthesis is the process by which green plants make glucose. they use sunlight water and carbon',
    );
    expect(r.state.answers[1].chunks.at(-1)?.kind).toBe('para');
  });

  it('confirms single words and unclear speech before writing', () => {
    const r = run(exam('en'), ['question 3', 'cornea', 'yes', { text: 'retina is at the back', confidence: 0.4 }, 'no', 'retina', 'no']);
    expect(r.said[1].join(' ')).toBe('I heard: cornea. Is that right?');
    expect(answerPlain(r.state.answers[2])).toBe('cornea');
    expect(r.said[3].join(' ')).toBe('I heard: retina is at the back. Is that right?');
    expect(r.said[4].join(' ')).toBe('Please say it again.');
    expect(r.said[6].join(' ')).toBe('Say it again, or say spelling and spell it.');
  });

  it('spells a word letter by letter', () => {
    const r = run(exam('en'), ['question 2', 'spelling', 'P H O T O N', 'read my answer']);
    expect(r.said[1].join(' ')).toBe('Say the letters.');
    expect(r.said[2].join(' ')).toBe('Wrote photon: P H O T O N.');
    expect(r.said[3].join(' ')).toContain('photon');
  });

  it('writes maths in maths mode and reads it back in words', () => {
    let s = exam('en');
    s = run(s, ['question 5', 'maths on']).state;
    expect(recogLangFor(s)).toBe('en');
    const r = run(s, ['x squared plus 2x minus 8 equals 0', 'maths off', 'read my answer']);
    expect(r.said[0].join(' ')).toBe('Wrote: x squared plus 2 x minus 8 equals 0');
    const chunk = r.state.answers[4].chunks[0];
    expect(chunk.kind).toBe('math');
    if (chunk.kind === 'math') expect(chunk.display).toBe('x² + 2x − 8 = 0');
    expect(r.state.mode).toBe('normal');
  });

  it('asks before submitting and accepts only yes', () => {
    let r = run(exam('en'), ['submit', 'maybe']);
    expect(r.said[0].join(' ')).toBe('You have answered 0 of 6 questions. Submit now? Yes or no.');
    expect(r.said[1].join(' ')).toBe('Not submitted. The exam continues.');
    expect(r.state.submittedAt).toBeUndefined();
    r = run(r.state, ['submit', 'yes', 'next question']);
    expect(r.said[1].join(' ')).toBe('Your answers are submitted. Thank you.');
    expect(r.state.submittedAt).toBeDefined();
    expect(r.said[2].join(' ')).toBe('The exam is already submitted.');
  });

  it('dictates look-alike commands with likho', () => {
    const r = run(exam('en'), ['question 2', 'likho next question']);
    expect(answerPlain(r.state.answers[1])).toBe('next question');
    expect(r.state.q).toBe(1);
  });

  it('tells the time and warns at 10 and 2 minutes, then auto-submits', () => {
    let s = exam('en');
    const r = run(s, ['time left']);
    expect(r.last).toBe('80 minutes left.');
    expect(timeCheck(s, s.endsAt - 11 * 60_000)).toBeNull();
    const w10 = timeCheck(s, s.endsAt - 9.5 * 60_000)!;
    expect(w10.say[0]).toBe('Note: 10 minutes left.');
    s = w10.state;
    expect(timeCheck(s, s.endsAt - 9 * 60_000)).toBeNull();
    const w2 = timeCheck(s, s.endsAt - 90_000)!;
    expect(w2.say[0]).toBe('Note: 2 minutes left.');
    const end = timeCheck(w2.state, s.endsAt + 1)!;
    expect(end.say[0]).toBe('Time is up. Your answers are submitted.');
    expect(end.state.autoSubmitted).toBe(true);
  });

  it('flags three unclear utterances in a row as noise', () => {
    const r = run(exam('en'), [
      { text: 'mumble one two', confidence: 0.3 },
      { text: 'mumble three four', confidence: 0.2 },
      { text: 'mumble five six', confidence: 0.1 },
    ]);
    expect(r.last).toContain('It is noisy. Please bring the mic closer.');
  });

  it('logs every utterance for the examiner', () => {
    const r = run(exam('en'), ['read question', 'option C']);
    expect(r.state.log.map((e) => e.action)).toEqual(['command: read the question', 'chose option C']);
  });
});

describe('Hindi session', () => {
  it('runs the core flow in Devanagari', () => {
    const r = run(exam('hi'), [
      'पढ़ो',
      'ऑप्शन सुनाओ',
      'ऑप्शन बी',
      'अगला सवाल',
      'पौधे धूप पानी और कार्बन डाइऑक्साइड से भोजन बनाते हैं',
      'फुल स्टॉप',
      'मेरा जवाब पढ़ो',
      'आखिरी शब्द हटाओ',
      'वापस',
      'भोजन को ग्लूकोज़ से बदलो',
      'कितना समय बचा है',
      'जमा करो',
      'हाँ',
    ]);
    expect(r.said[0][0]).toBe('सवाल 1, 1 अंक।');
    expect(r.said[1].join(' ')).toContain('ऑप्शन B: कार्बन डाइऑक्साइड।');
    expect(r.said[2].join(' ')).toBe('ऑप्शन B चुना।');
    expect(r.said[3][0]).toBe('सवाल 2, 2 अंक।');
    expect(r.said[6].join(' ')).toBe('पौधे धूप पानी और कार्बन डाइऑक्साइड से भोजन बनाते हैं। जवाब खत्म, 10 शब्द।');
    expect(r.said[7].join(' ')).toBe('शब्द हटाया: हैं।');
    expect(r.said[8].join(' ')).toBe('वापस किया।');
    expect(r.said[9].join(' ')).toBe('बदल दिया: भोजन की जगह ग्लूकोज़।');
    expect(r.said[10].join(' ')).toBe('80 मिनट बचे हैं।');
    expect(r.said[12].join(' ')).toBe('आपका जवाब जमा हो गया। धन्यवाद।');
    expect(answerPlain(r.state.answers[1])).toBe('पौधे धूप पानी और कार्बन डाइऑक्साइड से ग्लूकोज़ बनाते हैं।');
  });

  it('understands English commands written in Devanagari and romanised Hindi', () => {
    const r = run(exam('hi'), ['नेक्स्ट क्वेश्चन', 'agla sawal', 'सवाल नंबर 1', 'तीसरा ऑप्शन']);
    expect(r.said[0][0]).toBe('सवाल 2, 2 अंक।');
    expect(r.said[1][0]).toBe('सवाल 3, 3 अंक।');
    expect(r.state.answers[0].option).toBe('C');
  });

  it('switches recognition language for one answer', () => {
    const r = run(exam('hi'), ['सवाल 3', 'भाषा इंग्लिश']);
    expect(r.last).toBe('इस जवाब की भाषा अंग्रेज़ी।');
    expect(recogLangFor(r.state)).toBe('en');
    const r2 = run(r.state, ['next question']);
    expect(recogLangFor(r2.state)).toBe('hi');
  });

  it('uses English recognition in maths mode', () => {
    const r = run(exam('hi'), ['सवाल 5', 'गणित शुरू']);
    expect(r.last).toBe('गणित शुरू। अंग्रेज़ी में बोलिए।');
    expect(recogLangFor(r.state)).toBe('en');
  });
});
