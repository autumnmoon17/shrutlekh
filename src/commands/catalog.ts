// Every voice command, in the forms students actually say them: Hindi in Devanagari, Hindi in
// Roman script (an en-IN recogniser writes Hindi that way), English, and English as a hi-IN
// recogniser writes it in Devanagari ("नेक्स्ट क्वेश्चन"). Phrases are matched against whole
// utterances only; anything that is not a command is dictation.

export type CommandId =
  | 'readQuestion'
  | 'readOptions'
  | 'nextQuestion'
  | 'prevQuestion'
  | 'readAnswer'
  | 'readLast'
  | 'deleteSentence'
  | 'deleteWord'
  | 'newParagraph'
  | 'fullStop'
  | 'comma'
  | 'questionMark'
  | 'undo'
  | 'spelling'
  | 'mathsOn'
  | 'mathsOff'
  | 'timeLeft'
  | 'help'
  | 'submit'
  | 'slower'
  | 'faster'
  | 'cancel'
  | 'endAnswer';

export const PHRASES: Record<CommandId, string[]> = {
  readQuestion: [
    'padho', 'padhiye', 'sawal padho', 'sawaal padho', 'prashn padho', 'prashna padho', 'question padho',
    'phir se padho', 'fir se padho', 'dobara padho', 'sawal phir se padho', 'question phir se padho',
    'read question', 'read the question', 'repeat question', 'repeat the question', 'read it again',
    'पढ़ो', 'पढ़िए', 'सवाल पढ़ो', 'प्रश्न पढ़ो', 'फिर से पढ़ो', 'दोबारा पढ़ो', 'सवाल फिर से पढ़ो',
    'प्रश्न फिर से पढ़ो', 'क्वेश्चन पढ़ो', 'रीड क्वेश्चन', 'रिपीट क्वेश्चन',
  ],
  readOptions: [
    'options sunao', 'option sunao', 'options padho', 'vikalp sunao', 'vikalp padho',
    'read options', 'read the options', 'options', 'repeat options',
    'ऑप्शन सुनाओ', 'ऑप्शंस सुनाओ', 'ऑप्शन पढ़ो', 'विकल्प सुनाओ', 'विकल्प पढ़ो', 'रीड ऑप्शंस',
  ],
  nextQuestion: [
    'agla sawal', 'agla sawaal', 'agla prashn', 'agla question', 'next question', 'next', 'aage',
    'अगला सवाल', 'अगला प्रश्न', 'अगला क्वेश्चन', 'नेक्स्ट क्वेश्चन', 'नेक्स्ट', 'आगे',
  ],
  prevQuestion: [
    'pichhla sawal', 'pichla sawal', 'pichhla sawaal', 'pichhla prashn', 'previous question', 'previous',
    'go back', 'पिछला सवाल', 'पिछला प्रश्न', 'पिछला क्वेश्चन', 'प्रीवियस क्वेश्चन', 'पीछे',
  ],
  readAnswer: [
    'mera jawab padho', 'mera jawaab padho', 'jawab padho', 'jawaab padho', 'mera uttar padho',
    'uttar padho', 'read my answer', 'read answer', 'read the answer', 'read back', 'repeat my answer',
    'repeat the answer', 'read me my answer', 'read back my answer', 'read out my answer', 'what did i write',
    'what have i written', 'what is written', 'read what i wrote', 'read it', 'my answer',
    'मेरा जवाब पढ़ो', 'जवाब पढ़ो', 'मेरा उत्तर पढ़ो', 'उत्तर पढ़ो', 'रीड माय आंसर', 'मेरा आंसर पढ़ो',
  ],
  readLast: [
    'aakhri line padho', 'akhri line padho', 'pichhli line padho', 'read last sentence', 'read last line',
    'आखिरी लाइन पढ़ो', 'पिछली लाइन पढ़ो', 'आखिरी वाक्य पढ़ो',
  ],
  deleteSentence: [
    'aakhri line hatao', 'akhri line hatao', 'pichhli line hatao', 'pichli line hatao', 'aakhri vakya hatao',
    'delete last sentence', 'delete last line', 'delete the last sentence', 'remove last sentence',
    'delete this sentence', 'delete that sentence', 'remove that sentence', 'remove the last sentence', 'delete the last line',
    'आखिरी लाइन हटाओ', 'पिछली लाइन हटाओ', 'आखिरी वाक्य हटाओ', 'डिलीट लास्ट सेंटेंस', 'डिलीट लास्ट लाइन',
  ],
  deleteWord: [
    'aakhri shabd hatao', 'akhri shabd hatao', 'pichhla shabd hatao', 'aakhri word hatao',
    'delete last word', 'delete the last word', 'remove last word', 'delete that word', 'delete this word',
    'remove the last word', 'remove that word',
    'आखिरी शब्द हटाओ', 'पिछला शब्द हटाओ', 'आखिरी वर्ड हटाओ', 'डिलीट लास्ट वर्ड',
  ],
  newParagraph: [
    'naya paragraph', 'naya para', 'naya anuchchhed', 'new paragraph', 'next paragraph',
    'नया पैराग्राफ', 'नया अनुच्छेद', 'न्यू पैराग्राफ',
  ],
  fullStop: ['full stop', 'poorn viram', 'purn viram', 'period', 'फुल स्टॉप', 'पूर्ण विराम', 'पूर्णविराम'],
  comma: ['comma', 'alpviram', 'alp viram', 'कॉमा', 'कोमा', 'अल्पविराम', 'अल्प विराम'],
  questionMark: ['question mark', 'prashnvachak chinh', 'क्वेश्चन मार्क', 'प्रश्नवाचक चिह्न', 'प्रश्नवाचक चिन्ह'],
  undo: ['wapas', 'wapas karo', 'vapas', 'vapas karo', 'undo', 'undo that', 'वापस', 'वापस करो', 'अनडू'],
  spelling: [
    'spelling', 'spelling likho', 'spelling bolo', 'spell', 'spell it', 'spell a word',
    'स्पेलिंग', 'स्पेलिंग लिखो', 'स्पेलिंग बोलो', 'स्पेल',
  ],
  mathsOn: [
    'ganit shuru', 'ganit chalu', 'maths on', 'math on', 'maths mode', 'math mode', 'start maths',
    'गणित शुरू', 'गणित चालू', 'मैथ्स ऑन', 'मैथ ऑन', 'मैथ्स मोड',
  ],
  mathsOff: [
    'ganit band', 'ganit bandh', 'maths off', 'math off', 'stop maths', 'end maths',
    'गणित बंद', 'मैथ्स ऑफ', 'मैथ ऑफ',
  ],
  timeLeft: [
    'kitna samay bacha hai', 'kitna time bacha hai', 'samay kitna bacha hai', 'samay', 'time left',
    'how much time', 'how much time is left', 'time',
    'कितना समय बचा है', 'कितना टाइम बचा है', 'समय कितना बचा है', 'समय', 'टाइम लेफ्ट', 'टाइम',
  ],
  help: ['madad', 'madad karo', 'help', 'commands', 'commands batao', 'मदद', 'हेल्प', 'कमांड्स बताओ'],
  submit: [
    'jama karo', 'jama kar do', 'submit', 'submit karo', 'submit the exam', 'submit exam',
    'जमा करो', 'जमा कर दो', 'सबमिट', 'सबमिट करो', 'परीक्षा जमा करो',
  ],
  slower: ['dheere padho', 'dhire padho', 'read slowly', 'slower', 'धीरे पढ़ो', 'धीरे बोलो'],
  faster: ['tez padho', 'jaldi padho', 'read faster', 'faster', 'तेज पढ़ो', 'जल्दी पढ़ो'],
  cancel: ['cancel', 'rehne do', 'chhodo', 'कैंसिल', 'रहने दो', 'छोड़ो'],
  endAnswer: [
    'end of answer', 'end answer', 'end of my answer', 'answer done', 'answer complete', 'answer finished', 'done',
    'i am done', 'i m done', 'finished', 'that s my answer', 'that is my answer', 'that is all', 'that s all',
    'jawab khatam', 'jawaab khatam', 'jawab pura', 'ho gaya', 'uttar samapt',
    'जवाब खत्म', 'जवाब पूरा', 'जवाब पूरा हुआ', 'हो गया', 'उत्तर समाप्त', 'एंड ऑफ आंसर', 'डन',
  ],
};

