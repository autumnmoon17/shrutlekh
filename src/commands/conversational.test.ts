import { describe, expect, it } from 'vitest';
import { matchCommand } from './match';
import { answerPlain, createExam, handleUtterance, speakSymbols } from '../exam/engine';
import { SEED_PAPER } from '../papers/seed';
import type { ExamState } from '../types';

// Every input below was really said in the first live voice test (30 Nov 2026, Chrome en-IN).
const m = (...alts: string[]) => matchCommand(alts);

describe('commands said conversationally in the live test', () => {
  it('understands polite and padded commands', () => {
    expect(m('could you please delete the last sentence')).toEqual({ id: 'deleteSentence' });
    expect(m('repeat my answer back to me', 'repeat my answer back to')).toEqual({ id: 'readAnswer' });
    expect(m('read my answer back', 'read my answer back to')).toEqual({ id: 'readAnswer' });
    expect(m('are my answer', 'are main answer')).toEqual({ id: 'readAnswer' });
    expect(m('can you read the question again')).toEqual({ id: 'readQuestion' });
  });
  it('repairs the usual slips on "delete"', () => {
    expect(m("didn't last sentence", "didn't last tense")).toEqual({ id: 'deleteSentence' });
    expect(m('Vineet last sentence', 'delete last sentence')).toEqual({ id: 'deleteSentence' });
  });
  it('chooses options said with their text, and ignores a bare "option"', () => {
    expect(m('option bi carbon diox', 'option B carbon diox')).toEqual({ id: 'chooseOption', letter: 'B' });
    expect(m('option', 'a option')).toEqual({ id: 'readOptions' });
  });
  it('deletes several sentences or words at once', () => {
    expect(m('delete last 2 sentences', 'delete last two sentences')).toEqual({ id: 'deleteCount', what: 'sentence', n: 2 });
    expect(m('delete the last three words')).toEqual({ id: 'deleteCount', what: 'word', n: 3 });
  });
  it('deletes the exact words the student names', () => {
    expect(m('delete repeat my answer back', 'delete repeat my answer')).toEqual({ id: 'deletePhrase', text: 'repeat my answer back' });
    expect(m('delete everything after oxygen')).toEqual({ id: 'deleteAfter', text: 'oxygen' });
    expect(m('delete all words after sunlight')).toEqual({ id: 'deleteAfter', text: 'sunlight' });
    expect(m('delete the sentence with chlorophyll')).toEqual({ id: 'deleteSentenceWith', text: 'chlorophyll' });
    expect(m('ऑक्सीजन के बाद सब हटाओ')).toEqual({ id: 'deleteAfter', text: 'ऑक्सीजन' });
  });
  it('still writes real answers', () => {
    expect(m('photosynthesis is the process through which plants make food')).toBeNull();
    expect(m('remove carbon dioxide from the air')).toBeNull();
  });
});

describe('the new deletions in the engine', () => {
  function run(lines: string[]) {
    let s: ExamState = createExam({ paper: SEED_PAPER, lang: 'en', studentName: 'S', durationMin: 60, extraMin: 20, engine: 'cloud', now: 0 });
    const said: string[] = [];
    let t = 1;
    for (const l of lines) {
      const r = handleUtterance(s, SEED_PAPER, { alternatives: [l], confidence: 0.9, durationMs: 1500 }, (t += 1000));
      s = r.state;
      said.push(r.say.join(' '));
    }
    return { s, said, text: answerPlain(s.answers[s.q]) };
  }
  it('removes a phrase written by mistake', () => {
    const r = run(['question 2', 'plants make food from sunlight', 'repeat my answer back to me please now', 'delete repeat my answer back']);
    expect(r.text).toBe('plants make food from sunlight');
  });
  it('deletes everything after a word, across sentences', () => {
    const r = run(['question 2', 'plants make food from sunlight and release oxygen into the air', 'they also need water', 'delete everything after oxygen']);
    expect(r.text).toBe('plants make food from sunlight and release oxygen');
    expect(r.said[3]).toBe('Deleted everything after oxygen.');
  });
  it('deletes the sentence that contains a word', () => {
    const r = run(['question 2', 'plants make food. chlorophyll is green. it traps light', 'delete the sentence with chlorophyll']);
    expect(r.text).toBe('plants make food. it traps light');
  });
  it('deletes the last two sentences and undoes it in one step', () => {
    const r = run(['question 2', 'one two three', 'four five six', 'seven eight nine', 'delete last 2 sentences', 'read my answer', 'undo']);
    expect(r.said[4]).toBe('Deleted the last 2 sentences.');
    expect(r.said[5]).toContain('one two three');
    expect(r.text).toBe('one two three four five six seven eight nine');
  });
  it('ends an answer and moves on', () => {
    const r = run(['question 2', 'plants make food from sunlight', 'end of answer']);
    expect(r.said[2]).toContain('Answer saved, 5 words.');
    expect(r.said[2]).toContain('Question 3, 3 marks.');
    expect(matchCommand(['जवाब खत्म'])).toEqual({ id: 'endAnswer' });
    expect(matchCommand(["I'm done"])).toEqual({ id: 'endAnswer' });
  });
  it('reads maths symbols in dictated text as words', () => {
    expect(speakSymbols('X - 2√2 whole square')).toBe('X minus 2 root 2 whole square');
    expect(speakSymbols('x² + 2x − 8 = 0')).toBe('x squared plus 2x minus 8 equals 0');
    expect(speakSymbols('a well-known fact')).toBe('a well-known fact');
  });
  it('says so when the words are not there', () => {
    const r = run(['question 2', 'plants make food', 'delete banana']);
    expect(r.said[2]).toBe('banana was not found.');
    expect(r.text).toBe('plants make food');
  });
});
