import { useEffect, useMemo, useRef, useState } from 'react';
import { PAPERS, parsePaper, totalMarks } from '../papers/seed';
import { installOnDevice, onDeviceStatus, speechCtor, type OnDeviceStatus, type RecError } from '../speech/recognizer';
import { Speaker } from '../speech/speaker';
import { T } from '../i18n/prompts';
import type { Lang, Paper } from '../types';
import { Logo } from './Logo';
import { TalkButton } from './TalkButton';
import { usePushToTalk } from './usePushToTalk';
import { CommandSheet } from './CommandSheet';

export interface StartConfig {
  paper: Paper;
  lang: Lang;
  studentName: string;
  durationMin: number;
  extraMin: number;
  engine: 'on-device' | 'cloud';
}

export interface ResumeInfo {
  name: string;
  question: number;
  minutesLeft: number;
  submitted: boolean;
}

const STATUS_TEXT: Record<OnDeviceStatus, string> = {
  available: 'Ready offline',
  downloadable: 'Not downloaded',
  downloading: 'Downloading…',
  unavailable: 'Not offered for this language',
  unsupported: 'Not supported in this browser',
};

const MIC_HELP: Record<RecError, string> = {
  'not-allowed': 'The microphone is blocked. Click the lock icon in the address bar, allow the microphone, then reload.',
  'audio-capture': 'No microphone found. Plug in the headset and try again.',
  network: 'Online recognition needs internet. Connect, or download the offline speech pack.',
  language: 'The offline speech pack for this language is missing. Download it or switch to online.',
  unsupported: 'This browser cannot recognise speech. Open Shrutlekh in Google Chrome on a laptop.',
  other: 'Speech recognition stopped unexpectedly. Try again.',
};