/** Exact words accepted as "yes" in confirmations. Everything else is "no". */
export const YES = new Set(['haan', 'han', 'haa', 'ha', 'yes', 'yeah', 'हां', 'हा', 'जी हां', 'ji haan', 'हाँ']);

/** Help text read aloud, per language. Kept short: blind students listen to all of it. */
export const HELP_LINES = {
  hi: [
    'सवाल के लिए: पढ़ो, अगला सवाल, पिछला सवाल, सवाल नंबर चार, ऑप्शन सुनाओ, ऑप्शन सी।',
    'लिखने के लिए: बस बोलिए। फुल स्टॉप, कॉमा, नया पैराग्राफ।',
    'सुधारने के लिए: मेरा जवाब पढ़ो, आखिरी लाइन हटाओ, आखिरी शब्द हटाओ, एक्स को वाई से बदलो, वापस, स्पेलिंग।',
    'गणित के लिए: गणित शुरू, गणित बंद।',
    'और: कितना समय बचा है, धीरे पढ़ो, जमा करो।',
  ],
  en: [
    'Questions: read question, next question, previous question, question 4, read options, option C.',
    'Writing: just speak. Full stop, comma, new paragraph.',
    'Fixing: read my answer, delete last sentence, delete last word, replace X with Y, undo, spelling.',
    'Maths: maths on, maths off.',
    'Also: time left, read slowly, submit.',
  ],
} as const;
