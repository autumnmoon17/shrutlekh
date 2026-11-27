import { strToU8, zipSync } from 'fflate';
import { useEffect, useState } from 'react';
import { loadClip, sha256Hex } from '../audio/clips';
import { answerPlain } from '../exam/engine';
import { examId } from '../store/persist';
import type { ExamState, Paper } from '../types';
import { Logo } from './Logo';
import { MathView } from './MathView';

const fmtTime = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fmtDate = (t: number) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

/** The printed answer script, with the evidence an examiner needs to trust it. */
export function Script({ paper, state, onNew }: { paper: Paper; state: ExamState; onNew: () => void }) {
  const L = state.lang;
  const [hash, setHash] = useState('');
  const [zipping, setZipping] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);

  async function play(clipId: string) {
    const blob = await loadClip(examId(state), clipId);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    setPlaying(clipId);
    audio.onended = audio.onerror = () => {
      setPlaying(null);
      URL.revokeObjectURL(url);
    };
    void audio.play();
  }
  const plain = paper.questions.map((q, i) => `Q${q.id}. ${answerPlain(state.answers[i])}`).join('\n\n');

  useEffect(() => {
    void sha256Hex(plain).then(setHash);
  }, [plain]);

  async function downloadEvidence() {
    setZipping(true);
    try {
      const files: Record<string, Uint8Array> = {
        'answers.txt': strToU8(plain + `\n\nSHA-256: ${hash}\n`),
        'log.json': strToU8(JSON.stringify({ student: state.studentName, paper: paper.id, log: state.log }, null, 2)),
      };
      const id = examId(state);
      for (const e of state.log) {
        if (!e.clipId) continue;
        const blob = await loadClip(id, e.clipId);
        if (blob) files[`clips/${e.clipId}.webm`] = new Uint8Array(await blob.arrayBuffer());
      }
      const zip = zipSync(files, { level: 0 });
      const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `shrutlekh-${state.studentName.replace(/\W+/g, '_')}-${new Date(state.startedAt).toISOString().slice(0, 10)}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } finally {
      setZipping(false);
    }
  }

  const spoken = state.log.filter((e) => e.heard || e.action);
  return (
    <div className="script">
      <div className="script-actions no-print">
        <button className="btn primary" onClick={() => window.print()}>
          Print / save as PDF
        </button>
        <button className="btn" onClick={downloadEvidence} disabled={zipping}>
          {zipping ? 'Packing…' : 'Download audio log (.zip)'}
        </button>
        <button className="btn ghost" onClick={onNew}>
          New exam
        </button>
      </div>

      <article className="paper-sheet">
        <header className="sheet-head">
          <Logo size={24} />
          <div>
            <h1>{L === 'hi' ? 'उत्तर पुस्तिका' : 'Answer script'}</h1>
            <p>
              {paper.title[L]} · {paper.subject[L]}
            </p>
          </div>
        </header>
        <table className="facts">
          <tbody>
            <tr>
              <th>Candidate</th>
              <td>{state.studentName}</td>
              <th>Date</th>
              <td>{fmtDate(state.startedAt)}</td>
            </tr>
            <tr>
              <th>Started</th>
              <td>{fmtTime(state.startedAt)}</td>
              <th>Submitted</th>
              <td>
                {state.submittedAt ? fmtTime(state.submittedAt) : '—'}
                {state.autoSubmitted ? ' (time up)' : ''}
              </td>
            </tr>
            <tr>
              <th>Time allowed</th>
              <td>
                {state.durationMin} + {state.extraMin} min
              </td>
              <th>Speech engine</th>
              <td>{state.engine === 'on-device' ? 'On-device (offline)' : 'Chrome online'}</td>
            </tr>
          </tbody>
        </table>
        <p className="notice">
          Written by Shrutlekh from the candidate's own dictation. Transcription only: no AI-generated content, hints or autocomplete.
          Every utterance below has a time stamp and an audio clip.
        </p>

        {paper.questions.map((q, i) => {
          const a = state.answers[i];
          return (
            <section key={q.id} className="ans-block">
              <h2>
                {L === 'hi' ? 'सवाल' : 'Q'} {i + 1} <small>({q.marks})</small>
              </h2>
              <p className="q" lang={L}>
                {q.text[L]}
              </p>
              <div className="a" lang={L}>
                {a.option && (
                  <p>
                    <b>Option {a.option}</b>
                    {q.options?.[L] ? `: ${q.options[L]['ABCD'.indexOf(a.option)]}` : ''}
                  </p>
                )}
                {a.chunks.length === 0 && !a.option && <p className="muted">Not answered.</p>}
                <p>
                  {a.chunks.map((c, k) =>
                    c.kind === 'para' ? (
                      <span key={k} className="para-break" />
                    ) : c.kind === 'math' ? (
                      <span key={k}>
                        <MathView latex={c.latex} fallback={c.display} />{' '}
                      </span>
                    ) : (
                      <span key={k}>{c.text} </span>
                    ),
                  )}
                </p>
                {a.audioOnly && <p className="audio-only">Part of this answer exists as audio only (see the log).</p>}
              </div>
            </section>
          );
        })}

        <section className="integrity">
          <h2>Integrity</h2>
          <p>
            SHA-256 of the answer text: <code>{hash || '…'}</code>
          </p>
          <h3>Utterance log</h3>
          <table className="log">
            <thead>
              <tr>
                <th>Time</th>
                <th>Q</th>
                <th>Heard</th>
                <th>Action</th>
                <th>Audio clip (SHA-256)</th>
                <th className="no-print">Listen</th>
              </tr>
            </thead>
            <tbody>
              {spoken.map((e, k) => (
                <tr key={k}>
                  <td>{fmtTime(e.at)}</td>
                  <td>{e.q + 1}</td>
                  <td lang={L}>{e.heard}</td>
                  <td>{e.action}</td>
                  <td>
                    <code>{e.clipHash ? e.clipHash.slice(0, 16) + '…' : '—'}</code>
                  </td>
                  <td className="no-print">
                    {e.clipId && (
                      <button className="play" onClick={() => play(e.clipId!)} aria-label={`Play what was said at ${fmtTime(e.at)}`}>
                        {playing === e.clipId ? '■' : '▶'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </article>
    </div>
  );
}
