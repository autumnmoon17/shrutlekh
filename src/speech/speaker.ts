// Text-to-speech with the browser's own voices (no keys, works offline with local voices).
// Lines are split into short sentences because Chrome stops long utterances part-way.

import type { Lang } from '../types';

export interface SpokenLine {
  text: string;
  lang: Lang;
  at: number;
}

function chunk(text: string): string[] {
  const out: string[] = [];
  for (const sentence of text.split(/(?<=[.!?।])\s+/)) {
    if (sentence.length <= 200) {
      if (sentence.trim()) out.push(sentence.trim());
      continue;
    }
    let cur = '';
    for (const part of sentence.split(/(?<=[,;:])\s+/)) {
      if ((cur + ' ' + part).length > 200 && cur) {
        out.push(cur.trim());
        cur = part;
      } else cur = cur ? cur + ' ' + part : part;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}

export class Speaker {
  rate = 1;
  muted = false;
  preferLocal = false;
  /** Everything said, newest last: shown as captions and used by tests. */
  history: SpokenLine[] = [];
  onSpeak: ((line: SpokenLine) => void) | null = null;
  private resolvers: (() => void)[] = [];
  private voices: SpeechSynthesisVoice[] = [];

  constructor() {
    if (typeof speechSynthesis === 'undefined') return;
    const load = () => (this.voices = speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener?.('voiceschanged', load);
  }

  voiceFor(lang: Lang): SpeechSynthesisVoice | null {
    const vs = this.voices.length ? this.voices : typeof speechSynthesis !== 'undefined' ? speechSynthesis.getVoices() : [];
    // Indian voices first. With no Indian-English voice installed, the Hindi (India) voice reads
    // English too, with an Indian accent, before falling back to British or American voices.
    const want = lang === 'hi' ? [/^hi[-_]IN/i, /^hi/i] : [/^en[-_]IN/i, /^hi[-_]IN/i, /^en[-_]GB/i, /^en/i];
    // Offline exams must use a voice installed on the laptop: a network voice would go silent.
    const rank = (v: SpeechSynthesisVoice) => {
      const i = want.findIndex((re) => re.test(v.lang) || (lang === 'hi' && /hindi|हिन्दी/i.test(v.name)));
      if (i < 0) return 999;
      return i + (this.preferLocal && !v.localService ? 100 : 0);
    };
    const best = [...vs].sort((a, b) => rank(a) - rank(b))[0];
    return best && rank(best) < 999 ? best : null;
  }

  hasVoice(lang: Lang): boolean {
    return !!this.voiceFor(lang);
  }

  /** A voice installed on the computer itself, so reading works with the internet off. */
  hasLocalVoice(lang: Lang): boolean {
    const v = this.voiceFor(lang);
    return !!v && v.localService && (lang === 'en' ? /^en/i.test(v.lang) : /^hi/i.test(v.lang));
  }

  get speaking(): boolean {
    return this.resolvers.length > 0;
  }

  /** Speaks the lines in order; resolves when finished or cancelled. */
  speak(lines: string[], lang: Lang): Promise<void> {
    const parts = lines.flatMap(chunk);
    if (!parts.length) return Promise.resolve();
    const now = Date.now();
    for (const text of lines) {
      const line = { text, lang, at: now };
      this.history.push(line);
      this.onSpeak?.(line);
    }
    if (this.history.length > 200) this.history.splice(0, this.history.length - 200);
    if (this.muted || typeof speechSynthesis === 'undefined') return Promise.resolve();
    return new Promise((resolve) => {
      this.resolvers.push(resolve);
      parts.forEach((p, i) => {
        // Read each sentence in the voice of its own script: a Hindi answer in an English
        // session is read by the Hindi voice, an English answer in a Hindi session by the English one.
        const partLang: Lang = /[ऀ-ॿ]/.test(p) ? 'hi' : /[A-Za-z]{2,}/.test(p) ? 'en' : lang;
        const voice = this.voiceFor(partLang) ?? this.voiceFor(lang);
        const u = new SpeechSynthesisUtterance(p);
        u.lang = voice?.lang ?? (partLang === 'hi' ? 'hi-IN' : 'en-IN');
        if (voice) u.voice = voice;
        u.rate = this.rate;
        if (i === parts.length - 1) {
          const finish = () => {
            const k = this.resolvers.indexOf(resolve);
            if (k >= 0) this.resolvers.splice(k, 1);
            resolve();
          };
          u.onend = finish;
          u.onerror = finish;
        }
        speechSynthesis.speak(u);
      });
    });
  }

  /** Stops speaking at once (the student pressed Space). */
  cancel() {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    const rs = this.resolvers;
    this.resolvers = [];
    rs.forEach((r) => r());
  }
}
