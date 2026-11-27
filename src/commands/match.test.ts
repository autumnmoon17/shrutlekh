import { describe, expect, it } from 'vitest';
import { isYes, matchCommand } from './match';
import { lettersToWord } from '../lang/numbers';
import { normalize } from '../lang/normalize';

const m = (...alts: string[]) => matchCommand(alts);

describe('normalize', () => {
  it('folds nukta, chandrabindu, nasal conjuncts and punctuation', () => {
    expect(normalize('पढ़ो।')).toBe(normalize('पढो'));
    expect(normalize('हाँ')).toBe('हां');
    expect(normalize('हिन्दी')).toBe('हिंदी');
    expect(normalize('नम्बर')).toBe('नंबर');
    expect(normalize('ऑप्शन')).toBe(normalize('ओप्शन'));
    expect(normalize('  Next   Question! ')).toBe('next question');
    expect(normalize('सवाल ४')).toBe('सवाल 4');
  });
});

describe('fixed commands', () => {
  it('matches Hindi in Devanagari', () => {
    expect(m('अगला सवाल')).toEqual({ id: 'nextQuestion' });
    expect(m('पिछला सवाल')).toEqual({ id: 'prevQuestion' });
    expect(m('मेरा जवाब पढ़ो')).toEqual({ id: 'readAnswer' });
    expect(m('आखिरी लाइन हटाओ')).toEqual({ id: 'deleteSentence' });
    expect(m('जमा करो')).toEqual({ id: 'submit' });
    expect(m('कितना समय बचा है')).toEqual({ id: 'timeLeft' });
    expect(m('गणित शुरू')).toEqual({ id: 'mathsOn' });
  });
  it('matches English written in Devanagari by a Hindi recogniser', () => {
    expect(m('नेक्स्ट क्वेश्चन')).toEqual({ id: 'nextQuestion' });
    expect(m('रीड माय आंसर')).toEqual({ id: 'readAnswer' });
    expect(m('डिलीट लास्ट वर्ड')).toEqual({ id: 'deleteWord' });
  });
  it('matches romanised Hindi and English', () => {
    expect(m('agla sawal')).toEqual({ id: 'nextQuestion' });
    expect(m('Next question.')).toEqual({ id: 'nextQuestion' });
    expect(m('read my answer')).toEqual({ id: 'readAnswer' });
    expect(m('delete last sentence')).toEqual({ id: 'deleteSentence' });
    expect(m('New paragraph')).toEqual({ id: 'newParagraph' });
    expect(m('full stop')).toEqual({ id: 'fullStop' });
  });
  it('tolerates small recognition slips', () => {
    expect(m('agla saval')).toEqual({ id: 'nextQuestion' });
    expect(m('delete last sentense')).toEqual({ id: 'deleteSentence' });
    expect(m('मेरा जवाब पढो')).toEqual({ id: 'readAnswer' });
    expect(m('read my answers')).toEqual({ id: 'readAnswer' });
  });
  it('ignores politeness fillers', () => {
    expect(m('next question please')).toEqual({ id: 'nextQuestion' });
    expect(m('ok submit')).toEqual({ id: 'submit' });
  });
  it('tries every alternative', () => {
    expect(m('neck station', 'next question')).toEqual({ id: 'nextQuestion' });
  });
  it('leaves real answers alone', () => {
    expect(m('पौधे धूप से भोजन बनाते हैं')).toBeNull();
    expect(m('photosynthesis is the process by which plants make food')).toBeNull();
    expect(m('the heart has four chambers')).toBeNull();
    expect(m('read the question carefully and then answer')).toBeNull();
    expect(m('text')).toBeNull();
  });
});

describe('slot commands', () => {
  it('goes to a numbered question', () => {
    expect(m('question 4')).toEqual({ id: 'gotoQuestion', n: 4 });
    expect(m('question number four')).toEqual({ id: 'gotoQuestion', n: 4 });
    expect(m('sawaal number 3')).toEqual({ id: 'gotoQuestion', n: 3 });
    expect(m('सवाल नंबर 4')).toEqual({ id: 'gotoQuestion', n: 4 });
    expect(m('सवाल चार')).toEqual({ id: 'gotoQuestion', n: 4 });
    expect(m('प्रश्न ५')).toEqual({ id: 'gotoQuestion', n: 5 });
    expect(m('चौथा सवाल')).toBeNull();
    expect(m('4 नंबर सवाल')).toEqual({ id: 'gotoQuestion', n: 4 });
  });
  it('chooses an option', () => {
    expect(m('option C')).toEqual({ id: 'chooseOption', letter: 'C' });
    expect(m('option b select')).toEqual({ id: 'chooseOption', letter: 'B' });
    expect(m('teesra option')).toEqual({ id: 'chooseOption', letter: 'C' });
    expect(m('third option')).toEqual({ id: 'chooseOption', letter: 'C' });
    expect(m('ऑप्शन सी')).toEqual({ id: 'chooseOption', letter: 'C' });
    expect(m('तीसरा ऑप्शन')).toEqual({ id: 'chooseOption', letter: 'C' });
    expect(m('विकल्प ख')).toEqual({ id: 'chooseOption', letter: 'B' });
  });
  it('replaces words', () => {
    expect(m('chlorophyl ko chlorophyll se badlo')).toEqual({ id: 'replace', from: 'chlorophyl', to: 'chlorophyll' });
    expect(m('replace heart with lungs')).toEqual({ id: 'replace', from: 'heart', to: 'lungs' });
    expect(m('भोजन को खाना से बदलो')).toEqual({ id: 'replace', from: 'भोजन', to: 'खाना' });
  });
  it('switches recognition language', () => {
    expect(m('bhasha English')).toEqual({ id: 'language', lang: 'en' });
    expect(m('भाषा हिंदी')).toEqual({ id: 'language', lang: 'hi' });
    expect(m('language hindi')).toEqual({ id: 'language', lang: 'hi' });
  });
  it('dictates command look-alikes with likho, keeping the original wording', () => {
    expect(m('likho Next question')).toEqual({ id: 'likho', text: 'Next question' });
    expect(m('लिखो अगला सवाल')).toEqual({ id: 'likho', text: 'अगला सवाल' });
  });
});

describe('yes / no', () => {
  it('accepts only exact yes words', () => {
    expect(isYes(['haan'])).toBe(true);
    expect(isYes(['हाँ'])).toBe(true);
    expect(isYes(['Yes.'])).toBe(true);
    expect(isYes(['yes please'])).toBe(true);
    expect(isYes(['haan lekin'])).toBe(false);
    expect(isYes(['nahi'])).toBe(false);
    expect(isYes(['yesterday'])).toBe(false);
  });
});

describe('spelling', () => {
  it('maps letters and letter names', () => {
    expect(lettersToWord('P H O T O N')).toBe('photon');
    expect(lettersToWord('pee aitch oh tee oh en')).toBe('photon');
    expect(lettersToWord('P-H-O-T-O-N')).toBe('photon');
    expect(lettersToWord('photon')).toBe('photon');
    expect(lettersToWord('double u a t e r')).toBe('water');
    expect(lettersToWord('पी एच ओ टी ओ एन')).toBe('photon');
    expect(lettersToWord('')).toBeNull();
  });
});
