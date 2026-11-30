import type { Lang } from '../types';

const ROWS: { what: string; hi: string; en: string }[] = [
  { what: 'Read the question', hi: 'पढ़ो · फिर से पढ़ो', en: 'read question' },
  { what: 'Options', hi: 'ऑप्शन सुनाओ · ऑप्शन सी', en: 'read options · option C' },
  { what: 'Move', hi: 'अगला सवाल · पिछला सवाल · सवाल नंबर 4', en: 'next question · previous question · question 4' },
  { what: 'Write', hi: 'just speak · फुल स्टॉप · कॉमा · नया पैराग्राफ', en: 'just speak · full stop · comma · new paragraph' },
  { what: 'Hear it back', hi: 'मेरा जवाब पढ़ो', en: 'read my answer' },
  { what: 'Done', hi: 'जवाब खत्म · हो गया', en: 'end of answer · I am done' },
  { what: 'Fix', hi: 'आखिरी शब्द हटाओ · आखिरी लाइन हटाओ · वापस', en: 'delete last word · delete last sentence · undo' },
  { what: 'Delete words', hi: 'X हटाओ · X के बाद सब हटाओ', en: 'delete X · delete everything after X · delete last 2 sentences' },
  { what: 'Replace', hi: 'X को Y से बदलो', en: 'replace X with Y' },
  { what: 'Spell', hi: 'स्पेलिंग → P H O T O N', en: 'spelling → P H O T O N' },
  { what: 'Maths', hi: 'गणित शुरू → x squared plus 2x … → गणित बंद', en: 'maths on → x squared plus 2x … → maths off' },
  { what: 'Time · help', hi: 'कितना समय बचा है · मदद', en: 'time left · help' },
  { what: 'Finish', hi: 'जमा करो → हाँ', en: 'submit → yes' },
];

/** Cheat sheet for the invigilator (and anyone trying the demo). */
export function CommandSheet({ lang, compact }: { lang: Lang; compact?: boolean }) {
  return (
    <section className={`card sheet ${compact ? 'compact' : ''}`} aria-label="Voice commands">
      <h2>Say…</h2>
      <dl>
        {ROWS.map((r) => (
          <div key={r.what}>
            <dt>{r.what}</dt>
            <dd lang={lang}>{r[lang]}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