export function Setup(props: {
  sim: boolean;
  resume: ResumeInfo | null;
  onResume: () => void;
  onDiscard: () => void;
  onStart: (c: StartConfig) => void;
}) {
  const supported = props.sim || !!speechCtor();
  const [paper, setPaper] = useState<Paper>(PAPERS[0]);
  const [lang, setLang] = useState<Lang>('en');
  const [name, setName] = useState('');
  const [duration, setDuration] = useState(60);
  const [extra, setExtra] = useState(20);
  const [status, setStatus] = useState<Record<Lang, OnDeviceStatus>>({ hi: 'unsupported', en: 'unsupported' });
  const [engine, setEngine] = useState<'on-device' | 'cloud'>('cloud');
  const [installing, setInstalling] = useState(false);
  const [heard, setHeard] = useState('');
  const [micError, setMicError] = useState<RecError | null>(null);
  const [paperError, setPaperError] = useState('');
  const speaker = useMemo(() => new Speaker(), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const userChoseEngine = useRef(false);

  const offlineReady = status.hi === 'available' && status.en === 'available';
  const offlinePossible = (['hi', 'en'] as Lang[]).every((l) => ['available', 'downloadable', 'downloading'].includes(status[l]));

  async function refreshStatus() {
    const [hi, en] = await Promise.all([onDeviceStatus('hi'), onDeviceStatus('en')]);
    setStatus({ hi, en });
    if (!userChoseEngine.current) setEngine(hi === 'available' && en === 'available' ? 'on-device' : 'cloud');
    return { hi, en };
  }

  useEffect(() => {
    void refreshStatus();
  }, []);

  // Voices load asynchronously; re-render when they arrive so the voice warnings are right.
  const [, setVoicesTick] = useState(0);
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const bump = () => setVoicesTick((x) => x + 1);
    speechSynthesis.addEventListener('voiceschanged', bump);
    const t = setTimeout(bump, 600);
    return () => {
      speechSynthesis.removeEventListener('voiceschanged', bump);
      clearTimeout(t);
    };
  }, []);

  async function install() {
    setInstalling(true);
    await installOnDevice(['hi', 'en']);
    for (let i = 0; i < 90; i++) {
      const s = await refreshStatus();
      if (s.hi !== 'downloading' && s.en !== 'downloading') break;
      await new Promise((r) => setTimeout(r, 2000));
    }
    setInstalling(false);
  }

  const ptt = usePushToTalk({
    enabled: supported,
    sim: props.sim,
    lang: () => lang,
    onDevice: () => engine === 'on-device',
    onBegin: () => {
      speaker.cancel();
      setMicError(null);
    },
    onUtterance: (u) => setHeard(u.alternatives[0] || ''),
    onError: (k) => {
      setMicError(k);
      if (k === 'language') {
        userChoseEngine.current = true;
        setEngine('cloud');
      }
    },
  });

  async function loadPaper(f: File) {
    try {
      setPaper(parsePaper(await f.text()));
      setPaperError('');
    } catch (e) {
      setPaperError(`Could not read that paper: ${(e as Error).message}`);
    }
  }

  speaker.preferLocal = engine === 'on-device';
  const hasVoice = speaker.hasVoice(lang);
  const canStart = supported && heard.trim().length > 0;

  return (
    <div className="setup">
      <header className="setup-head">
        <Logo size={34} />
        <p className="tagline">
          A voice exam scribe for blind students. It writes only what the student says, and reads every word back.
        </p>
      </header>

      {!supported && (
        <div className="banner danger" role="alert">
          This browser cannot recognise speech. Please open Shrutlekh in <b>Google Chrome</b> on a laptop.
        </div>
      )}

      {props.resume && (
        <section className="card resume" aria-label="Exam in progress">
          <div>
            <h2>{props.resume.submitted ? 'Submitted answer script' : 'Exam in progress'}</h2>
            <p>
              {props.resume.name || 'Student'} ·{' '}
              {props.resume.submitted
                ? 'submitted'
                : `question ${props.resume.question}, ${props.resume.minutesLeft} min left`}
            </p>
          </div>
          <div className="row">
            <button className="btn primary" onClick={props.onResume}>
              {props.resume.submitted ? 'View the script' : 'Resume exam'}
            </button>
            <button className="btn ghost" onClick={props.onDiscard}>
              Discard
            </button>
          </div>
        </section>
      )}

      <div className="setup-grid">
        <div className="setup-main">
          <section className="card">
            <h2>
              <span className="step">1</span> Student and paper <span className="who">Teacher sets up</span>
            </h2>
            <div className="field-row">
              <label className="field">
                <span>Student name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya Kumari" />
              </label>
              <div className="field">
                <span>Language</span>
                <div className="seg" role="radiogroup" aria-label="Exam language">
                  {(['hi', 'en'] as Lang[]).map((l) => (
                    <button
                      key={l}
                      role="radio"
                      aria-checked={lang === l}
                      className={lang === l ? 'on' : ''}
                      onClick={() => {
                        setLang(l);
                        setHeard('');
                      }}
                    >
                      {l === 'hi' ? 'हिंदी Hindi' : 'English'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="field-row">
              <div className="field grow">
                <span>Question paper</span>
                <div className="paper-pick">
                  <b>{paper.title[lang]}</b> · {paper.subject[lang]} · {paper.questions.length} questions, {totalMarks(paper)} marks
                  <button className="btn link" onClick={() => fileRef.current?.click()}>
                    Load a paper (.json)
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".json,application/json"
                    hidden
                    onChange={(e) => e.target.files?.[0] && loadPaper(e.target.files[0])}
                  />
                </div>
                {paperError && <small className="err">{paperError}</small>}
              </div>
            </div>
            <div className="field-row">
              <label className="field small">
                <span>Exam time (min)</span>
                <input type="number" min={5} max={300} value={duration} onChange={(e) => setDuration(+e.target.value || 60)} />
              </label>
              <label className="field small">
                <span>Extra time (min)</span>
                <input type="number" min={0} max={120} value={extra} onChange={(e) => setExtra(+e.target.value || 0)} />
              </label>
              <p className="hint">Candidates who use a scribe get 20 extra minutes per hour.</p>
            </div>
          </section>

          <section className="card">
            <h2>
              <span className="step">2</span> Speech engine
            </h2>
            <div className="engines" role="radiogroup" aria-label="Speech engine">
              <button
                role="radio"
                aria-checked={engine === 'on-device'}
                className={`engine ${engine === 'on-device' ? 'on' : ''}`}
                disabled={!offlineReady}
                onClick={() => {
                  userChoseEngine.current = true;
                  setEngine('on-device');
                }}
              >
                <b>On this laptop (offline)</b>
                <span>Voice never leaves the laptop. Works with the internet off.</span>
                <span className="pills">
                  <span className={`pill ${status.hi}`}>Hindi: {STATUS_TEXT[status.hi]}</span>
                  <span className={`pill ${status.en}`}>English: {STATUS_TEXT[status.en]}</span>
                </span>
              </button>
              <button
                role="radio"
                aria-checked={engine === 'cloud'}
                className={`engine ${engine === 'cloud' ? 'on' : ''}`}
                onClick={() => {
                  userChoseEngine.current = true;
                  setEngine('cloud');
                }}
              >
                <b>Chrome online</b>
                <span>Uses Chrome's online speech service. Needs internet.</span>
              </button>
            </div>
            {!offlineReady && offlinePossible && (
              <button className="btn" onClick={install} disabled={installing}>
                {installing ? 'Downloading offline speech…' : 'Download offline speech (Hindi + English)'}
              </button>
            )}
          </section>

          <section className="card">
            <h2>
              <span className="step">3</span> Mic test <span className="who">Student</span>
            </h2>
            <p>
              Hold <kbd>Space</kbd> and say:{' '}
              <q lang={lang}>{lang === 'hi' ? 'मेरा नाम प्रिया है' : 'My name is Priya'}</q>. Release to stop. You hear a high beep
              when the mic opens.
            </p>
            <div className="mictest">
              <TalkButton
                phase={ptt.phase}
                onDown={ptt.begin}
                onUp={() => void ptt.end()}
                disabled={!supported}
                label={{ idle: 'Hold to talk', live: 'Listening…' }}
              />
              <div className={`heard ${heard ? 'ok' : ''}`} aria-live="polite">
                {ptt.interim || heard || <span className="muted">The words you say will appear here.</span>}
              </div>
            </div>
            {micError && (
              <div className="banner warn" role="alert">
                {MIC_HELP[micError]}
              </div>
            )}
            <div className="row">
              <button className="btn ghost" onClick={() => speaker.speak([T.examStart(paper.questions.length, duration + extra)[lang]], lang)}>
                ▶ Play the exam voice
              </button>
              {!hasVoice && (
                <small className="warn-text">
                  No {lang === 'hi' ? 'Hindi' : 'English'} voice found; the default voice will read.
                </small>
              )}
              {hasVoice && engine === 'on-device' && !speaker.hasLocalVoice(lang) && (
                <small className="warn-text">
                  The {lang === 'hi' ? 'Hindi' : 'English'} reading voice needs internet. For a fully offline exam, add the{' '}
                  {lang === 'hi' ? 'Hindi' : 'English (India)'} voice in Windows Settings → Time &amp; language → Speech.
                </small>
              )}
            </div>
          </section>

          <div className="start-row">
            <button
              className="btn primary big"
              disabled={!canStart}
              onClick={() =>
                props.onStart({
                  paper,
                  lang,
                  studentName: name || 'Student',
                  durationMin: duration,
                  extraMin: extra,
                  engine,
                })
              }
            >
              Start the exam →
            </button>
            {!canStart && supported && <span className="muted">Do the mic test first: the words must appear above.</span>}
          </div>
        </div>

        <aside className="setup-side">
          <section className="card how">
            <h2>How it works</h2>
            <ol>
              <li>
                <b>Hold Space and speak.</b> Release to stop. The paper is read aloud; the student never needs the screen.
              </li>
              <li>
                <b>Dictate and edit by voice.</b> "Delete last word", "replace X with Y", maths and spelling modes.
              </li>
              <li>
                <b>Hear every word back.</b> "Read my answer" reads exactly what is written, so mistakes are caught.
              </li>
              <li>
                <b>Submit and print.</b> The script carries a time-stamped log, audio clips and SHA-256 fingerprints.
              </li>
            </ol>
            <p className="muted small">Transcription only: no hints, no autocomplete, no AI-written text.</p>
          </section>
          <CommandSheet lang={lang} />
        </aside>
      </div>
    </div>
  );
}
