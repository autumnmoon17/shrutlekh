import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ClipRecorder } from '../audio/clips';
import { beeps } from '../speech/beeps';
import { SimRecognizer, WebSpeechRecognizer, type RecError, type Recognizer } from '../speech/recognizer';
import type { Lang, Utterance } from '../types';

export type PttPhase = 'idle' | 'opening' | 'live' | 'processing';

export interface PttOptions {
  enabled: boolean;
  sim: boolean;
  lang: () => Lang;
  onDevice: () => boolean;
  /** Called the moment Space goes down (e.g. stop the app talking). */
  onBegin?: () => void;
  onUtterance: (u: Utterance) => void | Promise<void>;
  onError: (kind: RecError, detail: string) => void;
  clips?: () => ClipRecorder | null;
}

declare global {
  interface Window {
    shrutlekhSim?: { say: (text: string, confidence?: number) => Promise<void> };
  }
}

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

/**
 * Hold Space (or press and hold the on-screen button) to talk; release to stop.
 * Owns the recogniser and the per-utterance audio clip.
 */
export function usePushToTalk(opts: PttOptions) {
  const o = useRef(opts);
  o.current = opts;
  const [phase, setPhase] = useState<PttPhase>('idle');
  const [interim, setInterim] = useState('');
  const holding = useRef(false);
  const busy = useRef<Promise<void>>(Promise.resolve());

  const rec: Recognizer = useMemo(() => {
    const cb = {
      onAudioStart: () => {
        setPhase('live');
        beeps.start();
      },
      onInterim: (t: string) => setInterim(t),
      onError: (k: RecError, d: string) => o.current.onError(k, d),
    };
    return opts.sim ? new SimRecognizer(cb) : new WebSpeechRecognizer(cb);
    // The recogniser lives as long as the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const begin = useCallback(() => {
    if (!o.current.enabled || holding.current) return;
    holding.current = true;
    beeps.unlock();
    o.current.onBegin?.();
    setInterim('');
    setPhase('opening');
    rec.start(o.current.lang(), o.current.onDevice());
    o.current.clips?.()?.start();
  }, [rec]);

  const end = useCallback(() => {
    if (!holding.current) return busy.current;
    holding.current = false;
    setPhase('processing');
    beeps.stop();
    busy.current = (async () => {
      const [u, clip] = await Promise.all([rec.stop(), o.current.clips?.()?.stop() ?? Promise.resolve(null)]);
      if (clip) {
        u.clipId = clip.id;
        u.clipHash = clip.hash;
      }
      setInterim('');
      // Ignore accidental taps: under 400 ms with nothing heard.
      if (!(u.durationMs < 400 && !u.alternatives.length)) await o.current.onUtterance(u);
      setPhase('idle');
    })();
    return busy.current;
  }, [rec]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || isTyping(e.target)) return;
      e.preventDefault();
      if (!e.repeat) begin();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || isTyping(e.target)) return;
      e.preventDefault();
      void end();
    };
    const blur = () => void end();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [begin, end]);

  // Test hook: drive the whole app without a microphone (?sim=1).
  useEffect(() => {
    if (!opts.sim || !(rec instanceof SimRecognizer)) return;
    window.shrutlekhSim = {
      say: async (text: string, confidence = 0.95) => {
        rec.next = { text, confidence };
        begin();
        await new Promise((r) => setTimeout(r, 30));
        await end();
      },
    };
    return () => {
      delete window.shrutlekhSim;
    };
  }, [opts.sim, rec, begin, end]);

  return { phase, interim, begin, end, active: () => holding.current };
}
