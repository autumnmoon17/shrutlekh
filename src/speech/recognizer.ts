// Push-to-talk speech recognition on the Web Speech API.
// Hold Space → start; release → stop and return one utterance with up to 3 alternatives.
// While Space is held, recognition stays continuous: Chrome ends sessions on its own after
// pauses, so we restart and keep the final segments already heard.
// With `onDevice`, Chrome's on-device recogniser is used (no audio leaves the laptop).

import type { Lang, Utterance } from '../types';

/* Minimal typings for the parts of the Web Speech API we use. */
interface SRAlternative { transcript: string; confidence: number }
interface SRResult { isFinal: boolean; length: number; [i: number]: SRAlternative }
interface SREvent { resultIndex: number; results: { length: number; [i: number]: SRResult } }
interface SRErrorEvent { error: string; message?: string }
interface SR {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  onaudiostart: (() => void) | null;
}
type SRCtor = (new () => SR) & {
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string>;
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<boolean>;
  availableOnDevice?: (lang: string) => Promise<string>;
  installOnDevice?: (lang: string) => Promise<boolean>;
};

export function speechCtor(): SRCtor | null {
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const BCP47: Record<Lang, string> = { hi: 'hi-IN', en: 'en-IN' };

export type OnDeviceStatus = 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported';

/** Whether Chrome can recognise this language on the device (offline). */
export async function onDeviceStatus(lang: Lang): Promise<OnDeviceStatus> {
  const C = speechCtor();
  if (!C) return 'unsupported';
  try {
    if (C.available) return (await C.available({ langs: [BCP47[lang]], processLocally: true })) as OnDeviceStatus;
    if (C.availableOnDevice) return (await C.availableOnDevice(BCP47[lang])) as OnDeviceStatus;
  } catch {
    return 'unavailable';
  }
  return 'unsupported';
}

/** Downloads Chrome's on-device speech pack. Must be called from a user gesture. */
export async function installOnDevice(langs: Lang[]): Promise<boolean> {
  const C = speechCtor();
  if (!C) return false;
  try {
    if (C.install) return await C.install({ langs: langs.map((l) => BCP47[l]), processLocally: true });
    if (C.installOnDevice) {
      const ok = await Promise.all(langs.map((l) => C.installOnDevice!(BCP47[l])));
      return ok.every(Boolean);
    }
  } catch {
    return false;
  }
  return false;
}

export type RecError = 'not-allowed' | 'audio-capture' | 'network' | 'language' | 'unsupported' | 'other';

export interface RecCallbacks {
  onAudioStart(): void;
  onInterim(text: string): void;
  onError(kind: RecError, detail: string): void;
}

export interface Recognizer {
  start(lang: Lang, onDevice: boolean): void;
  /** Stops listening and resolves with everything heard while the key was held. */
  stop(): Promise<Utterance>;
  readonly active: boolean;
}

export class WebSpeechRecognizer implements Recognizer {
  private rec: SR | null = null;
  private holding = false;
  private finals: SRAlternative[][] = [];
  private interim = '';
  private startedAt = 0;
  private lang: Lang = 'en';
  private onDevice = false;
  private errored: RecError | null = null;
  private endWaiters: (() => void)[] = [];
  private restarts = 0;

  constructor(private cb: RecCallbacks) {}

  get active() {
    return this.holding;
  }

  start(lang: Lang, onDevice: boolean) {
    const C = speechCtor();
    if (!C) {
      this.cb.onError('unsupported', 'SpeechRecognition is not available');
      return;
    }
    this.lang = lang;
    this.onDevice = onDevice;
    this.holding = true;
    this.finals = [];
    this.interim = '';
    this.errored = null;
    this.restarts = 0;
    this.startedAt = performance.now();
    this.open(C);
  }

  private open(C: SRCtor) {
    const rec = new C();
    rec.lang = BCP47[this.lang];
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    if (this.onDevice) rec.processLocally = true;
    rec.onaudiostart = () => {
      if (this.restarts === 0) this.cb.onAudioStart();
    };
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const alts: SRAlternative[] = [];
          for (let k = 0; k < r.length; k++) alts.push({ transcript: r[k].transcript, confidence: r[k].confidence });
          this.finals.push(alts);
        } else interim += r[0].transcript;
      }
      this.interim = interim;
      this.cb.onInterim(this.joined(0) + (interim ? ' ' + interim : ''));
    };
    rec.onerror = (e) => {
      const kind: RecError | null =
        e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? 'not-allowed'
          : e.error === 'audio-capture'
            ? 'audio-capture'
            : e.error === 'network'
              ? 'network'
              : e.error === 'language-not-supported'
                ? 'language'
                : e.error === 'no-speech' || e.error === 'aborted'
                  ? null
                  : 'other';
      if (kind) {
        this.errored = kind;
        this.cb.onError(kind, e.message || e.error);
      }
    };
    rec.onend = () => {
      // Chrome ends continuous sessions after pauses; keep listening while Space is held.
      if (this.holding && !this.errored && this.restarts < 50) {
        this.restarts++;
        this.open(C);
        return;
      }
      this.rec = null;
      const w = this.endWaiters;
      this.endWaiters = [];
      w.forEach((f) => f());
    };
    this.rec = rec;
    try {
      rec.start();
    } catch (err) {
      this.cb.onError('other', String(err));
    }
  }

  private joined(k: number): string {
    return this.finals
      .map((alts) => (alts[k] ?? alts[0]).transcript.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  stop(): Promise<Utterance> {
    this.holding = false;
    const durationMs = Math.round(performance.now() - this.startedAt);
    const done = new Promise<void>((resolve) => {
      if (!this.rec) return resolve();
      this.endWaiters.push(resolve);
      try {
        this.rec.stop();
      } catch {
        resolve();
      }
      // Safety net: never leave the student waiting on a lost "end" event.
      setTimeout(resolve, 2500);
    });
    return done.then(() => {
      const alternatives: string[] = [];
      for (let k = 0; k < 3; k++) {
        const t = this.joined(k);
        if (t && !alternatives.includes(t)) alternatives.push(t);
      }
      let confidence = 0;
      if (this.finals.length) {
        const cs = this.finals.map((a) => a[0].confidence).filter((c) => c > 0);
        confidence = cs.length ? Math.min(...cs) : 0;
      } else if (this.interim.trim()) {
        // Released before Chrome finalised: keep what we heard but ask the student to confirm.
        alternatives.push(this.interim.trim());
        confidence = 0.5;
      }
      const u: Utterance = { alternatives, confidence, durationMs };
      if (!alternatives.length && this.errored === 'network') u.error = 'network';
      return u;
    });
  }
}

/**
 * Test double used with ?sim=1: the "speech" comes from window.shrutlekhSim.say(text).
 * Lets the full app be driven end to end without a microphone.
 */
export class SimRecognizer implements Recognizer {
  next: { text: string; confidence: number } = { text: '', confidence: 0.95 };
  private on = false;
  private t0 = 0;
  constructor(private cb: RecCallbacks) {}
  get active() {
    return this.on;
  }
  start() {
    this.on = true;
    this.t0 = performance.now();
    this.cb.onAudioStart();
  }
  async stop(): Promise<Utterance> {
    this.on = false;
    const text = this.next.text.trim();
    return {
      alternatives: text ? [text] : [],
      confidence: this.next.confidence,
      durationMs: Math.max(600, Math.round(performance.now() - this.t0)),
    };
  }
}
