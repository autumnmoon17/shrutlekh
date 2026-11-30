import type { Lang } from '../types';

// Everything Shrutlekh says aloud. Hindi is written in Devanagari so a Hindi voice reads it
// naturally; English sessions use plain English. Short sentences: Chrome's speech engine
// cuts long utterances, and a blind student has to hold all of it in memory.

type P = Record<Lang, string>;
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const T = {
  examStart: (n: number, minutes: number): P => ({
    hi: `परीक्षा शुरू। कुल ${n} सवाल, ${minutes} मिनट। स्पेस दबाकर पढ़ो बोलिए।`,
    en: `The exam has started. ${n} questions, ${minutes} minutes. Hold Space and say: read question.`,
  }),
  resumed: (q: number, minutes: number): P => ({
    hi: `परीक्षा फिर से शुरू। आप सवाल ${q} पर हैं। ${minutes} मिनट बचे हैं।`,
    en: `Exam resumed. You are on question ${q}. ${minutes} minutes left.`,
  }),
  questionHeader: (n: number, marks: number): P => ({
    hi: `सवाल ${n}, ${marks} अंक।`,
    en: `Question ${n}, ${marks} ${plural(marks, 'mark', 'marks')}.`,
  }),
  hasOptions: (k: number): P => ({
    hi: `इसके ${k} विकल्प हैं। ऑप्शन सुनाओ बोलिए।`,
    en: `It has ${k} options. Say: read options.`,
  }),
  optionsIntro: { hi: 'विकल्प।', en: 'Options.' } as P,
  optionLine: (letter: string, text: string): P => ({ hi: `ऑप्शन ${letter}: ${text}।`, en: `Option ${letter}: ${text}.` }),
  optionChosen: (letter: string): P => ({ hi: `ऑप्शन ${letter} चुना।`, en: `Option ${letter} chosen.` }),
  noOptions: { hi: 'इस सवाल में विकल्प नहीं हैं।', en: 'This question has no options.' } as P,
  noSuchOption: { hi: 'यह विकल्प नहीं है।', en: 'There is no such option.' } as P,
  lastQuestion: { hi: 'यह आखिरी सवाल है।', en: 'This is the last question.' } as P,
  firstQuestion: { hi: 'यह पहला सवाल है।', en: 'This is the first question.' } as P,
  noSuchQuestion: (n: number, total: number): P => ({
    hi: `सवाल ${n} नहीं है। कुल ${total} सवाल हैं।`,
    en: `There is no question ${n}. There are ${total} questions.`,
  }),
  answerEnd: (words: number): P => ({
    hi: `जवाब खत्म, ${words} शब्द।`,
    en: `End of answer, ${words} ${plural(words, 'word', 'words')}.`,
  }),
  chosenOptionIs: (letter: string): P => ({ hi: `चुना गया ऑप्शन: ${letter}।`, en: `Chosen option: ${letter}.` }),
  emptyAnswer: { hi: 'अभी कुछ नहीं लिखा है।', en: 'Nothing is written yet.' } as P,
  newParagraphSpoken: { hi: 'नया पैराग्राफ।', en: 'New paragraph.' } as P,
  deletedSentence: { hi: 'आखिरी लाइन हटा दी।', en: 'Last sentence deleted.' } as P,
  deletedWord: (w: string): P => ({ hi: `शब्द हटाया: ${w}।`, en: `Deleted: ${w}.` }),
  nothingToDelete: { hi: 'हटाने को कुछ नहीं है।', en: 'There is nothing to delete.' } as P,
  newParagraph: { hi: 'नया पैराग्राफ।', en: 'New paragraph.' } as P,
  punctuation: (name: P): P => name,
  replaced: (from: string, to: string): P => ({ hi: `बदल दिया: ${from} की जगह ${to}।`, en: `Replaced ${from} with ${to}.` }),
  notFound: (x: string): P => ({ hi: `${x} नहीं मिला।`, en: `${x} was not found.` }),
  deletedCount: (n: number, what: 'word' | 'sentence'): P => ({
    hi: `आखिरी ${n} ${what === 'word' ? 'शब्द' : n === 1 ? 'लाइन' : 'लाइनें'} हटा दीं।`,
    en: `Deleted the last ${n} ${what}${n === 1 ? '' : 's'}.`,
  }),
  answerSaved: (words: number): P => ({
    hi: `जवाब सेव हो गया, ${words} शब्द।`,
    en: `Answer saved, ${words} ${words === 1 ? 'word' : 'words'}.`,
  }),
  lastDone: { hi: 'यह आखिरी सवाल था। तैयार हों तो जमा करो बोलिए।', en: 'That was the last question. Say submit when you are ready.' } as P,
  deletedPhrase: (x: string): P => ({ hi: `हटाया: ${x}।`, en: `Deleted: ${x}.` }),
  deletedAfter: (x: string): P => ({ hi: `${x} के बाद का सब हटा दिया।`, en: `Deleted everything after ${x}.` }),
  deletedSentenceWith: (x: string): P => ({ hi: `यह लाइन हटा दी: ${x}`, en: `Deleted the sentence: ${x}` }),
  undone: { hi: 'वापस किया।', en: 'Undone.' } as P,
  nothingToUndo: { hi: 'वापस करने को कुछ नहीं।', en: 'Nothing to undo.' } as P,
  spellingStart: { hi: 'अक्षर बोलिए, अंग्रेज़ी में।', en: 'Say the letters.' } as P,
  spelled: (w: string, letters: string): P => ({ hi: `${w} लिखा: ${letters}।`, en: `Wrote ${w}: ${letters}.` }),
  spellingFailed: { hi: 'अक्षर समझ नहीं आए। फिर से स्पेलिंग बोलिए।', en: 'I did not get the letters. Say spelling again.' } as P,
  mathsOn: { hi: 'गणित शुरू। अंग्रेज़ी में बोलिए।', en: 'Maths on.' } as P,
  mathsOff: { hi: 'गणित बंद।', en: 'Maths off.' } as P,
  mathWritten: (spoken: string): P => ({ hi: `लिखा: ${spoken}`, en: `Wrote: ${spoken}` }),
  timeLeft: (min: number): P => ({
    hi: `${min} मिनट बचे हैं।`,
    en: `${min} ${plural(min, 'minute', 'minutes')} left.`,
  }),
  timeLeftSeconds: (s: number): P => ({ hi: `${s} सेकंड बचे हैं।`, en: `${s} seconds left.` }),
  confirmSubmit: (answered: number, total: number): P => ({
    hi: `${total} में से ${answered} सवालों के जवाब हैं। पक्का जमा करें? हाँ या नहीं।`,
    en: `You have answered ${answered} of ${total} questions. Submit now? Yes or no.`,
  }),
  submitted: { hi: 'आपका जवाब जमा हो गया। धन्यवाद।', en: 'Your answers are submitted. Thank you.' } as P,
  notSubmitted: { hi: 'जमा नहीं किया। परीक्षा जारी है।', en: 'Not submitted. The exam continues.' } as P,
  autoSubmitted: { hi: 'समय खत्म। आपका जवाब जमा हो गया।', en: 'Time is up. Your answers are submitted.' } as P,
  heardConfirm: (text: string): P => ({ hi: `मैंने सुना: ${text}। सही है?`, en: `I heard: ${text}. Is that right?` }),
  sayAgain: { hi: 'दोबारा बोलिए।', en: 'Please say it again.' } as P,
  suggestSpelling: { hi: 'दोबारा बोलिए, या स्पेलिंग बोलकर अक्षर बताइए।', en: 'Say it again, or say spelling and spell it.' } as P,
  silence: { hi: 'कुछ सुनाई नहीं दिया, दोबारा बोलिए।', en: 'I heard nothing. Please say it again.' } as P,
  noise: { hi: 'शोर ज़्यादा है, माइक पास लाइए।', en: 'It is noisy. Please bring the mic closer.' } as P,
  offline: { hi: 'इंटरनेट नहीं है। आपकी आवाज़ रिकॉर्ड हो रही है।', en: 'No internet. Your voice is still being recorded.' } as P,
  online: { hi: 'इंटरनेट वापस आ गया।', en: 'Internet is back.' } as P,
  audioOnly: { hi: 'यह जवाब सिर्फ आवाज़ में सेव हुआ।', en: 'This answer was saved as audio only.' } as P,
  languageSet: (l: Lang): P => ({
    hi: l === 'en' ? 'इस जवाब की भाषा अंग्रेज़ी।' : 'इस जवाब की भाषा हिंदी।',
    en: l === 'en' ? 'Language for this answer: English.' : 'Language for this answer: Hindi.',
  }),
  slower: { hi: 'धीरे पढ़ूंगी।', en: 'I will read slower.' } as P,
  faster: { hi: 'तेज़ पढ़ूंगी।', en: 'I will read faster.' } as P,
  cancelled: { hi: 'ठीक है।', en: 'Okay.' } as P,
  examOver: { hi: 'परीक्षा जमा हो चुकी है।', en: 'The exam is already submitted.' } as P,
  warn: (min: number): P => ({
    hi: `ध्यान दें: ${min} मिनट बचे हैं।`,
    en: `Note: ${min} ${plural(min, 'minute', 'minutes')} left.`,
  }),
  micTest: { hi: 'माइक ठीक है।', en: 'The microphone works.' } as P,
};

export const PUNCT: Record<'fullStop' | 'comma' | 'questionMark', { mark: Record<Lang, string>; name: P }> = {
  fullStop: { mark: { hi: '।', en: '.' }, name: { hi: 'फुल स्टॉप।', en: 'Full stop.' } },
  comma: { mark: { hi: ',', en: ',' }, name: { hi: 'कॉमा।', en: 'Comma.' } },
  questionMark: { mark: { hi: '?', en: '?' }, name: { hi: 'प्रश्न चिह्न।', en: 'Question mark.' } },
};

/** On-screen labels (teacher/invigilator view). */
export const UI = {
  listening: { hi: 'सुन रहा है', en: 'Listening' },
  holdSpace: { hi: 'स्पेस दबाकर रखें और बोलें', en: 'Hold Space and speak' },
} as const;
