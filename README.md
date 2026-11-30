# Shrutlekh · श्रुतलेख

[![CI](https://github.com/autumnmoon17/shrutlekh/actions/workflows/ci.yml/badge.svg)](https://github.com/autumnmoon17/shrutlekh/actions/workflows/ci.yml)

**A voice-first exam scribe for blind and low-vision students in India.**
The student holds Space and speaks. Shrutlekh reads the question paper aloud, writes down exactly what the student dictates, lets them fix it by voice, and reads every word back, so they finally know what is on their answer sheet. It only transcribes: no hints, no autocomplete, no AI-written text.

> Built for the Scaler × Wispr Flow hackathon "India Runs on Voice" (Round 2, 27–30 Nov 2026). Theme: Inclusive education.

- **Live demo:** https://autumnmoon17.github.io/shrutlekh/ (open in Google Chrome on a laptop and allow the microphone)
- **Demo video:** linked in the hackathon submission

---

## Run it in one command

```bash
docker compose up --build
```

Then open **http://localhost:8080** in **Google Chrome** and allow the microphone. No API keys, accounts or servers are needed: speech recognition and the reading voice come from the browser itself.

Without Docker (Node 20+):

```bash
npm ci
npm run dev        # http://localhost:5273
```

## Try it in 60 seconds

1. Choose **English** (or हिंदी), type a name, hold **Space** and say "My name is Priya". The words appear: that is the mic test. Click **Start the exam**.
2. Hold Space and say **"read question"**. Release. Shrutlekh reads question 1 aloud.
3. Say **"read options"**, then **"option B"**.
4. Say **"next question"**, then dictate an answer: _"photosynthesis is how green plants make food from sunlight"_, then **"full stop"**.
5. Say **"read my answer"**: you hear exactly what was written, then the word count.
6. Fix it by voice: **"delete last word"**, **"undo"**, **"replace food with glucose"**.
7. Say **"question 5"**, **"maths on"**, then _"x squared plus 2x minus 8 equals 0"_. It is written as x² + 2x − 8 = 0 and read back in words. Say **"maths off"**.
8. Say **"submit"**, then **"yes"**. You get the printable answer script with a time-stamped utterance log, an audio clip of every utterance and SHA-256 fingerprints.

Every command also works in Hindi: "पढ़ो", "ऑप्शन सुनाओ", "अगला सवाल", "मेरा जवाब पढ़ो", "आखिरी शब्द हटाओ", "भोजन को ग्लूकोज़ से बदलो", "गणित शुरू", "जमा करो", "हाँ". Say "help" / "मदद" to hear the list.

## Works offline

On the setup screen, **Download offline speech (Hindi + English)** installs Chrome's on-device speech recogniser. Shrutlekh then recognises speech on the laptop itself: the exam runs with the internet switched off, and no audio leaves the machine. That is what an exam hall needs. Without the download, it uses Chrome's online recogniser.

## Voice commands

| What | English | Hindi |
|---|---|---|
| Read the question | read question · repeat question | पढ़ो · फिर से पढ़ो |
| Options | read options · option C · third option | ऑप्शन सुनाओ · ऑप्शन सी · तीसरा ऑप्शन |
| Move | next question · previous question · question 4 | अगला सवाल · पिछला सवाल · सवाल नंबर 4 |
| Write | just speak · full stop · comma · question mark · new paragraph | बस बोलिए · फुल स्टॉप · कॉमा · नया पैराग्राफ |
| Hear it back | read my answer · read last sentence | मेरा जवाब पढ़ो · आखिरी लाइन पढ़ो |
| Fix | delete last word · delete last sentence · undo | आखिरी शब्द हटाओ · आखिरी लाइन हटाओ · वापस |
| Delete words | delete X · delete everything after X · delete the sentence with X · delete last 2 sentences | X हटाओ · X के बाद सब हटाओ · X वाली लाइन हटाओ |
| Replace | replace X with Y | X को Y से बदलो |
| Spell a word | spelling → "P H O T O N" | स्पेलिंग → P H O T O N |
| Maths | maths on → "x squared plus 2x …" → maths off | गणित शुरू → … → गणित बंद |
| Write a command as text | likho next question | लिखो अगला सवाल |
| Language for one answer | language English · language Hindi | भाषा इंग्लिश · भाषा हिंदी |
| Time, help, speed | time left · help · read slowly | कितना समय बचा है · मदद · धीरे पढ़ो |
| Finish | submit → yes | जमा करो → हाँ |

Commands can be said naturally ("could you please delete the last sentence", "read my answer back to me"): politeness and filler words are ignored, and common recognition slips on "delete" are repaired. Commands are matched against the whole utterance, so ordinary answers are never mistaken for commands. Matching tolerates small recognition slips, nukta and spelling variants, and English said inside a Hindi session ("नेक्स्ट क्वेश्चन").

## How it handles real exam conditions

- **Push-to-talk.** Space opens the mic (high beep) and closes it (low beep). Nothing in the room is written unless the student holds Space.
- **Misheard words.** Unclear speech and single words are read back for a yes/no before they are written ("I heard: cornea. Is that right?"). After two misses it suggests spelling.
- **Noise.** Three unclear utterances in a row make it ask the student to move the mic closer and alert the invigilator on screen.
- **Maths and spelling** switch recognition to English, where spoken maths and letter names are understood best.
- **Network loss** (online engine only): three beeps, an invigilator banner, and the audio keeps recording so nothing is lost.
- **Time.** 60 + 20 minutes by default (compensatory time), spoken warnings at 10 and 2 minutes, auto-submit at zero.
- **Crashes and refreshes.** Everything autosaves to the browser; the exam resumes on the same question and time.
- **Evidence for the examiner.** The answer script prints with the utterance log (time, words heard, what Shrutlekh did), an audio clip of every utterance and SHA-256 fingerprints of the answers and each clip. The whole log downloads as a zip.

## How it is built

React + TypeScript + Vite, no backend.

| Part | File |
|---|---|
| Push-to-talk recogniser (Web Speech API, on-device or online, 3 alternatives, auto-restart while held) | `src/speech/recognizer.ts` |
| Reading voice (browser speech synthesis, sentence-sized chunks) and earcons | `src/speech/speaker.ts`, `src/speech/beeps.ts` |
| Command catalogue (Hindi, romanised Hindi, English, English in Devanagari) and matcher | `src/commands/` |
| Normalisation for Devanagari (nukta, chandrabindu, nasal conjuncts) and fuzzy matching | `src/lang/` |
| Spoken maths → LaTeX, Unicode and read-back words | `src/maths/spoken.ts` |
| Exam engine: a pure function from (state, utterance) to (state, speech, effects) | `src/exam/engine.ts` |
| Audio clips + SHA-256, autosave | `src/audio/clips.ts`, `src/store/persist.ts` |
| Screens: setup, exam, answer script | `src/ui/` |

### Tests

```bash
npm test          # unit tests: commands, Hindi normalisation, maths, the whole exam flow in both languages
npm run build && npx vite preview --port 5274 &
npm run e2e       # drives the real app in Chrome with simulated speech (?sim=1) in English and Hindi
```

## Limits, honestly

- Needs Google Chrome (or another browser with the Web Speech API). Offline recognition needs a recent Chrome that offers the on-device language packs.
- Speech recognition makes mistakes, as human scribes do. The design answer is read-back plus spoken fixes, so the student hears and corrects every word.
- Spoken maths is understood in English (as most students say it); diagram questions use the word-only alternatives boards already set for blind candidates.
- Prototype: tested by the maker, with eyes closed. A pilot with schools for the blind is the next step.

## License

MIT
