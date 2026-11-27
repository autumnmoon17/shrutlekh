// Every push-to-talk utterance is also recorded as audio and fingerprinted (SHA-256), so the
// examiner can check the written script against what the student actually said.

import { get, set, del, keys } from 'idb-keyval';

export async function sha256Hex(data: ArrayBuffer | string): Promise<string> {
  const buf = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface Clip {
  id: string;
  hash: string;
  durationMs: number;
  type: string;
}

const clipKey = (examId: string, id: string) => `clip:${examId}:${id}`;

export class ClipRecorder {
  private rec: MediaRecorder | null = null;
  private parts: Blob[] = [];
  private t0 = 0;
  private seq = 0;

  constructor(
    private stream: MediaStream,
    private examId: string,
  ) {}

  start() {
    if (typeof MediaRecorder === 'undefined') return;
    try {
      this.parts = [];
      const type = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
      this.rec = new MediaRecorder(this.stream, type ? { mimeType: type } : undefined);
      this.rec.ondataavailable = (e) => e.data.size && this.parts.push(e.data);
      this.t0 = performance.now();
      this.rec.start();
    } catch {
      this.rec = null;
    }
  }

  /** Stops, stores the clip in IndexedDB and returns its id and hash (null if nothing recorded). */
  stop(): Promise<Clip | null> {
    const rec = this.rec;
    this.rec = null;
    if (!rec || rec.state === 'inactive') return Promise.resolve(null);
    return new Promise((resolve) => {
      rec.onstop = async () => {
        try {
          const blob = new Blob(this.parts, { type: rec.mimeType || 'audio/webm' });
          if (!blob.size) return resolve(null);
          const id = `${Date.now().toString(36)}-${(++this.seq).toString().padStart(3, '0')}`;
          const hash = await sha256Hex(await blob.arrayBuffer());
          await set(clipKey(this.examId, id), blob);
          resolve({ id, hash, durationMs: Math.round(performance.now() - this.t0), type: blob.type });
        } catch {
          resolve(null);
        }
      };
      rec.stop();
    });
  }
}

export async function loadClip(examId: string, id: string): Promise<Blob | undefined> {
  return get<Blob>(clipKey(examId, id));
}

export async function clearClips(examId: string) {
  const all = await keys();
  await Promise.all(all.filter((k) => String(k).startsWith(`clip:${examId}:`)).map((k) => del(k)));
}
