import { useEffect, useMemo, useState } from 'react';
import { clearClips } from './audio/clips';
import { createExam } from './exam/engine';
import { clearExam, examId, loadExam, saveExam, type Saved } from './store/persist';
import type { ExamState } from './types';
import { Exam } from './ui/Exam';
import { Script } from './ui/Script';
import { Setup, type ResumeInfo, type StartConfig } from './ui/Setup';

type Screen = 'loading' | 'setup' | 'exam' | 'script';

export function App() {
  const params = useMemo(() => new URLSearchParams(location.search), []);
  const sim = params.has('sim');
  const mute = params.has('mute');
  const [screen, setScreen] = useState<Screen>('loading');
  const [saved, setSaved] = useState<Saved | null>(null);
  const [resumed, setResumed] = useState(false);

  useEffect(() => {
    void loadExam().then((sv) => {
      setSaved(sv ?? null);
      setScreen('setup');
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.screen = screen;
  }, [screen]);

  function start(c: StartConfig) {
    const state = createExam({ ...c, now: Date.now() });
    const sv = { state, paper: c.paper };
    void saveExam(sv);
    setSaved(sv);
    setResumed(false);
    setScreen('exam');
  }

  function resume() {
    if (!saved) return;
    if (saved.state.submittedAt) setScreen('script');
    else {
      setResumed(true);
      setScreen('exam');
    }
  }

  async function discard() {
    if (!saved) return;
    if (!window.confirm('Discard this exam and its audio log from this laptop? This cannot be undone.')) return;
    await clearClips(examId(saved.state));
    await clearExam();
    setSaved(null);
  }

  function submitted(state: ExamState) {
    if (!saved) return;
    const sv = { state, paper: saved.paper };
    void saveExam(sv);
    setSaved(sv);
    setScreen('script');
  }

  if (screen === 'loading') return <div className="loading">Loading…</div>;

  if (screen === 'exam' && saved)
    return <Exam paper={saved.paper} initial={saved.state} resumed={resumed} sim={sim} mute={mute} onSubmitted={submitted} />;

  if (screen === 'script' && saved) return <Script paper={saved.paper} state={saved.state} onNew={() => setScreen('setup')} />;

  const info: ResumeInfo | null = saved
    ? {
        name: saved.state.studentName,
        question: saved.state.q + 1,
        minutesLeft: Math.max(0, Math.ceil((saved.state.endsAt - Date.now()) / 60_000)),
        submitted: !!saved.state.submittedAt,
      }
    : null;

  return <Setup sim={sim} resume={info} onResume={resume} onDiscard={discard} onStart={start} />;
}
