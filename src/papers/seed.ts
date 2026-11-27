import type { Paper } from '../types';

// A short Class 10 test in the shape schools set for blind students: one MCQ, short and long
// answers, one maths question and one "describe in words" question in place of a diagram
// (CBSE sets word-only alternatives to visual questions for blind candidates).
export const SEED_PAPER: Paper = {
  id: 'class10-sample-v1',
  title: { en: 'Class 10 sample test', hi: 'कक्षा 10 नमूना परीक्षा' },
  subject: { en: 'Science and Maths', hi: 'विज्ञान और गणित' },
  questions: [
    {
      id: 1,
      marks: 1,
      kind: 'mcq',
      text: {
        en: 'Which gas do plants take in from the air for photosynthesis?',
        hi: 'प्रकाश संश्लेषण के लिए पौधे हवा से कौन-सी गैस लेते हैं?',
      },
      options: {
        en: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Hydrogen'],
        hi: ['ऑक्सीजन', 'कार्बन डाइऑक्साइड', 'नाइट्रोजन', 'हाइड्रोजन'],
      },
    },
    {
      id: 2,
      marks: 2,
      kind: 'short',
      text: { en: 'Define photosynthesis.', hi: 'प्रकाश संश्लेषण की परिभाषा लिखिए।' },
    },
    {
      id: 3,
      marks: 3,
      kind: 'short',
      text: {
        en: 'Name any two parts of the human eye and write one function of each.',
        hi: 'मानव नेत्र के कोई दो भाग बताइए और हर भाग का एक कार्य लिखिए।',
      },
    },
    {
      id: 4,
      marks: 5,
      kind: 'long',
      text: {
        en: 'Explain how the human heart pumps blood through the body.',
        hi: 'समझाइए कि मानव हृदय पूरे शरीर में रक्त कैसे पंप करता है।',
      },
    },
    {
      id: 5,
      marks: 5,
      kind: 'maths',
      text: { en: 'Solve: x² + 2x − 8 = 0', hi: 'हल कीजिए: x² + 2x − 8 = 0' },
      speak: {
        en: 'Solve: x squared plus 2 x minus 8 equals 0.',
        hi: 'हल कीजिए: एक्स स्क्वेयर्ड प्लस 2 एक्स माइनस 8 बराबर 0।',
      },
    },
    {
      id: 6,
      marks: 4,
      kind: 'describe',
      text: {
        en: 'Instead of drawing a diagram, describe in words the structure of a leaf: its main parts and what each does.',
        hi: 'चित्र बनाने के स्थान पर, पत्ती की संरचना शब्दों में बताइए: उसके मुख्य भाग और हर भाग का काम।',
      },
    },
  ],
};

export const PAPERS: Paper[] = [SEED_PAPER];

export function totalMarks(p: Paper): number {
  return p.questions.reduce((s, q) => s + q.marks, 0);
}

/** Lets a teacher load their own paper as JSON (same shape as SEED_PAPER). */
export function parsePaper(json: string): Paper {
  const p = JSON.parse(json) as Paper;
  if (!p || !Array.isArray(p.questions) || !p.questions.length) throw new Error('No questions found');
  p.questions.forEach((q, i) => {
    if (!q.text || (!q.text.en && !q.text.hi)) throw new Error(`Question ${i + 1} has no text`);
    q.text.en = q.text.en || q.text.hi;
    q.text.hi = q.text.hi || q.text.en;
    q.id = q.id || i + 1;
    q.marks = Number(q.marks) || 1;
    q.kind = q.kind || (q.options ? 'mcq' : 'short');
    if (q.options) {
      q.options.en = q.options.en || q.options.hi;
      q.options.hi = q.options.hi || q.options.en;
    }
  });
  p.id = p.id || 'custom-' + Date.now();
  p.title = p.title || { en: 'Test', hi: 'परीक्षा' };
  p.subject = p.subject || { en: '', hi: '' };
  return p;
}
