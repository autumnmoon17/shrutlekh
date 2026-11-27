import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClipRecorder } from '../audio/clips';
import { answerWords, handleUtterance, isAnswered, recogLangFor, startSpeech, timeCheck, type StepResult } from '../exam/engine';
import { T } from '../i18n/prompts';
import { beeps } from '../speech/beeps';
import type { RecError } from '../speech/recognizer';
import { Speaker } from '../speech/speaker';
import { examId, saveExam } from '../store/persist';
import type { ExamState, Mode, Paper } from '../types';
import { CommandSheet } from './CommandSheet';
import { Logo } from './Logo';
import { MathView } from './MathView';
import { TalkButton } from './TalkButton';
import { usePushToTalk } from './usePushToTalk';

const MODE_LABEL: Record<Mode, string | null> = {
  normal: null,
  maths: 'MATHS',
  spelling: 'SPELLING',
  confirmSubmit: 'CONFIRM SUBMIT',
  confirmDictation: 'CONFIRM',
};

const ALERT_TEXT: Record<RecError, string> = {
  'not-allowed': 'Microphone blocked. Click the lock icon in the address bar → allow microphone → reload. The exam is saved.',
  'audio-capture': 'No microphone detected. Check the headset cable.',
  network: 'No internet for online recognition. Speech is still recorded as audio. Switch to the offline engine if possible.',
  language: 'Offline speech pack missing: switched to Chrome online recognition.',
  unsupported: 'This browser cannot recognise speech. Use Google Chrome.',
  other: 'Speech recognition hiccup. The student can try again.',
};

function clock(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(sec).padStart(2, '0');
}

export function Exam(props: {
  paper: Paper;
  initial: ExamState;
  resumed: boolean;
  sim: boolean;
  mute: boolean;
  onSubmitted: (s: ExamState) => void;
}) {
  const { paper } = props;
  const [s, setS] = useState(props.initial);
  const sRef = useRef(props.initial);
  const L = s.lang;
  const [engine, setEngine] = useState(props.initial.engine);
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const [now, setNow] = useState(Date.now());
  const [alerts, setAlerts] = useState<Record<string, string>>({});
  const [caption, setCaption] = useState('');
  const [last, setLast] = useState<{ heard: string; action: string } | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const clipsRef = useRef<ClipRecorder | null>(null);
  const pendingSay = useRef<string[]>([]);
  const greeted = useRef(false);
  const spokeStart = useRef(false);
  const done = useRef(false);
  const onSubmittedRef = useRef(props.onSubmitted);
  onSubmittedRef.current = props.onSubmitted;

  const speaker = useMemo(() => {
    const sp = new Speaker();
    sp.muted = props.mute;
    sp.preferLocal = props.initial.engine === 'on-device';
    return sp;
  }, [props.mute, props.initial.engine]);

  const say = useCallback(
    (lines: string[]) => {
      if (!lines.length) return Promise.resolve();
      if (ptt.active()) {
        pendingSay.current.push(...lines);
        return Promise.resolve();
      }
      setCaption(lines.join(' '));
      return speaker.speak(lines, sRef.current.lang);
    },
    // ptt is defined below; the ref-based active() is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [speaker],
  );

  const alert = useCallback((key: string, text: string | null) => {
    setAlerts((a) => {
      const n = { ...a };
      if (text) n[key] = text;
      else delete n[key];
      return n;
    });
  }, []);

  const apply = useCallback(
    async (r: StepResult) => {
      sRef.current = r.state;
      setS(r.state);
      void saveExam({ state: r.state, paper });
      for (const e of r.effects) {
        if (e.type === 'tick') beeps.tick();
        if (e.type === 'rate') speaker.rate = Math.min(1.6, Math.max(0.6, speaker.rate + e.delta));
        if (e.type === 'alert') {
          beeps.alarm();
          alert(e.key, e.text);
        }
      }
      const submitted = r.effects.some((e) => e.type === 'submitted');
      await say(r.say);
      if (submitted && !done.current) {
        done.current = true;
        onSubmittedRef.current(r.state);
      }
    },
    [alert, paper, say, speaker],
  );

  const ptt = usePushToTalk({
    enabled: true,
    sim: props.sim,
    lang: () => recogLangFor(sRef.current),
    onDevice: () => engineRef.current === 'on-device',
    onBegin: () => speaker.cancel(),
    onUtterance: async (u) => {
      // After a refresh the app stays quiet until the student first presses Space.
      const prefix: string[] = [];
      if (!greeted.current) {
        greeted.current = true;
        const st = sRef.current;
        prefix.push(T.resumed(st.q + 1, Math.ceil((st.endsAt - Date.now()) / 60_000))[st.lang]);
      }
      const r = handleUtterance(sRef.current, paper, u, Date.now());
      const entry = r.state.log[r.state.log.length - 1];
      setLast({ heard: entry.heard, action: entry.action });
      const queued = pendingSay.current;
      pendingSay.current = [];
      await apply({ ...r, say: [...prefix, ...r.say, ...queued] });
    },
    onError: (kind) => {
      if (kind === 'language' && engineRef.current === 'on-device') {
        engineRef.current = 'cloud';
        setEngine('cloud');
      }
      if (kind === 'network' || kind === 'not-allowed' || kind === 'audio-capture') beeps.alarm();
      alert('rec', ALERT_TEXT[kind]);
    },
    clips: () => clipsRef.current,
  });

  // Microphone stream for the audio log (the recogniser has its own).
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    if (props.sim || !navigator.mediaDevices?.getUserMedia) return;
    navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then((st) => {
        if (cancelled) return st.getTracks().forEach((t) => t.stop());
        stream = st;
        clipsRef.current = new ClipRecorder(st, examId(sRef.current));
      })
      .catch(() => alert('mic', 'Audio log is off: the browser did not allow recording. Answers are still written.'));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [alert, props.sim]);

  // Greeting: a fresh exam speaks at once (the Start click was a user gesture).
  useEffect(() => {
    if (props.resumed) {
      const st = sRef.current;
      setCaption(T.resumed(st.q + 1, Math.ceil((st.endsAt - Date.now()) / 60_000))[st.lang]);
      return;
    }
    greeted.current = true;
    if (spokeStart.current) return;
    spokeStart.current = true;
    void say(startSpeech(sRef.current, paper));
  }, [paper, props.resumed, say]);

  // Clock, warnings and auto-submit.
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      const r = timeCheck(sRef.current, t);
      if (r) void apply(r);
    }, 1000);
    return () => clearInterval(id);
  }, [apply]);

  // Network status matters only for the online engine.
  useEffect(() => {
    const on = () => {
      setOnline(true);
      if (engineRef.current === 'cloud') {
        alert('net', null);
        void say([T.online[sRef.current.lang]]);
      }
    };
    const off = () => {
      setOnline(false);
      if (engineRef.current === 'cloud') {
        beeps.alarm();
        alert('net', 'Internet lost. Online recognition is paused; speech is still recorded as audio.');
        void say([T.offline[sRef.current.lang]]);
      }
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [alert, say]);

  const q = paper.questions[s.q];
  const ans = s.answers[s.q];
  const left = s.endsAt - now;
  const modeLabel = MODE_LABEL[s.mode];
  const listening = ptt.phase === 'live' || ptt.phase === 'opening';

  return (
    <div className="exam">
      <header className="statusbar" aria-label="Exam status">
        <Logo size={26} />
        <span className="sb-item">
          <b>{s.studentName}</b>
        </span>
        <span className="sb-item">{L === 'hi' ? 'Hindi' : 'English'}</span>
        <span className={`sb-item engine ${engine}`}>{engine === 'on-device' ? 'Offline engine' : 'Online engine'}</span>
        {engine === 'cloud' && <span className={`sb-item net ${online ? 'ok' : 'bad'}`}>{online ? 'Online' : 'No internet'}</span>}
        <span className={`sb-item mic ${listening ? 'live' : ''}`}>{listening ? '● Listening' : ptt.phase === 'processing' ? 'Writing…' : 'Mic idle'}</span>
        {modeLabel && <span className="sb-item mode">{modeLabel}</span>}
        <span className={`sb-item time ${left < 10 * 60_000 ? 'low' : ''}`} aria-label="Time left">
          ⏱ {clock(left)}
        </span>
      </header>

      {Object.entries(alerts).map(([k, v]) => (
        <div key={k} className="banner warn teacher" role="alert">
          <b>For the invigilator:</b> {v}
          <button className="x" onClick={() => alert(k, null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      ))}

      <div className="exam-grid">
        <nav className="qnav" aria-label="Questions">
          {paper.questions.map((qq, i) => (
            <div key={qq.id} className={`qdot ${i === s.q ? 'cur' : ''} ${isAnswered(s.answers[i]) ? 'done' : ''}`}>
              <span>{i + 1}</span>
              <small>{qq.marks} {qq.marks === 1 ? 'mark' : 'marks'}</small>
            </div>
          ))}
        </nav>

        <main className="exam-main">
          <section className="qcard" aria-live="polite">
            <div className="qmeta">
              {L === 'hi' ? `सवाल ${s.q + 1}` : `Question ${s.q + 1}`} · {q.marks} {L === 'hi' ? 'अंक' : q.marks === 1 ? 'mark' : 'marks'}
              <span className="of">
                {' '}
                / {paper.questions.length}
              </span>
            </div>
            <p className="qtext" lang={L}>
              {q.text[L]}
            </p>
            {q.options?.[L] && (
              <ol className="opts" type="A">
                {q.options[L].map((o, i) => (
                  <li key={o} className={ans.option === 'ABCD'[i] ? 'chosen' : ''}>
                    <b>{'ABCD'[i]}</b> {o}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="acard" aria-label="Answer">
            <div className="ahead">
              <span>{L === 'hi' ? 'जवाब' : 'Answer'}</span>
              <span className="muted">
                {answerWords(ans)} {L === 'hi' ? 'शब्द' : 'words'}
                {ans.recogLang && ans.recogLang !== L ? ` · listening in ${ans.recogLang === 'en' ? 'English' : 'Hindi'}` : ''}
              </span>
            </div>
            <div className="answer" lang={L}>
              {ans.option && <p className="chosen-line">Option {ans.option}</p>}
              {ans.chunks.length === 0 && !ans.option && !ptt.interim && (
                <p className="placeholder">{L === 'hi' ? 'छात्र जो बोलेगा, वह यहाँ लिखा जाएगा।' : 'What the student says is written here.'}</p>
              )}
              <p>
                {ans.chunks.map((c, i) =>
                  c.kind === 'para' ? (
                    <span key={i} className="para-break" />
                  ) : c.kind === 'math' ? (
                    <span key={i} className="chunk mathchunk">
                      <MathView latex={c.latex} fallback={c.display} />{' '}
                    </span>
                  ) : (
                    <span key={i} className="chunk">
                      {c.text}{' '}
                    </span>
                  ),
                )}
                {ptt.interim && <span className="interim">{ptt.interim}</span>}
              </p>
              {ans.audioOnly && <p className="audio-only">Part of this answer was saved as audio only.</p>}
            </div>
          </section>

          <section className="dock">
            <TalkButton
              phase={ptt.phase}
              onDown={ptt.begin}
              onUp={() => void ptt.end()}
              label={{ idle: L === 'hi' ? 'स्पेस दबाकर बोलें' : 'Hold Space to talk', live: L === 'hi' ? 'सुन रहा है…' : 'Listening…' }}
            />
            <div className="dock-text">
              <div className="said" aria-live="polite">
                <span className="who">Shrutlekh</span>
                <span lang={L}>{caption || '…'}</span>
              </div>
              {last && (
                <div className="heardline">
                  <span className="who">Heard</span>
                  <span lang={L}>{last.heard || '—'}</span>
                  <span className="action">→ {last.action}</span>
                </div>
              )}
            </div>
          </section>
        </main>

        <aside className="exam-side">
          <CommandSheet lang={L} compact />
        </aside>
      </div>
    </div>
  );
}
